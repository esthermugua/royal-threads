import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Mail, RefreshCw, Send, X } from 'lucide-react';
import {
  buildRoyalThreadsEmailHtml,
  clearGmailSession,
  connectGmailAccount,
  fetchRecentGmailMessages,
  getCachedGmailSession,
  sendGmailMessage,
  type GmailSummary,
} from '../lib/gmailService';
import { isValidEmailFormat } from '../lib/validation';

function GoogleSignInButton({
  onClick,
  busy,
}: {
  onClick: () => void;
  busy: boolean;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="inline-flex items-center gap-3 bg-white border border-[#747775] rounded-[4px] px-4 py-2.5 text-[14px] font-medium text-[#1F1F1F] hover:bg-[#F8F9FA] disabled:opacity-60 transition-colors"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 48 48"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
      <span>{busy ? 'Connecting...' : 'Sign in with Google'}</span>
    </button>
  );
}

export function GmailPanel({
  prefillTo = '',
  prefillSubject = '',
  prefillBody = '',
  prefillCtaUrl = '',
}: {
  prefillTo?: string;
  prefillSubject?: string;
  prefillBody?: string;
  prefillCtaUrl?: string;
}) {
  const initial = getCachedGmailSession();
  const [accessToken, setAccessToken] = useState<string | null>(initial.accessToken);
  const [gmailEmail, setGmailEmail] = useState<string>(initial.email || '');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const [messages, setMessages] = useState<GmailSummary[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  const [to, setTo] = useState(prefillTo);
  const [subject, setSubject] = useState(prefillSubject);
  const [heading, setHeading] = useState(prefillSubject || 'Message from Premier Collection');
  const [bodyText, setBodyText] = useState(prefillBody);
  const [ctaUrl, setCtaUrl] = useState(prefillCtaUrl);
  const [ctaLabel, setCtaLabel] = useState(prefillCtaUrl ? 'Accept Invitation' : '');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (prefillTo) setTo(prefillTo);
    if (prefillSubject) {
      setSubject(prefillSubject);
      setHeading(prefillSubject);
    }
    if (prefillBody) setBodyText(prefillBody);
    if (prefillCtaUrl) {
      setCtaUrl(prefillCtaUrl);
      setCtaLabel('Accept Invitation');
    }
  }, [prefillTo, prefillSubject, prefillBody, prefillCtaUrl]);

  const loadInbox = useCallback(async (token: string) => {
    setInboxLoading(true);
    setInboxError(null);
    try {
      const list = await fetchRecentGmailMessages(token, 10);
      setMessages(list);
    } catch (err) {
      if (err instanceof Error && err.message === 'GMAIL_UNAUTHORIZED') {
        setAccessToken(null);
        setGmailEmail('');
        setInboxError('Your Gmail session expired. Please reconnect.');
      } else {
        setInboxError('Unable to load recent Gmail messages right now.');
      }
    } finally {
      setInboxLoading(false);
    }
  }, []);

  useEffect(() => {
    if (accessToken) {
      void loadInbox(accessToken);
    }
  }, [accessToken, loadInbox]);

  const handleConnect = async () => {
    setConnecting(true);
    setConnectError(null);
    try {
      const session = await connectGmailAccount();
      setAccessToken(session.accessToken);
      setGmailEmail(session.email);
    } catch {
      setConnectError('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearGmailSession();
    setAccessToken(null);
    setGmailEmail('');
    setMessages([]);
  };

  const handleRequestSend = (e: FormEvent) => {
    e.preventDefault();
    setSendStatus(null);
    if (!isValidEmailFormat(to)) {
      setSendStatus({ type: 'err', text: 'Please enter a valid recipient email address.' });
      return;
    }
    if (!subject.trim() || !bodyText.trim()) {
      setSendStatus({ type: 'err', text: 'Subject and message body are required.' });
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmedSend = async () => {
    if (!accessToken) return;
    setSending(true);
    setSendStatus(null);
    try {
      const htmlBody = buildRoyalThreadsEmailHtml({
        heading: heading.trim() || subject.trim(),
        bodyText: bodyText.trim(),
        ctaLabel: ctaUrl.trim() ? ctaLabel.trim() || 'Open Premier Collection' : undefined,
        ctaUrl: ctaUrl.trim() || undefined,
      });
      await sendGmailMessage(accessToken, { to, subject, htmlBody });
      setConfirmOpen(false);
      setSendStatus({ type: 'ok', text: `Branded Premier Collection email sent to ${to}.` });
      void loadInbox(accessToken);
    } catch (err) {
      setConfirmOpen(false);
      if (err instanceof Error && err.message === 'GMAIL_UNAUTHORIZED') {
        setAccessToken(null);
        setSendStatus({ type: 'err', text: 'Your Gmail session expired. Please reconnect and try again.' });
      } else {
        setSendStatus({ type: 'err', text: 'Gmail could not send this message. Verify permissions and recipient address.' });
      }
    } finally {
      setSending(false);
    }
  };

  if (!accessToken) {
    return (
      <div className="bg-white border border-[#101010]/10 p-8 sm:p-10 max-w-2xl">
        <div className="w-12 h-12 border border-[#D8B66D] flex items-center justify-center text-[#9A7A35] mb-5">
          <Mail className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <h2 className="font-editorial text-3xl text-[#101010]">
          Connect Gmail for Boutique Email
        </h2>
        <p className="mt-3 text-sm text-[#555555] leading-relaxed">
          Connect your Google Workspace Gmail account to read recent client
          inquiries and send branded Premier Collection emails — including staff
          invitations, account notices, and support replies.
        </p>
        {connectError && (
          <p className="mt-4 text-xs text-[#7F2C2C] border border-[#A84444]/30 bg-[#FBF4F4] px-4 py-3">
            {connectError}
          </p>
        )}
        <div className="mt-6">
          <GoogleSignInButton onClick={() => void handleConnect()} busy={connecting} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="bg-white border border-[#101010]/10 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm">
          <span className="text-[#666666]">Connected Gmail:</span>{' '}
          <span className="font-semibold text-[#101010]">{gmailEmail || 'Authorized Account'}</span>
        </div>
        <button
          type="button"
          onClick={handleDisconnect}
          className="px-4 py-1.5 border border-[#101010]/20 text-xs hover:border-[#A84444] hover:text-[#7F2C2C]"
        >
          Disconnect Gmail
        </button>
      </div>

      {/* Branded Email Composer */}
      <form onSubmit={handleRequestSend} className="bg-white border border-[#101010]/10 p-6 lg:p-8 space-y-4">
        <h2 className="font-editorial text-2xl">Send Branded Premier Collection Email</h2>
        {sendStatus && (
          <div
            className={`px-4 py-3 text-xs border flex items-center gap-2 ${
              sendStatus.type === 'ok'
                ? 'border-[#6D8B5E]/35 bg-[#F4F8F2] text-[#2F5327]'
                : 'border-[#A84444]/30 bg-[#FBF4F4] text-[#7F2C2C]'
            }`}
          >
            {sendStatus.type === 'ok' && <Check className="w-4 h-4 shrink-0" />}
            <span>{sendStatus.text}</span>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input
            type="email"
            required
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="Recipient email address"
            className="border border-[#D4D0C7] px-3 py-2.5 text-sm"
          />
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Email subject"
            className="border border-[#D4D0C7] px-3 py-2.5 text-sm"
          />
          <input
            value={heading}
            onChange={(e) => setHeading(e.target.value)}
            placeholder="Template heading"
            className="border border-[#D4D0C7] px-3 py-2.5 text-sm"
          />
          <input
            value={ctaUrl}
            onChange={(e) => setCtaUrl(e.target.value)}
            placeholder="Optional button URL (https://...)"
            className="border border-[#D4D0C7] px-3 py-2.5 text-sm"
          />
        </div>
        {ctaUrl.trim() && (
          <input
            value={ctaLabel}
            onChange={(e) => setCtaLabel(e.target.value)}
            placeholder="Button label (e.g. Accept Invitation)"
            className="w-full md:w-1/2 border border-[#D4D0C7] px-3 py-2.5 text-sm"
          />
        )}
        <textarea
          rows={5}
          required
          value={bodyText}
          onChange={(e) => setBodyText(e.target.value)}
          placeholder="Write your message. It will be wrapped in the official Premier Collection black-and-gold email template."
          className="w-full border border-[#D4D0C7] px-3 py-2.5 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-7 py-3 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C]"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Review &amp; Send Email</span>
        </button>
      </form>

      {/* Recent Inbox Messages */}
      <div className="bg-white border border-[#101010]/10 p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="font-editorial text-2xl">Recent Gmail Messages</h2>
          <button
            type="button"
            onClick={() => void loadInbox(accessToken)}
            className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.1em] text-[#555555] hover:text-[#101010]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${inboxLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {inboxError && <p className="text-xs text-[#7F2C2C] mb-4">{inboxError}</p>}

        {inboxLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 bg-[#F2EFE9] animate-pulse" />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <p className="text-sm text-[#666666] py-6 text-center">No Gmail messages found.</p>
        ) : (
          <ul className="divide-y divide-[#101010]/10">
            {messages.map((msg) => (
              <li key={msg.id} className="py-3.5">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="text-sm font-medium text-[#101010]">{msg.subject}</p>
                  <p className="text-[11px] text-[#888888]">{msg.date}</p>
                </div>
                <p className="text-xs text-[#666666] mt-0.5">{msg.from}</p>
                {msg.snippet && (
                  <p className="text-xs text-[#777777] mt-1 line-clamp-1">{msg.snippet}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Explicit Send Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm sending email"
        >
          <div className="bg-white border border-[#101010]/15 max-w-md w-full p-7 text-[#101010]">
            <div className="flex items-start justify-between gap-4 mb-4">
              <h3 className="font-editorial text-2xl">Confirm Email Dispatch</h3>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                aria-label="Cancel"
                className="text-[#777777] hover:text-[#101010]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#555555] leading-relaxed mb-4">
              Send this branded Premier Collection email through your connected Gmail account?
            </p>
            <div className="bg-[#F6F5F2] border border-[#101010]/10 p-4 text-xs space-y-1.5 mb-6">
              <p><span className="font-semibold">To:</span> {to}</p>
              <p><span className="font-semibold">Subject:</span> {subject}</p>
              {ctaUrl && <p><span className="font-semibold">Link:</span> {ctaUrl}</p>}
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-5 py-2.5 border border-[#101010]/20 text-xs font-medium uppercase tracking-[0.1em]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleConfirmedSend()}
                className="px-6 py-2.5 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-2"
              >
                {sending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{sending ? 'Sending...' : 'Confirm & Send'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
