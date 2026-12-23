import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

interface VerifiedIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  disabled: boolean;
  validSince?: string;
}

type VercelReq = IncomingMessage & {
  headers: Record<string, string | string[] | undefined>;
};

type VercelRes = ServerResponse & {
  status?: (code: number) => VercelRes;
  json?: (body: unknown) => void;
};

function sendJson(res: VercelRes, statusCode: number, body: unknown) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = statusCode;
  res.end(JSON.stringify(body));
}

function loadConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    }
  } catch {
    // Fall back to environment variables
  }
  return {};
}

function getAuthorizedAdminEmail(): string {
  return (
    process.env.AUTHORIZED_ADMIN_EMAIL ||
    'esthernjokimbugua052@gmail.com'
  )
    .trim()
    .toLowerCase();
}

function extractBearer(req: VercelReq): string {
  const raw = req.headers.authorization;
  const header = Array.isArray(raw) ? raw[0] || '' : raw || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice('Bearer '.length).trim();
}

async function verifyIdToken(idToken: string, apiKey: string): Promise<VerifiedIdentity | null> {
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

async function fetchAdminProfileStatus(
  projectId: string,
  databaseId: string,
  uid: string,
  idToken: string
): Promise<'active' | 'suspended' | 'disabled' | 'missing' | 'unreachable'> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(
      databaseId
    )}/documents/admin_profiles/${encodeURIComponent(uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.status === 404) return 'missing';
    if (!res.ok) return 'unreachable';
    const docJson = (await res.json().catch(() => ({}))) as {
      fields?: { accountStatus?: { stringValue?: string } };
    };
    const status = docJson.fields?.accountStatus?.stringValue;
    if (status === 'suspended' || status === 'disabled') return status;
    return 'active';
  } catch {
    return 'unreachable';
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { authorized: false, error: 'Method not allowed.' });
    return;
  }

  const token = extractBearer(req);
  if (!token) {
    sendJson(res, 401, { authorized: false, error: 'Authentication required.' });
    return;
  }

  const cfg = loadConfig();
  const apiKey = (process.env.FIREBASE_WEB_API_KEY || cfg.apiKey || '').trim();
  const projectId = (process.env.FIREBASE_PROJECT_ID || cfg.projectId || '').trim();
  const databaseId = (
    process.env.FIREBASE_DATABASE_ID ||
    cfg.firestoreDatabaseId ||
    '(default)'
  ).trim();
  const allowedAdminEmail = getAuthorizedAdminEmail();

  if (!apiKey) {
    sendJson(res, 500, {
      authorized: false,
      error: 'Administrator verification service is not configured.',
    });
    return;
  }

  try {
    const identity = await verifyIdToken(token, apiKey);
    if (!identity) {
      sendJson(res, 401, { authorized: false, error: 'Invalid or expired session token.' });
      return;
    }

    if (identity.disabled) {
      sendJson(res, 403, { authorized: false, error: 'Administrator account is disabled.' });
      return;
    }

    if (!identity.emailVerified) {
      sendJson(res, 403, {
        authorized: false,
        error: 'Administrator email address must be verified before accessing the control centre.',
      });
      return;
    }

    if (identity.email !== allowedAdminEmail) {
      sendJson(res, 403, {
        authorized: false,
        error: 'Access denied. This workspace is restricted to the authorized Premier Collection administrator.',
      });
      return;
    }

    let profileStatus: 'active' | 'suspended' | 'disabled' | 'missing' | 'unreachable' = 'unreachable';
    if (projectId) {
      profileStatus = await fetchAdminProfileStatus(projectId, databaseId, identity.uid, token);
      if (profileStatus === 'suspended' || profileStatus === 'disabled') {
        sendJson(res, 403, {
          authorized: false,
          error: `Administrator profile is ${profileStatus}.`,
        });
        return;
      }
    }

    sendJson(res, 200, {
      authorized: true,
      uid: identity.uid,
      email: identity.email,
      emailVerified: identity.emailVerified,
      adminProfileStatus: profileStatus,
      validSince: identity.validSince || null,
    });
  } catch (err) {
    sendJson(res, 502, {
      authorized: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to verify administrator identity with Firebase Authentication.',
    });
  }
}
