import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';

type VercelReq = IncomingMessage & {
  body?: unknown;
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

async function readJsonBody(req: VercelReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += String(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { isInitialSetup: false });
    return;
  }

  const allowedAdminEmail = (
    process.env.AUTHORIZED_ADMIN_EMAIL || 'esthernjokimbugua052@gmail.com'
  )
    .trim()
    .toLowerCase();

  const body = await readJsonBody(req);
  const candidate = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!candidate || candidate !== allowedAdminEmail) {
    sendJson(res, 200, { isInitialSetup: false });
    return;
  }

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const cfg = fs.existsSync(configPath)
      ? (JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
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

    if (!projectId) {
      sendJson(res, 200, { isInitialSetup: false });
      return;
    }

    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/system_state/admin_activation`;
    const checkRes = await fetch(url);
    if (checkRes.status === 404) {
      sendJson(res, 200, { isInitialSetup: true });
      return;
    }
    if (!checkRes.ok) {
      sendJson(res, 200, { isInitialSetup: false });
      return;
    }
    const json = (await checkRes.json().catch(() => ({}))) as {
      fields?: { activated?: { booleanValue?: boolean } };
    };
    sendJson(res, 200, { isInitialSetup: json.fields?.activated?.booleanValue !== true });
  } catch {
    sendJson(res, 200, { isInitialSetup: false });
  }
}
