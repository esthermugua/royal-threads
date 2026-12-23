import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

interface FirestoreFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
}

interface FirestoreDoc {
  name?: string;
  fields?: Record<string, FirestoreFieldValue>;
  updateTime?: string;
}

type VercelReq = IncomingMessage & {
  headers: Record<string, string | string[] | undefined>;
};

const DEFAULT_BASE_URL = 'https://premier-collection.vercel.app';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

function resolveBaseUrl(req: VercelReq): string {
  const canonicalEnv = process.env.CANONICAL_DOMAIN?.trim();
  if (canonicalEnv && !canonicalEnv.includes('MY_')) {
    return (/^https?:\/\//i.test(canonicalEnv)
      ? canonicalEnv
      : `https://${canonicalEnv}`
    ).replace(/\/+$/, '');
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim();
  const proto = forwardedProto || 'https';
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0]?.trim();
  if (forwardedHost) {
    return `${proto}://${forwardedHost}`.replace(/\/+$/, '');
  }
  return DEFAULT_BASE_URL;
}

function docIdFromName(name: string | undefined): string {
  if (!name) return '';
  const parts = name.split('/');
  return parts[parts.length - 1] || '';
}

function toIsoDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().slice(0, 10);
}

async function fetchJsonWithTimeout(url: string, init?: RequestInit, timeoutMs = 4500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: VercelReq, res: ServerResponse) {
  const baseUrl = resolveBaseUrl(req);
  const todayIso = new Date().toISOString().slice(0, 10);

  const entries: Array<{
    loc: string;
    lastmod?: string;
    changefreq: 'daily' | 'weekly' | 'monthly';
    priority: string;
  }> = [
    { loc: `${baseUrl}/`, lastmod: todayIso, changefreq: 'daily', priority: '1.0' },
    { loc: `${baseUrl}/shop`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/categories`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/shop?filter=new`, changefreq: 'daily', priority: '0.7' },
    { loc: `${baseUrl}/shop?filter=offers`, changefreq: 'daily', priority: '0.7' },
    { loc: `${baseUrl}/shop?filter=bestsellers`, changefreq: 'daily', priority: '0.7' },
  ];

  const cfg = loadConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID || cfg.projectId || '';
  const apiKey = process.env.FIREBASE_WEB_API_KEY || cfg.apiKey || '';
  const dbId = process.env.FIRESTORE_DATABASE_ID || cfg.firestoreDatabaseId || '(default)';

  if (projectId && apiKey) {
    const docsBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbId)}/documents`;
    const encKey = encodeURIComponent(apiKey);

    const [productsRes, categoriesRes, brandsRes] = await Promise.all([
      fetchJsonWithTimeout(`${docsBase}:runQuery?key=${encKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'products' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'published' },
              },
            },
            limit: 500,
          },
        }),
      }),
      fetchJsonWithTimeout(`${docsBase}/categories?pageSize=200&key=${encKey}`),
      fetchJsonWithTimeout(`${docsBase}/brands?pageSize=200&key=${encKey}`),
    ]);

    const catDocs = (categoriesRes as { documents?: FirestoreDoc[] } | null)?.documents;
    if (Array.isArray(catDocs)) {
      for (const doc of catDocs) {
        if (!doc.fields?.isActive?.booleanValue) continue;
        const slug = doc.fields.slug?.stringValue;
        if (!slug) continue;
        entries.push({
          loc: `${baseUrl}/shop?category=${encodeURIComponent(slug)}`,
          lastmod: toIsoDate(doc.fields.updatedAt?.timestampValue || doc.updateTime),
          changefreq: 'weekly',
          priority: '0.8',
        });
      }
    }

    const brandDocs = (brandsRes as { documents?: FirestoreDoc[] } | null)?.documents;
    if (Array.isArray(brandDocs)) {
      for (const doc of brandDocs) {
        if (!doc.fields?.isActive?.booleanValue) continue;
        const slug = doc.fields.slug?.stringValue;
        if (!slug) continue;
        entries.push({
          loc: `${baseUrl}/shop?brand=${encodeURIComponent(slug)}`,
          lastmod: toIsoDate(doc.fields.updatedAt?.timestampValue || doc.updateTime),
          changefreq: 'weekly',
          priority: '0.7',
        });
      }
    }

    if (Array.isArray(productsRes)) {
      for (const row of productsRes) {
        const doc = (row as { document?: FirestoreDoc })?.document;
        if (!doc?.fields) continue;
        if (doc.fields.status?.stringValue !== 'published') continue;
        const id = docIdFromName(doc.name);
        if (!id) continue;
        entries.push({
          loc: `${baseUrl}/product/${encodeURIComponent(id)}`,
          lastmod: toIsoDate(doc.fields.updatedAt?.timestampValue || doc.updateTime),
          changefreq: 'weekly',
          priority: '0.8',
        });
      }
    }
  }

  entries.push(
    { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/contact`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/returns`, changefreq: 'monthly', priority: '0.4' },
    { loc: `${baseUrl}/privacy`, changefreq: 'monthly', priority: '0.3' },
    { loc: `${baseUrl}/terms`, changefreq: 'monthly', priority: '0.3' }
  );

  const xmlNodes = entries.map((e) => {
    const parts = [
      `    <loc>${escapeXml(e.loc)}</loc>`,
      e.lastmod ? `    <lastmod>${escapeXml(e.lastmod)}</lastmod>` : '',
      `    <changefreq>${e.changefreq}</changefreq>`,
      `    <priority>${e.priority}</priority>`,
    ].filter(Boolean);
    return `  <url>\n${parts.join('\n')}\n  </url>`;
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...xmlNodes,
    '</urlset>',
    '',
  ].join('\n');

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.statusCode = 200;
  res.end(xml);
}
