import fs from 'fs';
import path from 'path';
import type { Request } from 'express';
import { DEFAULT_MENS_CATEGORIES } from '../src/lib/assets.ts';

interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

export interface PublicSitemapProduct {
  id: string;
  name: string;
  slug: string;
  category: string;
  brandName?: string;
  description: string;
  price: number;
  currency: string;
  imageUrl?: string;
  inStock: boolean;
  stockCount: number;
  updatedAt?: string;
}

export interface PublicSitemapCategory {
  slug: string;
  name: string;
  subtitle?: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface PublicSitemapBrand {
  slug: string;
  name: string;
  description?: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface PublicSeoCatalog {
  products: PublicSitemapProduct[];
  categories: PublicSitemapCategory[];
  brands: PublicSitemapBrand[];
  supportEmail?: string;
  fetchedAt: number;
  source: 'firestore_rest' | 'fallback';
}

const CACHE_TTL_MS = 5 * 60 * 1000;
let cachedCatalog: PublicSeoCatalog | null = null;
let cachedFirebaseConfig: FirebaseClientConfig | null = null;

function getFirebaseConfig(): FirebaseClientConfig | null {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseClientConfig;
    if (parsed.projectId && parsed.apiKey) {
      cachedFirebaseConfig = parsed;
      return parsed;
    }
  } catch {
    // Missing or unreadable config
  }
  return null;
}

export function clearSitemapCache(): void {
  cachedCatalog = null;
}

export function resolveBaseUrl(req: Request): {
  baseUrl: string;
  canonicalSource: 'canonical_env' | 'app_url' | 'request_host';
  isCustomDomainConfigured: boolean;
} {
  const canonicalEnv = process.env.CANONICAL_DOMAIN?.trim();
  if (canonicalEnv && !canonicalEnv.includes('MY_')) {
    const normalized = (/^https?:\/\//i.test(canonicalEnv)
      ? canonicalEnv
      : `https://${canonicalEnv}`
    ).replace(/\/+$/, '');
    return {
      baseUrl: normalized,
      canonicalSource: 'canonical_env',
      isCustomDomainConfigured: true,
    };
  }

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && /^https?:\/\//i.test(appUrl) && appUrl !== 'MY_APP_URL') {
    return {
      baseUrl: appUrl.replace(/\/+$/, ''),
      canonicalSource: 'app_url',
      isCustomDomainConfigured: false,
    };
  }

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim();
  const proto = forwardedProto || req.protocol || 'https';
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0]?.trim();
  const host = forwardedHost || req.get('host') || 'localhost:3000';
  return {
    baseUrl: `${proto}://${host}`.replace(/\/+$/, ''),
    canonicalSource: 'request_host',
    isCustomDomainConfigured: false,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

type FirestoreValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
};

type FirestoreDoc = {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  updateTime?: string;
};

function readStr(fields: Record<string, FirestoreValue> | undefined, key: string): string {
  const v = fields?.[key]?.stringValue;
  return typeof v === 'string' ? v : '';
}

function readNum(fields: Record<string, FirestoreValue> | undefined, key: string): number {
  const f = fields?.[key];
  if (!f) return 0;
  if (typeof f.doubleValue === 'number') return f.doubleValue;
  if (typeof f.integerValue === 'string') return Number(f.integerValue) || 0;
  return 0;
}

function readBool(fields: Record<string, FirestoreValue> | undefined, key: string): boolean {
  return Boolean(fields?.[key]?.booleanValue);
}

function readTimestamp(
  fields: Record<string, FirestoreValue> | undefined,
  key: string,
  fallback?: string
): string | undefined {
  const raw = fields?.[key]?.timestampValue || fallback;
  if (!raw) return undefined;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

function docIdFromName(name: string | undefined): string {
  if (!name) return '';
  const parts = name.split('/');
  return parts[parts.length - 1] || '';
}

export async function fetchPublicCatalogForSitemap(
  forceRefresh = false
): Promise<PublicSeoCatalog> {
  if (!forceRefresh && cachedCatalog && Date.now() - cachedCatalog.fetchedAt < CACHE_TTL_MS) {
    return cachedCatalog;
  }

  const fb = getFirebaseConfig();
  if (!fb) {
    cachedCatalog = {
      products: [],
      categories: DEFAULT_MENS_CATEGORIES.map((c) => ({
        slug: c.slug,
        name: c.title,
        subtitle: c.subtitle,
        isActive: true,
      })),
      brands: [],
      fetchedAt: Date.now(),
      source: 'fallback',
    };
    return cachedCatalog;
  }

  const dbId = fb.firestoreDatabaseId || '(default)';
  const apiKey = encodeURIComponent(process.env.FIREBASE_WEB_API_KEY?.trim() || fb.apiKey);
  const docsBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fb.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents`;

  const timeoutMs = 4500;
  const fetchJson = async (url: string, init?: RequestInit) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (!res.ok) return null;
      return (await res.json()) as unknown;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const [productsRes, categoriesRes, brandsRes, settingsRes] = await Promise.all([
    fetchJson(`${docsBase}:runQuery?key=${apiKey}`, {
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
    fetchJson(`${docsBase}/categories?pageSize=200&key=${apiKey}`),
    fetchJson(`${docsBase}/brands?pageSize=200&key=${apiKey}`),
    fetchJson(`${docsBase}/store_settings/general?key=${apiKey}`),
  ]);

  const products: PublicSitemapProduct[] = [];
  if (Array.isArray(productsRes)) {
    for (const row of productsRes) {
      const doc = (row as { document?: FirestoreDoc })?.document;
      if (!doc?.fields) continue;
      if (readStr(doc.fields, 'status') !== 'published') continue;
      const id = docIdFromName(doc.name);
      const name = readStr(doc.fields, 'name');
      if (!id || !name) continue;
      products.push({
        id,
        name,
        slug: readStr(doc.fields, 'slug') || id,
        category: readStr(doc.fields, 'category') || 'other',
        brandName: readStr(doc.fields, 'brandName') || undefined,
        description: readStr(doc.fields, 'description'),
        price: readNum(doc.fields, 'price'),
        currency: readStr(doc.fields, 'currency') || 'KES',
        imageUrl: readStr(doc.fields, 'imageUrl') || undefined,
        inStock: readBool(doc.fields, 'inStock'),
        stockCount: readNum(doc.fields, 'stockCount'),
        updatedAt: readTimestamp(doc.fields, 'updatedAt', doc.updateTime),
      });
    }
  }

  const dynamicCategories: PublicSitemapCategory[] = [];
  const catDocs = (categoriesRes as { documents?: FirestoreDoc[] } | null)?.documents;
  if (Array.isArray(catDocs)) {
    for (const doc of catDocs) {
      if (!doc.fields) continue;
      const slug = readStr(doc.fields, 'slug');
      const name = readStr(doc.fields, 'name');
      if (!slug || !name) continue;
      dynamicCategories.push({
        slug,
        name,
        subtitle: readStr(doc.fields, 'subtitle') || undefined,
        isActive: readBool(doc.fields, 'isActive'),
        updatedAt: readTimestamp(doc.fields, 'updatedAt', doc.updateTime),
      });
    }
  }

  // Merge active Firestore categories with defaults while honoring explicitly deactivated slugs
  const inactiveSlugs = new Set(dynamicCategories.filter((c) => !c.isActive).map((c) => c.slug));
  const categoryMap = new Map<string, PublicSitemapCategory>();
  for (const c of dynamicCategories.filter((x) => x.isActive)) {
    categoryMap.set(c.slug, c);
  }
  for (const def of DEFAULT_MENS_CATEGORIES) {
    if (!categoryMap.has(def.slug) && !inactiveSlugs.has(def.slug)) {
      categoryMap.set(def.slug, {
        slug: def.slug,
        name: def.title,
        subtitle: def.subtitle,
        isActive: true,
      });
    }
  }

  const brands: PublicSitemapBrand[] = [];
  const brandDocs = (brandsRes as { documents?: FirestoreDoc[] } | null)?.documents;
  if (Array.isArray(brandDocs)) {
    for (const doc of brandDocs) {
      if (!doc.fields) continue;
      if (!readBool(doc.fields, 'isActive')) continue;
      const slug = readStr(doc.fields, 'slug');
      const name = readStr(doc.fields, 'name');
      if (!slug || !name) continue;
      brands.push({
        slug,
        name,
        description: readStr(doc.fields, 'description') || undefined,
        isActive: true,
        updatedAt: readTimestamp(doc.fields, 'updatedAt', doc.updateTime),
      });
    }
  }

  const settingsFields = (settingsRes as FirestoreDoc | null)?.fields;
  const supportEmail = readStr(settingsFields, 'supportEmail') || undefined;

  cachedCatalog = {
    products,
    categories: Array.from(categoryMap.values()),
    brands,
    supportEmail,
    fetchedAt: Date.now(),
    source: productsRes || categoriesRes || brandsRes ? 'firestore_rest' : 'fallback',
  };
  return cachedCatalog;
}

export function isPrivatePath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const prefixes = [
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
  return prefixes.some((p) => clean === p || clean.startsWith(`${p}/`));
}

/**
 * Checks the zero-PII immutable Firestore sentinel document `system_state/admin_activation`
 * via the Firestore REST API. Returns true only when initial activation has been permanently locked.
 */
export async function checkAdminActivationCompleted(): Promise<boolean> {
  const fb = getFirebaseConfig();
  if (!fb) return false;
  const dbId = fb.firestoreDatabaseId || '(default)';
  const apiKey = encodeURIComponent(process.env.FIREBASE_WEB_API_KEY?.trim() || fb.apiKey);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fb.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/system_state/admin_activation?key=${apiKey}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return false;
    const data = (await res.json()) as FirestoreDoc;
    return Boolean(data.fields?.activated?.booleanValue);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function buildRobotsTxt(baseUrl: string): string {
  return [
    '# PREMIER COLLECTION — robots.txt',
    '# Note: robots.txt directs search crawlers and does not replace authentication or security rules.',
    'User-agent: *',
    'Allow: /',
    'Allow: /shop',
    'Allow: /categories',
    'Allow: /product/',
    'Allow: /about',
    'Allow: /contact',
    'Allow: /privacy',
    'Allow: /terms',
    'Allow: /returns',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /control-centre',
    'Disallow: /control-centre/',
    'Disallow: /staff',
    'Disallow: /staff/',
    'Disallow: /customer',
    'Disallow: /customer/',
    'Disallow: /account',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /verify-email',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
    'Disallow: /apply',
    'Disallow: /staff-apply',
    'Disallow: /invite',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /track-order',
    'Disallow: /api/',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(baseUrl: string, catalog: PublicSeoCatalog): string {
  const todayIso = new Date().toISOString().slice(0, 10);
  type UrlEntry = {
    loc: string;
    lastmod?: string;
    changefreq: 'daily' | 'weekly' | 'monthly';
    priority: string;
  };

  const entries: UrlEntry[] = [
    { loc: `${baseUrl}/`, lastmod: todayIso, changefreq: 'daily', priority: '1.0' },
    { loc: `${baseUrl}/shop`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/categories`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/shop?filter=new`, changefreq: 'daily', priority: '0.7' },
    { loc: `${baseUrl}/shop?filter=offers`, changefreq: 'daily', priority: '0.7' },
    { loc: `${baseUrl}/shop?filter=bestsellers`, changefreq: 'daily', priority: '0.7' },
  ];

  for (const cat of catalog.categories) {
    entries.push({
      loc: `${baseUrl}/shop?category=${encodeURIComponent(cat.slug)}`,
      lastmod: cat.updatedAt ? cat.updatedAt.slice(0, 10) : undefined,
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  for (const brand of catalog.brands) {
    entries.push({
      loc: `${baseUrl}/shop?brand=${encodeURIComponent(brand.slug)}`,
      lastmod: brand.updatedAt ? brand.updatedAt.slice(0, 10) : undefined,
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  for (const prod of catalog.products) {
    entries.push({
      loc: `${baseUrl}/product/${encodeURIComponent(prod.id)}`,
      lastmod: prod.updatedAt ? prod.updatedAt.slice(0, 10) : undefined,
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  entries.push(
    { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/contact`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/returns`, changefreq: 'monthly', priority: '0.4' },
    { loc: `${baseUrl}/privacy`, changefreq: 'monthly', priority: '0.3' },
    { loc: `${baseUrl}/terms`, changefreq: 'monthly', priority: '0.3' }
  );

  const urlNodes = entries.map((e) => {
    const parts = [
      `    <loc>${escapeXml(e.loc)}</loc>`,
      e.lastmod ? `    <lastmod>${escapeXml(e.lastmod)}</lastmod>` : '',
      `    <changefreq>${e.changefreq}</changefreq>`,
      `    <priority>${e.priority}</priority>`,
    ].filter(Boolean);
    return `  <url>\n${parts.join('\n')}\n  </url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlNodes,
    '</urlset>',
    '',
  ].join('\n');
}

export function getVerificationAndAnalyticsEnv() {
  const google = process.env.GOOGLE_SITE_VERIFICATION?.trim() || '';
  const bing = process.env.BING_SITE_VERIFICATION?.trim() || '';
  const gaRaw =
    process.env.GA_MEASUREMENT_ID?.trim() ||
    process.env.VITE_GA_MEASUREMENT_ID?.trim() ||
    '';
  const gaMeasurementId = /^G-[A-Z0-9]{6,14}$/i.test(gaRaw) ? gaRaw : '';

  return {
    googleVerificationToken: google,
    bingVerificationToken: bing,
    gaMeasurementId,
  };
}

export function injectRouteMetaIntoHtml(
  html: string,
  pathname: string,
  query: Record<string, unknown>,
  baseUrl: string,
  catalog: PublicSeoCatalog
): string {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  let title = "PREMIER COLLECTION | Men's Clothing, Footwear & Accessories";
  let description =
    "Shop men's clothing, footwear and accessories at PREMIER COLLECTION. Discover everyday fashion, quality styles and accessories.";
  let robots = 'index, follow';
  let canonicalUrl: string | null = `${baseUrl}${cleanPath}`;
  let ogImage = `${baseUrl}/og-preview.jpg`;
  let ogType = 'website';

  if (isPrivatePath(cleanPath)) {
    title = `Secure Portal | PREMIER COLLECTION`;
    description = 'Private portal for PREMIER COLLECTION accounts and store operations.';
    robots = 'noindex, nofollow, noarchive';
    canonicalUrl = null;
  } else if (cleanPath === '/categories') {
    title = "Men's Fashion Categories | PREMIER COLLECTION";
    description =
      "Explore t-shirts, polo shirts, shirts, jeans, trousers, hoodies, jackets, sneakers, formal & casual shoes, sandals, watches, belts, wallets, bags, caps, and more at PREMIER COLLECTION.";
  } else if (cleanPath === '/about') {
    title = "About PREMIER COLLECTION | Men's Fashion Store";
    description =
      'Learn about PREMIER COLLECTION — a complete men’s fashion store for everyday and formal style. Style. Quality. Confidence.';
  } else if (cleanPath === '/contact') {
    title = 'Contact Us | PREMIER COLLECTION Kenya';
    description =
      'Get in touch with PREMIER COLLECTION for sizing guidance, order inquiries, availability checks, and WhatsApp customer support across Kenya.';
  } else if (cleanPath === '/privacy') {
    title = 'Privacy Policy | PREMIER COLLECTION';
    description =
      'Read how PREMIER COLLECTION protects customer data, account security, order details, and optional analytics preferences.';
  } else if (cleanPath === '/terms') {
    title = 'Terms & Conditions | PREMIER COLLECTION';
    description =
      'Review the terms and conditions for browsing, purchasing, and maintaining an account with PREMIER COLLECTION.';
  } else if (cleanPath === '/returns') {
    title = 'Returns & Refunds | PREMIER COLLECTION';
    description =
      'Understand the PREMIER COLLECTION return, exchange, and refund process for unworn men’s clothing, footwear, and accessories.';
  } else if (cleanPath === '/shop') {
    const category = typeof query.category === 'string' ? query.category.trim().toLowerCase() : '';
    const brand = typeof query.brand === 'string' ? query.brand.trim().toLowerCase() : '';
    const filter = typeof query.filter === 'string' ? query.filter.trim().toLowerCase() : '';
    const qs = new URLSearchParams();
    if (category) qs.set('category', category);
    if (brand) qs.set('brand', brand);
    if (filter && filter !== 'all') qs.set('filter', filter);
    canonicalUrl = `${baseUrl}/shop${qs.toString() ? `?${qs.toString()}` : ''}`;

    if (category) {
      const cat = catalog.categories.find((c) => c.slug === category);
      const label = cat?.name || category.replace(/-/g, ' ');
      title = `${label} in Kenya | PREMIER COLLECTION`;
      description = truncateText(
        `Shop men's ${label.toLowerCase()} in Kenya at PREMIER COLLECTION. ${cat?.subtitle || 'View live prices in KES and available sizes.'}`,
        158
      );
    } else if (brand) {
      const b = catalog.brands.find((x) => x.slug === brand);
      const label = b?.name || brand.replace(/-/g, ' ');
      title = `${label} | PREMIER COLLECTION Kenya`;
      description = truncateText(
        b?.description || `Explore ${label} men's clothing, footwear, and accessories at PREMIER COLLECTION Kenya.`,
        158
      );
    } else {
      title = "Shop Men's Fashion in Kenya | PREMIER COLLECTION";
      description =
        "Browse t-shirts, polo shirts, shirts, jeans, trousers, hoodies, jackets, sneakers, shoes, sandals, watches, belts, bags, caps, and formal wear at PREMIER COLLECTION.";
    }
  } else if (cleanPath.startsWith('/product/')) {
    const id = decodeURIComponent(cleanPath.slice('/product/'.length));
    const product = catalog.products.find((p) => p.id === id);
    if (!product) {
      title = 'Product Unavailable | PREMIER COLLECTION';
      description = 'This product is currently unavailable or unpublished at PREMIER COLLECTION.';
      robots = 'noindex, follow';
      canonicalUrl = `${baseUrl}/shop`;
    } else {
      title = truncateText(`${product.name} | PREMIER COLLECTION`, 62);
      description = truncateText(
        product.description ||
          `${product.name} available at PREMIER COLLECTION Kenya in ${product.currency}.`,
        158
      );
      ogType = 'product';
      if (product.imageUrl) {
        ogImage = /^https?:\/\//i.test(product.imageUrl)
          ? product.imageUrl
          : `${baseUrl}${product.imageUrl.startsWith('/') ? '' : '/'}${product.imageUrl}`;
      }
    }
  }

  // Strip existing dynamic link-preview tags so we never emit duplicates
  let output = html
    .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>\s*/gi, '')
    .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>\s*/gi, '')
    .replace(/<meta\s+property="og:image(?::alt|:width|:height|:secure_url|:type)?"\s+content="[^"]*"\s*\/?>\s*/gi, '')
    .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>\s*/gi, '')
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtmlAttr(description)}" />`
    )
    .replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${escapeHtmlAttr(robots)}" />`
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${escapeHtmlAttr(ogType)}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtmlAttr(cleanPath === '/' ? "PREMIER COLLECTION | Men's Fashion Store" : title)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtmlAttr(cleanPath === '/' ? "Discover men's clothing, footwear and accessories at PREMIER COLLECTION. Style. Quality. Confidence." : description)}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${escapeHtmlAttr(cleanPath === '/' ? "PREMIER COLLECTION | Men's Fashion Store" : title)}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${escapeHtmlAttr(cleanPath === '/' ? "Discover men's clothing, footwear and accessories at PREMIER COLLECTION. Style. Quality. Confidence." : description)}" />`
    );

  const extraHeadTags: string[] = [];
  if (canonicalUrl) {
    extraHeadTags.push(`<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`);
    extraHeadTags.push(`<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`);
  }
  if (!isPrivatePath(cleanPath) && ogImage) {
    extraHeadTags.push(`<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`);
    extraHeadTags.push(`<meta property="og:image:secure_url" content="${escapeHtmlAttr(ogImage)}" />`);
    if (/\.jpe?g(\?|$)/i.test(ogImage)) {
      extraHeadTags.push(`<meta property="og:image:type" content="image/jpeg" />`);
    } else if (/\.png(\?|$)/i.test(ogImage)) {
      extraHeadTags.push(`<meta property="og:image:type" content="image/png" />`);
    }
    extraHeadTags.push(`<meta property="og:image:alt" content="${escapeHtmlAttr(cleanPath === '/' ? "PREMIER COLLECTION — Men's Clothing, Footwear & Accessories" : title)}" />`);
    if (ogImage.endsWith('/og-preview.jpg')) {
      extraHeadTags.push(`<meta property="og:image:width" content="1376" />`);
      extraHeadTags.push(`<meta property="og:image:height" content="768" />`);
    }
    extraHeadTags.push(`<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`);
  }

  const envMeta = getVerificationAndAnalyticsEnv();
  if (envMeta.googleVerificationToken) {
    extraHeadTags.push(
      `<meta name="google-site-verification" content="${escapeHtmlAttr(envMeta.googleVerificationToken)}" />`
    );
  }
  if (envMeta.bingVerificationToken) {
    extraHeadTags.push(
      `<meta name="msvalidate.01" content="${escapeHtmlAttr(envMeta.bingVerificationToken)}" />`
    );
  }

  if (extraHeadTags.length > 0) {
    output = output.replace('</head>', `    ${extraHeadTags.join('\n    ')}\n  </head>`);
  }
  return output;
}
