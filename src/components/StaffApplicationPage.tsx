import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { lookupStaffInvitation } from '../lib/authService';
import {
  isInvitationExpired,
  submitStaffApplication,
} from '../lib/recruitmentService';
import { isValidEmailFormat } from '../lib/validation';
import { RoyalThreadsLogo } from './RoyalThreadsLogo';
import type { PageRoute, StaffInvitation } from '../types/store';

interface StaffApplicationPageProps {
  token?: string;
  onNavigate: (route: PageRoute) => void;
}

type InviteCheckState =
  | 'loading'
  | 'ready'
  | 'invalid'
  | 'expired'
  | 'revoked'
  | 'rejected'
  | 'limit_reached'
  | 'submitted';

export function StaffApplicationPage({
  token,
  onNavigate,
}: StaffApplicationPageProps) {
  const [state, setState] = useState<InviteCheckState>('loading');
  const [invitation, setInvitation] = useState<StaffInvitation | null>(null);
  const [referenceCode, setReferenceCode] = useState('');

  // Form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [residentialLocation, setResidentialLocation] = useState('');
  const [nationalIdRef, setNationalIdRef] = useState('');
  const [employmentHistory, setEmploymentHistory] = useState('');
  const [availability, setAvailability] = useState('Immediate');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [additionalDetails, setAdditionalDetails] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token || token.trim().length < 16) {
      setState('invalid');
      return;
    }
    let active = true;
    lookupStaffInvitation(token)
      .then((res) => {
        if (!active) return;
        if (!res) {
          setState('invalid');
          return;
        }
        const inv = res.invitation;
        if (inv.status === 'revoked') {
          setState('revoked');
          return;
        }
        if (inv.status === 'rejected') {
          setState('rejected');
          return;
        }
        if (inv.status === 'accepted') {
          setState('limit_reached');
          return;
        }
        if (isInvitationExpired(inv)) {
          setState('expired');
          return;
        }
        const maxUses = inv.maxUses ?? 1;
        const usesCount = inv.usesCount ?? 0;
        if (usesCount >= maxUses) {
          setState('limit_reached');
          return;
        }

        setInvitation(inv);
        if (inv.intendedName || inv.fullName) {
          setFullName(inv.intendedName || inv.fullName || '');
        }
        if (inv.targetEmail || inv.email) {
          setEmail(inv.targetEmail || inv.email || '');
        }
        if (inv.intendedPhone || inv.phoneNumber) {
          setPhoneNumber(inv.intendedPhone || inv.phoneNumber || '');
        }
        setState('ready');
      })
      .catch(() => {
        if (active) setState('invalid');
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !invitation) return;
    setErrorMsg(null);

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full legal name.');
      return;
    }
    if (!isValidEmailFormat(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (phoneNumber.trim().length < 7) {
      setErrorMsg('Please enter a valid phone number.');
      return;
    }
    if (residentialLocation.trim().length < 2) {
      setErrorMsg('Please enter your residential location.');
      return;
    }
    if (employmentHistory.trim().length < 5) {
      setErrorMsg('Please provide brief details about your relevant work experience.');
      return;
    }

    setBusy(true);
    try {
      const result = await submitStaffApplication({
        rawToken: token,
        fullName,
        email,
        phoneNumber,
        residentialLocation,
        nationalIdRef,
        employmentHistory,
        availability,
        emergencyContact,
        additionalDetails,
      });
      setReferenceCode(result.referenceCode);
      setState('submitted');
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'INVITE_EXPIRED') {
        setState('expired');
      } else if (code === 'INVITE_REVOKED') {
        setState('revoked');
      } else if (code === 'INVITE_LIMIT_REACHED') {
        setState('limit_reached');
      } else if (code === 'EMAIL_MISMATCH') {
        setErrorMsg('Please apply using the exact email address specified on your invitation.');
      } else if (code === 'INVALID_EMAIL') {
        setErrorMsg('Please enter a valid email address.');
      } else {
        setErrorMsg('Unable to submit your application right now. Please check your details and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const lockedEmail = Boolean(invitation?.targetEmail);

  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col">
      <header className="border-b border-white/10 px-6 lg:px-12 py-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="text-left focus-visible:outline-none"
        >
          <RoyalThreadsLogo compact />
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'login' })}
          className="text-xs uppercase tracking-[0.16em] text-[#D8B66D] hover:text-[#E8D39C] transition-colors"
        >
          Sign In
        </button>
      </header>

      <main className="flex-1 px-6 py-12 lg:py-16 flex items-start justify-center">
        <div className="w-full max-w-2xl rounded-[28px] bg-[#141414] border border-white/10 p-6 sm:p-10 shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
          <p className="text-[11px] font-semibold tracking-[0.24em] uppercase text-[#D8B66D] mb-2">
            Invitation-Only Recruitment
          </p>
          <h1 className="font-editorial text-[34px] sm:text-[42px] font-medium leading-tight">
            Staff Employment Application
          </h1>

          {state === 'loading' && (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-white/60">
              <Loader2 className="w-6 h-6 animate-spin text-[#D8B66D]" />
              <p className="text-xs uppercase tracking-[0.16em]">
                Validating invitation link...
              </p>
            </div>
          )}

          {(state === 'invalid' ||
            state === 'expired' ||
            state === 'revoked' ||
            state === 'rejected' ||
            state === 'limit_reached') && (
            <div className="mt-6 space-y-6">
              <div className="rounded-[18px] border border-[#C97878]/35 bg-[#2A1414] p-5 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-[#E8A0A0] shrink-0 mt-0.5" />
                <div className="text-sm text-[#F0D2D2] leading-relaxed">
                  {state === 'expired'
                    ? 'This staff invitation link has expired. Please contact the PREMIER COLLECTION administrator for a fresh invitation.'
                    : state === 'revoked'
                      ? 'This staff invitation link has been revoked by the administrator and can no longer accept applications.'
                      : state === 'rejected'
                        ? 'This recruitment invitation is no longer active.'
                        : state === 'limit_reached'
                          ? 'This invitation link has already reached its submission limit. If you already applied, your application is awaiting administrator review.'
                          : 'This invitation link is invalid or incomplete. Public staff registration is not permitted — please request an official invitation link from the PREMIER COLLECTION administrator.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'home' })}
                className="px-7 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#E8D39C] transition-colors"
              >
                Return to Storefront
              </button>
            </div>
          )}

          {state === 'submitted' && (
            <div className="mt-6 space-y-6">
              <div className="rounded-[20px] border border-[#D8B66D]/35 bg-[#1B1811] p-6 space-y-3">
                <div className="flex items-center gap-2.5 text-[#D8B66D]">
                  <CheckCircle2 className="w-6 h-6" />
                  <h2 className="font-editorial text-2xl text-white">
                    Application Submitted Successfully
                  </h2>
                </div>
                <p className="text-sm text-white/80 leading-relaxed">
                  Thank you for submitting your employment details to PREMIER COLLECTION.
                  Your application is now in the administrator&apos;s{' '}
                  <strong className="text-white">Pending Staff Applications</strong> queue
                  for review.
                </p>
                <div className="pt-2 border-t border-white/10 text-xs text-white/70 space-y-1">
                  <p>
                    Application Reference:{' '}
                    <span className="text-[#D8B66D] font-semibold tracking-wider">
                      {referenceCode}
                    </span>
                  </p>
                  <p>
                    Staff workspace access is granted only after administrator approval.
                    Once approved, you will receive a one-time activation link to set up
                    your account.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'home' })}
                className="px-7 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#E8D39C] transition-colors"
              >
                Return to Premier Collection
              </button>
            </div>
          )}

          {state === 'ready' && invitation && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div className="rounded-[18px] border border-[#D8B66D]/30 bg-[#18150F] p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#D8B66D] shrink-0 mt-0.5" />
                <div className="text-xs text-white/80 space-y-1">
                  <p className="text-white font-semibold uppercase tracking-[0.12em]">
                    Verified Invitation {invitation.referenceCode ? `· ${invitation.referenceCode}` : ''}
                  </p>
                  <p>
                    Department: <span className="text-[#D8B66D]">{invitation.department}</span>
                    {invitation.jobTitle ? ` · Role: ${invitation.jobTitle}` : ''}
                  </p>
                  <p className="text-white/60">
                    Roles and system permissions are assigned solely by the administrator upon approval.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-[18px] border border-[#C97878]/40 bg-[#2A1414] px-4 py-3 text-xs text-[#F0D2D2]">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. David Mwangi"
                    className="w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#D8B66D]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                    Email Address * {lockedEmail && <Lock className="w-3 h-3 inline ml-1 text-[#D8B66D]" />}
                  </label>
                  <input
                    type="email"
                    required
                    readOnly={lockedEmail}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={`w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#D8B66D] ${
                      lockedEmail ? 'opacity-70 cursor-not-allowed' : ''
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                    Phone Number (WhatsApp preferred) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+254 7XX XXX XXX"
                    className="w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#D8B66D]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                    Residential Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={residentialLocation}
                    onChange={(e) => setResidentialLocation(e.target.value)}
                    placeholder="Estate / Town / City"
                    className="w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#D8B66D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                    Availability *
                  </label>
                  <select
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    className="w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#D8B66D]"
                  >
                    <option value="Immediate">Immediate</option>
                    <option value="Within 1 Week">Within 1 Week</option>
                    <option value="Within 2 Weeks">Within 2 Weeks</option>
                    <option value="1 Month Notice">1 Month Notice</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                    ID / Reference Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={nationalIdRef}
                    onChange={(e) => setNationalIdRef(e.target.value)}
                    placeholder="Last 4 digits or reference"
                    className="w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#D8B66D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                  Relevant Employment Experience &amp; Skills *
                </label>
                <textarea
                  required
                  rows={4}
                  value={employmentHistory}
                  onChange={(e) => setEmploymentHistory(e.target.value)}
                  placeholder="Share previous retail, fashion boutique, customer service, or sales experience..."
                  className="w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#D8B66D]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                  Emergency Contact (Optional)
                </label>
                <input
                  type="text"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="Name & phone number"
                  className="w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#D8B66D]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
                  {invitation.requiredNotes
                    ? `Administrator Requested Details: ${invitation.requiredNotes}`
                    : 'Additional Notes (Optional)'}
                </label>
                <textarea
                  rows={3}
                  value={additionalDetails}
                  onChange={(e) => setAdditionalDetails(e.target.value)}
                  placeholder="Any additional information relevant to your application..."
                  className="w-full rounded-[15px] bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#D8B66D]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:opacity-60 transition-colors"
              >
                {busy ? 'Submitting Application...' : 'Submit Staff Application'}
              </button>

              <p className="text-[11px] text-white/50 text-center">
                Submitting this form does not create a staff account. All applications
                require formal approval from the PREMIER COLLECTION administrator.
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
