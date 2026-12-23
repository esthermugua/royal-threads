import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Info,
  MessageCircle,
  Printer,
  QrCode,
  Share2,
  ShoppingBag,
  Tag,
} from 'lucide-react';
import {
  OFFICIAL_BRAND_NAME,
  OFFICIAL_BRAND_SUBTITLE,
  OFFICIAL_BRAND_TAGLINE,
  OFFICIAL_LOGO_URL,
  OFFICIAL_OG_IMAGE_PATH,
  OFFICIAL_SHARE_DESCRIPTION,
  OFFICIAL_SHARE_TITLE,
  resolveShareOrigin,
} from '../../lib/brand';
import { DEFAULT_MENS_CATEGORIES } from '../../lib/assets';
import { formatMoney } from '../../lib/validation';
import { RoyalThreadsLogo } from '../RoyalThreadsLogo';
import type { CategoryRecord, Product } from '../../types/store';

type ShareTargetType = 'home' | 'shop' | 'categories' | 'product' | 'category';

interface AdminSharingCentrePanelProps {
  products: Product[];
  categories: CategoryRecord[];
  showNotice: (text: string) => void;
}

export function AdminSharingCentrePanel({
  products,
  categories,
  showNotice,
}: AdminSharingCentrePanelProps) {
  const baseOrigin = useMemo(() => resolveShareOrigin(), []);

  const publishedProducts = useMemo(
    () => products.filter((p) => p.status === 'published'),
    [products]
  );

  const activeCategories = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; subtitle?: string; imageUrl?: string }>();
    for (const c of categories.filter((item) => item.isActive)) {
      map.set(c.slug, {
        slug: c.slug,
        name: c.name,
        subtitle: c.subtitle,
        imageUrl: c.imageUrl,
      });
    }
    for (const def of DEFAULT_MENS_CATEGORIES) {
      if (!map.has(def.slug)) {
        map.set(def.slug, {
          slug: def.slug,
          name: def.title,
          subtitle: def.subtitle,
          imageUrl: def.imageUrl,
        });
      }
    }
    return Array.from(map.values());
  }, [categories]);

  const [targetType, setTargetType] = useState<ShareTargetType>('home');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProductId && publishedProducts.length > 0) {
      setSelectedProductId(publishedProducts[0].id);
    }
  }, [publishedProducts, selectedProductId]);

  useEffect(() => {
    if (!selectedCategorySlug && activeCategories.length > 0) {
      setSelectedCategorySlug(activeCategories[0].slug);
    }
  }, [activeCategories, selectedCategorySlug]);

  const shareMeta = useMemo(() => {
    if (targetType === 'product') {
      const prod = publishedProducts.find((p) => p.id === selectedProductId);
      if (prod) {
        const url = `${baseOrigin}/product/${encodeURIComponent(prod.id)}`;
        const image = prod.imageUrl
          ? /^https?:\/\//i.test(prod.imageUrl)
            ? prod.imageUrl
            : `${baseOrigin}${prod.imageUrl.startsWith('/') ? '' : '/'}${prod.imageUrl}`
          : `${baseOrigin}${OFFICIAL_OG_IMAGE_PATH}`;
        return {
          url,
          shortLabel: `${new URL(url).host}/product/${prod.id.slice(0, 10)}${prod.id.length > 10 ? '…' : ''}`,
          title: `${prod.name} | ${OFFICIAL_BRAND_NAME}`,
          description:
            prod.description?.trim().slice(0, 155) ||
            `${prod.name} — ${formatMoney(prod.price, prod.currency)} at ${OFFICIAL_BRAND_NAME}.`,
          image,
          whatsappText: `Check out ${prod.name} (${formatMoney(prod.price, prod.currency)}) at ${OFFICIAL_BRAND_NAME}:\n${url}`,
        };
      }
    }

    if (targetType === 'category') {
      const cat = activeCategories.find((c) => c.slug === selectedCategorySlug);
      if (cat) {
        const url = `${baseOrigin}/shop?category=${encodeURIComponent(cat.slug)}`;
        const image = cat.imageUrl
          ? /^https?:\/\//i.test(cat.imageUrl)
            ? cat.imageUrl
            : `${baseOrigin}${cat.imageUrl.startsWith('/') ? '' : '/'}${cat.imageUrl}`
          : `${baseOrigin}${OFFICIAL_OG_IMAGE_PATH}`;
        return {
          url,
          shortLabel: `${new URL(url).host}/shop?category=${cat.slug}`,
          title: `${cat.name} | ${OFFICIAL_BRAND_NAME}`,
          description: `Shop men's ${cat.name.toLowerCase()} at ${OFFICIAL_BRAND_NAME}. ${cat.subtitle || OFFICIAL_SHARE_DESCRIPTION}`,
          image,
          whatsappText: `Explore ${cat.name} at ${OFFICIAL_BRAND_NAME} — ${OFFICIAL_BRAND_TAGLINE}\n${url}`,
        };
      }
    }

    if (targetType === 'shop') {
      const url = `${baseOrigin}/shop`;
      return {
        url,
        shortLabel: `${new URL(url).host}/shop`,
        title: `Shop Men's Fashion | ${OFFICIAL_BRAND_NAME}`,
        description: OFFICIAL_SHARE_DESCRIPTION,
        image: `${baseOrigin}${OFFICIAL_OG_IMAGE_PATH}`,
        whatsappText: `Shop premium men's fashion at ${OFFICIAL_BRAND_NAME} — ${OFFICIAL_BRAND_TAGLINE}\n${url}`,
      };
    }

    if (targetType === 'categories') {
      const url = `${baseOrigin}/categories`;
      return {
        url,
        shortLabel: `${new URL(url).host}/categories`,
        title: `Men's Fashion Categories | ${OFFICIAL_BRAND_NAME}`,
        description:
          "Browse formal shirts, suits, blazers, trousers, jeans, footwear, and accessories at PREMIER COLLECTION.",
        image: `${baseOrigin}${OFFICIAL_OG_IMAGE_PATH}`,
        whatsappText: `Browse men's fashion categories at ${OFFICIAL_BRAND_NAME}:\n${url}`,
      };
    }

    const url = `${baseOrigin}/`;
    return {
      url,
      shortLabel: new URL(url).host,
      title: OFFICIAL_SHARE_TITLE,
      description: OFFICIAL_SHARE_DESCRIPTION,
      image: `${baseOrigin}${OFFICIAL_OG_IMAGE_PATH}`,
      whatsappText: `${OFFICIAL_BRAND_NAME} — ${OFFICIAL_BRAND_SUBTITLE}\n${OFFICIAL_SHARE_DESCRIPTION}\n${url}`,
    };
  }, [activeCategories, baseOrigin, publishedProducts, selectedCategorySlug, selectedProductId, targetType]);

  useEffect(() => {
    let active = true;
    setQrError(null);
    QRCode.toDataURL(shareMeta.url, {
      width: 640,
      margin: 2,
      color: {
        dark: '#080808',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'H',
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) {
          setQrDataUrl('');
          setQrError('Could not generate QR code for this link.');
        }
      });
    return () => {
      active = false;
    };
  }, [shareMeta.url]);

  const copyValue = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      showNotice(`${label} copied to clipboard.`);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      showNotice('Clipboard access was blocked by the browser. Please copy manually.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareMeta.title,
          text: shareMeta.description,
          url: shareMeta.url,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await copyValue('native-fallback', shareMeta.url, 'Share link');
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const slugName =
      targetType === 'home'
        ? 'premier-collection-website-qr'
        : targetType === 'product'
          ? `premier-collection-product-qr`
          : `premier-collection-${targetType}-qr`;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${slugName}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotice('QR code PNG downloaded.');
  };

  const handlePrintPdfCard = () => {
    window.print();
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareMeta.whatsappText)}`;
  const fbDebuggerUrl = `https://developers.facebook.com/tools/debug/?q=${encodeURIComponent(shareMeta.url)}`;
  const linkedinInspectorUrl = `https://www.linkedin.com/post-inspector/inspect/${encodeURIComponent(shareMeta.url)}`;

  return (
    <div className="space-y-6">
      {/* Screen-only Admin Interface */}
      <div className="print:hidden space-y-6">
        {!OFFICIAL_LOGO_URL && (
          <div className="rounded-[20px] border border-[#D8B66D]/45 bg-[#FFF9EB] px-5 py-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-[#8C6D2F] shrink-0 mt-0.5" />
            <div className="text-xs text-[#4A3B1B] leading-relaxed">
              <p className="font-semibold text-[#101010]">
                Official Uploaded Logo File Pending
              </p>
              <p className="mt-1">
                No uploaded logo image file was found in the project yet. The site is currently using
                the existing crown monogram and campaign hero image as link-preview fallback. Once you
                upload your exact logo file into{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/5 font-mono text-[11px]">
                  /public/brand/premier-collection-logo.png
                </code>
                , every page, workplace, receipt, favicon, and preview card can switch to your exact
                unmodified image.
              </p>
            </div>
          </div>
        )}

        {/* Destination Picker & Quick Actions */}
        <div className="rounded-[24px] bg-white border border-[#101010]/10 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9A7A35]">
                Official Brand Sharing
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-medium mt-1">
                Website Sharing Centre
              </h2>
              <p className="text-xs text-[#666666] mt-1 max-w-xl">
                Share the official PREMIER COLLECTION website, specific published products, or menswear
                categories with automatic link previews and scannable QR codes.
              </p>
            </div>
            <div className="rounded-full border border-[#101010]/10 bg-[#F6F5F2] px-3.5 py-1.5 text-[11px] text-[#555555]">
              Domain: <span className="font-semibold text-[#101010]">{new URL(baseOrigin).host}</span>
            </div>
          </div>

          {/* Target Type Selector */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'home', label: 'Homepage', icon: Globe },
                { id: 'shop', label: 'Full Shop', icon: ShoppingBag },
                { id: 'categories', label: 'All Categories', icon: Tag },
                { id: 'category', label: 'Specific Category', icon: Tag },
                { id: 'product', label: 'Specific Product', icon: ShoppingBag },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = targetType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetType(opt.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#080808] text-[#D8B66D] border border-[#080808]'
                      : 'bg-[#F6F5F2] text-[#333333] border border-[#101010]/10 hover:border-[#D8B66D]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {targetType === 'product' && (
            <div className="max-w-xl">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#555555] mb-1.5">
                Choose Published Product ({publishedProducts.length})
              </label>
              {publishedProducts.length === 0 ? (
                <p className="text-xs text-[#777777]">
                  No published products available to share yet. Publish a product first.
                </p>
              ) : (
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full rounded-[14px] border border-[#D4D0C7] bg-white px-4 py-2.5 text-sm"
                >
                  {publishedProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatMoney(p.price, p.currency)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {targetType === 'category' && (
            <div className="max-w-xl">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#555555] mb-1.5">
                Choose Active Category ({activeCategories.length})
              </label>
              <select
                value={selectedCategorySlug}
                onChange={(e) => setSelectedCategorySlug(e.target.value)}
                className="w-full rounded-[14px] border border-[#D4D0C7] bg-white px-4 py-2.5 text-sm"
              >
                {activeCategories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Share URL Bar & Primary Buttons */}
          <div className="space-y-3 pt-2 border-t border-[#101010]/8">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={shareMeta.url}
                className="flex-1 rounded-[14px] border border-[#D4D0C7] bg-[#F6F5F2] px-4 py-2.5 text-sm text-[#101010] font-mono"
              />
              <button
                type="button"
                onClick={() => void copyValue('main-url', shareMeta.url, 'Website link')}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#080808] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#1C1C1C] transition-colors cursor-pointer shrink-0"
              >
                {copiedKey === 'main-url' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#D8B66D]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#D8B66D]" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.1em] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Share via WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex items-center gap-2 rounded-full border border-[#101010]/15 bg-white hover:border-[#D8B66D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#101010] transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#9A7A35]" />
                <span>Device Share</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void copyValue('short-link', shareMeta.url, 'Short share link')
                }
                className="inline-flex items-center gap-2 rounded-full border border-[#101010]/15 bg-white hover:border-[#D8B66D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#101010] transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#9A7A35]" />
                <span>Copy Short Link ({shareMeta.shortLabel})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Two-Column Preview + QR Code Studio */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Link Preview Card */}
          <div className="rounded-[24px] bg-white border border-[#101010]/10 p-6 sm:p-8 shadow-sm space-y-4">
            <div>
              <h3 className="font-editorial text-xl font-medium">
                Live Link-Sharing Preview
              </h3>
              <p className="text-xs text-[#666666] mt-0.5">
                How this link is configured to appear on WhatsApp, Facebook, X, Telegram, and SMS.
              </p>
            </div>

            <div className="rounded-[18px] overflow-hidden border border-[#101010]/12 bg-[#080808] text-white">
              <div className="aspect-[1200/630] bg-[#141414] overflow-hidden relative">
                <img
                  src={shareMeta.image}
                  alt={shareMeta.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 rounded-full bg-black/75 border border-[#D8B66D]/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#D8B66D]">
                  {OFFICIAL_BRAND_NAME}
                </div>
              </div>
              <div className="p-4 space-y-1.5">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#D8B66D] truncate">
                  {new URL(shareMeta.url).host}
                </p>
                <p className="font-editorial text-lg leading-snug text-white">
                  {shareMeta.title}
                </p>
                <p className="text-xs text-white/70 leading-relaxed line-clamp-2">
                  {shareMeta.description}
                </p>
              </div>
            </div>

            <div className="rounded-[14px] bg-[#F6F5F2] border border-[#101010]/8 p-4 space-y-2.5 text-xs text-[#444444]">
              <p className="font-semibold text-[#101010]">Refresh Cached Social Previews</p>
              <p className="leading-relaxed">
                After redeploying updates to Vercel, social platforms may keep an older preview cached
                temporarily. Use these official tools to force a refresh:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href={fbDebuggerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#101010]/15 px-3.5 py-1.5 text-[11px] font-medium hover:border-[#D8B66D] transition-colors"
                >
                  <span>Facebook Debugger</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={linkedinInspectorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#101010]/15 px-3.5 py-1.5 text-[11px] font-medium hover:border-[#D8B66D] transition-colors"
                >
                  <span>LinkedIn Inspector</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          {/* Real Scannable QR Code Generator */}
          <div className="rounded-[24px] bg-white border border-[#101010]/10 p-6 sm:p-8 shadow-sm space-y-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <QrCode className="w-5 h-5 text-[#9A7A35]" />
                <h3 className="font-editorial text-xl font-medium">
                  QR Code &amp; Printable Card
                </h3>
              </div>
              <p className="text-xs text-[#666666] mt-1">
                Generated directly from the selected destination URL for posters, receipts, business
                cards, and boutique displays.
              </p>
            </div>

            <div className="flex flex-col items-center justify-center rounded-[20px] bg-[#080808] p-6 border border-[#D8B66D]/35 text-center space-y-4">
              <RoyalThreadsLogo compact showSubtitle />
              <div className="rounded-[16px] bg-white p-3.5 shadow-lg">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR code for ${shareMeta.url}`}
                    className="w-48 h-48 block"
                  />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-xs text-[#555555] px-4">
                    {qrError || 'Generating QR code…'}
                  </div>
                )}
              </div>
              <div>
                <p className="font-editorial text-sm italic text-[#D8B66D]">
                  {OFFICIAL_BRAND_TAGLINE}
                </p>
                <p className="mt-1 text-[11px] font-mono text-white/70 break-all">
                  {shareMeta.url}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handleDownloadQrPng}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#D8B66D] hover:bg-[#E8D39C] text-[#080808] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download QR PNG</span>
              </button>
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handlePrintPdfCard}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-[#101010]/20 bg-white hover:border-[#D8B66D] text-[#101010] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Print-Only Branded QR Poster Sheet */}
      <div className="hidden print:flex flex-col items-center justify-center text-center py-12 px-8 border-2 border-[#080808] rounded-xl bg-white text-[#080808] space-y-6">
        <RoyalThreadsLogo showSubtitle tone="dark" />
        <div className="space-y-1 max-w-md">
          <p className="font-editorial text-2xl font-medium">{shareMeta.title}</p>
          <p className="text-sm text-[#444444]">{shareMeta.description}</p>
        </div>
        {qrDataUrl && (
          <div className="p-4 border border-[#080808]/20 rounded-lg bg-white">
            <img
              src={qrDataUrl}
              alt={`QR code for ${shareMeta.url}`}
              className="w-64 h-64 block"
            />
          </div>
        )}
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.2em]">
            Scan to Visit Online
          </p>
          <p className="text-sm font-mono">{shareMeta.url}</p>
          <p className="pt-2 font-editorial italic text-base text-[#8C6D2F]">
            {OFFICIAL_BRAND_TAGLINE}
          </p>
        </div>
      </div>
    </div>
  );
}
