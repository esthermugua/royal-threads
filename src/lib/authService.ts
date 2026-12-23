import {
  browserLocalPersistence,
  browserSessionPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { isValidEmailFormat, normalizeEmail, sha256Hex } from './validation';
import { dispatchCentralEmail } from './emailService';
import {
  FIELD_LIMITS,
  type AccountRole,
  type AccountStatus,
  type AdminProfile,
  type CustomerProfile,
  type StaffInvitation,
  type StaffPermission,
  type StaffProfile,
  type UserAccount,
} from '../types/store';

export interface ResolvedAccount {
  uid: string;
  email: string;
  fullName: string;
  role: AccountRole;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  userAccount: UserAccount | null;
  customerProfile: CustomerProfile | null;
  staffProfile: StaffProfile | null;
  adminProfile: AdminProfile | null;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  valid: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: 'Enter a password', valid: false };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  const labels = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  return {
    score: score as 0 | 1 | 2 | 3 | 4,
    label: labels[score],
    valid: password.length >= 8 && score >= 2,
  };
}

export function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check your details and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account already exists for this email address. Please sign in or reset your password.';
    case 'auth/weak-password':
      return 'Please choose a stronger password with at least 8 characters.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact Premier Collection support.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Network connection error. Please check your internet connection and retry.';
    case 'auth/expired-action-code':
      return 'This link has expired. Please request a new password reset link.';
    case 'auth/invalid-action-code':
      return 'This link is invalid or has already been used.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign out and sign in again before changing your password.';
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is not yet enabled in this Firebase project. Enable the Email/Password provider in Firebase Authentication.';
    default:
      return 'Unable to complete your request right now. Please try again.';
  }
}

export function generateAuditLogId(): string {
  return `log_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function logAccountAuditEvent(
  actorUid: string,
  action: string,
  details: string,
  targetUid?: string
): Promise<void> {
  if (!actorUid || !action) return;
  try {
    const payload: Record<string, unknown> = {
      action: action.slice(0, 80),
      actorUid: actorUid.slice(0, 128),
      details: details.slice(0, 500),
      createdAt: serverTimestamp(),
    };
    if (targetUid) {
      payload.targetUid = targetUid.slice(0, 128);
    }
    await setDoc(doc(db, 'account_audit_logs', generateAuditLogId()), payload);
  } catch {
    // Non-blocking audit logging; never disrupts active session flow
  }
}

export function generateRandomTokenHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Resolves the authenticated user's trusted role strictly from Firestore
 * account records keyed by Firebase UID. Never uses email string matching.
 */
export async function resolveTrustedAccount(user: User): Promise<ResolvedAccount | null> {
  const uid = user.uid;
  const email = user.email ? normalizeEmail(user.email) : '';

  // 1. Check trusted admin_profiles/{uid}
  let adminProfile: AdminProfile | null = null;
  try {
    const adminSnap = await getDoc(doc(db, 'admin_profiles', uid));
    if (adminSnap.exists()) {
      adminProfile = adminSnap.data() as AdminProfile;
    }
  } catch {
    // Non-admin or uncreated admin profile — proceed cleanly
  }

  // 2. Check trusted staff_profiles/{uid}
  let staffProfile: StaffProfile | null = null;
  if (!adminProfile) {
    try {
      const staffSnap = await getDoc(doc(db, 'staff_profiles', uid));
      if (staffSnap.exists()) {
        staffProfile = staffSnap.data() as StaffProfile;
      }
    } catch {
      // Not staff — proceed cleanly
    }
  }

  // 3. Load core users/{uid} record
  let userAccount: UserAccount | null = null;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      userAccount = userSnap.data() as UserAccount;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  // 4. First-time bootstrap check: only run if system_state/admin_activation is NOT yet locked.
  // Trust decision is still enforced 100% by Firestore security rules and /api/admin/verify.
  if (!adminProfile && !staffProfile && (!userAccount || userAccount.role !== 'customer') && user.emailVerified && email) {
    let activationAlreadyLocked = false;
    try {
      const lockSnap = await getDoc(doc(db, 'system_state', 'admin_activation'));
      activationAlreadyLocked = lockSnap.exists();
    } catch {
      // Proceed cautiously to rule-gated bootstrap only if check cannot be read
    }
    if (!activationAlreadyLocked) try {
      const cleanName = (user.displayName || 'Administrator').trim().slice(0, FIELD_LIMITS.nameMax);
      await setDoc(doc(db, 'admin_profiles', uid), {
        uid,
        fullName: cleanName.length >= 2 ? cleanName : 'Administrator',
        email,
        accountStatus: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const verifiedAdminSnap = await getDoc(doc(db, 'admin_profiles', uid));
      if (verifiedAdminSnap.exists()) {
        adminProfile = verifiedAdminSnap.data() as AdminProfile;
        if (!userAccount) {
          await setDoc(doc(db, 'users', uid), {
            uid,
            fullName: adminProfile.fullName,
            email,
            role: 'admin',
            accountStatus: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            lastLoginAt: serverTimestamp(),
          });
          const uSnap = await getDoc(doc(db, 'users', uid));
          if (uSnap.exists()) userAccount = uSnap.data() as UserAccount;
        }
        await logAccountAuditEvent(
          uid,
          'admin_account_activated',
          'Exclusive Super Administrator profile activated after verified authentication.',
          uid
        );
      }
    } catch {
      // Firestore denied admin bootstrap — user is not an authorized administrator.
    }
  }

  if (adminProfile) {
    // Ensure the permanent one-time activation lock is written once verified admin signs in
    if (user.emailVerified) {
      try {
        const lockRef = doc(db, 'system_state', 'admin_activation');
        const lockSnap = await getDoc(lockRef);
        if (!lockSnap.exists()) {
          await setDoc(lockRef, {
            activated: true,
            activatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Already locked or non-admin token — safe to continue
      }
    }
    return {
      uid,
      email: adminProfile.email || email,
      fullName: adminProfile.fullName || user.displayName || 'Administrator',
      role: 'admin',
      accountStatus: userAccount?.accountStatus || adminProfile.accountStatus,
      emailVerified: user.emailVerified,
      userAccount,
      customerProfile: null,
      staffProfile: null,
      adminProfile,
    };
  }

  if (staffProfile) {
    return {
      uid,
      email: staffProfile.email || email,
      fullName: staffProfile.fullName || user.displayName || 'Staff Member',
      role: 'staff',
      accountStatus:
        staffProfile.accountStatus !== 'active'
          ? staffProfile.accountStatus
          : userAccount?.accountStatus || 'active',
      emailVerified: user.emailVerified,
      userAccount,
      customerProfile: null,
      staffProfile,
      adminProfile: null,
    };
  }

  if (userAccount) {
    // Sync email verification status onto users/{uid} once confirmed by Firebase Auth token
    if (user.emailVerified && userAccount.emailVerified !== true) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          emailVerified: true,
          emailVerifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        userAccount = { ...userAccount, emailVerified: true };
      } catch {
        // Non-blocking sync; Firestore rules enforce token.email_verified == true
      }
    }
    let customerProfile: CustomerProfile | null = null;
    if (userAccount.role === 'customer') {
      try {
        const cSnap = await getDoc(doc(db, 'customer_profiles', uid));
        if (cSnap.exists()) {
          customerProfile = cSnap.data() as CustomerProfile;
        }
      } catch {
        // Optional secondary profile
      }
    }
    return {
      uid,
      email: userAccount.email || email,
      fullName: userAccount.fullName || user.displayName || 'Client',
      role: userAccount.role,
      accountStatus: userAccount.accountStatus,
      emailVerified: user.emailVerified,
      userAccount,
      customerProfile,
      staffProfile: null,
      adminProfile: null,
    };
  }

  return null;
}

export async function signInAccount(
  rawEmail: string,
  password: string,
  rememberMe: boolean
): Promise<ResolvedAccount> {
  const email = normalizeEmail(rawEmail);
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );
  const credential = await signInWithEmailAndPassword(auth, email, password);
  await reload(credential.user);
  if (credential.user.emailVerified) {
    await credential.user.getIdToken(true);
  }
  const resolved = await resolveTrustedAccount(credential.user);

  if (!resolved) {
    await signOut(auth);
    throw new Error('NO_ROLE_ASSIGNED');
  }

  if (resolved.accountStatus !== 'active') {
    await signOut(auth);
    throw new Error(`ACCOUNT_${resolved.accountStatus.toUpperCase()}`);
  }

  // Record lastLoginAt (and sync emailVerified if newly confirmed) best-effort
  try {
    const loginUpdate: Record<string, unknown> = {
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (credential.user.emailVerified && resolved.userAccount?.emailVerified !== true) {
      loginUpdate.emailVerified = true;
      loginUpdate.emailVerifiedAt = serverTimestamp();
    }
    await updateDoc(doc(db, 'users', credential.user.uid), loginUpdate);
  } catch {
    // Non-blocking audit update
  }

  return resolved;
}

export async function registerCustomerAccount(input: {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  deliveryAddress?: string;
}): Promise<User> {
  const email = normalizeEmail(input.email);
  const fullName = input.fullName.trim().slice(0, FIELD_LIMITS.nameMax);
  const phoneNumber = input.phoneNumber.trim().slice(0, FIELD_LIMITS.phoneMax);
  const deliveryAddress = (input.deliveryAddress || '').trim().slice(0, FIELD_LIMITS.addressMax);

  if (!isValidEmailFormat(email)) {
    throw new Error('INVALID_EMAIL');
  }

  const cred = await createUserWithEmailAndPassword(auth, email, input.password);
  const uid = cred.user.uid;

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const userDoc: Record<string, unknown> = {
      uid,
      fullName,
      email,
      role: 'customer',
      accountStatus: 'active',
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    if (phoneNumber) userDoc.phoneNumber = phoneNumber;

    const customerDoc: Record<string, unknown> = {
      uid,
      savedAddresses: deliveryAddress ? [deliveryAddress] : [],
      updatedAt: now,
    };
    if (deliveryAddress) customerDoc.defaultAddress = deliveryAddress;

    batch.set(doc(db, 'users', uid), userDoc);
    batch.set(doc(db, 'customer_profiles', uid), customerDoc);
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'customer_registered',
      actorUid: uid,
      targetUid: uid,
      details: `New customer account registered (${uid.slice(0, 8)}).`,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  try {
    await sendEmailVerification(cred.user);
  } catch {
    // User can resend verification from /verify-email
  }

  // Non-blocking centralized email notifications
  void dispatchCentralEmail({
    templateKey: 'customer_welcome',
    recipientEmail: email,
    recipientName: fullName,
    relatedRef: `welcome_${uid.slice(0, 8)}`,
  });
  void dispatchCentralEmail({
    templateKey: 'admin_new_customer_alert',
    recipientEmail: email,
    recipientName: fullName,
    variables: { name: fullName, email },
    relatedRef: `new_cust_${uid.slice(0, 8)}`,
  });

  return cred.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('NOT_SIGNED_IN');
  await sendEmailVerification(auth.currentUser);
}

export async function refreshVerificationStatus(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await reload(auth.currentUser);
  await auth.currentUser.getIdToken(true);
  if (auth.currentUser.emailVerified) {
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        emailVerified: true,
        emailVerifiedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking sync; token verified check is enforced by Firestore rules
    }
  }
  return auth.currentUser.emailVerified;
}

export async function requestPasswordReset(rawEmail: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmailFormat(email)) {
    throw new Error('INVALID_EMAIL');
  }
  await sendPasswordResetEmail(auth, email);
}

export async function verifyResetCode(oobCode: string): Promise<string> {
  return verifyPasswordResetCode(auth, oobCode);
}

export async function completePasswordReset(oobCode: string, newPassword: string): Promise<void> {
  await confirmPasswordReset(auth, oobCode, newPassword);
}

export async function changeCurrentPassword(newPassword: string): Promise<void> {
  if (!auth.currentUser) throw new Error('NOT_SIGNED_IN');
  const user = auth.currentUser;
  await updatePassword(user, newPassword);
  if (user.email) {
    void dispatchCentralEmail({
      templateKey: 'customer_password_changed',
      recipientEmail: user.email,
      recipientName: user.displayName || undefined,
      variables: {
        email: user.email,
        timestamp: new Date().toLocaleString(),
      },
      relatedRef: `pwd_changed_${user.uid.slice(0, 8)}_${Date.now()}`,
    });
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function createStaffInvitation(input: {
  actorUid: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  department: string;
  permissions: StaffPermission[];
  expiryDays: number;
}): Promise<{ inviteUrl: string; tokenHash: string }> {
  const rawToken = generateRandomTokenHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const email = normalizeEmail(input.email);
  const expiresMs = Date.now() + Math.max(1, Math.min(30, input.expiryDays)) * 86400_000;

  const inviteDoc: Record<string, unknown> = {
    email,
    fullName: input.fullName.trim().slice(0, FIELD_LIMITS.nameMax),
    department: input.department.trim().slice(0, 80),
    permissions: input.permissions,
    status: 'pending',
    expiresAt: Timestamp.fromMillis(expiresMs),
    createdBy: input.actorUid,
    createdAt: serverTimestamp(),
  };
  if (input.phoneNumber?.trim()) {
    inviteDoc.phoneNumber = input.phoneNumber.trim().slice(0, FIELD_LIMITS.phoneMax);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staff_invitations', tokenHash), inviteDoc);
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_invitation_created',
      actorUid: input.actorUid,
      details: `Issued staff invitation for department ${input.department}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_invitations/${tokenHash}`);
  }

  const origin = window.location.origin;
  return {
    inviteUrl: `${origin}/invite?token=${encodeURIComponent(rawToken)}`,
    tokenHash,
  };
}

export async function lookupStaffInvitation(rawToken: string): Promise<{
  tokenHash: string;
  invitation: StaffInvitation;
} | null> {
  if (!rawToken || rawToken.trim().length < 16) return null;
  const tokenHash = await sha256Hex(rawToken.trim());
  const path = `staff_invitations/${tokenHash}`;
  try {
    const snap = await getDoc(doc(db, 'staff_invitations', tokenHash));
    if (!snap.exists()) return null;
    return {
      tokenHash,
      invitation: {
        id: snap.id,
        ...(snap.data() as Omit<StaffInvitation, 'id'>),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function acceptStaffInvitation(
  rawToken: string,
  password: string
): Promise<User> {
  const found = await lookupStaffInvitation(rawToken);
  if (!found) throw new Error('INVITE_NOT_FOUND');

  const { tokenHash, invitation } = found;
  if (invitation.status === 'revoked') throw new Error('INVITE_REVOKED');
  if (invitation.status === 'accepted') throw new Error('INVITE_USED');
  if (!invitation.expiresAt || invitation.expiresAt.toMillis() <= Date.now()) {
    throw new Error('INVITE_EXPIRED');
  }

  if (!invitation.email) {
    throw new Error('INVITE_NOT_FOUND');
  }

  const cred = await createUserWithEmailAndPassword(auth, invitation.email, password);
  const uid = cred.user.uid;

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const userPayload: Record<string, unknown> = {
      uid,
      fullName: invitation.fullName,
      email: invitation.email,
      role: 'staff',
      accountStatus: 'active',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    if (invitation.phoneNumber) userPayload.phoneNumber = invitation.phoneNumber;

    const staffPayload: Record<string, unknown> = {
      uid,
      fullName: invitation.fullName,
      email: invitation.email,
      department: invitation.department,
      permissions: invitation.permissions,
      accountStatus: 'active',
      invitationId: tokenHash,
      createdAt: now,
      updatedAt: now,
    };
    if (invitation.phoneNumber) staffPayload.phoneNumber = invitation.phoneNumber;

    batch.set(doc(db, 'users', uid), userPayload);
    batch.set(doc(db, 'staff_profiles', uid), staffPayload);
    batch.update(doc(db, 'staff_invitations', tokenHash), {
      status: 'accepted',
      usedBy: uid,
      usedAt: now,
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_invitation_accepted',
      actorUid: uid,
      targetUid: uid,
      details: `Staff invitation accepted for department ${invitation.department}.`,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_profiles/${uid}`);
  }

  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Staff member can resend verification on /verify-email
  }

  return cred.user;
}

export async function acceptStaffActivationToken(
  rawToken: string,
  password: string,
  isExistingAccount = false
): Promise<User> {
  const tokenHash = await sha256Hex(rawToken.trim());
  const snap = await getDoc(doc(db, 'staff_activation_tokens', tokenHash));
  if (!snap.exists()) throw new Error('INVITE_NOT_FOUND');

  const activation = snap.data() as {
    applicationId: string;
    applicationRef: string;
    email: string;
    fullName: string;
    phoneNumber?: string;
    department: string;
    jobTitle?: string;
    permissions: StaffPermission[];
    replacesStaffUid?: string;
    status: 'pending' | 'used' | 'revoked';
    expiresAt?: Timestamp | null;
  };

  if (activation.status === 'revoked') throw new Error('INVITE_REVOKED');
  if (activation.status === 'used') throw new Error('INVITE_USED');
  if (!activation.expiresAt || activation.expiresAt.toMillis() <= Date.now()) {
    throw new Error('INVITE_EXPIRED');
  }

  const cred = isExistingAccount
    ? await signInWithEmailAndPassword(auth, activation.email, password)
    : await createUserWithEmailAndPassword(auth, activation.email, password);
  const uid = cred.user.uid;

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) {
      const userPayload: Record<string, unknown> = {
        uid,
        fullName: activation.fullName,
        email: activation.email,
        role: 'staff',
        accountStatus: 'active',
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      };
      if (activation.phoneNumber) userPayload.phoneNumber = activation.phoneNumber;
      batch.set(doc(db, 'users', uid), userPayload);
    }

    const staffPayload: Record<string, unknown> = {
      uid,
      fullName: activation.fullName,
      email: activation.email,
      department: activation.department,
      permissions: activation.permissions,
      accountStatus: 'active',
      activationTokenHash: tokenHash,
      applicationId: activation.applicationId,
      createdAt: now,
      updatedAt: now,
    };
    if (activation.phoneNumber) staffPayload.phoneNumber = activation.phoneNumber;
    if (activation.jobTitle) staffPayload.jobTitle = activation.jobTitle;
    if (activation.replacesStaffUid) staffPayload.replacesStaffUid = activation.replacesStaffUid;

    batch.set(doc(db, 'staff_profiles', uid), staffPayload);
    batch.update(doc(db, 'staff_activation_tokens', tokenHash), {
      status: 'used',
      usedBy: uid,
      usedAt: now,
    });
    batch.update(doc(db, 'staff_applications', activation.applicationId), {
      status: 'activated',
      activatedUid: uid,
      activatedAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_account_activated',
      actorUid: uid,
      targetUid: uid,
      details: `Activated approved staff account (${activation.applicationRef}) for department ${activation.department}.`.slice(0, 500),
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_profiles/${uid}`);
  }

  try {
    if (!cred.user.emailVerified) {
      await sendEmailVerification(cred.user);
    }
  } catch {
    // Staff member can resend verification on /verify-email
  }

  return cred.user;
}
