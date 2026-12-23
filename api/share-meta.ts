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
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
}

interface FirestoreDoc {
  name?: string;
  fields?: Record<string, FirestoreFieldValue>;
}

type VercelReq = IncomingMessage & {
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
};

const DEFAULT_TITLE = "PREMIER COLLECTION | Men's Fashion Store";
const DEFAULT_SEO_TITLE = "PREMIER COLLECTION | Men's Clothing, Footwear & Accessories";
const DEFAULT_DESCRIPTION =
  "Discover men's clothing, footwear and accessories at PREMIER COLLECTION. Style. Quality. Confidence.";
const DEFAULT_SEO_DESCRIPTION =
  "Shop men's clothing, footwear and accessories at PREMIER COLLECTION. Discover everyday fashion, quality styles and accessories.";
const BRAND_NAME = 'PREMIER COLLECTION';
const DEFAULT_OG_IMAGE_PATH = '/og-preview.jpg';

const PRIVATE_PREFIXES = [
  '/admin',
  '/control-centre',
  '/staff',
  '/customer',
  '/account',
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/apply',
  '/staff-apply',
  '/invite',
  '/cart',
  '/checkout',
  '/track-order',
  '/api',
];

function isPrivatePath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return PRIVATE_PREFIXES.some((p) => clean === p || clean.startsWith(`${p}/`));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function readStr(fields: Record<string, FirestoreFieldValue> | undefined, key: string): string {
  const v = fields?.[key]?.stringValue;
  return typeof v === 'string' ? v : '';
}

function readNum(fields: Record<string, FirestoreFieldValue> | undefined, key: string): number {
  const f = fields?.[key];
  if (!f) return 0;
  if (typeof f.doubleValue === 'number') return f.doubleValue;
  if (typeof f.integerValue === 'string') return Number(f.integerValue) || 0;
  return 0;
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
  return 'https://premier-collection.vercel.app';
}

function toAbsoluteUrl(urlOrPath: string | undefined, baseUrl: string): string {
  if (!urlOrPath) return `${baseUrl}${DEFAULT_OG_IMAGE_PATH}`;
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  return `${baseUrl}${urlOrPath.startsWith('/') ? '' : '/'}${urlOrPath}`;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPublishedProduct(productId: string): Promise<{
  name: string;
  description: string;
  price: number;
  currency: string;
  imageUrl?: string;
} | null> {
  const cfg = loadConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID || cfg.projectId || '';
  const apiKey = process.env.FIREBASE_WEB_API_KEY || cfg.apiKey || '';
  const dbId = process.env.FIRESTORE_DATABASE_ID || cfg.firestoreDatabaseId || '(default)';
  if (!projectId || !apiKey) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/products/${encodeURIComponent(
    productId
  )}?key=${encodeURIComponent(apiKey)}`;
  const doc = (await fetchJsonWithTimeout(url)) as FirestoreDoc | null;
  if (!doc?.fields) return null;
  if (readStr(doc.fields, 'status') !== 'published') return null;

  const name = readStr(doc.fields, 'name');
  if (!name) return null;

  return {
    name,
    description: readStr(doc.fields, 'description'),
    price: readNum(doc.fields, 'price'),
    currency: readStr(doc.fields, 'currency') || 'KES',
    imageUrl: readStr(doc.fields, 'imageUrl') || undefined,
  };
}

async function fetchPublicCategory(slug: string): Promise<{
  name: string;
  subtitle?: string;
  imageUrl?: string;
} | null> {
  const cfg = loadConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID || cfg.projectId || '';
  const apiKey = process.env.FIREBASE_WEB_API_KEY || cfg.apiKey || '';
  const dbId = process.env.FIRESTORE_DATABASE_ID || cfg.firestoreDatabaseId || '(default)';
  if (!projectId || !apiKey) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/categories?pageSize=200&key=${encodeURIComponent(
    apiKey
  )}`;
  const res = (await fetchJsonWithTimeout(url)) as { documents?: FirestoreDoc[] } | null;
  const docs = res?.documents;
  if (!Array.isArray(docs)) return null;

  for (const doc of docs) {
    if (!doc.fields) continue;
    if (!doc.fields.isActive?.booleanValue) continue;
    if (readStr(doc.fields, 'slug').toLowerCase() === slug.toLowerCase()) {
      const name = readStr(doc.fields, 'name');
      if (!name) return null;
      return {
        name,
        subtitle: readStr(doc.fields, 'subtitle') || undefined,
        imageUrl: readStr(doc.fields, 'imageUrl') || undefined,
      };
    }
  }
  return null;
}

function getQueryValue(req: VercelReq, parsedUrl: URL, key: string): string {
  const qVal = req.query?.[key];
  if (typeof qVal === 'string') return qVal.trim();
  if (Array.isArray(qVal) && typeof qVal[0] === 'string') return qVal[0].trim();
  return (parsedUrl.searchParams.get(key) || '').trim();
}

export default async function handler(req: VercelReq, res: ServerResponse) {
  const baseUrl = resolveBaseUrl(req);
  const parsed = new URL(req.url || '/', baseUrl);

  const requestedPathRaw = getQueryValue(req, parsed, 'path') || parsed.pathname || '/';
  const normalizedPath = requestedPathRaw.startsWith('/') ? requestedPathRaw : `/${requestedPathRaw}`;
  const cleanPath = normalizedPath.split('?')[0].replace(/\/+$/, '') || '/';

  const categoryParam = getQueryValue(req, parsed, 'category').toLowerCase();
  const brandParam = getQueryValue(req, parsed, 'brand').toLowerCase();

  let title = DEFAULT_TITLE;
  let description = DEFAULT_DESCRIPTION;
  let ogType = 'website';
  let robots = 'index, follow';
  let canonicalUrl: string | null = `${baseUrl}${cleanPath}`;
  let ogImage: string | null = `${baseUrl}${DEFAULT_OG_IMAGE_PATH}`;

  if (isPrivatePath(cleanPath)) {
    title = `Secure Portal | ${BRAND_NAME}`;
    description = 'Private portal for PREMIER COLLECTION accounts and store operations.';
    robots = 'noindex, nofollow, noarchive';
    canonicalUrl = null;
    ogImage = null;
  } else if (cleanPath === '/categories') {
    title = `Men's Fashion Categories | ${BRAND_NAME}`;
    description =
      "Explore t-shirts, polo shirts, shirts, jeans, trousers, hoodies, jackets, sneakers, shoes, sandals, watches, belts, wallets, bags, caps, and more at PREMIER COLLECTION.";
  } else if (cleanPath === '/about') {
    title = `About ${BRAND_NAME} | Men's Fashion Store`;
    description =
      'Learn about PREMIER COLLECTION — a complete men’s fashion store for everyday and formal style. Style. Quality. Confidence.';
  } else if (cleanPath === '/contact') {
    title = `Contact Us | ${BRAND_NAME}`;
    description =
      'Contact PREMIER COLLECTION for sizing guidance, order inquiries, availability checks, and WhatsApp customer support.';
  } else if (cleanPath === '/privacy') {
    title = `Privacy Policy | ${BRAND_NAME}`;
    description = 'Read how PREMIER COLLECTION protects customer data, account security, and order details.';
  } else if (cleanPath === '/terms') {
    title = `Terms & Conditions | ${BRAND_NAME}`;
    description = 'Review the terms and conditions for browsing and ordering from PREMIER COLLECTION.';
  } else if (cleanPath === '/returns') {
    title = `Returns & Refunds | ${BRAND_NAME}`;
    description = 'Understand the PREMIER COLLECTION return, exchange, and refund process for unworn menswear, footwear, and accessories.';
  } else if (cleanPath === '/shop') {
    const qs = new URLSearchParams();
    if (categoryParam) qs.set('category', categoryParam);
    if (brandParam) qs.set('brand', brandParam);
    canonicalUrl = `${baseUrl}/shop${qs.toString() ? `?${qs.toString()}` : ''}`;

    if (categoryParam) {
      const cat = await fetchPublicCategory(categoryParam);
      const label = cat?.name || categoryParam.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      title = `${label} | ${BRAND_NAME}`;
      description = truncateText(
        `Shop men's ${label.toLowerCase()} at ${BRAND_NAME}. ${cat?.subtitle || DEFAULT_DESCRIPTION}`,
        158
      );
      if (cat?.imageUrl) ogImage = toAbsoluteUrl(cat.imageUrl, baseUrl);
    } else if (brandParam) {
      const label = brandParam.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      title = `${label} | ${BRAND_NAME}`;
      description = truncateText(
        `Explore ${label} men's clothing, footwear, and accessories at ${BRAND_NAME}.`,
        158
      );
    } else {
      title = `Shop Men's Fashion | ${BRAND_NAME}`;
      description = DEFAULT_DESCRIPTION;
    }
  } else if (cleanPath.startsWith('/product/')) {
    const productId = decodeURIComponent(cleanPath.slice('/product/'.length));
    const product = productId ? await fetchPublishedProduct(productId) : null;
    if (!product) {
      title = `Product Unavailable | ${BRAND_NAME}`;
      description = 'This product is currently unavailable or unpublished at PREMIER COLLECTION.';
      robots = 'noindex, follow';
      canonicalUrl = `${baseUrl}/shop`;
    } else {
      title = truncateText(`${product.name} | ${BRAND_NAME}`, 65);
      description = truncateText(
        product.description ||
          `${product.name} at ${BRAND_NAME} — ${product.currency} ${product.price.toLocaleString('en-KE')}.`,
        158
      );
      ogType = 'product';
      if (product.imageUrl) {
        ogImage = toAbsoluteUrl(product.imageUrl, baseUrl);
      }
    }
  }

  const pageTitle = cleanPath === '/' ? DEFAULT_SEO_TITLE : title;
  const pageDescription = cleanPath === '/' ? DEFAULT_SEO_DESCRIPTION : description;
  const headLines = [
    `<title>${escapeHtml(pageTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(pageDescription)}" />`,
    `<meta name="robots" content="${escapeHtml(robots)}" />`,
    `<meta property="og:site_name" content="${escapeHtml(BRAND_NAME)}" />`,
    `<meta property="og:locale" content="en_KE" />`,
    `<meta property="og:type" content="${escapeHtml(ogType)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    canonicalUrl ? `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />` : '',
    canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : '',
    ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : '',
    ogImage ? `<meta property="og:image:secure_url" content="${escapeHtml(ogImage)}" />` : '',
    ogImage && ogImage.endsWith('.jpg') ? `<meta property="og:image:type" content="image/jpeg" />` : '',
    ogImage ? `<meta property="og:image:alt" content="${escapeHtml(title)}" />` : '',
    ogImage && ogImage.endsWith('/og-preview.jpg')
      ? `<meta property="og:image:width" content="1376" />\n    <meta property="og:image:height" content="768" />`
      : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    ogImage ? `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />` : '',
    `<link rel="icon" type="image/svg+xml" href="${escapeHtml(baseUrl)}/favicon.svg" />`,
    `<link rel="apple-touch-icon" href="${escapeHtml(baseUrl)}/favicon.svg" />`,
    `<link rel="manifest" href="${escapeHtml(baseUrl)}/site.webmanifest" />`,
    `<meta name="theme-color" content="#080808" />`,
    !isPrivatePath(cleanPath)
      ? `<script type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': ['Organization', 'OnlineStore'],
              '@id': `${baseUrl}/#organization`,
              name: BRAND_NAME,
              slogan: 'Style. Quality. Confidence.',
              url: `${baseUrl}/`,
              image: `${baseUrl}${DEFAULT_OG_IMAGE_PATH}`,
            },
            {
              '@type': 'WebSite',
              '@id': `${baseUrl}/#website`,
              url: `${baseUrl}/`,
              name: BRAND_NAME,
              description: DEFAULT_DESCRIPTION,
              publisher: { '@id': `${baseUrl}/#organization` },
            },
          ],
        })}</script>`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  const html = `<!doctype html>
<html lang="en-KE">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${headLines}
  </head>
  <body style="background:#080808;color:#FFFFFF;font-family:Inter,Arial,sans-serif;padding:40px;text-align:center;">
    <h1 style="font-family:Georgia,serif;letter-spacing:0.15em;">${escapeHtml(BRAND_NAME)}</h1>
    <p style="color:#D8B66D;text-transform:uppercase;letter-spacing:0.2em;font-size:12px;">Men's Fashion Store</p>
    <p style="max-width:520px;margin:16px auto;color:#D4D0C7;line-height:1.6;">${escapeHtml(description)}</p>
    ${canonicalUrl ? `<p><a href="${escapeHtml(canonicalUrl)}" style="color:#D8B66D;">Visit ${escapeHtml(BRAND_NAME)}</a></p>` : ''}
  </body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', isPrivatePath(cleanPath) ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=600');
  res.statusCode = 200;
  res.end(html);
}
