import {
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from './firebase';

export const GMAIL_SCOPES = [
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.addons.current.action.compose',
  'https://www.googleapis.com/auth/gmail.addons.current.message.action',
  'https://www.googleapis.com/auth/gmail.addons.current.message.metadata',
  'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.insert',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.metadata',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/gmail.settings.sharing',
] as const;

const gmailProvider = new GoogleAuthProvider();
for (const scope of GMAIL_SCOPES) {
  gmailProvider.addScope(scope);
}

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let cachedGmailAccessToken: string | null = null;
let cachedGmailEmail: string | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedGmailAccessToken = null;
    cachedGmailEmail = null;
  }
});

export function getCachedGmailSession(): {
  accessToken: string | null;
  email: string | null;
} {
  return {
    accessToken: cachedGmailAccessToken,
    email: cachedGmailEmail,
  };
}

export function clearGmailSession(): void {
  cachedGmailAccessToken = null;
  cachedGmailEmail = null;
}

export async function connectGmailAccount(): Promise<{
  accessToken: string;
  email: string;
}> {
  const result = auth.currentUser
    ? await reauthenticateWithPopup(auth.currentUser, gmailProvider).catch(() =>
        signInWithPopup(auth, gmailProvider)
      )
    : await signInWithPopup(auth, gmailProvider);

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Gmail authorization token.');
  }

  cachedGmailAccessToken = credential.accessToken;
  cachedGmailEmail = result.user.email || '';
  return {
    accessToken: cachedGmailAccessToken,
    email: cachedGmailEmail,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function buildRoyalThreadsEmailHtml(input: {
  heading: string;
  greeting?: string;
  bodyText: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const safeHeading = escapeHtml(input.heading);
  const safeGreeting = input.greeting ? escapeHtml(input.greeting) : '';
  const safeBody = escapeHtml(input.bodyText).replace(/\n/g, '<br/>');
  const safeUrl =
    input.ctaUrl && /^https?:\/\//i.test(input.ctaUrl) ? input.ctaUrl : '';
  const safeCta = input.ctaLabel ? escapeHtml(input.ctaLabel) : '';

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F6F5F2;font-family:Arial,Helvetica,sans-serif;color:#101010;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #E5E2DC;">
            <tr>
              <td style="background:#080808;padding:28px 32px;text-align:center;border-bottom:2px solid #D8B66D;">
                <div style="font-family:Georgia,serif;font-size:24px;letter-spacing:0.22em;color:#FFFFFF;font-weight:600;">PREMIER COLLECTION</div>
                <div style="font-size:10px;letter-spacing:0.25em;color:#D8B66D;text-transform:uppercase;margin-top:6px;">Men&rsquo;s Fashion Store</div>
              </td>
            </tr>
            <tr>
              <td style="padding:36px 32px;">
                <h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:26px;font-weight:500;color:#101010;">${safeHeading}</h1>
                ${safeGreeting ? `<p style="margin:0 0 14px;font-size:14px;color:#333333;">${safeGreeting}</p>` : ''}
                <p style="margin:0 0 24px;font-size:14px;line-height:1.7;color:#444444;">${safeBody}</p>
                ${
                  safeUrl && safeCta
                    ? `<p style="margin:0 0 24px;"><a href="${escapeHtml(safeUrl)}" style="display:inline-block;padding:13px 26px;background:#D8B66D;color:#080808;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;">${safeCta}</a></p>`
                    : ''
                }
                <p style="margin:24px 0 0;font-size:12px;color:#777777;font-style:italic;">Style. Quality. Confidence.</p>
              </td>
            </tr>
            <tr>
              <td style="background:#101010;padding:18px 32px;text-align:center;font-size:11px;color:#9A9A9A;">
                &copy; ${new Date().getFullYear()} Premier Collection. All rights reserved.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendGmailMessage(
  accessToken: string,
  payload: { to: string; subject: string; htmlBody: string }
): Promise<{ id: string }> {
  const cleanTo = payload.to.replace(/[\r\n]/g, '').trim();
  const cleanSubject = payload.subject.replace(/[\r\n]/g, '').trim();

  const rawMime = [
    `To: ${cleanTo}`,
    `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(cleanSubject)))}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    '',
    payload.htmlBody,
  ].join('\r\n');

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: encodeBase64Url(rawMime) }),
    }
  );

  if (res.status === 401) {
    clearGmailSession();
    throw new Error('GMAIL_UNAUTHORIZED');
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Gmail send failed (${res.status})`);
  }

  return (await res.json()) as { id: string };
}

export interface GmailSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export async function fetchRecentGmailMessages(
  accessToken: string,
  maxResults = 10
): Promise<GmailSummary[]> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (listRes.status === 401) {
    clearGmailSession();
    throw new Error('GMAIL_UNAUTHORIZED');
  }
  if (!listRes.ok) {
    throw new Error(`Gmail list failed (${listRes.status})`);
  }

  const listData = (await listRes.json()) as { messages?: { id: string }[] };
  const ids = listData.messages?.map((m) => m.id) || [];
  if (ids.length === 0) return [];

  const summaries = await Promise.all(
    ids.map(async (id): Promise<GmailSummary | null> => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!msgRes.ok) return null;
      const msg = (await msgRes.json()) as {
        id: string;
        snippet?: string;
        payload?: { headers?: { name: string; value: string }[] };
      };
      const headers = msg.payload?.headers || [];
      const getHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      return {
        id: msg.id,
        subject: getHeader('Subject') || '(No Subject)',
        from: getHeader('From') || 'Unknown sender',
        date: getHeader('Date') || '',
        snippet: msg.snippet || '',
      };
    })
  );

  return summaries.filter((s): s is GmailSummary => s !== null);
}
