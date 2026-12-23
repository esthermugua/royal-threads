export const OFFICIAL_BRAND_NAME = 'PREMIER COLLECTION';
export const OFFICIAL_BRAND_SUBTITLE = "MEN'S FASHION STORE";
export const OFFICIAL_BRAND_TAGLINE = 'Style. Quality. Confidence.';
export const OFFICIAL_SITE_TITLE = "PREMIER COLLECTION | Men's Fashion Store";
export const OFFICIAL_SHARE_DESCRIPTION =
  "PREMIER COLLECTION — men's fashion store for everyday and formal style. Quality clothing, footwear, and accessories. Style. Quality. Confidence.";
export const OFFICIAL_PRODUCTION_URL = 'https://royal-threads-hub.vercel.app';
export const OFFICIAL_OG_IMAGE_PATH = '/og-preview.jpg';

/**
 * Set this to '/brand/premier-collection-logo.png' once the user's exact uploaded
 * PREMIER COLLECTION logo file is saved into /public/brand/premier-collection-logo.png.
 * Kept null until the exact file is provided so we never render a broken image
 * or substitute a recreated mark.
 */
export const OFFICIAL_LOGO_URL: string | null = null;

/**
 * Set this to '/brand/premier-collection-watermark.png' (or the same path as
 * OFFICIAL_LOGO_URL) once the exact uploaded white-and-gold logo file is placed
 * in /public/brand/. Used by WorkplaceWatermark across Admin, Staff, and Customer
 * workplaces without stretching, cropping, or substituting another image.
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
