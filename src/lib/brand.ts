export const OFFICIAL_BRAND_NAME = 'ROYAL THREADS';
export const OFFICIAL_BRAND_SUBTITLE = "MEN'S FASHION HOUSE";
export const OFFICIAL_BRAND_TAGLINE = 'Wear Confidence. Wear Royalty.';
export const OFFICIAL_SITE_TITLE = "ROYAL THREADS | Men's Fashion House";
export const OFFICIAL_SHARE_DESCRIPTION =
  "Discover premium men's fashion at ROYAL THREADS — your destination for style, confidence and royalty.";
export const OFFICIAL_PRODUCTION_URL = 'https://royal-threads-hub.vercel.app';
export const OFFICIAL_OG_IMAGE_PATH = '/og-preview.jpg';

/**
 * Set this to '/brand/royal-threads-logo.png' once the user's exact uploaded
 * logo image file is saved into /public/brand/royal-threads-logo.png.
 * Kept null until the exact file is provided so we never render a broken image
 * or substitute a recreated logo.
 */
export const OFFICIAL_LOGO_URL: string | null = null;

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
