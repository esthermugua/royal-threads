import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Maximize2,
  Minus,
  Plus,
  Shirt,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, GENDER_LABELS } from '../lib/assets';
import { formatMoney } from '../lib/validation';
import type { PageRoute, Product } from '../types/store';

export function ProductDetailPage({
  product,
  onNavigate,
  onAddToBag,
}: {
  product: Product | null;
  onNavigate: (route: PageRoute) => void;
  onAddToBag: (product: Product, size: string, quantity: number, colour?: string) => void;
}) {
  const gallery = useMemo(() => {
    if (!product) return [];
    const urls = [product.imageUrl, ...(product.images || [])].filter(Boolean);
    return Array.from(new Set(urls));
  }, [product]);

  const [activeImg, setActiveImg] = useState(gallery[0] || '');
  const [zoomOpen, setZoomOpen] = useState(false);
  const [size, setSize] = useState('');
  const [colour, setColour] = useState('');
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    if (product) {
      setActiveImg(product.imageUrl || product.images?.[0] || '');
      setSize(product.sizes.length === 1 ? product.sizes[0] : '');
      setColour(
        product.colours && product.colours.length === 1
          ? product.colours[0]
          : product.colours && product.colours.length > 0
            ? ''
            : 'Standard'
      );
      setQty(1);
      setSelectionError(null);
      setImgErr(false);
    }
  }, [product?.id]);

  if (!product) {
    return (
      <main className="min-h-[60vh] bg-[#F6F5F2] text-[#101010] flex items-center justify-center px-6 py-24">
        <div className="text-center max-w-md">
          <h1 className="font-editorial text-4xl mb-3">Piece Not Found</h1>
          <p className="text-sm text-[#666666] mb-8">
            This product is unavailable or has not been published.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
            className="px-7 py-3 rounded-full bg-[#101010] text-white text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
          >
            Browse Marketplace
          </button>
        </div>
      </main>
    );
  }

  const available = product.inStock && product.stockCount > 0;
  const requiresSize = product.sizes.length > 0;
  const requiresColour = Boolean(product.colours && product.colours.length > 0);
  const hasDiscount =
    typeof product.previousPrice === 'number' && product.previousPrice > product.price;
  const currency = product.currency || 'KES';

  const validateSelection = (): boolean => {
    if (requiresSize && !size) {
      setSelectionError('Please select a size before continuing.');
      return false;
    }
    if (requiresColour && !colour) {
      setSelectionError('Please select a colour before continuing.');
      return false;
    }
    setSelectionError(null);
    return true;
  };

  const handleAdd = () => {
    if (!available) return;
    if (!validateSelection()) return;
    onAddToBag(product, size || 'Standard', qty, colour || 'Standard');
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1500);
  };

  const handleBuyNow = () => {
    if (!available) return;
    if (!validateSelection()) return;
    onAddToBag(product, size || 'Standard', qty, colour || 'Standard');
    onNavigate({ page: 'checkout' });
  };

  return (
    <main className="bg-[#F6F5F2] text-[#101010] py-12 lg:py-20">
      <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'shop', category: product.category })}
          className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.12em] uppercase text-[#555555] hover:text-[#101010] mb-8"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to {CATEGORY_LABELS[product.category]}</span>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="relative rounded-[24px] bg-[#EAE7E1] aspect-[3/4] overflow-hidden group shadow-[0_12px_32px_rgba(0,0,0,0.05)]">
              {!imgErr && activeImg ? (
                <>
                  <img
                    src={activeImg}
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImgErr(true)}
                    className="w-full h-full object-cover cursor-zoom-in"
                    onClick={() => setZoomOpen(true)}
                  />
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    aria-label="Zoom image"
                    className="absolute bottom-4 right-4 rounded-full flex items-center gap-1.5 bg-[#080808]/80 backdrop-blur-xs px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#D8B66D] hover:text-[#080808]"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Zoom
                  </button>
                </>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#777777]">
                  <Shirt className="w-12 h-12" strokeWidth={1.2} />
                </div>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="flex flex-wrap gap-3">
                {gallery.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => {
                      setActiveImg(url);
                      setImgErr(false);
                    }}
                    className={`h-24 w-20 rounded-[14px] overflow-hidden border transition ${
                      activeImg === url
                        ? 'border-[#101010] ring-2 ring-[#D8B66D]'
                        : 'border-black/10 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`${product.name} view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-28 rounded-[24px] bg-white border border-[#101010]/8 p-8 lg:p-10 shadow-[0_14px_40px_rgba(0,0,0,0.04)]">
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#9A7A35]">
              {CATEGORY_LABELS[product.category]}
              {product.gender ? ` · ${GENDER_LABELS[product.gender]}` : ''} ·{' '}
              {available ? 'In Stock' : 'Sold Out'}
            </p>
            <h1 className="mt-2 font-editorial text-[34px] sm:text-[40px] font-medium leading-tight">
              {product.name}
            </h1>
            <div className="mt-3 flex items-baseline gap-3">
              <p className="text-2xl font-semibold tabular-nums">
                {formatMoney(product.price, currency)}
              </p>
              {hasDiscount && (
                <p className="text-sm text-[#777777] line-through tabular-nums">
                  {formatMoney(product.previousPrice!, currency)}
                </p>
              )}
            </div>

            <p className="mt-6 text-sm text-[#555555] leading-relaxed whitespace-pre-line">
              {product.description}
            </p>

            {requiresColour && (
              <div className="mt-7">
                <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#333333] mb-3">
                  Select Colour *
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.colours!.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setColour(c);
                        setSelectionError(null);
                      }}
                      className={`px-4 py-2 rounded-full text-xs font-medium border transition-colors ${
                        colour === c
                          ? 'border-[#101010] bg-[#101010] text-[#D8B66D]'
                          : 'border-[#D4D0C7] text-[#333333] hover:border-[#D8B66D]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {requiresSize && (
              <div className="mt-7">
                <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#333333] mb-3">
                  Select Size *
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSize(s);
                        setSelectionError(null);
                      }}
                      className={`px-4 py-2.5 rounded-full text-xs font-medium border transition-colors min-w-[48px] ${
                        size === s
                          ? 'border-[#101010] bg-[#101010] text-white'
                          : 'border-[#D4D0C7] text-[#333333] hover:border-[#D8B66D]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectionError && (
              <p className="mt-4 rounded-[18px] border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
                {selectionError}
              </p>
            )}

            <div className="mt-7 flex items-center justify-between border-t border-black/10 pt-5 text-sm">
              <span className="text-[#777777]">Line Total ({qty}x)</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(product.price * qty, currency)}
              </span>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <div className="inline-flex items-center rounded-full border border-[#D4D0C7] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="w-10 h-11 flex items-center justify-center hover:bg-[#F6F5F2] transition-colors"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center text-sm tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, product.stockCount), 20, q + 1))}
                  className="w-10 h-11 flex items-center justify-center hover:bg-[#F6F5F2] transition-colors"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!available}
                onClick={handleAdd}
                className="flex-1 h-11 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:bg-[#DDD9D0] disabled:text-[#777777] transition-colors flex items-center justify-center gap-2"
              >
                {added && <Check className="w-4 h-4" />}
                <span>{!available ? 'Sold Out' : added ? 'Added to Bag' : 'Add to Bag'}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={!available}
              onClick={handleBuyNow}
              className="mt-3 w-full h-11 rounded-full bg-[#101010] text-white text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#191919] disabled:bg-[#DDD9D0] disabled:text-[#777777] transition-colors"
            >
              Proceed to Checkout
            </button>

            <p className="mt-5 text-xs text-[#777777] tabular-nums">
              {available
                ? `${product.stockCount} available in current stock.`
                : 'Currently unavailable.'}
            </p>

            {(product.material || product.careInstructions) && (
              <div className="mt-6 space-y-3 border-t border-black/10 pt-5 text-xs">
                {product.material && (
                  <div>
                    <p className="font-semibold uppercase tracking-[0.16em] text-[#101010]">
                      Material
                    </p>
                    <p className="mt-1 text-[#666666] leading-relaxed">{product.material}</p>
                  </div>
                )}
                {product.careInstructions && (
                  <div>
                    <p className="font-semibold uppercase tracking-[0.16em] text-[#101010]">
                      Care Instructions
                    </p>
                    <p className="mt-1 text-[#666666] leading-relaxed">
                      {product.careInstructions}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {zoomOpen && activeImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom view"
            className="absolute top-6 right-6 p-2 rounded-full text-white/80 hover:text-[#D8B66D] hover:bg-white/10 transition-colors"
          >
            <X className="w-7 h-7" />
          </button>
          <img
            src={activeImg}
            alt={product.name}
            className="max-h-[90vh] max-w-[90vw] rounded-[20px] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </main>
  );
}
