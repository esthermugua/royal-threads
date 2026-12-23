import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateAuditLogId, generateRandomTokenHex } from './authService';
import { dispatchCentralEmail } from './emailService';
import { isValidEmailFormat, normalizeEmail, sha256Hex } from './validation';
import {
  FIELD_LIMITS,
  type StaffActivationTokenRecord,
  type StaffApplicationRecord,
  type StaffInvitation,
  type StaffPermission,
} from '../types/store';

function makeReference(prefix: 'INV' | 'APP'): string {
  const year = new Date().getFullYear();
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const code = Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join('');
  return `${prefix}-${year}-${code}`;
}

export async function triggerRecruitmentNotification(payload: {
  event:
    | 'application_submitted'
    | 'application_approved'
    | 'application_rejected'
    | 'staff_deactivated';
  recipientPhone?: string;
  recipientName?: string;
  referenceCode?: string;
  department?: string;
  message?: string;
}): Promise<{ status: 'sent' | 'not_configured' | 'failed'; error?: string }> {
  try {
    const res = await fetch('/api/staff-recruitment/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as {
      status?: string;
      error?: string;
    };
    if (json.status === 'sent') return { status: 'sent' };
    if (json.status === 'not_configured') return { status: 'not_configured', error: json.error };
    return { status: 'failed', error: json.error || 'Notification dispatch failed.' };
  } catch {
    return { status: 'not_configured', error: 'Server notification endpoint unreachable.' };
  }
}

export async function createRecruitmentInvitation(input: {
  actorUid: string;
  actorName: string;
  intendedName?: string;
  targetEmail?: string;
  intendedPhone?: string;
  department: string;
  jobTitle?: string;
  permissions: StaffPermission[];
  expiryDays: number;
  maxUses: number;
  requiredNotes?: string;
  replacesStaffUid?: string;
  replacesStaffName?: string;
}): Promise<{
  applyUrl: string;
  tokenHash: string;
  referenceCode: string;
}> {
  const rawToken = generateRandomTokenHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const referenceCode = makeReference('INV');
  const clampedDays = Math.max(1, Math.min(30, Math.round(input.expiryDays || 7)));
  const clampedMaxUses = Math.max(1, Math.min(20, Math.round(input.maxUses || 1)));
  const expiresMs = Date.now() + clampedDays * 86400_000;
  const department = input.department.trim().slice(0, 80);

  if (input.targetEmail?.trim() && !isValidEmailFormat(input.targetEmail.trim())) {
    throw new Error('INVALID_EMAIL');
  }

  const inviteDoc: Record<string, unknown> = {
    referenceCode,
    department,
    permissions: input.permissions,
    status: 'created',
    maxUses: clampedMaxUses,
    usesCount: 0,
    expiresAt: Timestamp.fromMillis(expiresMs),
    createdBy: input.actorUid,
    createdByName: input.actorName.trim().slice(0, FIELD_LIMITS.nameMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.targetEmail?.trim()) {
    const cleanEmail = normalizeEmail(input.targetEmail);
    inviteDoc.targetEmail = cleanEmail;
    inviteDoc.email = cleanEmail;
  }
  if (input.intendedName?.trim()) {
    const cleanName = input.intendedName.trim().slice(0, FIELD_LIMITS.nameMax);
    inviteDoc.intendedName = cleanName;
    if (cleanName.length >= 2) inviteDoc.fullName = cleanName;
  }
  if (input.intendedPhone?.trim()) {
    const cleanPhone = input.intendedPhone.trim().slice(0, FIELD_LIMITS.phoneMax);
    inviteDoc.intendedPhone = cleanPhone;
    inviteDoc.phoneNumber = cleanPhone;
  }
  if (input.jobTitle?.trim()) {
    inviteDoc.jobTitle = input.jobTitle.trim().slice(0, 80);
  }
  if (input.requiredNotes?.trim()) {
    inviteDoc.requiredNotes = input.requiredNotes.trim().slice(0, 400);
  }
  if (input.replacesStaffUid?.trim()) {
    inviteDoc.replacesStaffUid = input.replacesStaffUid.trim().slice(0, 128);
    if (input.replacesStaffName?.trim()) {
      inviteDoc.replacesStaffName = input.replacesStaffName.trim().slice(0, FIELD_LIMITS.nameMax);
    }
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staff_invitations', tokenHash), inviteDoc);
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_invitation_created',
      actorUid: input.actorUid,
      ...(input.replacesStaffUid ? { targetUid: input.replacesStaffUid } : {}),
      details: `Created invitation ${referenceCode} for ${department} (max uses: ${clampedMaxUses}, expires in ${clampedDays}d)${input.replacesStaffName ? ` replacing ${input.replacesStaffName}` : ''}.`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_invitations/${tokenHash}`);
  }

  return {
    applyUrl: `${window.location.origin}/apply?token=${encodeURIComponent(rawToken)}`,
    tokenHash,
    referenceCode,
  };
}

export async function markInvitationSent(
  actorUid: string,
  tokenHash: string,
  via: 'whatsapp' | 'email' | 'link',
  referenceCode?: string
): Promise<void> {
  const path = `staff_invitations/${tokenHash}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_invitations', tokenHash), {
      status: 'sent',
      sentAt: serverTimestamp(),
      sentVia: via,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_invitation_sent',
      actorUid,
      details: `Marked invitation ${referenceCode || tokenHash.slice(0, 10)} as sent via ${via}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeRecruitmentInvitation(
  actorUid: string,
  tokenHash: string,
  reason?: string,
  referenceCode?: string
): Promise<void> {
  const path = `staff_invitations/${tokenHash}`;
  try {
    const batch = writeBatch(db);
    const updates: Record<string, unknown> = {
      status: 'revoked',
      revokedAt: serverTimestamp(),
      revokedBy: actorUid,
      updatedAt: serverTimestamp(),
    };
    if (reason?.trim()) {
      updates.revokeReason = reason.trim().slice(0, 300);
    }
    batch.update(doc(db, 'staff_invitations', tokenHash), updates);
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_invitation_revoked',
      actorUid,
      details: `Revoked invitation ${referenceCode || tokenHash.slice(0, 10)}${reason?.trim() ? `: ${reason.trim()}` : ''}.`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function isInvitationExpired(inv: StaffInvitation): boolean {
  if (!inv.expiresAt) return false;
  return inv.expiresAt.toMillis() <= Date.now();
}

export function getEffectiveInvitationStatus(inv: StaffInvitation): StaffInvitation['status'] {
  if (
    (inv.status === 'created' || inv.status === 'sent' || inv.status === 'pending') &&
    isInvitationExpired(inv)
  ) {
    return 'expired';
  }
  return inv.status;
}

export async function submitStaffApplication(input: {
  rawToken: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  residentialLocation: string;
  nationalIdRef?: string;
  employmentHistory: string;
  availability: string;
  emergencyContact?: string;
  additionalDetails?: string;
}): Promise<{ referenceCode: string; applicationId: string }> {
  const tokenHash = await sha256Hex(input.rawToken.trim());
  const invSnap = await getDoc(doc(db, 'staff_invitations', tokenHash));
  if (!invSnap.exists()) {
    throw new Error('INVITE_NOT_FOUND');
  }
  const inv = { id: invSnap.id, ...(invSnap.data() as Omit<StaffInvitation, 'id'>) };

  if (inv.status === 'revoked') throw new Error('INVITE_REVOKED');
  if (inv.status === 'rejected') throw new Error('INVITE_REJECTED');
  if (inv.status === 'accepted') throw new Error('INVITE_USED');
  if (isInvitationExpired(inv)) throw new Error('INVITE_EXPIRED');

  const maxUses = inv.maxUses ?? 1;
  const currentUses = inv.usesCount ?? 0;
  if (currentUses >= maxUses) {
    throw new Error('INVITE_LIMIT_REACHED');
  }

  const email = normalizeEmail(input.email);
  if (!isValidEmailFormat(email)) {
    throw new Error('INVALID_EMAIL');
  }
  if (inv.targetEmail && normalizeEmail(inv.targetEmail) !== email) {
    throw new Error('EMAIL_MISMATCH');
  }

  const applicationId = `app_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const referenceCode = makeReference('APP');
  const now = serverTimestamp();

  const appDoc: Record<string, unknown> = {
    referenceCode,
    invitationId: tokenHash,
    fullName: input.fullName.trim().slice(0, FIELD_LIMITS.nameMax),
    email,
    phoneNumber: input.phoneNumber.trim().slice(0, FIELD_LIMITS.phoneMax),
    residentialLocation: input.residentialLocation.trim().slice(0, 200),
    employmentHistory: input.employmentHistory.trim().slice(0, 1500),
    availability: input.availability.trim().slice(0, 120),
    department: inv.department,
    assignedPermissions: inv.permissions,
    status: 'pending_review',
    notificationStatus: 'in_app_logged',
    createdAt: now,
    updatedAt: now,
  };

  if (inv.referenceCode) appDoc.invitationRef = inv.referenceCode;
  if (inv.jobTitle) appDoc.jobTitle = inv.jobTitle;
  if (input.nationalIdRef?.trim()) {
    appDoc.nationalIdRef = input.nationalIdRef.trim().slice(0, 40);
  }
  if (input.emergencyContact?.trim()) {
    appDoc.emergencyContact = input.emergencyContact.trim().slice(0, 160);
  }
  if (input.additionalDetails?.trim()) {
    appDoc.additionalDetails = input.additionalDetails.trim().slice(0, 1000);
  }
  if (inv.replacesStaffUid) {
    appDoc.replacesStaffUid = inv.replacesStaffUid;
    if (inv.replacesStaffName) appDoc.replacesStaffName = inv.replacesStaffName;
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staff_applications', applicationId), appDoc);

    const invUpdate: Record<string, unknown> = {
      status: 'application_submitted',
      lastApplicationId: applicationId,
      updatedAt: now,
    };
    if (typeof inv.usesCount === 'number') {
      invUpdate.usesCount = inv.usesCount + 1;
    } else {
      invUpdate.usesCount = 1;
    }
    batch.update(doc(db, 'staff_invitations', tokenHash), invUpdate);

    // Atomic audit log keyed by applicationId (enforced by Firestore rules)
    batch.set(doc(db, 'account_audit_logs', applicationId), {
      action: 'staff_application_submitted',
      actorUid: 'applicant',
      details: `Staff application ${referenceCode} submitted under invitation ${inv.referenceCode || tokenHash.slice(0, 10)} for ${inv.department}.`.slice(0, 500),
      createdAt: now,
    });

    // Atomic admin notification keyed by applicationId (enforced by Firestore rules)
    batch.set(doc(db, 'notifications', applicationId), {
      recipientUid: inv.createdBy,
      type: 'staff_application',
      title: 'New Staff Application',
      message: `${appDoc.fullName} submitted application ${referenceCode} for ${inv.department}.`.slice(0, 500),
      relatedRef: referenceCode,
      isRead: false,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_applications/${applicationId}`);
  }

  // Non-blocking centralized emails (Applicant acknowledgment + Admin alert)
  void dispatchCentralEmail({
    templateKey: 'staff_application_received',
    recipientEmail: normalizeEmail(input.email),
    recipientName: input.fullName.trim(),
    variables: {
      name: input.fullName.trim(),
      referenceCode,
      department: inv.department,
      actionUrl: `${window.location.origin}/apply`,
    },
    relatedRef: referenceCode,
  });
  void dispatchCentralEmail({
    templateKey: 'admin_new_staff_application',
    recipientEmail: 'admin@royalthreads.com',
    variables: {
      name: input.fullName.trim(),
      referenceCode,
      department: inv.department,
      actionUrl: `${window.location.origin}/admin/staff`,
    },
    relatedRef: `admin_${referenceCode}`,
  });

  // Non-blocking server alert if WhatsApp Cloud API is configured
  void triggerRecruitmentNotification({
    event: 'application_submitted',
    referenceCode,
    recipientName: input.fullName.trim(),
    department: inv.department,
  });

  return { referenceCode, applicationId };
}

export async function fetchAllStaffApplications(): Promise<StaffApplicationRecord[]> {
  const path = 'staff_applications';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffApplicationRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveApplicationReviewNotes(
  actorUid: string,
  applicationId: string,
  reviewNotes: string
): Promise<void> {
  const path = `staff_applications/${applicationId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_applications', applicationId), {
      reviewNotes: reviewNotes.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_application_notes_updated',
      actorUid,
      details: `Updated internal review notes for application ${applicationId.slice(0, 12)}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function approveStaffApplication(input: {
  actorUid: string;
  actorName: string;
  application: StaffApplicationRecord;
  reviewNotes?: string;
  decisionMessage?: string;
  activationExpiryDays?: number;
}): Promise<{
  activationUrl: string;
  activationTokenHash: string;
  notificationStatus: 'whatsapp_sent' | 'not_configured' | 'in_app_logged';
}> {
  const { application } = input;
  const rawToken = generateRandomTokenHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const expiryDays = Math.max(1, Math.min(30, input.activationExpiryDays ?? 7));
  const expiresAt = Timestamp.fromMillis(Date.now() + expiryDays * 86400_000);
  const now = serverTimestamp();

  const tokenDoc: Record<string, unknown> = {
    applicationId: application.id,
    applicationRef: application.referenceCode,
    email: normalizeEmail(application.email),
    fullName: application.fullName,
    department: application.department,
    permissions: application.assignedPermissions,
    status: 'pending',
    expiresAt,
    createdBy: input.actorUid,
    createdByName: input.actorName.trim().slice(0, FIELD_LIMITS.nameMax),
    createdAt: now,
  };
  if (application.phoneNumber) tokenDoc.phoneNumber = application.phoneNumber;
  if (application.jobTitle) tokenDoc.jobTitle = application.jobTitle;
  if (application.replacesStaffUid) tokenDoc.replacesStaffUid = application.replacesStaffUid;

  const appUpdate: Record<string, unknown> = {
    status: 'approved',
    reviewedByUid: input.actorUid,
    reviewedByName: input.actorName.trim().slice(0, FIELD_LIMITS.nameMax),
    reviewedAt: now,
    activationTokenHash: tokenHash,
    activationExpiresAt: expiresAt,
    updatedAt: now,
  };
  if (input.reviewNotes !== undefined) {
    appUpdate.reviewNotes = input.reviewNotes.trim().slice(0, 1000);
  }
  if (input.decisionMessage?.trim()) {
    appUpdate.decisionMessage = input.decisionMessage.trim().slice(0, 600);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staff_activation_tokens', tokenHash), tokenDoc);
    batch.update(doc(db, 'staff_applications', application.id), appUpdate);
    batch.update(doc(db, 'staff_invitations', application.invitationId), {
      status: 'approved',
      updatedAt: now,
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_application_approved',
      actorUid: input.actorUid,
      details: `Approved staff application ${application.referenceCode} (${application.department}). Issued one-time activation link valid ${expiryDays}d.`.slice(0, 500),
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_applications/${application.id}`);
  }

  const activationUrl = `${window.location.origin}/invite?token=${encodeURIComponent(rawToken)}`;
  void dispatchCentralEmail({
    templateKey: 'staff_application_approved',
    recipientEmail: normalizeEmail(application.email),
    recipientName: application.fullName,
    variables: {
      name: application.fullName,
      referenceCode: application.referenceCode,
      department: application.department,
      actionUrl: activationUrl,
    },
    relatedRef: `approved_${application.referenceCode}`,
  });

  const notify = await triggerRecruitmentNotification({
    event: 'application_approved',
    recipientPhone: application.phoneNumber,
    recipientName: application.fullName,
    referenceCode: application.referenceCode,
    department: application.department,
    message:
      input.decisionMessage?.trim() ||
      `Your PREMIER COLLECTION staff application (${application.referenceCode}) has been approved. Complete account activation at: ${activationUrl}`,
  });

  return {
    activationUrl,
    activationTokenHash: tokenHash,
    notificationStatus: notify.status === 'sent' ? 'whatsapp_sent' : 'not_configured',
  };
}

export async function rejectStaffApplication(input: {
  actorUid: string;
  actorName: string;
  application: StaffApplicationRecord;
  reviewNotes?: string;
  decisionMessage?: string;
}): Promise<{ notificationStatus: 'whatsapp_sent' | 'not_configured' }> {
  const { application } = input;
  const now = serverTimestamp();

  const appUpdate: Record<string, unknown> = {
    status: 'rejected',
    reviewedByUid: input.actorUid,
    reviewedByName: input.actorName.trim().slice(0, FIELD_LIMITS.nameMax),
    reviewedAt: now,
    updatedAt: now,
  };
  if (input.reviewNotes !== undefined) {
    appUpdate.reviewNotes = input.reviewNotes.trim().slice(0, 1000);
  }
  if (input.decisionMessage?.trim()) {
    appUpdate.decisionMessage = input.decisionMessage.trim().slice(0, 600);
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_applications', application.id), appUpdate);
    batch.update(doc(db, 'staff_invitations', application.invitationId), {
      status: 'rejected',
      updatedAt: now,
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_application_rejected',
      actorUid: input.actorUid,
      details: `Rejected staff application ${application.referenceCode} (${application.department}).`.slice(0, 500),
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_applications/${application.id}`);
  }

  void dispatchCentralEmail({
    templateKey: 'staff_application_rejected',
    recipientEmail: normalizeEmail(application.email),
    recipientName: application.fullName,
    variables: {
      name: application.fullName,
      referenceCode: application.referenceCode,
      details: input.decisionMessage?.trim() || 'We appreciate your interest in joining PREMIER COLLECTION.',
      actionUrl: window.location.origin,
    },
    relatedRef: `rejected_${application.referenceCode}`,
  });

  const notify = await triggerRecruitmentNotification({
    event: 'application_rejected',
    recipientPhone: application.phoneNumber,
    recipientName: application.fullName,
    referenceCode: application.referenceCode,
    department: application.department,
    message:
      input.decisionMessage?.trim() ||
      `Thank you for applying to PREMIER COLLECTION (${application.referenceCode}). At this time we are unable to proceed with your application.`,
  });

  return {
    notificationStatus: notify.status === 'sent' ? 'whatsapp_sent' : 'not_configured',
  };
}

export async function lookupActivationToken(rawToken: string): Promise<{
  tokenHash: string;
  activation: StaffActivationTokenRecord;
} | null> {
  if (!rawToken || rawToken.trim().length < 16) return null;
  const tokenHash = await sha256Hex(rawToken.trim());
  try {
    const snap = await getDoc(doc(db, 'staff_activation_tokens', tokenHash));
    if (!snap.exists()) return null;
    return {
      tokenHash,
      activation: {
        id: snap.id,
        ...(snap.data() as Omit<StaffActivationTokenRecord, 'id'>),
      },
    };
  } catch {
    return null;
  }
}

export async function deactivateStaffMember(input: {
  actorUid: string;
  actorName: string;
  staffUid: string;
  staffName: string;
  staffPhone?: string;
  reason: string;
  replacedByUid?: string;
  replacedByName?: string;
}): Promise<void> {
  const path = `staff_profiles/${input.staffUid}`;
  const cleanReason = input.reason.trim().slice(0, 400) || 'Account deactivated by administrator.';
  const now = serverTimestamp();

  const staffUpdates: Record<string, unknown> = {
    accountStatus: 'disabled',
    deactivatedByUid: input.actorUid,
    deactivatedByName: input.actorName.trim().slice(0, FIELD_LIMITS.nameMax),
    deactivatedAt: now,
    deactivationReason: cleanReason,
    sessionRevokedAt: now,
    updatedAt: now,
  };
  if (input.replacedByUid) {
    staffUpdates.replacedByUid = input.replacedByUid;
    if (input.replacedByName) {
      staffUpdates.replacedByName = input.replacedByName.trim().slice(0, FIELD_LIMITS.nameMax);
    }
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', input.staffUid), {
      accountStatus: 'disabled',
      updatedAt: now,
    });
    batch.update(doc(db, 'staff_profiles', input.staffUid), staffUpdates);
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_account_deactivated',
      actorUid: input.actorUid,
      targetUid: input.staffUid,
      details: `Deactivated staff account for ${input.staffName} (${cleanReason})${input.replacedByName ? `. Replaced by ${input.replacedByName}.` : '.'}`.slice(0, 500),
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  void triggerRecruitmentNotification({
    event: 'staff_deactivated',
    recipientPhone: input.staffPhone,
    recipientName: input.staffName,
  });
}

export async function reactivateStaffMember(input: {
  actorUid: string;
  actorName: string;
  staffUid: string;
  staffName: string;
}): Promise<void> {
  const path = `staff_profiles/${input.staffUid}`;
  const now = serverTimestamp();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', input.staffUid), {
      accountStatus: 'active',
      updatedAt: now,
    });
    batch.update(doc(db, 'staff_profiles', input.staffUid), {
      accountStatus: 'active',
      updatedAt: now,
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_account_reactivated',
      actorUid: input.actorUid,
      targetUid: input.staffUid,
      details: `Reactivated staff account for ${input.staffName}.`,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function buildWhatsAppShareUrl(phone: string | undefined, message: string): string {
  const digits = (phone || '').replace(/[^\d]/g, '');
  const normalized =
    digits.startsWith('0') && digits.length === 10 ? `254${digits.slice(1)}` : digits;
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildMailtoShareUrl(email: string | undefined, subject: string, body: string): string {
  const to = email?.trim() ? encodeURIComponent(email.trim()) : '';
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
