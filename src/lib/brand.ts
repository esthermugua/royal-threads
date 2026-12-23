export const OFFICIAL_BRAND_NAME = 'PREMIER COLLECTION';
export const OFFICIAL_BRAND_SUBTITLE = "MEN'S CLOTHING • FOOTWEAR • ACCESSORIES";
export const OFFICIAL_BRAND_TAGLINE = 'Style. Quality. Confidence.';
export const OFFICIAL_SITE_TITLE = "PREMIER COLLECTION | Men's Clothing, Footwear & Accessories";
export const OFFICIAL_SHARE_TITLE = "PREMIER COLLECTION | Men's Fashion Store";
export const OFFICIAL_SHARE_DESCRIPTION =
  "Discover men's clothing, footwear and accessories at PREMIER COLLECTION. Style. Quality. Confidence.";
export const OFFICIAL_SEO_DESCRIPTION =
  "Shop men's clothing, footwear and accessories at PREMIER COLLECTION. Discover everyday fashion, quality styles and accessories.";
export const OFFICIAL_PRODUCTION_URL = 'https://premier-collection.vercel.app';
export const OFFICIAL_OG_IMAGE_PATH = '/og-preview.jpg';

/**
 * Set this to '/brand/premier-collection-logo.png' once the exact uploaded
 * PREMIER COLLECTION logo file is saved into /public/brand/premier-collection-logo.png.
 * Kept null until the exact file is attached so we never render a broken image
 * or substitute a recreated mark.
 */
export const OFFICIAL_LOGO_URL: string | null = null;

/**
 * Set this to '/brand/premier-collection-watermark.png' (or OFFICIAL_LOGO_URL)
 * once the exact uploaded logo file is placed in /public/brand/.
 */
export const OFFICIAL_WORKPLACE_WATERMARK_URL: string | null = null;

/**
 * Resolves the canonical public website URL for links, sharing, and QR codes.
 * Uses VITE_CANONICAL_DOMAIN when configured, otherwise current origin if it
 * looks like a public HTTPS domain, otherwise falls back to the production URL.
 */
export function resolveShareOrigin(): string {
  const configured = (import.meta.env.VITE_CANONICAL_DOMAIN as string | undefined)?.trim();
  if (configured) {
    const withProto = /^https?:\/\//i.test(configured) ? configured : `https://${configured}`;
    return withProto.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location.origin) {
    const origin = window.location.origin.replace(/\/+$/, '');
    if (/^https?:\/\/localhost/i.test(origin) || /^https?:\/\/127\.0\.0\.1/i.test(origin)) {
      return OFFICIAL_PRODUCTION_URL;
    }
    return origin;
  }
  return OFFICIAL_PRODUCTION_URL;
}
