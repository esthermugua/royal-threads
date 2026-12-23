import { DEFAULT_MENS_CATEGORIES, getCategoryLabel } from './assets';
import type {
  BrandRecord,
  CategoryRecord,
  PageRoute,
  Product,
  StoreSettings,
} from '../types/store';

export const BRAND_NAME = 'PREMIER COLLECTION';
export const BRAND_SLOGAN = 'Style. Quality. Confidence.';
export const DEFAULT_TITLE = "PREMIER COLLECTION | Men's Clothing, Footwear & Accessories";
export const DEFAULT_DESCRIPTION =
  "Shop men's clothing, footwear and accessories at PREMIER COLLECTION. Discover everyday fashion, quality styles and accessories.";
export const DEFAULT_SHARE_TITLE = "PREMIER COLLECTION | Men's Fashion Store";
export const DEFAULT_SHARE_DESCRIPTION =
  "Discover men's clothing, footwear and accessories at PREMIER COLLECTION. Style. Quality. Confidence.";
export const DEFAULT_KEYWORDS =
  "PREMIER COLLECTION, PREMIER COLLECTION Kenya, men's fashion store, men's clothing Kenya, t-shirts, polo shirts, shirts, jeans, trousers, hoodies, sweaters, jackets, coats, sneakers, formal shoes, casual shoes, sandals, watches, belts, wallets, bags, caps, socks, men's accessories";

const JSONLD_SCRIPT_ID = 'rt-structured-data';

export interface SeoStatusSummary {
  canonicalDomain: string;
  canonicalSource: 'canonical_env' | 'app_url' | 'request_host';
  isCustomDomainConfigured: boolean;
  sitemapUrl: string;
  robotsUrl: string;
  publishedProductsCount: number;
  activeCategoriesCount: number;
  activeBrandsCount: number;
  googleVerificationConfigured: boolean;
  bingVerificationConfigured: boolean;
  gaMeasurementIdConfigured: boolean;
  googleVerificationToken?: string;
  bingVerificationToken?: string;
  gaMeasurementId?: string;
}

function getBaseOrigin(): string {
  if (typeof window === 'undefined') return '';
  const configured = (import.meta.env.VITE_CANONICAL_DOMAIN as string | undefined)?.trim();
  if (configured) {
    const withProto = /^https?:\/\//i.test(configured) ? configured : `https://${configured}`;
    return withProto.replace(/\/+$/, '');
  }
  return window.location.origin.replace(/\/+$/, '');
}

function toAbsoluteUrl(urlOrPath: string | undefined, origin: string): string | undefined {
  if (!urlOrPath) return undefined;
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  if (!origin) return urlOrPath;
  return `${origin}${urlOrPath.startsWith('/') ? '' : '/'}${urlOrPath}`;
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(attr: 'name' | 'property', key: string): void {
  if (typeof document === 'undefined') return;
  const el = document.querySelector(`meta[${attr}="${key}"]`);
  if (el) el.remove();
}

function upsertCanonical(href: string | null): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!href) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(payload: Record<string, unknown> | null): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(JSONLD_SCRIPT_ID) as HTMLScriptElement | null;
  if (!payload) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('script');
    el.id = JSONLD_SCRIPT_ID;
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(payload);
}

export function applyVerificationMetaTags(opts: {
  google?: string;
  bing?: string;
}): void {
  const google = opts.google?.trim() || (import.meta.env.VITE_GOOGLE_SITE_VERIFICATION as string | undefined)?.trim();
  const bing = opts.bing?.trim() || (import.meta.env.VITE_BING_SITE_VERIFICATION as string | undefined)?.trim();

  if (google) {
    upsertMeta('name', 'google-site-verification', google);
  }
  if (bing) {
    upsertMeta('name', 'msvalidate.01', bing);
  }
}

export function isPrivateRoute(route: PageRoute): boolean {
  return (
    route.page === 'login' ||
    route.page === 'register' ||
    route.page === 'verify-email' ||
    route.page === 'forgot-password' ||
    route.page === 'reset-password' ||
    route.page === 'apply' ||
    route.page === 'invite' ||
    route.page === 'account' ||
    route.page === 'customer' ||
    route.page === 'staff' ||
    route.page === 'admin' ||
    route.page === 'cart' ||
    route.page === 'checkout' ||
    route.page === 'track-order'
  );
}

function buildBaseGraph(origin: string, settings: StoreSettings | null): Record<string, unknown>[] {
  const contactEmail = settings?.supportEmail?.trim() || '';
  const contactPhone = settings?.supportPhone?.trim() || '';

  const org: Record<string, unknown> = {
    '@type': ['Organization', 'OnlineStore'],
    '@id': `${origin}/#organization`,
    name: BRAND_NAME,
    alternateName: 'Premier Collection Kenya',
    slogan: BRAND_SLOGAN,
    url: `${origin}/`,
    areaServed: {
      '@type': 'Country',
      name: 'Kenya',
    },
    currenciesAccepted: 'KES',
  };

  if (contactEmail || contactPhone) {
    const contactPoint: Record<string, unknown> = {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      areaServed: 'KE',
    };
    if (contactEmail) contactPoint.email = contactEmail;
    if (contactPhone) contactPoint.telephone = contactPhone;
    org.contactPoint = [contactPoint];
  }

  const website: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    name: BRAND_NAME,
    url: `${origin}/`,
    inLanguage: 'en-KE',
    publisher: { '@id': `${origin}/#organization` },
  };

  return [org, website];
}

function buildBreadcrumbList(
  items: Array<{ name: string; url: string }>
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export interface ApplySeoParams {
  route: PageRoute;
  products: Product[];
  productsLoading: boolean;
  categories: CategoryRecord[];
  brands: BrandRecord[];
  settings: StoreSettings | null;
}

export function applySeoMetadata({
  route,
  products,
  productsLoading,
  categories,
  brands,
  settings,
}: ApplySeoParams): void {
  if (typeof document === 'undefined') return;

  const origin = getBaseOrigin();
  const baseGraph = buildBaseGraph(origin, settings);

  // Private, authentication, checkout, order-tracking, and staff/admin routes
  if (isPrivateRoute(route)) {
    const privateTitles: Record<string, string> = {
      login: `Sign In | ${BRAND_NAME}`,
      register: `Create Account | ${BRAND_NAME}`,
      'verify-email': `Verify Email | ${BRAND_NAME}`,
      'forgot-password': `Forgot Password | ${BRAND_NAME}`,
      'reset-password': `Reset Password | ${BRAND_NAME}`,
      apply: `Staff Application | ${BRAND_NAME}`,
      invite: `Staff Invitation | ${BRAND_NAME}`,
      account: `Account | ${BRAND_NAME}`,
      customer: `Customer Portal | ${BRAND_NAME}`,
      staff: `Staff Workplace | ${BRAND_NAME}`,
      admin: `Administrator Workplace | ${BRAND_NAME}`,
      cart: `Shopping Cart | ${BRAND_NAME}`,
      checkout: `Checkout | ${BRAND_NAME}`,
      'track-order': `Track Your Order | ${BRAND_NAME}`,
    };
    const title = privateTitles[route.page] || BRAND_NAME;
    document.title = title;
    upsertMeta('name', 'robots', 'noindex, nofollow, noarchive');
    upsertMeta(
      'name',
      'description',
      route.page === 'cart' || route.page === 'checkout' || route.page === 'track-order'
        ? `Secure ${route.page === 'cart' ? 'shopping cart' : route.page === 'checkout' ? 'checkout' : 'order tracking'} portal for ${BRAND_NAME}.`
        : `Private account portal for ${BRAND_NAME}.`
    );
    upsertCanonical(null);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:url', `${origin}${window.location.pathname}`);
    upsertMeta('name', 'twitter:title', title);
    upsertJsonLd(null);
    return;
  }

  // Public defaults
  let title = DEFAULT_TITLE;
  let description = DEFAULT_DESCRIPTION;
  let keywords = DEFAULT_KEYWORDS;
  let canonicalUrl = `${origin}/`;
  let ogType = 'website';
  let ogImage = toAbsoluteUrl('/og-preview.jpg', origin);
  let robots = 'index, follow';
  const graph: Record<string, unknown>[] = [...baseGraph];

  if (route.page === 'home') {
    title = DEFAULT_TITLE;
    description = DEFAULT_DESCRIPTION;
    canonicalUrl = `${origin}/`;
  } else if (route.page === 'categories') {
    title = `Men's Fashion Categories | ${BRAND_NAME}`;
    description =
      "Explore men's fashion categories at PREMIER COLLECTION: t-shirts, polo shirts, shirts, jeans, trousers, hoodies, jackets, sneakers, formal & casual shoes, sandals, watches, belts, wallets, bags, caps, and accessories.";
    canonicalUrl = `${origin}/categories`;
    graph.push(
      buildBreadcrumbList([
        { name: 'Home', url: `${origin}/` },
        { name: 'Categories', url: canonicalUrl },
      ])
    );
  } else if (route.page === 'shop') {
    const params = new URLSearchParams();
    if (route.category) params.set('category', route.category);
    if (route.brand) params.set('brand', route.brand);
    if (route.collection) params.set('collection', route.collection);
    if (route.filter && route.filter !== 'all') params.set('filter', route.filter);
    const qs = params.toString();
    canonicalUrl = `${origin}/shop${qs ? `?${qs}` : ''}`;

    const crumbs = [
      { name: 'Home', url: `${origin}/` },
      { name: 'Shop', url: `${origin}/shop` },
    ];

    if (route.category) {
      const catLabel = getCategoryLabel(route.category, categories);
      const catRecord = categories.find((c) => c.slug === route.category);
      const defaultCat = DEFAULT_MENS_CATEGORIES.find((c) => c.slug === route.category);
      title = `${catLabel} in Kenya | ${BRAND_NAME}`;
      description = truncateText(
        `Shop men's ${catLabel.toLowerCase()} in Kenya at ${BRAND_NAME}. ${catRecord?.subtitle || defaultCat?.subtitle || 'View live prices in KES and available sizes.'}`,
        158
      );
      keywords = `${catLabel}, men's ${catLabel.toLowerCase()} Kenya, ${BRAND_NAME}, men's fashion in Kenya`;
      if (catRecord?.imageUrl || defaultCat?.imageUrl) {
        ogImage = toAbsoluteUrl(catRecord?.imageUrl || defaultCat?.imageUrl, origin);
      }
      crumbs.push({ name: catLabel, url: canonicalUrl });
    } else if (route.brand) {
      const brandRecord = brands.find((b) => b.slug === route.brand);
      const brandLabel = brandRecord?.name || route.brand.replace(/-/g, ' ');
      title = `${brandLabel} | ${BRAND_NAME} Kenya`;
      description = truncateText(
        brandRecord?.description ||
          `Explore ${brandLabel} men's clothing and accessories available at ${BRAND_NAME} in Kenya with live KES pricing.`,
        158
      );
      keywords = `${brandLabel}, ${brandLabel} Kenya, ${BRAND_NAME}, men's clothing Kenya`;
      if (brandRecord?.logoUrl) {
        ogImage = toAbsoluteUrl(brandRecord.logoUrl, origin);
      }
      crumbs.push({ name: brandLabel, url: canonicalUrl });
    } else if (route.collection === 'royal-collection') {
      title = `The Premier Collection | ${BRAND_NAME}`;
      description =
        "Featured everyday and formal men's pieces from PREMIER COLLECTION with transparent KES pricing.";
      crumbs.push({ name: 'The Premier Collection', url: canonicalUrl });
    } else if (route.filter === 'new') {
      title = `New Arrivals — Men's Fashion | ${BRAND_NAME}`;
      description =
        "Discover the latest arrivals at PREMIER COLLECTION — t-shirts, shirts, jeans, trousers, hoodies, jackets, sneakers, shoes, and accessories.";
      crumbs.push({ name: 'New Arrivals', url: canonicalUrl });
    } else if (route.filter === 'offers') {
      title = `Special Offers & Promotions | ${BRAND_NAME}`;
      description =
        "Browse approved seasonal offers and discounted men's fashion pieces available at PREMIER COLLECTION.";
      crumbs.push({ name: 'Special Offers', url: canonicalUrl });
    } else if (route.filter === 'bestsellers') {
      title = `Best Sellers — Men's Clothing | ${BRAND_NAME}`;
      description =
        "Shop customer-favourite men's clothing, footwear, and accessories at PREMIER COLLECTION, updated from live orders.";
      crumbs.push({ name: 'Best Sellers', url: canonicalUrl });
    } else {
      title = `Shop Men's Fashion in Kenya | ${BRAND_NAME}`;
      description =
        "Browse PREMIER COLLECTION for t-shirts, polo shirts, shirts, jeans, trousers, hoodies, jackets, sneakers, shoes, sandals, watches, belts, wallets, bags, caps, and formal wear.";
    }

    graph.push(buildBreadcrumbList(crumbs));
  } else if (route.page === 'product') {
    const product = products.find((p) => p.id === route.productId) || null;
    canonicalUrl = `${origin}/product/${encodeURIComponent(route.productId)}`;

    if (!product && !productsLoading) {
      // Unpublished, archived, or nonexistent product — instruct crawlers not to index
      title = `Product Unavailable | ${BRAND_NAME}`;
      description = `This product is currently unavailable or unpublished at ${BRAND_NAME}. Explore our live men's fashion catalogue.`;
      robots = 'noindex, follow';
      canonicalUrl = `${origin}/shop`;
    } else if (product) {
      const catLabel = getCategoryLabel(product.category, categories);
      const currency = (product.currency || 'KES').toUpperCase();
      const inStock = product.inStock && product.stockCount > 0;
      const brandLabel = product.brandName?.trim() || BRAND_NAME;

      title = truncateText(`${product.name} | ${BRAND_NAME}`, 62);
      description = truncateText(
        product.description ||
          `${product.name} (${catLabel}) by ${brandLabel} at ${BRAND_NAME} Kenya. ${inStock ? `Available now for ${currency} ${product.price.toLocaleString('en-KE')}.` : 'Currently out of stock.'}`,
        158
      );
      keywords = [
        product.name,
        catLabel,
        product.brandName || '',
        `${BRAND_NAME} Kenya`,
        "men's fashion in Kenya",
      ]
        .filter(Boolean)
        .join(', ');
      ogType = 'product';
      const gallery = [product.imageUrl, ...(product.images || [])]
        .filter(Boolean)
        .map((img) => toAbsoluteUrl(img, origin))
        .filter((img): img is string => Boolean(img));
      if (gallery[0]) {
        ogImage = gallery[0];
      }

      const productSchema: Record<string, unknown> = {
        '@type': 'Product',
        '@id': `${canonicalUrl}#product`,
        name: product.name,
        description: truncateText(product.description || product.name, 500),
        category: catLabel,
        brand: {
          '@type': 'Brand',
          name: brandLabel,
        },
        url: canonicalUrl,
        offers: {
          '@type': 'Offer',
          url: canonicalUrl,
          priceCurrency: currency,
          price: Number(product.price).toFixed(2),
          availability: inStock
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
          itemCondition: 'https://schema.org/NewCondition',
          seller: { '@id': `${origin}/#organization` },
        },
      };

      if (product.productCode) {
        productSchema.sku = product.productCode;
      }
      if (gallery.length > 0) {
        productSchema.image = gallery;
      }
      if (product.material) {
        productSchema.material = product.material;
      }

      graph.push(productSchema);
      graph.push(
        buildBreadcrumbList([
          { name: 'Home', url: `${origin}/` },
          { name: 'Shop', url: `${origin}/shop` },
          { name: catLabel, url: `${origin}/shop?category=${encodeURIComponent(product.category)}` },
          { name: product.name, url: canonicalUrl },
        ])
      );
    }
  } else if (route.page === 'about') {
    title = `About ${BRAND_NAME} | Men's Fashion Store`;
    description =
      'Learn about PREMIER COLLECTION — a complete men’s fashion store for everyday and formal style. Style. Quality. Confidence.';
    canonicalUrl = `${origin}/about`;
    graph.push(
      buildBreadcrumbList([
        { name: 'Home', url: `${origin}/` },
        { name: 'About', url: canonicalUrl },
      ])
    );
  } else if (route.page === 'contact') {
    title = `Contact Us | ${BRAND_NAME} Kenya`;
    description =
      'Get in touch with PREMIER COLLECTION for sizing guidance, order inquiries, availability checks, and WhatsApp customer support across Kenya.';
    canonicalUrl = `${origin}/contact`;
    graph.push(
      buildBreadcrumbList([
        { name: 'Home', url: `${origin}/` },
        { name: 'Contact', url: canonicalUrl },
      ])
    );
  } else if (route.page === 'privacy') {
    title = `Privacy Policy | ${BRAND_NAME}`;
    description =
      'Read how PREMIER COLLECTION handles customer data, account security, order details, and optional analytics consent.';
    canonicalUrl = `${origin}/privacy`;
  } else if (route.page === 'terms') {
    title = `Terms & Conditions | ${BRAND_NAME}`;
    description =
      'Review the terms and conditions for browsing, purchasing, and maintaining an account with PREMIER COLLECTION.';
    canonicalUrl = `${origin}/terms`;
  } else if (route.page === 'returns') {
    title = `Returns & Refunds | ${BRAND_NAME}`;
    description =
      'Understand the PREMIER COLLECTION return, exchange, and refund process for unworn men’s clothing, footwear, and accessories.';
    canonicalUrl = `${origin}/returns`;
  }

  document.title = title;
  upsertMeta('name', 'description', description);
  upsertMeta('name', 'keywords', keywords);
  upsertMeta('name', 'robots', robots);
  upsertCanonical(canonicalUrl);

  const socialTitle = route.page === 'home' ? DEFAULT_SHARE_TITLE : title;
  const socialDesc = route.page === 'home' ? DEFAULT_SHARE_DESCRIPTION : description;

  // OpenGraph
  upsertMeta('property', 'og:site_name', BRAND_NAME);
  upsertMeta('property', 'og:locale', 'en_KE');
  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:title', socialTitle);
  upsertMeta('property', 'og:description', socialDesc);
  upsertMeta('property', 'og:url', canonicalUrl);
  if (ogImage) {
    upsertMeta('property', 'og:image', ogImage);
    upsertMeta('property', 'og:image:alt', socialTitle);
  }

  // Twitter / X
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', socialTitle);
  upsertMeta('name', 'twitter:description', socialDesc);
  if (ogImage) {
    upsertMeta('name', 'twitter:image', ogImage);
  }

  // Optional clean cleanup if private tags aren't needed
  if (!ogImage) {
    removeMeta('property', 'og:image');
    removeMeta('property', 'og:image:alt');
    removeMeta('name', 'twitter:image');
  }

  upsertJsonLd({
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}
