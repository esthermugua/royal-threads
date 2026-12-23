import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { CAMPAIGN_IMAGES } from '../lib/assets';
import {
  acceptStaffActivationToken,
  acceptStaffInvitation,
  completePasswordReset,
  evaluatePasswordStrength,
  lookupStaffInvitation,
  mapAuthError,
  refreshVerificationStatus,
  registerCustomerAccount,
  requestPasswordReset,
  resendVerificationEmail,
  signInAccount,
  verifyResetCode,
  type ResolvedAccount,
} from '../lib/authService';
import { lookupActivationToken } from '../lib/recruitmentService';
import { isValidEmailFormat } from '../lib/validation';
import { RoyalThreadsLogo } from './RoyalThreadsLogo';
import {
  STAFF_PERMISSION_LABELS,
  type PageRoute,
  type StaffActivationTokenRecord,
  type StaffInvitation,
} from '../types/store';

function AuthSplitShell({
  children,
  onNavigate,
}: {
  children: ReactNode;
  onNavigate: (route: PageRoute) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#080808] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Luxury Editorial Panel */}
      <div className="relative lg:col-span-5 xl:col-span-6 bg-[#080808] overflow-hidden flex flex-col justify-between p-6 sm:p-10 lg:p-12 min-h-[240px] lg:min-h-screen">
        {!imgFailed ? (
          <img
            src={CAMPAIGN_IMAGES.hero}
            alt="Premier Collection men's tailoring campaign"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-[74%_20%] opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#080808] via-[#171410] to-[#080808]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#080808]/65 to-[#080808]/75"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <RoyalThreadsLogo onClick={() => onNavigate({ page: 'home' })} />
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="inline-flex items-center gap-1.5 text-xs tracking-[0.12em] uppercase text-white/80 hover:text-[#D8B66D] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Storefront</span>
          </button>
        </div>

        <div className="relative z-10 hidden lg:block max-w-md py-12">
          <p className="text-[11px] font-medium tracking-[0.26em] uppercase text-[#D8B66D] mb-4">
            Men&apos;s Fashion Store
          </p>
          <h2 className="font-editorial text-[52px] font-medium leading-[1.06] text-white">
            Own Your Style.
          </h2>
          <p className="mt-5 text-sm text-[#D4D4D4] leading-relaxed">
            Tailored shirts, trousers, suits, outerwear, and leather footwear
            designed for confident everyday and formal presence.
          </p>
          <p className="mt-8 pt-6 border-t border-white/15 font-editorial italic text-xl text-[#D8B66D]">
            Style. Quality. Confidence.
          </p>
        </div>

        <div className="relative z-10 lg:hidden pt-10">
          <p className="font-editorial text-3xl text-white">Own Your Style.</p>
          <p className="mt-1 font-editorial italic text-base text-[#D8B66D]">
            Style. Quality. Confidence.
          </p>
        </div>
      </div>

      {/* Right Clean White Auth Panel */}
      <div className="lg:col-span-7 xl:col-span-6 bg-[#F6F5F2] text-[#101010] flex items-center justify-center px-6 py-12 sm:px-10 lg:px-16">
        <div className="w-full max-w-[460px] rounded-[28px] bg-white border border-[#101010]/8 p-8 sm:p-10 shadow-[0_18px_48px_rgba(0,0,0,0.06)]">
          {children}
        </div>
      </div>
    </div>
  );
}

function PasswordStrengthMeter({ password }: { password: string }) {
  const s = evaluatePasswordStrength(password);
  const barColors = [
    'bg-[#E5E2DC]',
    'bg-[#B85454]',
    'bg-[#C4963D]',
    'bg-[#6D8B5E]',
    'bg-[#2E6B47]',
  ];
  return (
    <div className="mt-2">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors ${
              s.score >= idx ? barColors[s.score] : 'bg-[#E5E2DC]'
            }`}
          />
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-[#666666]">
        Password strength: <span className="font-medium text-[#101010]">{s.label}</span>
        {password && !s.valid ? ' (Use 8+ characters with mixed case, number, or symbol)' : ''}
      </p>
    </div>
  );
}

// ------------------------------------------------------------
// UNIFIED SIGN-IN PORTAL (/login) — NO ROLE SELECTION EVER
// ------------------------------------------------------------
export function LoginPage({
  onNavigate,
  onSignedIn,
}: {
  onNavigate: (route: PageRoute) => void;
  onSignedIn: (account: ResolvedAccount) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showInitialSetup, setShowInitialSetup] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupFeedback, setSetupFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const checkInitialActivation = async (candidateEmail: string) => {
    if (!isValidEmailFormat(candidateEmail)) {
      setShowInitialSetup(false);
      return;
    }
    try {
      const res = await fetch('/api/admin/activation-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: candidateEmail.trim() }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { isInitialSetup?: boolean };
      setShowInitialSetup(Boolean(data.isInitialSetup));
    } catch {
      setShowInitialSetup(false);
    }
  };

  const handleRequestInitialActivation = async () => {
    if (!isValidEmailFormat(email)) return;
    setSetupBusy(true);
    setSetupFeedback(null);
    try {
      const res = await fetch('/api/admin/request-initial-activation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as {
        status?: string;
        message?: string;
        error?: string;
      };
      if (data.status === 'sent') {
        setSetupFeedback({
          type: 'ok',
          text:
            data.message ||
            'A secure password creation link has been sent. Please check your inbox and spam folder.',
        });
      } else {
        setSetupFeedback({
          type: 'err',
          text: data.error || 'Unable to send the setup link right now.',
        });
      }
      if (data.status === 'already_activated') {
        setShowInitialSetup(false);
      }
    } catch {
      setSetupFeedback({
        type: 'err',
        text: 'Unable to reach the activation service right now.',
      });
    } finally {
      setSetupBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!isValidEmailFormat(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const resolved = await signInAccount(email, password, rememberMe);
      if (!resolved.emailVerified) {
        onSignedIn(resolved);
        onNavigate({ page: 'verify-email' });
        return;
      }
      onSignedIn(resolved);
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_SUSPENDED') {
        setErrorMsg(
          'Your account is currently suspended. Please contact Premier Collection support.'
        );
      } else if (err instanceof Error && err.message === 'ACCOUNT_DISABLED') {
        setErrorMsg(
          'Your account has been disabled. Please contact Premier Collection support.'
        );
      } else if (err instanceof Error && err.message === 'NO_ROLE_ASSIGNED') {
        setErrorMsg(
          'Your sign-in succeeded, but no active Premier Collection account profile was found. Please register or contact support.'
        );
      } else {
        setErrorMsg(mapAuthError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell onNavigate={onNavigate}>
      <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#9A7A35] mb-2">
        Premier Collection
      </p>
      <h1 className="font-editorial text-[36px] font-medium text-[#101010] leading-tight">
        Welcome Back
      </h1>
      <p className="mt-2 text-sm text-[#666666]">
        Sign in to continue to your Premier Collection account.
      </p>

      {errorMsg && (
        <div
          role="alert"
          className="mt-6 rounded-[18px] border border-[#A84444]/30 bg-[#FBF4F4] px-4 py-3 text-xs text-[#7F2C2C] leading-relaxed"
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-semibold tracking-[0.08em] uppercase text-[#333333] mb-2"
          >
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (showInitialSetup) setShowInitialSetup(false);
              if (setupFeedback) setSetupFeedback(null);
            }}
            onBlur={() => void checkInitialActivation(email)}
            placeholder="Enter email address"
            className="w-full rounded-[15px] border border-[#D4D0C7] bg-white px-4 py-3 text-sm text-[#101010] placeholder:text-[#999999] focus:outline-none focus:border-[#D8B66D] transition-colors"
          />
        </div>

        {showInitialSetup && (
          <div className="rounded-[18px] border border-[#D8B66D]/50 bg-[#FBF9F4] p-4 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9A7A35]">
              First-Time Administrator Activation
            </p>
            <p className="text-xs text-[#4A412A] leading-relaxed">
              This account has not completed initial setup yet. Request a secure
              verification link to create your password before signing in.
            </p>
            {setupFeedback && (
              <p
                className={`text-xs rounded-[12px] px-3 py-2 border ${
                  setupFeedback.type === 'ok'
                    ? 'border-[#6D8B5E]/35 bg-[#F4F8F2] text-[#2F5327]'
                    : 'border-[#A84444]/30 bg-[#FBF4F4] text-[#7F2C2C]'
                }`}
              >
                {setupFeedback.text}
              </p>
            )}
            <button
              type="button"
              disabled={setupBusy}
              onClick={() => void handleRequestInitialActivation()}
              className="w-full rounded-full bg-[#101010] py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D8B66D] hover:bg-[#1E1E1E] disabled:opacity-60 transition-colors"
            >
              {setupBusy ? 'Sending Setup Link...' : 'Send Password Setup Link'}
            </button>
          </div>
        )}

        <div>
          <label
            htmlFor="login-password"
            className="block text-xs font-semibold tracking-[0.08em] uppercase text-[#333333] mb-2"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-[15px] border border-[#D4D0C7] bg-white px-4 py-3 pr-11 text-sm text-[#101010] placeholder:text-[#999999] focus:outline-none focus:border-[#D8B66D] transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#777777] hover:text-[#101010]"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 text-xs">
          <label className="inline-flex items-center gap-2 text-[#555555] cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="accent-[#101010] w-3.5 h-3.5"
            />
            <span>Remember me</span>
          </label>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'forgot-password' })}
            className="font-medium text-[#9A7A35] hover:text-[#101010] transition-colors"
          >
            Forgot password?
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{loading ? 'Signing In...' : 'Sign In'}</span>
        </button>
      </form>

      <div className="mt-8 pt-6 border-t border-[#101010]/10 text-center text-sm text-[#666666]">
        New customer?{' '}
        <button
          type="button"
          onClick={() => onNavigate({ page: 'register' })}
          className="font-semibold text-[#101010] hover:text-[#9A7A35] underline underline-offset-4 transition-colors"
        >
          Create Account
        </button>
      </div>
    </AuthSplitShell>
  );
}

// ------------------------------------------------------------
// PUBLIC CUSTOMER REGISTRATION (/register)
// ------------------------------------------------------------
export function RegisterPage({
  onNavigate,
  onRegistered,
}: {
  onNavigate: (route: PageRoute) => void;
  onRegistered: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!isValidEmailFormat(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (phoneNumber.trim().length < 7) {
      setErrorMsg('Please enter a valid phone number.');
      return;
    }
    if (!evaluatePasswordStrength(password).valid) {
      setErrorMsg('Please choose a stronger password (at least 8 characters with mixed characters).');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg('Please accept the Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    setLoading(true);
    try {
      await registerCustomerAccount({
        fullName,
        email,
        phoneNumber,
        password,
        deliveryAddress,
      });
      onRegistered();
      onNavigate({ page: 'verify-email' });
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell onNavigate={onNavigate}>
      <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#9A7A35] mb-2">
        Customer Account
      </p>
      <h1 className="font-editorial text-[34px] font-medium text-[#101010] leading-tight">
        Create Your Premier Collection Account
      </h1>
      <p className="mt-2 text-sm text-[#666666]">
        Join our fashion community and discover your signature style.
      </p>

      {errorMsg && (
        <div
          role="alert"
          className="mt-5 rounded-[18px] border border-[#A84444]/30 bg-[#FBF4F4] px-4 py-3 text-xs text-[#7F2C2C] leading-relaxed"
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label htmlFor="reg-name" className="block text-xs font-semibold tracking-[0.06em] uppercase text-[#333333] mb-1.5">
            Full name
          </label>
          <input
            id="reg-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold tracking-[0.06em] uppercase text-[#333333] mb-1.5">
              Email address
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
            />
          </div>
          <div>
            <label htmlFor="reg-phone" className="block text-xs font-semibold tracking-[0.06em] uppercase text-[#333333] mb-1.5">
              Phone number
            </label>
            <input
              id="reg-phone"
              type="tel"
              required
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+1 555 0100"
              className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-address" className="block text-xs font-semibold tracking-[0.06em] uppercase text-[#333333] mb-1.5">
            Delivery address <span className="font-normal text-[#888888] normal-case">(optional)</span>
          </label>
          <input
            id="reg-address"
            type="text"
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="Street, city, postal code"
            className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
          />
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-xs font-semibold tracking-[0.06em] uppercase text-[#333333] mb-1.5">
            Password
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 pr-11 text-sm focus:outline-none focus:border-[#D8B66D]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#777777] hover:text-[#101010]"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <PasswordStrengthMeter password={password} />
        </div>

        <div>
          <label htmlFor="reg-confirm" className="block text-xs font-semibold tracking-[0.06em] uppercase text-[#333333] mb-1.5">
            Confirm password
          </label>
          <input
            id="reg-confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
          />
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[#555555] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 accent-[#101010]"
          />
          <span>
            I agree to the{' '}
            <button
              type="button"
              onClick={() => onNavigate({ page: 'terms' })}
              className="underline text-[#101010] hover:text-[#9A7A35]"
            >
              Terms &amp; Conditions
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onNavigate({ page: 'privacy' })}
              className="underline text-[#101010] hover:text-[#9A7A35]"
            >
              Privacy Policy
            </button>
            .
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-[#101010]/10 text-center text-sm text-[#666666]">
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => onNavigate({ page: 'login' })}
          className="font-semibold text-[#101010] hover:text-[#9A7A35] underline underline-offset-4"
        >
          Sign In
        </button>
      </div>
    </AuthSplitShell>
  );
}

// ------------------------------------------------------------
// EMAIL VERIFICATION (/verify-email)
// ------------------------------------------------------------
export function VerifyEmailPage({
  email,
  onNavigate,
  onVerified,
}: {
  email?: string;
  onNavigate: (route: PageRoute) => void;
  onVerified: () => Promise<void>;
}) {
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState<'resend' | 'refresh' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const handleResend = async () => {
    if (cooldown > 0) return;
    setBusy('resend');
    setFeedback(null);
    try {
      await resendVerificationEmail();
      setCooldown(60);
      setFeedback({ type: 'ok', text: 'Verification link sent. Please check your inbox and spam folder.' });
    } catch (err) {
      setFeedback({ type: 'err', text: mapAuthError(err) });
    } finally {
      setBusy(null);
    }
  };

  const handleRefresh = async () => {
    setBusy('refresh');
    setFeedback(null);
    try {
      const verified = await refreshVerificationStatus();
      if (verified) {
        setFeedback({ type: 'ok', text: 'Email verified. Opening your workspace...' });
        await onVerified();
      } else {
        setFeedback({
          type: 'err',
          text: 'Your email is not verified yet. Open the link in your inbox and try again.',
        });
      }
    } catch (err) {
      setFeedback({ type: 'err', text: mapAuthError(err) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <AuthSplitShell onNavigate={onNavigate}>
      <div className="w-12 h-12 rounded-full mb-5 border border-[#D8B66D]/60 bg-[#FAF5E9] flex items-center justify-center text-[#9A7A35]">
        <MailCheck className="w-6 h-6" strokeWidth={1.5} />
      </div>
      <h1 className="font-editorial text-[34px] font-medium text-[#101010] leading-tight">
        Verify Your Email Address
      </h1>
      <p className="mt-3 text-sm text-[#666666] leading-relaxed">
        We have sent a verification link to{' '}
        <span className="font-medium text-[#101010]">{email || 'your registered email address'}</span>.
        Please verify your email to activate your Premier Collection account.
      </p>

      {feedback && (
        <div
          className={`mt-5 rounded-[18px] px-4 py-3 text-xs leading-relaxed border ${
            feedback.type === 'ok'
              ? 'border-[#6D8B5E]/35 bg-[#F4F8F2] text-[#2F5327]'
              : 'border-[#A84444]/30 bg-[#FBF4F4] text-[#7F2C2C]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="mt-7 space-y-3">
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleRefresh}
          className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors"
        >
          {busy === 'refresh' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          <span>Refresh Verification Status</span>
        </button>

        <button
          type="button"
          disabled={busy !== null || cooldown > 0}
          onClick={handleResend}
          className="w-full py-3 rounded-full border border-[#101010]/20 text-[#101010] text-xs font-semibold tracking-[0.14em] uppercase hover:border-[#D8B66D] disabled:opacity-50 transition-colors"
        >
          {cooldown > 0
            ? `Resend Available in ${cooldown}s`
            : busy === 'resend'
              ? 'Sending...'
              : 'Resend Verification Email'}
        </button>
      </div>

      <div className="mt-7 pt-5 border-t border-[#101010]/10 text-center">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'login' })}
          className="text-xs font-semibold tracking-[0.1em] uppercase text-[#666666] hover:text-[#101010]"
        >
          Return to Sign In
        </button>
      </div>
    </AuthSplitShell>
  );
}

// ------------------------------------------------------------
// FORGOT PASSWORD (/forgot-password)
// ------------------------------------------------------------
export function ForgotPasswordPage({ onNavigate }: { onNavigate: (route: PageRoute) => void }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!isValidEmailFormat(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await requestPasswordReset(email);
    } catch {
      // Neutral response avoids revealing whether an account exists
    } finally {
      setLoading(false);
      setSubmitted(true);
    }
  };

  return (
    <AuthSplitShell onNavigate={onNavigate}>
      <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#9A7A35] mb-2">
        Account Recovery
      </p>
      <h1 className="font-editorial text-[34px] font-medium text-[#101010] leading-tight">
        Forgot Your Password?
      </h1>
      <p className="mt-2 text-sm text-[#666666] leading-relaxed">
        Enter the email address associated with your account to receive a reset link.
      </p>

      {submitted ? (
        <div className="mt-7 space-y-5">
          <div className="rounded-[18px] border border-[#D8B66D]/50 bg-[#FBF9F4] px-4 py-4 text-sm text-[#4A412A] leading-relaxed">
            If an account exists for that email address, a password reset link has
            been sent. Please check your inbox and spam folder.
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'login' })}
            className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] transition-colors"
          >
            Return to Sign In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
          {errorMsg && (
            <div className="rounded-[18px] border border-[#A84444]/30 bg-[#FBF4F4] px-4 py-3 text-xs text-[#7F2C2C]">
              {errorMsg}
            </div>
          )}
          <div>
            <label htmlFor="fp-email" className="block text-xs font-semibold tracking-[0.08em] uppercase text-[#333333] mb-2">
              Email address
            </label>
            <input
              id="fp-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter email address"
              className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-3 text-sm focus:outline-none focus:border-[#D8B66D]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:opacity-60 transition-colors"
          >
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
          <div className="text-center">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'login' })}
              className="text-xs font-medium text-[#666666] hover:text-[#101010]"
            >
              Return to Sign In
            </button>
          </div>
        </form>
      )}
    </AuthSplitShell>
  );
}

// ------------------------------------------------------------
// RESET PASSWORD (/reset-password?oobCode=...)
// ------------------------------------------------------------
export function ResetPasswordPage({
  oobCode,
  onNavigate,
}: {
  oobCode?: string;
  onNavigate: (route: PageRoute) => void;
}) {
  const [status, setStatus] = useState<'verifying' | 'ready' | 'invalid' | 'done'>('verifying');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!oobCode) {
      setStatus('invalid');
      return;
    }
    let active = true;
    verifyResetCode(oobCode)
      .then(() => {
        if (active) setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('invalid');
      });
    return () => {
      active = false;
    };
  }, [oobCode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!oobCode) return;
    if (!evaluatePasswordStrength(password).valid) {
      setErrorMsg('Please choose a stronger password.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await completePasswordReset(oobCode, password);
      setStatus('done');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthSplitShell onNavigate={onNavigate}>
      <h1 className="font-editorial text-[34px] font-medium text-[#101010] leading-tight">
        Reset Password
      </h1>

      {status === 'verifying' && (
        <p className="mt-4 text-sm text-[#666666] flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Verifying reset link...</span>
        </p>
      )}

      {status === 'invalid' && (
        <div className="mt-5 space-y-5">
          <p className="text-sm text-[#7F2C2C] leading-relaxed">
            This password reset link is invalid or has expired. Please request a new link.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'forgot-password' })}
            className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] transition-colors"
          >
            Request New Link
          </button>
        </div>
      )}

      {status === 'done' && (
        <div className="mt-5 space-y-5">
          <div className="rounded-[18px] border border-[#6D8B5E]/35 bg-[#F4F8F2] px-4 py-4 text-sm text-[#2F5327] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>Your password has been updated securely.</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'login' })}
            className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] transition-colors"
          >
            Sign In Now
          </button>
        </div>
      )}

      {status === 'ready' && (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {errorMsg && (
            <div className="rounded-[18px] border border-[#A84444]/30 bg-[#FBF4F4] px-4 py-3 text-xs text-[#7F2C2C]">
              {errorMsg}
            </div>
          )}
          <div>
            <label htmlFor="rp-new" className="block text-xs font-semibold tracking-[0.08em] uppercase text-[#333333] mb-2">
              New password
            </label>
            <div className="relative">
              <input
                id="rp-new"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-3 pr-11 text-sm focus:outline-none focus:border-[#D8B66D]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#777777] hover:text-[#101010]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <PasswordStrengthMeter password={password} />
          </div>
          <div>
            <label htmlFor="rp-confirm" className="block text-xs font-semibold tracking-[0.08em] uppercase text-[#333333] mb-2">
              Confirm password
            </label>
            <input
              id="rp-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-3 text-sm focus:outline-none focus:border-[#D8B66D]"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:opacity-60 transition-colors"
          >
            {busy ? 'Saving Password...' : 'Save Password & Continue'}
          </button>
        </form>
      )}
    </AuthSplitShell>
  );
}

// ------------------------------------------------------------
// STAFF INVITATION ONBOARDING (/invite?token=...)
// ------------------------------------------------------------
export function StaffInvitePage({
  token,
  onNavigate,
  onAccepted,
}: {
  token?: string;
  onNavigate: (route: PageRoute) => void;
  onAccepted: () => void;
}) {
  const [state, setState] = useState<
    'loading' | 'ready' | 'invalid' | 'revoked' | 'used' | 'expired'
  >('loading');
  const [mode, setMode] = useState<'activation' | 'legacy'>('activation');
  const [activation, setActivation] = useState<StaffActivationTokenRecord | null>(null);
  const [invitation, setInvitation] = useState<StaffInvitation | null>(null);
  const [useExistingAccount, setUseExistingAccount] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setState('invalid');
      return;
    }
    let active = true;

    async function verify() {
      // 1. Check post-approval activation tokens first
      const actRes = await lookupActivationToken(token!);
      if (!active) return;
      if (actRes) {
        const act = actRes.activation;
        setMode('activation');
        if (act.status === 'revoked') {
          setState('revoked');
        } else if (act.status === 'used') {
          setState('used');
        } else if (!act.expiresAt || act.expiresAt.toMillis() <= Date.now()) {
          setState('expired');
        } else {
          setActivation(act);
          setState('ready');
        }
        return;
      }

      // 2. Fallback: legacy invitations or redirect application invite links to /apply
      const invRes = await lookupStaffInvitation(token!).catch(() => null);
      if (!active) return;
      if (!invRes) {
        setState('invalid');
        return;
      }
      const inv = invRes.invitation;
      if (inv.status === 'created' || inv.status === 'sent' || inv.status === 'application_submitted') {
        onNavigate({ page: 'apply', token });
        return;
      }
      setMode('legacy');
      if (inv.status === 'revoked') {
        setState('revoked');
      } else if (inv.status === 'accepted') {
        setState('used');
      } else if (!inv.expiresAt || inv.expiresAt.toMillis() <= Date.now()) {
        setState('expired');
      } else {
        setInvitation(inv);
        setState('ready');
      }
    }

    void verify();
    return () => {
      active = false;
    };
  }, [token, onNavigate]);

  const handleAccept = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setErrorMsg(null);

    if (mode === 'activation') {
      if (!useExistingAccount) {
        if (!evaluatePasswordStrength(password).valid) {
          setErrorMsg('Please choose a strong password.');
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('Passwords do not match.');
          return;
        }
      } else if (!password) {
        setErrorMsg('Please enter your existing account password.');
        return;
      }

      setBusy(true);
      try {
        await acceptStaffActivationToken(token, password, useExistingAccount);
        onAccepted();
        onNavigate({ page: 'verify-email' });
      } catch (err) {
        setErrorMsg(mapAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!invitation) return;
    if (!evaluatePasswordStrength(password).valid) {
      setErrorMsg('Please choose a strong password.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await acceptStaffInvitation(token, password);
      onAccepted();
      onNavigate({ page: 'verify-email' });
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const displayName = mode === 'activation' ? activation?.fullName : invitation?.fullName;
  const displayEmail = mode === 'activation' ? activation?.email : invitation?.email;
  const displayDept = mode === 'activation' ? activation?.department : invitation?.department;
  const displayPerms =
    mode === 'activation' ? activation?.permissions || [] : invitation?.permissions || [];

  return (
    <AuthSplitShell onNavigate={onNavigate}>
      <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#9A7A35] mb-2">
        {mode === 'activation' ? 'Approved Staff Onboarding' : 'Staff Invitation'}
      </p>
      <h1 className="font-editorial text-[34px] font-medium text-[#101010] leading-tight">
        Activate Your Staff Account
      </h1>

      {state === 'loading' && (
        <p className="mt-5 text-sm text-[#666666] flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Verifying activation link...</span>
        </p>
      )}

      {(state === 'invalid' || state === 'revoked' || state === 'used' || state === 'expired') && (
        <div className="mt-5 space-y-5">
          <p className="text-sm text-[#7F2C2C] leading-relaxed">
            {state === 'revoked'
              ? 'This activation link has been revoked by an administrator.'
              : state === 'used'
                ? 'This activation link has already been used. Please sign in to access the Staff Workplace.'
                : state === 'expired'
                  ? 'This activation link has expired. Please contact your administrator to issue a new activation link.'
                  : 'This link is invalid. Only approved staff applicants may activate a staff account.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'login' })}
            className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] transition-colors"
          >
            Go to Sign In
          </button>
        </div>
      )}

      {state === 'ready' && displayEmail && (
        <form onSubmit={handleAccept} className="mt-6 space-y-4">
          <div className="rounded-[18px] border border-[#101010]/10 bg-[#F6F5F2] p-4 text-xs space-y-1.5 text-[#333333]">
            {mode === 'activation' && activation?.applicationRef && (
              <p>
                <span className="font-semibold">Application Ref:</span>{' '}
                {activation.applicationRef}
              </p>
            )}
            <p><span className="font-semibold">Name:</span> {displayName}</p>
            <p><span className="font-semibold">Approved Email:</span> {displayEmail}</p>
            <p><span className="font-semibold">Department:</span> {displayDept}</p>
            <p>
              <span className="font-semibold">Assigned Permissions:</span>{' '}
              {displayPerms.map((p) => STAFF_PERMISSION_LABELS[p]).join(', ') || 'Standard'}
            </p>
          </div>

          {mode === 'activation' && (
            <label className="flex items-center gap-2 text-xs text-[#444444] cursor-pointer">
              <input
                type="checkbox"
                checked={useExistingAccount}
                onChange={(e) => setUseExistingAccount(e.target.checked)}
                className="accent-[#101010]"
              />
              <span>I already have a Premier Collection account with this email</span>
            </label>
          )}

          {errorMsg && (
            <div className="rounded-[18px] border border-[#A84444]/30 bg-[#FBF4F4] px-4 py-3 text-xs text-[#7F2C2C]">
              {errorMsg}
            </div>
          )}

          <div>
            <label htmlFor="inv-pass" className="block text-xs font-semibold tracking-[0.08em] uppercase text-[#333333] mb-1.5">
              {useExistingAccount ? 'Current account password' : 'Create password'}
            </label>
            <input
              id="inv-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
            />
            {!useExistingAccount && <PasswordStrengthMeter password={password} />}
          </div>

          {!useExistingAccount && (
            <div>
              <label htmlFor="inv-confirm" className="block text-xs font-semibold tracking-[0.08em] uppercase text-[#333333] mb-1.5">
                Confirm password
              </label>
              <input
                id="inv-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:opacity-60 transition-colors"
          >
            {busy ? 'Activating...' : 'Activate Staff Account'}
          </button>
        </form>
      )}
    </AuthSplitShell>
  );
}
