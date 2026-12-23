import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { logAccountAuditEvent, type ResolvedAccount } from '../../lib/authService';
import { ROYAL_THREADS_PASSWORD_RESET_HTML } from '../../lib/passwordResetTemplate';
import type { AccountAuditLog } from '../../types/store';

const ADMIN_SECURITY_ACTIONS = new Set([
  'admin_login',
  'admin_logout',
  'admin_account_activated',
  'admin_password_reset_requested',
  'admin_access_denied',
]);

export function AdminSecurityPanel({
  account,
  auditLogs,
  onRefreshLogs,
  showNotice,
}: {
  account: ResolvedAccount;
  auditLogs: AccountAuditLog[];
  onRefreshLogs: () => Promise<void>;
  showNotice: (msg: string) => void;
}) {
  const [verifyState, setVerifyState] = useState<'loading' | 'verified' | 'denied' | 'error'>(
    'loading'
  );
  const [verifyMeta, setVerifyMeta] = useState<{
    email?: string;
    uid?: string;
    validSince?: string | null;
    error?: string;
  }>({});

  const [sendingReset, setSendingReset] = useState(false);
  const [resetResult, setResetResult] = useState<{
    status: string;
    message: string;
  } | null>(null);

  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [showTemplateSource, setShowTemplateSource] = useState(false);
  const [logFilter, setLogFilter] = useState<'all' | 'admin_security'>('admin_security');

  const runServerVerify = useCallback(async () => {
    setVerifyState('loading');
    try {
      const user = auth.currentUser;
      if (!user) {
        setVerifyState('denied');
        setVerifyMeta({ error: 'No active Firebase session.' });
        return;
      }
      const idToken = await user.getIdToken(true);
      const res = await fetch('/api/admin/verify', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        authorized?: boolean;
        uid?: string;
        email?: string;
        validSince?: string | null;
        error?: string;
      };
      if (res.ok && json.authorized) {
        setVerifyState('verified');
        setVerifyMeta({
          uid: json.uid,
          email: json.email,
          validSince: json.validSince,
        });
      } else {
        setVerifyState('denied');
        setVerifyMeta({ error: json.error || 'Server denied administrator verification.' });
      }
    } catch (err) {
      setVerifyState('error');
      setVerifyMeta({
        error:
          err instanceof Error ? err.message : 'Unable to reach verification endpoint.',
      });
    }
  }, []);

  useEffect(() => {
    void runServerVerify();
  }, [runServerVerify]);

  const handleSendSetupEmail = async () => {
    setSendingReset(true);
    setResetResult(null);
    try {
      const user = auth.currentUser;
      if (!user) {
        setResetResult({ status: 'error', message: 'Please sign in again before sending.' });
        return;
      }
      const idToken = await user.getIdToken(true);
      const res = await fetch('/api/admin/send-setup-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ email: account.email }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        email?: string;
        error?: string;
      };

      if (res.ok && json.status === 'sent') {
        await logAccountAuditEvent(
          account.uid,
          'admin_password_reset_requested',
          `Real Firebase Auth password setup/reset email dispatched to ${json.email || account.email}.`,
          account.uid
        );
        await onRefreshLogs();
        setResetResult({
          status: 'sent',
          message: `Firebase Authentication dispatched a real password setup/reset link to ${json.email || account.email}. Check inbox and spam folder.`,
        });
        showNotice('Administrator password reset email sent via Firebase Auth.');
      } else {
        setResetResult({
          status: json.status || 'failed',
          message: json.error || 'Firebase Authentication could not dispatch the email.',
        });
      }
    } catch (err) {
      setResetResult({
        status: 'failed',
        message: err instanceof Error ? err.message : 'Network error calling server endpoint.',
      });
    } finally {
      setSendingReset(false);
    }
  };

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(ROYAL_THREADS_PASSWORD_RESET_HTML);
      setCopiedTemplate(true);
      showNotice('HTML password-reset template copied to clipboard.');
      window.setTimeout(() => setCopiedTemplate(false), 3000);
    } catch {
      setShowTemplateSource(true);
    }
  };

  const filteredLogs =
    logFilter === 'admin_security'
      ? auditLogs.filter((l) => ADMIN_SECURITY_ACTIONS.has(l.action))
      : auditLogs;

  return (
    <div className="space-y-6">
      {/* Server-Verified Super Admin Status */}
      <div className="rounded-[24px] bg-[#0D0D0D] text-white border border-[#D8B66D]/30 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#D8B66D]/40 bg-[#080808] text-[#D8B66D]">
              {verifyState === 'verified' ? (
                <ShieldCheck className="h-6 w-6" />
              ) : verifyState === 'loading' ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ShieldAlert className="h-6 w-6 text-amber-400" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D8B66D]">
                Exclusive Super Administrator Control
              </p>
              <h2 className="mt-1 font-editorial text-2xl sm:text-3xl">
                {verifyState === 'verified'
                  ? 'Server-Verified Administrator Session'
                  : verifyState === 'loading'
                    ? 'Verifying Administrator Identity...'
                    : 'Verification Attention Required'}
              </h2>
              <p className="mt-2 text-xs text-white/70 max-w-2xl leading-relaxed">
                Administrator Workplace access is locked exclusively to the verified Super
                Administrator email inside both Firestore security rules and the backend
                verification endpoint (<code className="text-[#D8B66D]">/api/admin/verify</code>).
                No public registration or role selection exists.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void runServerVerify()}
            disabled={verifyState === 'loading'}
            className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs uppercase tracking-[0.12em] hover:border-[#D8B66D] hover:text-[#D8B66D] disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${verifyState === 'loading' ? 'animate-spin' : ''}`} />
            Re-Verify Token
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="rounded-[15px] border border-white/10 bg-[#080808] p-4">
            <p className="uppercase tracking-[0.14em] text-white/50">Authorised Account</p>
            <p className="mt-1.5 font-medium text-white break-all">
              {verifyMeta.email || account.email}
            </p>
          </div>
          <div className="rounded-[15px] border border-white/10 bg-[#080808] p-4">
            <p className="uppercase tracking-[0.14em] text-white/50">Backend Status</p>
            <p className="mt-1.5 font-medium flex items-center gap-1.5">
              {verifyState === 'verified' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300">Active &amp; Verified</span>
                </>
              ) : verifyState === 'loading' ? (
                <span className="text-white/70">Checking Firebase ID Token...</span>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span className="text-amber-300">{verifyMeta.error || 'Denied'}</span>
                </>
              )}
            </p>
          </div>
          <div className="rounded-[15px] border border-white/10 bg-[#080808] p-4">
            <p className="uppercase tracking-[0.14em] text-white/50">Protected Routes</p>
            <p className="mt-1.5 font-medium text-[#D8B66D]">
              /admin · /admin/dashboard · /control-centre
            </p>
          </div>
        </div>
      </div>

      {/* Password Setup / Recovery Email Dispatch & Template */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 space-y-4 shadow-sm">
          <div className="flex items-center gap-2 text-[#9A7A35]">
            <Mail className="w-4 h-4" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em]">
              Firebase Password Recovery
            </p>
          </div>
          <h3 className="font-editorial text-2xl">Send Setup / Reset Email</h3>
          <p className="text-xs text-[#555555] leading-relaxed">
            Dispatches a real, single-use Firebase Authentication password reset link
            exclusively to <strong>{account.email}</strong>. No plaintext passwords are
            ever generated, stored, or emailed by this system.
          </p>

          <button
            type="button"
            disabled={sendingReset || verifyState !== 'verified'}
            onClick={() => void handleSendSetupEmail()}
            className="inline-flex items-center gap-2 rounded-full bg-[#D8B66D] text-[#080808] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] disabled:opacity-50 transition-colors"
          >
            {sendingReset ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mail className="w-4 h-4" />
            )}
            {sendingReset ? 'Sending via Firebase...' : 'Send Password Setup / Reset Email'}
          </button>

          {resetResult && (
            <div
              className={`rounded-[18px] border p-3.5 text-xs leading-relaxed ${
                resetResult.status === 'sent'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <strong className="uppercase tracking-[0.1em] mr-1.5">
                {resetResult.status === 'sent' ? 'Sent:' : `${resetResult.status}:`}
              </strong>
              {resetResult.message}
            </div>
          )}
        </div>

        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 space-y-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9A7A35]">
            Firebase Email Branding
          </p>
          <h3 className="font-editorial text-2xl">
            Luxury HTML Password-Reset Template
          </h3>
          <p className="text-xs text-[#555555] leading-relaxed">
            Paste this black-and-gold HTML template into{' '}
            <strong>Firebase Console → Authentication → Templates → Password reset</strong>.
            It preserves Firebase&apos;s required <code>%LINK%</code> and{' '}
            <code>%EMAIL%</code> placeholders. Also saved in{' '}
            <code>/firebase-email-templates/password-reset.html</code>.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyTemplate()}
              className="inline-flex items-center gap-2 rounded-full bg-[#080808] text-[#D8B66D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#191919] transition-colors"
            >
              {copiedTemplate ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedTemplate ? 'Copied HTML' : 'Copy HTML Template'}
            </button>
            <button
              type="button"
              onClick={() => setShowTemplateSource((v) => !v)}
              className="rounded-full border border-[#101010]/20 px-4 py-2.5 text-xs uppercase tracking-[0.12em] hover:border-[#D8B66D] transition-colors"
            >
              {showTemplateSource ? 'Hide HTML' : 'View HTML'}
            </button>
          </div>

          {showTemplateSource && (
            <textarea
              readOnly
              rows={8}
              value={ROYAL_THREADS_PASSWORD_RESET_HTML}
              className="w-full rounded-[15px] border border-[#D4D0C7] bg-[#080808] text-[#D8B66D] p-3 text-[11px] font-mono"
            />
          )}
        </div>
      </div>

      {/* Immutable Audit Log Viewer */}
      <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <h2 className="font-editorial text-2xl">
            Account &amp; Security Audit Logs ({filteredLogs.length})
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLogFilter('admin_security')}
              className={`rounded-full px-4 py-1.5 text-xs uppercase tracking-[0.1em] border transition-colors ${
                logFilter === 'admin_security'
                  ? 'bg-[#080808] text-[#D8B66D] border-[#080808]'
                  : 'border-[#101010]/20 text-[#555555] hover:border-[#D8B66D]'
              }`}
            >
              Admin Security
            </button>
            <button
              type="button"
              onClick={() => setLogFilter('all')}
              className={`rounded-full px-4 py-1.5 text-xs uppercase tracking-[0.1em] border transition-colors ${
                logFilter === 'all'
                  ? 'bg-[#080808] text-[#D8B66D] border-[#080808]'
                  : 'border-[#101010]/20 text-[#555555] hover:border-[#D8B66D]'
              }`}
            >
              All Events ({auditLogs.length})
            </button>
            <button
              type="button"
              onClick={() => void onRefreshLogs()}
              className="inline-flex items-center gap-1 rounded-full border border-[#101010]/20 px-3 py-1.5 text-xs hover:border-[#D8B66D] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-sm text-[#666666] py-6 text-center">
            {logFilter === 'admin_security'
              ? 'No administrator security events recorded yet.'
              : 'No audit events recorded yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-[#101010]/10 text-sm">
            {filteredLogs.map((log) => (
              <li key={log.id} className="py-3 flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-medium flex items-center gap-2">
                    <span>{log.action}</span>
                    {ADMIN_SECURITY_ACTIONS.has(log.action) && (
                      <span className="rounded-full border border-[#D8B66D] bg-[#FBF9F4] px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-[#7A6125]">
                        Security
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#666666] mt-0.5">{log.details}</p>
                </div>
                <p className="text-xs text-[#888888] tabular-nums">
                  {log.createdAt ? log.createdAt.toDate().toLocaleString() : '—'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
