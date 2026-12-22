import { useState } from 'react';
import { Shirt } from 'lucide-react';
import { getCategoryLabel } from '../lib/assets';
import { formatMoney } from '../lib/validation';
import type { Product } from '../types/store';

interface ProductCardProps {
  product: Product;
  variant?: 'light' | 'dark';
  onViewDetails: (productId: string) => void;
  onAddToBag: (product: Product, size: string, colour?: string) => void;
}

export function ProductCard({
  product,
  variant = 'light',
  onViewDetails,
  onAddToBag,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string>(
    product.sizes[0] || 'Standard'
  );
  const [selectedColour, setSelectedColour] = useState<string>(
    product.colours?.[0] || 'Standard'
  );
  const [justAdded, setJustAdded] = useState(false);

  const isLight = variant === 'light';
  const available = product.inStock && product.stockCount > 0;
  const hasDiscount =
    typeof product.previousPrice === 'number' && product.previousPrice > product.price;
  const discountPct = hasDiscount
    ? Math.round(((product.previousPrice! - product.price) / product.previousPrice!) * 100)
    : 0;

  const handleAdd = () => {
    if (!available) return;
    onAddToBag(product, selectedSize, selectedColour);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article
      className={`group flex flex-col h-full transition-transform duration-200 hover:-translate-y-0.5 ${
        isLight ? 'text-[#101010]' : 'text-white'
      }`}
    >
      <button
        type="button"
        onClick={() => onViewDetails(product.id)}
        className={`relative block w-full aspect-[3/4] overflow-hidden text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8B66D] ${
          isLight ? 'bg-[#EAE7E1]' : 'bg-[#181818]'
        }`}
        aria-label={`View details for ${product.name}`}
      >
        {!imgError && product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className={`w-full h-full flex flex-col items-center justify-center p-6 text-center ${
              isLight
                ? 'bg-gradient-to-b from-[#EDEAE4] to-[#E2DED5] text-[#666666]'
                : 'bg-gradient-to-b from-[#1A1A1A] to-[#111111] text-[#888888]'
            }`}
          >
            <Shirt className="w-8 h-8 mb-3 opacity-60" strokeWidth={1.25} />
            <span className="text-xs tracking-[0.06em]">{product.name}</span>
          </div>
        )}
        {hasDiscount && discountPct > 0 && (
          <span className="absolute top-3 left-3 bg-[#D8B66D] text-[#080808] text-[10px] font-bold tracking-[0.14em] uppercase px-2.5 py-1">
            -{discountPct}%
          </span>
        )}
        {!available && (
          <span className="absolute top-3 right-3 bg-[#080808]/85 text-white text-[10px] font-semibold tracking-[0.14em] uppercase px-2.5 py-1">
            Out of Stock
          </span>
        )}
      </button>

      <div className="pt-4 flex flex-col flex-1">
        <div
          className={`flex items-center justify-between gap-2 text-[11px] tracking-[0.08em] uppercase ${
            isLight ? 'text-[#666666]' : 'text-[#A0A0A0]'
          }`}
        >
          <span className="truncate">
            {product.brandName ? `${product.brandName} · ` : ''}
            {getCategoryLabel(product.category)}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={`shrink-0 ${
              available
                ? isLight
                  ? 'text-[#101010]'
                  : 'text-[#D8B66D]'
                : 'text-[#995555]'
            }`}
          >
            {available ? `${product.stockCount} left` : 'Sold Out'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onViewDetails(product.id)}
          className="mt-1.5 text-left font-editorial text-[21px] font-medium leading-snug hover:text-[#D8B66D] transition-colors line-clamp-1"
        >
          {product.name}
        </button>

        <div className="mt-1 flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5">
          <span
            className={`text-[15px] font-semibold tabular-nums ${
              isLight ? 'text-[#101010]' : 'text-white'
            }`}
          >
            {formatMoney(product.price, product.currency || 'KES')}
          </span>
          {hasDiscount && (
            <span
              className={`text-xs line-through tabular-nums ${
                isLight ? 'text-[#777777]' : 'text-white/45'
              }`}
            >
              {formatMoney(product.previousPrice!, product.currency || 'KES')}
            </span>
          )}
        </div>

        {product.colours && product.colours.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {product.colours.slice(0, 4).map((colour) => (
              <button
                key={colour}
                type="button"
                onClick={() => setSelectedColour(colour)}
                className={`px-2 py-0.5 text-[10px] tracking-[0.06em] uppercase border transition-colors ${
                  selectedColour === colour
                    ? isLight
                      ? 'border-[#D8B66D] bg-[#FBF7EE] text-[#101010]'
                      : 'border-[#D8B66D] text-[#D8B66D]'
                    : isLight
                      ? 'border-black/10 text-[#666666]'
                      : 'border-white/15 text-white/60'
                }`}
              >
                {colour}
              </button>
            ))}
          </div>
        )}

        {product.sizes.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {product.sizes.slice(0, 6).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setSelectedSize(size)}
                className={`px-2 py-1 text-[11px] border transition-colors min-w-[30px] ${
                  selectedSize === size
                    ? isLight
                      ? 'border-[#101010] bg-[#101010] text-white'
                      : 'border-[#D8B66D] bg-[#D8B66D] text-[#080808]'
                    : isLight
                      ? 'border-[#D5D1C8] text-[#444444] hover:border-[#101010]'
                      : 'border-white/20 text-white/75 hover:border-white'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        )}

        <div className="mt-auto pt-4 flex items-center gap-2">
          <button
            type="button"
            disabled={!available}
            onClick={handleAdd}
            className={`flex-1 py-2.5 px-3 text-[11px] font-semibold tracking-[0.12em] uppercase transition-colors whitespace-nowrap ${
              !available
                ? isLight
                  ? 'bg-[#DEDAD2] text-[#777777] cursor-not-allowed'
                  : 'bg-white/10 text-white/40 cursor-not-allowed'
                : justAdded
                  ? 'bg-[#D8B66D] text-[#080808]'
                  : isLight
                    ? 'bg-[#101010] text-white hover:bg-[#D8B66D] hover:text-[#080808]'
                    : 'bg-[#D8B66D] text-[#080808] hover:bg-[#E5C98B]'
            }`}
          >
            {!available ? 'Unavailable' : justAdded ? 'Added' : 'Add to Bag'}
          </button>
          <button
            type="button"
            onClick={() => onViewDetails(product.id)}
            className={`py-2.5 px-3.5 text-[11px] font-medium tracking-[0.1em] uppercase border transition-colors whitespace-nowrap shrink-0 ${
              isLight
                ? 'border-[#101010]/25 text-[#101010] hover:border-[#101010]'
                : 'border-white/25 text-white hover:border-[#D8B66D] hover:text-[#D8B66D]'
            }`}
          >
            View Details
          </button>
        </div>
      </div>
    </article>
  );
}
