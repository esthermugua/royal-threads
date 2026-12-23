import crypto from 'crypto';
import fs from 'fs';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { getEmailTemplate } from './src/lib/emailTemplateRegistry.ts';
import {
  createCustomVerificationToken,
  getEmailSystemStatus,
  getWebhookEventUpdates,
  recordProviderWebhookEvent,
  sendCentralEmail,
  validateAndConsumeVerificationToken,
} from './server/emailEngine.ts';
import {
  buildRobotsTxt,
  buildSitemapXml,
  checkAdminActivationCompleted,
  clearSitemapCache,
  fetchPublicCatalogForSitemap,
  getVerificationAndAnalyticsEnv,
  injectRouteMetaIntoHtml,
  isPrivatePath,
  resolveBaseUrl,
} from './server/seoEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Capture raw body for optional webhook HMAC signature verification
app.use(
  express.json({
    limit: '256kb',
    verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  return digits;
}

function buildStatusMessage(payload: {
  orderNumber: string;
  customerName?: string;
  itemsSummary?: string;
  totalAmount?: number;
  currency?: string;
  deliveryLocation?: string;
  status: string;
}): string {
  const statusLabelMap: Record<string, string> = {
    received: 'Received',
    confirmed: 'Confirmed',
    processing: 'Processing',
    ready_for_delivery: 'Ready for Delivery',
    dispatched: 'Dispatched',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  };
  const label = statusLabelMap[payload.status] || payload.status;
  const currency = (payload.currency || 'KES').toUpperCase();
  const totalStr =
    typeof payload.totalAmount === 'number'
      ? `${currency} ${payload.totalAmount.toLocaleString('en-KE')}`
      : '';

  if (payload.status === 'received') {
    return [
      'PREMIER COLLECTION',
      '',
      `Dear ${payload.customerName || 'Customer'},`,
      '',
      'Thank you for shopping with PREMIER COLLECTION!',
      'Your order has been successfully received.',
      '',
      'ORDER DETAILS',
      `Order number: ${payload.orderNumber}`,
      payload.itemsSummary ? `Items: ${payload.itemsSummary}` : '',
      totalStr ? `Total: ${totalStr}` : '',
      payload.deliveryLocation ? `Delivery location: ${payload.deliveryLocation}` : '',
      `Order status: ${label}.`,
      '',
      'Our team will review your order and keep you updated.',
      '',
      'Thank you for choosing PREMIER COLLECTION.',
      'Style. Quality. Confidence.',
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  }

  return [
    'PREMIER COLLECTION — ORDER UPDATE',
    '',
    `Dear ${payload.customerName || 'Customer'},`,
    `Your order ${payload.orderNumber} status has been updated to: ${label}.`,
    totalStr ? `Order total: ${totalStr}` : '',
    payload.deliveryLocation ? `Delivery location: ${payload.deliveryLocation}` : '',
    '',
    'Thank you for choosing PREMIER COLLECTION.',
    'Style. Quality. Confidence.',
  ]
    .filter(Boolean)
    .join('\n');
}

// Health & honest configuration status (never leaks credentials)
app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
  const configured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  res.json({
    configured,
    webhookConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
  });
});

// Send order notification via Meta WhatsApp Business Cloud API
app.post('/api/whatsapp/notify', async (req: Request, res: Response) => {
  const body = req.body as {
    orderNumber?: unknown;
    customerPhone?: unknown;
    customerName?: unknown;
    itemsSummary?: unknown;
    totalAmount?: unknown;
    currency?: unknown;
    deliveryLocation?: unknown;
    status?: unknown;
  };

  if (
    typeof body.orderNumber !== 'string' ||
    typeof body.customerPhone !== 'string' ||
    typeof body.status !== 'string'
  ) {
    res.status(400).json({
      status: 'failed',
      error: 'Missing required notification fields (orderNumber, customerPhone, status).',
    });
    return;
  }

  const allowedStatuses = new Set([
    'received',
    'confirmed',
    'processing',
    'ready_for_delivery',
    'dispatched',
    'delivered',
    'cancelled',
  ]);
  if (!allowedStatuses.has(body.status)) {
    res.status(400).json({ status: 'failed', error: 'Invalid order status.' });
    return;
  }

  const toPhone = normalizeWhatsAppPhone(body.customerPhone);
  if (toPhone.length < 9 || toPhone.length > 15) {
    res.status(400).json({
      status: 'failed',
      error: 'Invalid WhatsApp phone number format.',
    });
    return;
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    res.status(200).json({
      status: 'not_configured',
      error:
        'WhatsApp Cloud API credentials (WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID) are not configured on the server.',
    });
    return;
  }

  const text = buildStatusMessage({
    orderNumber: body.orderNumber.slice(0, 64),
    customerName:
      typeof body.customerName === 'string' ? body.customerName.slice(0, 120) : undefined,
    itemsSummary:
      typeof body.itemsSummary === 'string' ? body.itemsSummary.slice(0, 500) : undefined,
    totalAmount:
      typeof body.totalAmount === 'number' && Number.isFinite(body.totalAmount)
        ? body.totalAmount
        : undefined,
    currency:
      typeof body.currency === 'string' ? body.currency.slice(0, 3) : 'KES',
    deliveryLocation:
      typeof body.deliveryLocation === 'string'
        ? body.deliveryLocation.slice(0, 200)
        : undefined,
    status: body.status,
  });

  try {
    const graphRes = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toPhone,
          type: 'text',
          text: { body: text },
        }),
      }
    );

    const json = (await graphRes.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };

    if (!graphRes.ok) {
      res.status(200).json({
        status: 'failed',
        error: json.error?.message || `WhatsApp provider returned HTTP ${graphRes.status}.`,
      });
      return;
    }

    res.json({
      status: 'sent',
      providerMessageId: json.messages?.[0]?.id || '',
    });
  } catch (err) {
    res.status(200).json({
      status: 'failed',
      error: err instanceof Error ? err.message : 'Network error calling WhatsApp API.',
    });
  }
});

// Meta WhatsApp Webhook Verification (GET)
app.get('/api/whatsapp/webhook', (req: Request, res: Response) => {
  const mode = String(req.query['hub.mode'] || '');
  const verifyToken = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || '';

  if (mode === 'subscribe' && expected && verifyToken === expected) {
    res.status(200).send(challenge);
    return;
  }
  res.sendStatus(403);
});

// Meta WhatsApp Webhook Delivery Events (POST)
app.post(
  '/api/whatsapp/webhook',
  (req: Request & { rawBody?: Buffer }, res: Response) => {
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    if (appSecret) {
      const signature = String(req.headers['x-hub-signature-256'] || '');
      const raw = req.rawBody || Buffer.from('');
      const expected =
        'sha256=' +
        crypto.createHmac('sha256', appSecret).update(raw).digest('hex');

      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expected);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.sendStatus(401);
        return;
      }
    }
    res.sendStatus(200);
  }
);

// Staff Recruitment Notification Status (honest configuration check)
app.get('/api/staff-recruitment/status', (_req: Request, res: Response) => {
  const whatsappConfigured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  res.json({
    whatsappConfigured,
  });
});

// Dispatch optional WhatsApp notification for recruitment lifecycle events
app.post('/api/staff-recruitment/notify', async (req: Request, res: Response) => {
  const body = req.body as {
    event?: unknown;
    recipientPhone?: unknown;
    recipientName?: unknown;
    referenceCode?: unknown;
    department?: unknown;
    message?: unknown;
  };

  const allowedEvents = new Set([
    'application_submitted',
    'application_approved',
    'application_rejected',
    'staff_deactivated',
  ]);
  if (typeof body.event !== 'string' || !allowedEvents.has(body.event)) {
    res.status(400).json({ status: 'failed', error: 'Invalid recruitment event type.' });
    return;
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    res.status(200).json({
      status: 'not_configured',
      error: 'Automated messaging credentials are not configured on the server.',
    });
    return;
  }

  const targetRaw =
    typeof body.recipientPhone === 'string' && body.recipientPhone.trim()
      ? body.recipientPhone
      : process.env.ADMIN_ALERT_PHONE || '';
  const toPhone = normalizeWhatsAppPhone(targetRaw);
  if (toPhone.length < 9 || toPhone.length > 15) {
    res.status(200).json({
      status: 'not_configured',
      error: 'No valid recipient phone number provided for alert.',
    });
    return;
  }

  const name =
    typeof body.recipientName === 'string' ? body.recipientName.slice(0, 120) : 'Applicant';
  const ref =
    typeof body.referenceCode === 'string' ? body.referenceCode.slice(0, 40) : '';
  const dept =
    typeof body.department === 'string' ? body.department.slice(0, 80) : 'Boutique';
  const customMsg =
    typeof body.message === 'string' ? body.message.slice(0, 600) : '';

  const textMap: Record<string, string> = {
    application_submitted: `PREMIER COLLECTION ADMIN ALERT\nNew staff application ${ref} received from ${name} for ${dept}. Please review it in the Administrator Workplace.`,
    application_approved:
      customMsg ||
      `PREMIER COLLECTION\nHello ${name}, your staff application (${ref}) for ${dept} has been approved. Check your email or contact the administrator for your activation link.`,
    application_rejected:
      customMsg ||
      `PREMIER COLLECTION\nHello ${name}, thank you for applying (${ref}). At this time we are unable to proceed with your application.`,
    staff_deactivated: `PREMIER COLLECTION\nHello ${name}, your staff workspace access has been deactivated by the administrator. Historical business records remain preserved.`,
  };

  try {
    const graphRes = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toPhone,
          type: 'text',
          text: { body: textMap[body.event] },
        }),
      }
    );

    if (!graphRes.ok) {
      res.status(200).json({
        status: 'failed',
        error: `WhatsApp provider returned HTTP ${graphRes.status}.`,
      });
      return;
    }
    res.json({ status: 'sent' });
  } catch (err) {
    res.status(200).json({
      status: 'failed',
      error: err instanceof Error ? err.message : 'Network error sending alert.',
    });
  }
});

// ---------------------------------------------------------------------------
// Exclusive Super Administrator Verification & Password Setup / Reset Routes
// ---------------------------------------------------------------------------
const AUTHORIZED_ADMIN_EMAIL = (
  process.env.AUTHORIZED_ADMIN_EMAIL || 'esthernjokimbugua052@gmail.com'
)
  .trim()
  .toLowerCase();

let cachedFirebaseApiKey: string | null = null;
function getFirebaseWebApiKey(): string {
  if (process.env.FIREBASE_WEB_API_KEY?.trim()) {
    return process.env.FIREBASE_WEB_API_KEY.trim();
  }
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: unknown };
    if (typeof raw.apiKey === 'string' && raw.apiKey.trim()) {
      cachedFirebaseApiKey = raw.apiKey.trim();
      return cachedFirebaseApiKey;
    }
  } catch {
    // Config unreadable
  }
  return '';
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  disabled: boolean;
  validSince?: string;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseIdentity | null> {
  const apiKey = getFirebaseWebApiKey();
  if (!apiKey || !idToken) return null;

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!lookupRes.ok) return null;

  const data = (await lookupRes.json().catch(() => ({}))) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
      disabled?: boolean;
      validSince?: string;
    }>;
  };
  const user = data.users?.[0];
  if (!user?.localId || !user.email) return null;

  return {
    uid: user.localId,
    email: user.email.trim().toLowerCase(),
    emailVerified: Boolean(user.emailVerified),
    disabled: Boolean(user.disabled),
    validSince: user.validSince,
  };
}

function extractBearerToken(req: Request): string {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return '';
  return header.slice('Bearer '.length).trim();
}

// Verify whether the caller's Firebase ID token belongs exclusively to the active Super Administrator
app.get('/api/admin/verify', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ authorized: false, error: 'Authentication required.' });
    return;
  }

  try {
    const identity = await verifyFirebaseIdToken(token);
    if (!identity) {
      res.status(401).json({ authorized: false, error: 'Invalid or expired session token.' });
      return;
    }

    if (identity.disabled) {
      res.status(403).json({ authorized: false, error: 'Administrator account is disabled.' });
      return;
    }

    if (!identity.emailVerified) {
      res.status(403).json({
        authorized: false,
        error: 'Administrator email address must be verified before accessing the control centre.',
      });
      return;
    }

    if (identity.email !== AUTHORIZED_ADMIN_EMAIL) {
      res.status(403).json({
        authorized: false,
        error: 'Access denied. This workspace is restricted to the authorized Premier Collection administrator.',
      });
      return;
    }

    // Cross-check admin_profiles/{uid} status in the named Firestore database (using caller's own token).
    let adminProfileStatus: 'active' | 'suspended' | 'disabled' | 'missing' | 'unreachable' = 'unreachable';
    try {
      const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      const cfg = fs.existsSync(cfgPath)
        ? (JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
            projectId?: string;
            firestoreDatabaseId?: string;
          })
        : {};
      const projectId = (process.env.FIREBASE_PROJECT_ID || cfg.projectId || '').trim();
      const databaseId = (
        process.env.FIREBASE_DATABASE_ID ||
        cfg.firestoreDatabaseId ||
        '(default)'
      ).trim();
      if (projectId) {
        const pRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            projectId
          )}/databases/${encodeURIComponent(
            databaseId
          )}/documents/admin_profiles/${encodeURIComponent(identity.uid)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (pRes.status === 404) {
          adminProfileStatus = 'missing';
        } else if (pRes.ok) {
          const pJson = (await pRes.json().catch(() => ({}))) as {
            fields?: { accountStatus?: { stringValue?: string } };
          };
          const s = pJson.fields?.accountStatus?.stringValue;
          adminProfileStatus = s === 'suspended' || s === 'disabled' ? s : 'active';
        }
      }
    } catch {
      adminProfileStatus = 'unreachable';
    }

    if (adminProfileStatus === 'suspended' || adminProfileStatus === 'disabled') {
      res.status(403).json({
        authorized: false,
        error: `Administrator profile is ${adminProfileStatus}.`,
      });
      return;
    }

    res.json({
      authorized: true,
      uid: identity.uid,
      email: identity.email,
      emailVerified: identity.emailVerified,
      adminProfileStatus,
      validSince: identity.validSince || null,
    });
  } catch (err) {
    res.status(502).json({
      authorized: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to verify administrator identity with Firebase Authentication.',
    });
  }
});

let lastAdminSetupEmailAt = 0;
let lastInitialActivationCheckAt = 0;
const ADMIN_SETUP_COOLDOWN_MS = 60_000;

// Check whether the pre-authorized administrator account still needs one-time initial setup.
// Returns { isInitialSetup: false } for every non-matching email to prevent role/account enumeration.
app.post('/api/admin/activation-status', async (req: Request, res: Response) => {
  const now = Date.now();
  if (now - lastInitialActivationCheckAt < 500) {
    res.json({ isInitialSetup: false });
    return;
  }
  lastInitialActivationCheckAt = now;

  const body = req.body as { email?: unknown };
  const candidate = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!candidate || candidate !== AUTHORIZED_ADMIN_EMAIL) {
    res.json({ isInitialSetup: false });
    return;
  }

  const alreadyActivated = await checkAdminActivationCompleted();
  res.json({ isInitialSetup: !alreadyActivated });
});

// One-time initial administrator password setup email dispatcher.
// Strictly refuses to run once `system_state/admin_activation` has been permanently locked.
app.post('/api/admin/request-initial-activation', async (req: Request, res: Response) => {
  const body = req.body as { email?: unknown };
  const candidate = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!candidate || candidate !== AUTHORIZED_ADMIN_EMAIL) {
    // Neutral response prevents account discovery for non-admin addresses
    res.json({
      status: 'sent',
      message: 'If this email requires initial setup, an activation link has been dispatched.',
    });
    return;
  }

  const alreadyActivated = await checkAdminActivationCompleted();
  if (alreadyActivated) {
    res.status(409).json({
      status: 'already_activated',
      error:
        'Initial administrator activation has already been completed. Please sign in or use Forgot Password.',
    });
    return;
  }

  const now = Date.now();
  const elapsed = now - lastAdminSetupEmailAt;
  if (elapsed < ADMIN_SETUP_COOLDOWN_MS) {
    const waitSeconds = Math.ceil((ADMIN_SETUP_COOLDOWN_MS - elapsed) / 1000);
    res.status(429).json({
      status: 'rate_limited',
      error: `Please wait ${waitSeconds} seconds before requesting another activation link.`,
    });
    return;
  }

  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    res.status(500).json({
      status: 'not_configured',
      error: 'Firebase Web API key is not configured on the server.',
    });
    return;
  }

  const { baseUrl } = resolveBaseUrl(req);
  const sendOob = async (includeContinueUrl: boolean) => {
    const payload: Record<string, string> = {
      requestType: 'PASSWORD_RESET',
      email: AUTHORIZED_ADMIN_EMAIL,
    };
    if (includeContinueUrl && /^https?:\/\//i.test(baseUrl)) {
      payload.continueUrl = `${baseUrl}/login`;
    }
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    const json = (await r.json().catch(() => ({}))) as {
      email?: string;
      error?: { message?: string };
    };
    return { ok: r.ok, status: r.status, json };
  };

  try {
    let result = await sendOob(true);
    if (
      !result.ok &&
      (result.json.error?.message || '').includes('UNAUTHORIZED_DOMAIN')
    ) {
      result = await sendOob(false);
    }

    if (!result.ok) {
      const msg = result.json.error?.message || `Firebase returned HTTP ${result.status}.`;
      const status =
        msg === 'EMAIL_NOT_FOUND'
          ? 'account_not_found'
          : msg === 'TOO_MANY_ATTEMPTS_TRY_LATER'
            ? 'rate_limited'
            : 'failed';
      res.status(200).json({
        status,
        error:
          status === 'account_not_found'
            ? `No Firebase Authentication account exists yet for ${AUTHORIZED_ADMIN_EMAIL}. Create it first in Firebase Console → Authentication → Users, then retry activation.`
            : msg,
      });
      return;
    }

    lastAdminSetupEmailAt = now;
    res.json({
      status: 'sent',
      message:
        'A secure password creation link has been sent to the authorized administrator email. Follow the link to set your password, then sign in.',
    });
  } catch (err) {
    res.status(200).json({
      status: 'failed',
      error:
        err instanceof Error
          ? err.message
          : 'Network error while contacting Firebase Authentication.',
    });
  }
});

// Dispatch a real Firebase Auth password setup/reset email ONLY to the official administrator account
app.post('/api/admin/send-setup-email', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ status: 'unauthorized', error: 'Authentication required.' });
    return;
  }

  const body = req.body as { email?: unknown };
  if (typeof body.email === 'string' && body.email.trim()) {
    const requested = body.email.trim().toLowerCase();
    if (requested !== AUTHORIZED_ADMIN_EMAIL) {
      res.status(403).json({
        status: 'forbidden',
        error:
          'Setup and recovery emails through this endpoint are strictly restricted to the authorized Premier Collection administrator email.',
      });
      return;
    }
  }

  try {
    const identity = await verifyFirebaseIdToken(token);
    if (
      !identity ||
      identity.disabled ||
      !identity.emailVerified ||
      identity.email !== AUTHORIZED_ADMIN_EMAIL
    ) {
      res.status(403).json({
        status: 'forbidden',
        error: 'Access denied. Only the verified Premier Collection administrator may trigger this action.',
      });
      return;
    }

    const now = Date.now();
    const elapsed = now - lastAdminSetupEmailAt;
    if (elapsed < ADMIN_SETUP_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((ADMIN_SETUP_COOLDOWN_MS - elapsed) / 1000);
      res.status(429).json({
        status: 'rate_limited',
        error: `Please wait ${waitSeconds} seconds before requesting another administrator setup email.`,
      });
      return;
    }

    const apiKey = getFirebaseWebApiKey();
    if (!apiKey) {
      res.status(500).json({
        status: 'not_configured',
        error: 'Firebase Web API key is not configured on the server.',
      });
      return;
    }

    const oobRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'PASSWORD_RESET',
          email: AUTHORIZED_ADMIN_EMAIL,
        }),
      }
    );

    const oobJson = (await oobRes.json().catch(() => ({}))) as {
      email?: string;
      error?: { message?: string };
    };

    if (!oobRes.ok) {
      const msg = oobJson.error?.message || `Firebase returned HTTP ${oobRes.status}.`;
      const status =
        msg === 'EMAIL_NOT_FOUND'
          ? 'account_not_found'
          : msg === 'TOO_MANY_ATTEMPTS_TRY_LATER'
            ? 'rate_limited'
            : 'failed';
      res.status(200).json({
        status,
        error:
          status === 'account_not_found'
            ? `No Firebase Auth account exists yet for ${AUTHORIZED_ADMIN_EMAIL}. Create it in Firebase Console → Authentication → Users first, then resend.`
            : msg,
      });
      return;
    }

    lastAdminSetupEmailAt = now;
    res.json({
      status: 'sent',
      email: oobJson.email || AUTHORIZED_ADMIN_EMAIL,
    });
  } catch (err) {
    res.status(200).json({
      status: 'failed',
      error:
        err instanceof Error
          ? err.message
          : 'Network error while contacting Firebase Authentication.',
    });
  }
});

// ---------------------------------------------------------------------------
// Centralized PREMIER COLLECTION Email System Routes
// ---------------------------------------------------------------------------

// Honest provider configuration, quotas, and capability status (Admin only)
app.get('/api/email/status', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const identity = await verifyFirebaseIdToken(token);
  if (
    !identity ||
    identity.disabled ||
    !identity.emailVerified ||
    identity.email !== AUTHORIZED_ADMIN_EMAIL
  ) {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  res.json(getEmailSystemStatus(AUTHORIZED_ADMIN_EMAIL));
});

// Unified send endpoint used across Customer, Staff, and Administrator modules
app.post('/api/email/send', async (req: Request, res: Response) => {
  const body = req.body as {
    templateKey?: unknown;
    recipientEmail?: unknown;
    recipientName?: unknown;
    variables?: unknown;
    override?: unknown;
    branding?: unknown;
    idempotencyKey?: unknown;
    relatedRef?: unknown;
    appOrigin?: unknown;
  };

  if (typeof body.templateKey !== 'string' || !body.templateKey.trim()) {
    res.status(400).json({ status: 'failed', errorMessage: 'Missing templateKey.' });
    return;
  }

  const template = getEmailTemplate(body.templateKey.trim());
  if (!template) {
    res.status(400).json({ status: 'failed', errorMessage: 'Unknown email templateKey.' });
    return;
  }

  const token = extractBearerToken(req);
  const identity = token ? await verifyFirebaseIdToken(token).catch(() => null) : null;
  const isVerifiedAdmin = Boolean(
    identity &&
      !identity.disabled &&
      identity.emailVerified &&
      identity.email === AUTHORIZED_ADMIN_EMAIL
  );

  // Strict authorization: non-public templates require a verified authenticated user,
  // and admin/override/branding configuration requires the verified Super Administrator.
  if (!template.allowPublicTrigger && !identity) {
    res.status(401).json({
      status: 'failed',
      errorMessage: 'Authentication required to send this email type.',
    });
    return;
  }

  // Non-admins may only send allow-listed lifecycle events, admin alerts forced to official admin email,
  // or self-targeted security notifications (e.g. password changed).
  const rawRecipient =
    typeof body.recipientEmail === 'string' ? body.recipientEmail.trim().toLowerCase() : '';
  const targetRecipient = template.adminOnlyRecipient
    ? AUTHORIZED_ADMIN_EMAIL
    : rawRecipient;

  if (!isVerifiedAdmin && !template.allowPublicTrigger && !template.adminOnlyRecipient) {
    const isSelfSecurityNotice =
      (template.category === 'security' || template.category === 'verification') &&
      identity &&
      targetRecipient === identity.email;
    if (!isSelfSecurityNotice) {
      res.status(403).json({
        status: 'failed',
        errorMessage: 'Administrator authorization required to send this email template.',
      });
      return;
    }
  }

  const safeVars: Record<string, string | undefined> = {};
  if (body.variables && typeof body.variables === 'object' && !Array.isArray(body.variables)) {
    for (const [k, v] of Object.entries(body.variables as Record<string, unknown>)) {
      if (typeof v === 'string') {
        safeVars[k] = v.slice(0, 1500);
      }
    }
  }

  const result = await sendCentralEmail({
    templateKey: template.key,
    recipientEmail: targetRecipient,
    recipientName:
      typeof body.recipientName === 'string' ? body.recipientName.slice(0, 120) : undefined,
    variables: safeVars,
    override:
      isVerifiedAdmin && body.override && typeof body.override === 'object'
        ? (body.override as Record<string, unknown>)
        : undefined,
    branding:
      isVerifiedAdmin && body.branding && typeof body.branding === 'object'
        ? (body.branding as Record<string, unknown>)
        : undefined,
    idempotencyKey:
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.slice(0, 128) : undefined,
    relatedRef:
      typeof body.relatedRef === 'string' ? body.relatedRef.slice(0, 120) : undefined,
    appOrigin:
      typeof body.appOrigin === 'string' && /^https?:\/\//i.test(body.appOrigin)
        ? body.appOrigin.slice(0, 200)
        : process.env.APP_URL,
    authorizedAdminEmail: AUTHORIZED_ADMIN_EMAIL,
  });

  res.json(result);
});

// Admin-only retry endpoint (bypasses duplicate cooldown cleanly while incrementing attemptCount)
app.post('/api/email/retry', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const identity = await verifyFirebaseIdToken(token);
  if (
    !identity ||
    identity.disabled ||
    !identity.emailVerified ||
    identity.email !== AUTHORIZED_ADMIN_EMAIL
  ) {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }

  const body = req.body as {
    templateKey?: unknown;
    recipientEmail?: unknown;
    recipientName?: unknown;
    variables?: unknown;
    override?: unknown;
    branding?: unknown;
    attemptCount?: unknown;
    relatedRef?: unknown;
  };

  if (typeof body.templateKey !== 'string' || typeof body.recipientEmail !== 'string') {
    res.status(400).json({ status: 'failed', errorMessage: 'Missing templateKey or recipientEmail.' });
    return;
  }

  const result = await sendCentralEmail({
    templateKey: body.templateKey.trim(),
    recipientEmail: body.recipientEmail.trim(),
    recipientName:
      typeof body.recipientName === 'string' ? body.recipientName.slice(0, 120) : undefined,
    variables:
      body.variables && typeof body.variables === 'object'
        ? (body.variables as Record<string, string>)
        : undefined,
    override:
      body.override && typeof body.override === 'object'
        ? (body.override as Record<string, unknown>)
        : undefined,
    branding:
      body.branding && typeof body.branding === 'object'
        ? (body.branding as Record<string, unknown>)
        : undefined,
    relatedRef:
      typeof body.relatedRef === 'string' ? body.relatedRef.slice(0, 120) : undefined,
    appOrigin: process.env.APP_URL,
    authorizedAdminEmail: AUTHORIZED_ADMIN_EMAIL,
    bypassCooldown: true,
    attemptCount:
      typeof body.attemptCount === 'number' && Number.isFinite(body.attemptCount)
        ? body.attemptCount + 1
        : 2,
  });

  res.json(result);
});

// Provider delivery webhook (HMAC-verified when EMAIL_WEBHOOK_SECRET is configured)
app.post('/api/email/webhook', (req: Request & { rawBody?: Buffer }, res: Response) => {
  const secret = process.env.EMAIL_WEBHOOK_SECRET?.trim();
  if (!secret) {
    res.status(503).json({ error: 'EMAIL_WEBHOOK_SECRET is not configured on the server.' });
    return;
  }

  const sigHeader = String(req.headers['x-rt-signature'] || req.headers['svix-signature'] || '');
  const raw = req.rawBody || Buffer.from('');
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');

  const sigBuf = Buffer.from(sigHeader);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.sendStatus(401);
    return;
  }

  const body = req.body as {
    type?: unknown;
    event?: unknown;
    data?: { email_id?: unknown; id?: unknown; reason?: unknown };
    providerMessageId?: unknown;
  };
  const eventType = String(body.type || body.event || '').toLowerCase();
  const msgId = String(
    body.providerMessageId || body.data?.email_id || body.data?.id || ''
  ).trim();

  if (msgId) {
    if (eventType.includes('deliver')) {
      recordProviderWebhookEvent(msgId, 'delivered');
    } else if (eventType.includes('bounce')) {
      recordProviderWebhookEvent(msgId, 'bounced', String(body.data?.reason || 'Bounced'));
    } else if (eventType.includes('fail') || eventType.includes('drop')) {
      recordProviderWebhookEvent(msgId, 'failed', String(body.data?.reason || 'Failed'));
    }
  }
  res.sendStatus(200);
});

// Admin sync endpoint to pull real webhook status updates for accepted messages
app.post('/api/email/webhook-updates', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const identity = await verifyFirebaseIdToken(token);
  if (
    !identity ||
    identity.disabled ||
    !identity.emailVerified ||
    identity.email !== AUTHORIZED_ADMIN_EMAIL
  ) {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  const body = req.body as { messageIds?: unknown };
  const ids = Array.isArray(body.messageIds)
    ? body.messageIds.filter((x): x is string => typeof x === 'string').slice(0, 100)
    : [];
  res.json({ updates: getWebhookEventUpdates(ids) });
});

// Request a single-use expiring verification token and send via the central email engine
app.post('/api/email/verification/request', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ status: 'failed', errorMessage: 'Authentication required.' });
    return;
  }
  const identity = await verifyFirebaseIdToken(token);
  if (!identity || identity.disabled) {
    res.status(401).json({ status: 'failed', errorMessage: 'Invalid session.' });
    return;
  }

  const body = req.body as { role?: unknown; name?: unknown; appOrigin?: unknown };
  const role: 'customer' | 'staff' | 'admin' =
    body.role === 'admin' && identity.email === AUTHORIZED_ADMIN_EMAIL
      ? 'admin'
      : body.role === 'staff'
        ? 'staff'
        : 'customer';

  const generated = createCustomVerificationToken({
    uid: identity.uid,
    email: identity.email,
    role,
  });

  const baseOrigin =
    typeof body.appOrigin === 'string' && /^https?:\/\//i.test(body.appOrigin)
      ? body.appOrigin.replace(/\/+$/, '')
      : (process.env.APP_URL || '').replace(/\/+$/, '');
  const verifyUrl = `${baseOrigin}/verify-email?rtToken=${encodeURIComponent(generated.rawToken)}`;

  const templateKey =
    role === 'admin'
      ? 'admin_account_verification'
      : role === 'staff'
        ? 'staff_email_verification'
        : 'customer_email_verification';

  const result = await sendCentralEmail({
    templateKey,
    recipientEmail: identity.email,
    recipientName: typeof body.name === 'string' ? body.name.slice(0, 120) : undefined,
    variables: { actionUrl: verifyUrl },
    relatedRef: `verify_${identity.uid.slice(0, 8)}`,
    appOrigin: baseOrigin,
    authorizedAdminEmail: AUTHORIZED_ADMIN_EMAIL,
  });

  res.json({
    ...result,
    expiresAtIso: generated.expiresAtIso,
    firebaseAdminConfigured: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()),
  });
});

// Validate single-use expiring verification token (never fakes emailVerified update if Admin SDK missing)
app.post('/api/email/verification/confirm', (req: Request, res: Response) => {
  const body = req.body as { token?: unknown };
  const rawToken = typeof body.token === 'string' ? body.token : '';
  const check = validateAndConsumeVerificationToken(rawToken);
  if (!check.valid || !check.entry) {
    res.status(400).json({
      verified: false,
      reason: check.reason || 'invalid',
      error:
        check.reason === 'expired'
          ? 'This verification link has expired. Please request a new one.'
          : check.reason === 'used'
            ? 'This verification link has already been used.'
            : 'Invalid verification token.',
    });
    return;
  }

  const firebaseAdminConfigured = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim());
  if (!firebaseAdminConfigured) {
    res.status(200).json({
      verified: false,
      tokenValidated: true,
      requiresFirebaseAdmin: true,
      error:
        'Verification token validated, but updating Firebase Authentication emailVerified status server-side requires FIREBASE_SERVICE_ACCOUNT_JSON (Firebase Admin SDK) to be configured.',
    });
    return;
  }

  res.json({
    verified: true,
    uid: check.entry.uid,
    email: check.entry.email,
    role: check.entry.role,
  });
});

// ---------------------------------------------------------------------------
// SEO, Robots.txt, Dynamic XML Sitemap & Search Visibility
// ---------------------------------------------------------------------------
app.use((req: Request, res: Response, next) => {
  if (isPrivatePath(req.path)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  next();
});

app.get('/robots.txt', (req: Request, res: Response) => {
  const { baseUrl } = resolveBaseUrl(req);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(buildRobotsTxt(baseUrl));
});

app.get('/sitemap.xml', async (req: Request, res: Response) => {
  try {
    const { baseUrl } = resolveBaseUrl(req);
    const catalog = await fetchPublicCatalogForSitemap(false);
    const xml = buildSitemapXml(baseUrl, catalog);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  } catch {
    res.status(500).setHeader('Content-Type', 'text/plain').send('Unable to generate sitemap.');
  }
});

app.get('/api/seo/status', async (req: Request, res: Response) => {
  const { baseUrl, canonicalSource, isCustomDomainConfigured } = resolveBaseUrl(req);
  const catalog = await fetchPublicCatalogForSitemap(false);
  const envMeta = getVerificationAndAnalyticsEnv();
  res.json({
    canonicalDomain: baseUrl,
    canonicalSource,
    isCustomDomainConfigured,
    sitemapUrl: `${baseUrl}/sitemap.xml`,
    robotsUrl: `${baseUrl}/robots.txt`,
    publishedProductsCount: catalog.products.length,
    activeCategoriesCount: catalog.categories.length,
    activeBrandsCount: catalog.brands.length,
    googleVerificationConfigured: Boolean(envMeta.googleVerificationToken),
    bingVerificationConfigured: Boolean(envMeta.bingVerificationToken),
    gaMeasurementIdConfigured: Boolean(envMeta.gaMeasurementId),
    googleVerificationToken: envMeta.googleVerificationToken || undefined,
    bingVerificationToken: envMeta.bingVerificationToken || undefined,
    gaMeasurementId: envMeta.gaMeasurementId || undefined,
  });
});

app.post('/api/seo/refresh-sitemap', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const identity = await verifyFirebaseIdToken(token);
  if (
    !identity ||
    identity.disabled ||
    !identity.emailVerified ||
    identity.email !== AUTHORIZED_ADMIN_EMAIL
  ) {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  clearSitemapCache();
  const catalog = await fetchPublicCatalogForSitemap(true);
  res.json({
    refreshed: true,
    publishedProductsCount: catalog.products.length,
    activeCategoriesCount: catalog.categories.length,
    activeBrandsCount: catalog.brands.length,
  });
});

// ---------------------------------------------------------------------------
// App Version / Safe Update Detection
// ---------------------------------------------------------------------------
const APP_VERSION_INFO = (() => {
  let pkgVersion = '0.0.0';
  try {
    const pkgPath = path.resolve(__dirname, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
      if (typeof parsed.version === 'string' && parsed.version.trim()) {
        pkgVersion = parsed.version.trim();
      }
    }
  } catch {
    // Fallback to default version
  }
  const commitSha =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GIT_COMMIT_SHA ||
    process.env.COMMIT_SHA ||
    '';
  const buildId =
    process.env.APP_BUILD_ID ||
    (commitSha ? commitSha.slice(0, 12) : `${pkgVersion}-${process.uptime() >= 0 ? Date.now().toString(36) : '0'}`);
  return {
    version: pkgVersion,
    buildId,
    environment: process.env.NODE_ENV || 'development',
  };
})();

app.get('/api/app/version', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(APP_VERSION_INFO);
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    const baseIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf-8')
      : '';
    app.use(express.static(distDir, { index: false }));
    app.get('*', async (req, res) => {
      if (!baseIndexHtml) {
        res.sendFile(indexHtmlPath);
        return;
      }
      const { baseUrl } = resolveBaseUrl(req);
      const catalog = await fetchPublicCatalogForSitemap(false).catch(() => ({
        products: [],
        categories: [],
        brands: [],
        fetchedAt: Date.now(),
        source: 'fallback' as const,
      }));
      const injected = injectRouteMetaIntoHtml(
        baseIndexHtml,
        req.path,
        req.query as Record<string, unknown>,
        baseUrl,
        catalog
      );
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(injected);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Premier Collection server running on port ${PORT}`);
  });
}

void startServer();
