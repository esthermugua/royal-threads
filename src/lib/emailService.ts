import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_EMAIL_BRANDING,
  getEmailTemplate,
} from './emailTemplateRegistry';
import type {
  EmailAccountType,
  EmailBrandingSettings,
  EmailCategory,
  EmailDeliveryStatus,
  EmailLogRecord,
  EmailProviderStatus,
  EmailTemplateOverride,
} from '../types/store';

export interface CentralEmailDispatchResult {
  status: EmailDeliveryStatus;
  provider: 'resend' | 'sendgrid' | 'none';
  providerMessageId?: string;
  subject: string;
  accountType: EmailAccountType;
  category: EmailCategory;
  recipientEmail: string;
  idempotencyKey: string;
  attemptCount: number;
  errorMessage?: string;
  retryable: boolean;
  timestampIso: string;
}

function generateEmailLogId(): string {
  return `eml_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

/**
 * Fetches live, honest provider status and quota usage from the backend email engine.
 * Requires verified Super Administrator session.
 */
export async function fetchEmailProviderStatus(): Promise<EmailProviderStatus> {
  const headers = await getBearerHeader();
  const res = await fetch('/api/email/status', { headers });
  if (!res.ok) {
    throw new Error('Unable to load email provider status.');
  }
  return (await res.json()) as EmailProviderStatus;
}

/**
 * Central client dispatch helper used by ALL modules (Customer, Staff, Administrator).
 * Calls the single backend email engine (/api/email/send) and records the real status
 * into Firestore email_logs when the caller is authorised to write logs.
 */
export async function dispatchCentralEmail(input: {
  templateKey: string;
  recipientEmail: string;
  recipientName?: string;
  variables?: Record<string, string | undefined>;
  relatedRef?: string;
  idempotencyKey?: string;
  override?: Partial<EmailTemplateOverride> | null;
  branding?: Partial<EmailBrandingSettings> | null;
}): Promise<CentralEmailDispatchResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(await getBearerHeader()),
  };

  let result: CentralEmailDispatchResult;
  try {
    const res = await fetch('/api/email/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        templateKey: input.templateKey,
        recipientEmail: input.recipientEmail,
        recipientName: input.recipientName,
        variables: input.variables,
        relatedRef: input.relatedRef,
        idempotencyKey: input.idempotencyKey,
        override: input.override || undefined,
        branding: input.branding || undefined,
        appOrigin: window.location.origin,
      }),
    });
    const json = (await res.json().catch(() => null)) as CentralEmailDispatchResult | null;
    if (!json || !json.status) {
      const def = getEmailTemplate(input.templateKey);
      result = {
        status: 'failed',
        provider: 'none',
        subject: def?.defaultSubject || input.templateKey,
        accountType: def?.accountType || 'customer',
        category: def?.category || 'system',
        recipientEmail: input.recipientEmail,
        idempotencyKey: input.idempotencyKey || '',
        attemptCount: 1,
        errorMessage: `Email endpoint returned HTTP ${res.status}.`,
        retryable: res.status >= 500,
        timestampIso: new Date().toISOString(),
      };
    } else {
      result = json;
    }
  } catch (err) {
    const def = getEmailTemplate(input.templateKey);
    result = {
      status: 'failed',
      provider: 'none',
      subject: def?.defaultSubject || input.templateKey,
      accountType: def?.accountType || 'customer',
      category: def?.category || 'system',
      recipientEmail: input.recipientEmail,
      idempotencyKey: input.idempotencyKey || '',
      attemptCount: 1,
      errorMessage: err instanceof Error ? err.message : 'Network error calling email engine.',
      retryable: true,
      timestampIso: new Date().toISOString(),
    };
  }

  // Persist real log record when authenticated (best-effort; never blocks core workflows)
  if (auth.currentUser) {
    const logId = generateEmailLogId();
    const payload: Record<string, unknown> = {
      templateKey: input.templateKey,
      accountType: result.accountType,
      category: result.category,
      recipientEmail: result.recipientEmail || input.recipientEmail,
      subject: (result.subject || input.templateKey).slice(0, 200),
      status: result.status,
      provider: result.provider || 'none',
      attemptCount: result.attemptCount || 1,
      actorUid: auth.currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.recipientName) payload.recipientName = input.recipientName.slice(0, 120);
    if (result.providerMessageId) payload.providerMessageId = result.providerMessageId.slice(0, 160);
    if (result.idempotencyKey) payload.idempotencyKey = result.idempotencyKey.slice(0, 128);
    if (input.relatedRef) payload.relatedRef = input.relatedRef.slice(0, 120);
    if (result.errorMessage) payload.errorMessage = result.errorMessage.slice(0, 500);

    try {
      await setDoc(doc(db, 'email_logs', logId), payload);
    } catch {
      // Non-admin scoped failure ignored cleanly
    }
  }

  return result;
}

/**
 * Admin retry for an eligible failed or not_configured email log entry.
 */
export async function retryEmailLogEntry(
  log: EmailLogRecord,
  override?: Partial<EmailTemplateOverride> | null,
  branding?: Partial<EmailBrandingSettings> | null
): Promise<CentralEmailDispatchResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(await getBearerHeader()),
  };
  const res = await fetch('/api/email/retry', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      templateKey: log.templateKey,
      recipientEmail: log.recipientEmail,
      recipientName: log.recipientName,
      relatedRef: log.relatedRef,
      attemptCount: log.attemptCount,
      override: override || undefined,
      branding: branding || undefined,
    }),
  });
  const result = (await res.json()) as CentralEmailDispatchResult;

  try {
    await updateDoc(doc(db, 'email_logs', log.id), {
      status: result.status,
      provider: result.provider || 'none',
      providerMessageId: result.providerMessageId || '',
      attemptCount: result.attemptCount || log.attemptCount + 1,
      errorMessage: result.errorMessage || '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `email_logs/${log.id}`);
  }
  return result;
}

export async function syncEmailWebhookStatuses(logs: EmailLogRecord[]): Promise<number> {
  const pendingIds = logs
    .filter((l) => l.status === 'accepted' && l.providerMessageId)
    .map((l) => l.providerMessageId!)
    .slice(0, 100);
  if (pendingIds.length === 0) return 0;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(await getBearerHeader()),
  };
  const res = await fetch('/api/email/webhook-updates', {
    method: 'POST',
    headers,
    body: JSON.stringify({ messageIds: pendingIds }),
  });
  if (!res.ok) return 0;
  const json = (await res.json()) as {
    updates?: Array<{ providerMessageId: string; status: 'delivered' | 'bounced' | 'failed'; detail?: string }>;
  };
  const updates = json.updates || [];
  let applied = 0;

  for (const upd of updates) {
    const match = logs.find((l) => l.providerMessageId === upd.providerMessageId);
    if (!match) continue;
    try {
      const patch: Record<string, unknown> = {
        status: upd.status,
        updatedAt: serverTimestamp(),
      };
      if (upd.status === 'delivered') patch.deliveredAt = serverTimestamp();
      if (upd.detail) patch.errorMessage = upd.detail.slice(0, 500);
      await updateDoc(doc(db, 'email_logs', match.id), patch);
      applied += 1;
    } catch {
      // Continue syncing remaining rows
    }
  }
  return applied;
}

export async function fetchEmailTemplateOverrides(): Promise<
  Record<string, EmailTemplateOverride>
> {
  const snap = await getDocs(collection(db, 'email_templates'));
  const map: Record<string, EmailTemplateOverride> = {};
  for (const d of snap.docs) {
    map[d.id] = d.data() as EmailTemplateOverride;
  }
  return map;
}

export async function saveEmailTemplateOverride(
  actorUid: string,
  override: Omit<EmailTemplateOverride, 'updatedByUid' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'email_templates', override.templateKey), {
      templateKey: override.templateKey,
      enabled: override.enabled,
      subject: override.subject.trim().slice(0, 200),
      heading: override.heading.trim().slice(0, 140),
      body: override.body.trim().slice(0, 2500),
      ctaLabel: override.ctaLabel.trim().slice(0, 60),
      footerNote: (override.footerNote || '').trim().slice(0, 300),
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `email_templates/${override.templateKey}`);
  }
}

export async function fetchEmailBrandingSettings(): Promise<EmailBrandingSettings> {
  const snap = await getDoc(doc(db, 'email_settings', 'global'));
  if (!snap.exists()) {
    return { ...DEFAULT_EMAIL_BRANDING };
  }
  return {
    ...DEFAULT_EMAIL_BRANDING,
    ...(snap.data() as Partial<EmailBrandingSettings>),
  };
}

export async function saveEmailBrandingSettings(
  settings: Omit<EmailBrandingSettings, 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'email_settings', 'global'), {
      brandName: settings.brandName.trim().slice(0, 80),
      slogan: settings.slogan.trim().slice(0, 120),
      accentColor: /^#[0-9A-Fa-f]{6}$/.test(settings.accentColor.trim())
        ? settings.accentColor.trim()
        : DEFAULT_EMAIL_BRANDING.accentColor,
      fromDisplayName: settings.fromDisplayName.trim().slice(0, 80),
      replyToEmail: settings.replyToEmail.trim().slice(0, 254),
      supportEmail: settings.supportEmail.trim().slice(0, 254),
      footerNote: settings.footerNote.trim().slice(0, 300),
      dailyQuotaLimit: Math.max(1, Math.min(100000, Math.floor(settings.dailyQuotaLimit || 500))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'email_settings/global');
  }
}

export async function fetchEmailLogsAdmin(maxRows = 250): Promise<EmailLogRecord[]> {
  const q = query(
    collection(db, 'email_logs'),
    orderBy('createdAt', 'desc'),
    limit(maxRows)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<EmailLogRecord, 'id'>),
  }));
}
