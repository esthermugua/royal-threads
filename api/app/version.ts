import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';

type VercelRes = ServerResponse & {
  status?: (code: number) => VercelRes;
  json?: (body: unknown) => void;
};

export default function handler(_req: IncomingMessage, res: VercelRes) {
  let version = '0.0.0';
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    if (fs.existsSync(pkgPath)) {
      const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
      if (typeof parsed.version === 'string' && parsed.version.trim()) {
        version = parsed.version.trim();
      }
    }
  } catch {
    // Default version fallback
  }

  const commitSha =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GIT_COMMIT_SHA ||
    process.env.COMMIT_SHA ||
    '';

  const payload = {
    version,
    buildId: process.env.APP_BUILD_ID || (commitSha ? commitSha.slice(0, 12) : version),
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'production',
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = 200;
  res.end(JSON.stringify(payload));
}
