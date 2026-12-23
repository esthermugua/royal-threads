import crypto from 'crypto';
import {
  DEFAULT_EMAIL_BRANDING,
  getEmailTemplate,
  renderRoyalThreadsEmail,
} from '../src/lib/emailTemplateRegistry.ts';
import type {
  EmailBrandingSettings,
  EmailDeliveryStatus,
  EmailProviderStatus,
  EmailTemplateOverride,
} from '../src/types/store.ts';

export type ServerEmailProvider = 'resend' | 'sendgrid' | 'none';

export interface ServerDispatchInput {
  templateKey: string;
  recipientEmail: string;
  recipientName?: string;
  variables?: Record<string, string | undefined>;
  override?: Partial<EmailTemplateOverride> | null;
  branding?: Partial<EmailBrandingSettings> | null;
  idempotencyKey?: string;
  relatedRef?: string;
  appOrigin?: string;
  authorizedAdminEmail: string;
  bypassCooldown?: boolean;
  attemptCount?: number;
}

export interface ServerDispatchResult {
  status: EmailDeliveryStatus;
  provider: ServerEmailProvider;
  providerMessageId?: string;
  subject: string;
  accountType: 'customer' | 'staff' | 'admin';
  category: string;
  recipientEmail: string;
  idempotencyKey: string;
  attemptCount: number;
  errorMessage?: string;
  retryable: boolean;
  timestampIso: string;
}

interface ProviderEventEntry {
  providerMessageId: string;
  status: 'delivered' | 'bounced' | 'failed';
  atIso: string;
  detail?: string;
}

interface StoredVerificationToken {
  uid: string;
  email: string;
  role: 'customer' | 'staff' | 'admin';
  expiresAtMs: number;
  used: boolean;
}

const IDEMPOTENCY_TTL_MS = 10 * 60_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_PER_RECIPIENT_PER_MIN = 6;
const VERIFICATION_TTL_MS = 24 * 60 * 60_000;

const idempotencyCache = new Map<string, number>();
const recipientRateMap = new Map<string, number[]>();
const sentTimestampsMs: number[] = [];
const webhookEventMap = new Map<string, ProviderEventEntry>();
const verificationTokens = new Map<string, StoredVerificationToken>();

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function pruneOldEntries(now: number): void {
  for (const [k, exp] of idempotencyCache.entries()) {
    if (exp <= now) idempotencyCache.delete(k);
  }
  while (sentTimestampsMs.length > 0 && now - sentTimestampsMs[0] > 86_400_000) {
    sentTimestampsMs.shift();
  }
  for (const [tokenHash, entry] of verificationTokens.entries()) {
    if (entry.expiresAtMs <= now || entry.used) {
      // Keep used tokens briefly? Prune only after expiry so used tokens report honest error.
      if (entry.expiresAtMs <= now) verificationTokens.delete(tokenHash);
    }
  }
}

export function getActiveEmailProvider(): {
  provider: ServerEmailProvider;
  fromAddress: string;
  missingRequirements: string[];
} {
  const fromAddress = (process.env.EMAIL_FROM_ADDRESS || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const sendgridKey = (process.env.SENDGRID_API_KEY || '').trim();

  const missing: string[] = [];

  if (resendKey) {
    if (!fromAddress) {
      missing.push('EMAIL_FROM_ADDRESS (verified sender domain/address required)');
      return { provider: 'none', fromAddress: '', missingRequirements: missing };
    }
    if (!process.env.EMAIL_WEBHOOK_SECRET?.trim()) {
      missing.push('EMAIL_WEBHOOK_SECRET (optional, required to verify delivered/bounced webhooks)');
    }
    return { provider: 'resend', fromAddress, missingRequirements: missing };
  }

  if (sendgridKey) {
    if (!fromAddress) {
      missing.push('EMAIL_FROM_ADDRESS (verified sender address required)');
      return { provider: 'none', fromAddress: '', missingRequirements: missing };
    }
    if (!process.env.EMAIL_WEBHOOK_SECRET?.trim()) {
      missing.push('EMAIL_WEBHOOK_SECRET (optional, required to verify delivered/bounced webhooks)');
    }
    return { provider: 'sendgrid', fromAddress, missingRequirements: missing };
  }

  missing.push('RESEND_API_KEY or SENDGRID_API_KEY (server-side secret)');
  if (!fromAddress) {
    missing.push('EMAIL_FROM_ADDRESS (verified sender address on your domain)');
  }
  if (!process.env.EMAIL_WEBHOOK_SECRET?.trim()) {
    missing.push('EMAIL_WEBHOOK_SECRET (optional, for real delivered/bounced webhook updates)');
  }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
    missing.push(
      'FIREBASE_SERVICE_ACCOUNT_JSON (optional, required to update Firebase Auth emailVerified from custom tokens)'
    );
  }
  return { provider: 'none', fromAddress: '', missingRequirements: missing };
}

export function getEmailSystemStatus(authorizedAdminEmail: string): EmailProviderStatus {
  const now = Date.now();
  pruneOldEntries(now);
  const { provider, fromAddress, missingRequirements } = getActiveEmailProvider();
  const quotaEnv = Number(process.env.EMAIL_DAILY_QUOTA || DEFAULT_EMAIL_BRANDING.dailyQuotaLimit);

  return {
    providerConfigured: provider !== 'none',
    providerName: provider,
    fromAddress,
    webhookConfigured: Boolean(process.env.EMAIL_WEBHOOK_SECRET?.trim()),
    firebaseAdminConfigured: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()),
    missingRequirements,
    dailyQuotaLimit: Number.isFinite(quotaEnv) && quotaEnv > 0 ? quotaEnv : 500,
    sentLast24h: sentTimestampsMs.length,
    adminEmailConfigured: authorizedAdminEmail,
  };
}

export async function sendCentralEmail(
  input: ServerDispatchInput
): Promise<ServerDispatchResult> {
  const now = Date.now();
  const timestampIso = new Date(now).toISOString();
  pruneOldEntries(now);

  const template = getEmailTemplate(input.templateKey);
  const normalizedRecipient = input.recipientEmail.trim().toLowerCase();
  const attemptCount = Math.max(1, input.attemptCount || 1);

  if (!template) {
    return {
      status: 'failed',
      provider: 'none',
      subject: input.templateKey,
      accountType: 'customer',
      category: 'system',
      recipientEmail: normalizedRecipient,
      idempotencyKey: input.idempotencyKey || '',
      attemptCount,
      errorMessage: `Unknown email template key: ${input.templateKey}`,
      retryable: false,
      timestampIso,
    };
  }

  // Enforce strict administrator recipient lock on admin templates
  const targetEmail = template.adminOnlyRecipient
    ? input.authorizedAdminEmail
    : normalizedRecipient;

  if (!EMAIL_RE.test(targetEmail)) {
    return {
      status: 'skipped',
      provider: 'none',
      subject: template.defaultSubject,
      accountType: template.accountType,
      category: template.category,
      recipientEmail: targetEmail,
      idempotencyKey: input.idempotencyKey || '',
      attemptCount,
      errorMessage: 'Invalid recipient email address.',
      retryable: false,
      timestampIso,
    };
  }

  const idempotencyKey =
    input.idempotencyKey?.trim() ||
    sha256Hex(`${template.key}:${targetEmail}:${input.relatedRef || 'default'}`);

  const rendered = renderRoyalThreadsEmail({
    template,
    override: input.override,
    branding: input.branding,
    variables: {
      ...input.variables,
      name: input.variables?.name || input.recipientName,
      email: targetEmail,
    },
    appOrigin: input.appOrigin || process.env.APP_URL || 'https://royalthreads.com',
  });

  // Respect administrator template enable/disable toggle
  if (input.override?.enabled === false) {
    return {
      status: 'skipped',
      provider: 'none',
      subject: rendered.subject,
      accountType: template.accountType,
      category: template.category,
      recipientEmail: targetEmail,
      idempotencyKey,
      attemptCount,
      errorMessage: 'Template is currently disabled by administrator settings.',
      retryable: false,
      timestampIso,
    };
  }

  // Duplicate-send protection
  if (!input.bypassCooldown && idempotencyCache.has(idempotencyKey)) {
    return {
      status: 'skipped',
      provider: 'none',
      subject: rendered.subject,
      accountType: template.accountType,
      category: template.category,
      recipientEmail: targetEmail,
      idempotencyKey,
      attemptCount,
      errorMessage: 'Duplicate send prevented (same event already dispatched recently).',
      retryable: false,
      timestampIso,
    };
  }

  // Rate limiting per recipient
  const recentForRecipient = (recipientRateMap.get(targetEmail) || []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );
  if (!input.bypassCooldown && recentForRecipient.length >= MAX_PER_RECIPIENT_PER_MIN) {
    return {
      status: 'failed',
      provider: 'none',
      subject: rendered.subject,
      accountType: template.accountType,
      category: template.category,
      recipientEmail: targetEmail,
      idempotencyKey,
      attemptCount,
      errorMessage: 'Rate limit exceeded for recipient. Please retry shortly.',
      retryable: true,
      timestampIso,
    };
  }

  const { provider, fromAddress, missingRequirements } = getActiveEmailProvider();
  if (provider === 'none') {
    return {
      status: 'not_configured',
      provider: 'none',
      subject: rendered.subject,
      accountType: template.accountType,
      category: template.category,
      recipientEmail: targetEmail,
      idempotencyKey,
      attemptCount,
      errorMessage: `Email provider is not configured on the server. Missing: ${missingRequirements.slice(0, 2).join('; ')}.`,
      retryable: true,
      timestampIso,
    };
  }

  // Enforce daily quota limit
  const quotaLimit =
    input.branding?.dailyQuotaLimit ||
    Number(process.env.EMAIL_DAILY_QUOTA || DEFAULT_EMAIL_BRANDING.dailyQuotaLimit);
  if (sentTimestampsMs.length >= quotaLimit) {
    return {
      status: 'failed',
      provider,
      subject: rendered.subject,
      accountType: template.accountType,
      category: template.category,
      recipientEmail: targetEmail,
      idempotencyKey,
      attemptCount,
      errorMessage: `Daily email sending quota (${quotaLimit}) reached.`,
      retryable: true,
      timestampIso,
    };
  }

  const fromDisplay = (
    input.branding?.fromDisplayName?.trim() || DEFAULT_EMAIL_BRANDING.fromDisplayName
  ).replace(/[<>\r\n]/g, '');
  const replyTo = input.branding?.replyToEmail?.trim();

  try {
    if (provider === 'resend') {
      const apiKey = process.env.RESEND_API_KEY!.trim();
      const payload: Record<string, unknown> = {
        from: `${fromDisplay} <${fromAddress}>`,
        to: [targetEmail],
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      };
      if (replyTo && EMAIL_RE.test(replyTo)) {
        payload.reply_to = replyTo;
      }

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey.slice(0, 64),
        },
        body: JSON.stringify(payload),
      });

      const json = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        name?: string;
      };

      if (!res.ok) {
        return {
          status: 'failed',
          provider: 'resend',
          subject: rendered.subject,
          accountType: template.accountType,
          category: template.category,
          recipientEmail: targetEmail,
          idempotencyKey,
          attemptCount,
          errorMessage: json.message || `Resend API returned HTTP ${res.status}.`,
          retryable: res.status >= 500 || res.status === 429,
          timestampIso,
        };
      }

      idempotencyCache.set(idempotencyKey, now + IDEMPOTENCY_TTL_MS);
      recentForRecipient.push(now);
      recipientRateMap.set(targetEmail, recentForRecipient);
      sentTimestampsMs.push(now);

      return {
        status: 'accepted',
        provider: 'resend',
        providerMessageId: json.id || '',
        subject: rendered.subject,
        accountType: template.accountType,
        category: template.category,
        recipientEmail: targetEmail,
        idempotencyKey,
        attemptCount,
        retryable: false,
        timestampIso,
      };
    }

    // SendGrid HTTP API
    const sgKey = process.env.SENDGRID_API_KEY!.trim();
    const sgPayload: Record<string, unknown> = {
      personalizations: [{ to: [{ email: targetEmail, name: input.recipientName || undefined }] }],
      from: { email: fromAddress, name: fromDisplay },
      subject: rendered.subject,
      content: [
        { type: 'text/plain', value: rendered.text },
        { type: 'text/html', value: rendered.html },
      ],
    };
    if (replyTo && EMAIL_RE.test(replyTo)) {
      sgPayload.reply_to = { email: replyTo };
    }

    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sgKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(sgPayload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        status: 'failed',
        provider: 'sendgrid',
        subject: rendered.subject,
        accountType: template.accountType,
        category: template.category,
        recipientEmail: targetEmail,
        idempotencyKey,
        attemptCount,
        errorMessage: errText.slice(0, 260) || `SendGrid API returned HTTP ${res.status}.`,
        retryable: res.status >= 500 || res.status === 429,
        timestampIso,
      };
    }

    const msgId = res.headers.get('x-message-id') || '';
    idempotencyCache.set(idempotencyKey, now + IDEMPOTENCY_TTL_MS);
    recentForRecipient.push(now);
    recipientRateMap.set(targetEmail, recentForRecipient);
    sentTimestampsMs.push(now);

    return {
      status: 'accepted',
      provider: 'sendgrid',
      providerMessageId: msgId,
      subject: rendered.subject,
      accountType: template.accountType,
      category: template.category,
      recipientEmail: targetEmail,
      idempotencyKey,
      attemptCount,
      retryable: false,
      timestampIso,
    };
  } catch (err) {
    return {
      status: 'failed',
      provider,
      subject: rendered.subject,
      accountType: template.accountType,
      category: template.category,
      recipientEmail: targetEmail,
      idempotencyKey,
      attemptCount,
      errorMessage:
        err instanceof Error ? err.message : 'Network error calling email provider.',
      retryable: true,
      timestampIso,
    };
  }
}

export function recordProviderWebhookEvent(
  providerMessageId: string,
  status: 'delivered' | 'bounced' | 'failed',
  detail?: string
): void {
  if (!providerMessageId) return;
  webhookEventMap.set(providerMessageId, {
    providerMessageId,
    status,
    atIso: new Date().toISOString(),
    detail,
  });
}

export function getWebhookEventUpdates(messageIds: string[]): ProviderEventEntry[] {
  const results: ProviderEventEntry[] = [];
  for (const id of messageIds) {
    const entry = webhookEventMap.get(id);
    if (entry) results.push(entry);
  }
  return results;
}

export function createCustomVerificationToken(input: {
  uid: string;
  email: string;
  role: 'customer' | 'staff' | 'admin';
}): { rawToken: string; tokenHash: string; expiresAtIso: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const expiresAtMs = Date.now() + VERIFICATION_TTL_MS;
  verificationTokens.set(tokenHash, {
    uid: input.uid,
    email: input.email.trim().toLowerCase(),
    role: input.role,
    expiresAtMs,
    used: false,
  });
  return { rawToken, tokenHash, expiresAtIso: new Date(expiresAtMs).toISOString() };
}

export function validateAndConsumeVerificationToken(rawToken: string): {
  valid: boolean;
  reason?: 'invalid' | 'expired' | 'used';
  entry?: StoredVerificationToken;
} {
  if (!rawToken || rawToken.trim().length < 32) {
    return { valid: false, reason: 'invalid' };
  }
  const tokenHash = sha256Hex(rawToken.trim());
  const entry = verificationTokens.get(tokenHash);
  if (!entry) return { valid: false, reason: 'invalid' };
  if (entry.used) return { valid: false, reason: 'used' };
  if (entry.expiresAtMs <= Date.now()) {
    verificationTokens.delete(tokenHash);
    return { valid: false, reason: 'expired' };
  }
  entry.used = true;
  return { valid: true, entry };
}
