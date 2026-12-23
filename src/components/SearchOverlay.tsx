import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { CATEGORY_LABELS, DEPARTMENTS } from '../lib/assets';
import { formatMoney } from '../lib/validation';
import type { PageRoute, Product } from '../types/store';

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  products: Product[];
  onNavigate: (route: PageRoute) => void;
}

export function SearchOverlay({
  open,
  onClose,
  products,
  onNavigate,
}: SearchOverlayProps) {
  const [queryText, setQueryText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQueryText('');
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) {
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
  }, [open, onClose]);

  if (!open) return null;

  const q = queryText.trim().toLowerCase();
  const matches = q
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          CATEGORY_LABELS[p.category].toLowerCase().includes(q) ||
          (p.collection || '').toLowerCase().includes(q)
      )
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Search Premier Collection"
    >
      <div className="bg-[#0E0E0E] rounded-b-[28px] border-b border-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.65)] px-6 lg:px-12 py-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <span className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#D8B66D]">
              Search Storefront
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="p-2 rounded-full text-white/80 hover:text-[#D8B66D] hover:bg-white/[0.06] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative flex items-center rounded-full border border-white/18 bg-[#161616] focus-within:border-[#D8B66D] transition-colors px-5 py-3.5">
            <Search className="w-5 h-5 text-[#D8B66D] mr-3.5 shrink-0" strokeWidth={1.6} />
            <input
              ref={inputRef}
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search shirts, trousers, suits, shoes..."
              className="w-full bg-transparent text-base sm:text-lg font-sans text-white placeholder:text-[#777777] focus:outline-none"
            />
          </div>

          <div className="mt-8">
            {!q ? (
              <div>
                <p className="text-xs tracking-[0.14em] uppercase text-[#888888] mb-4">
                  Browse Departments
                </p>
                <div className="flex flex-wrap gap-3">
                  {DEPARTMENTS.map((dept) => (
                    <button
                      key={dept.slug}
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate({ page: 'shop', category: dept.slug });
                      }}
                      className="px-4 py-2 rounded-full border border-white/15 bg-white/[0.03] text-xs text-white/85 hover:border-[#D8B66D] hover:text-[#D8B66D] transition-colors"
                    >
                      {dept.title}
                    </button>
                  ))}
                </div>
              </div>
            ) : matches.length === 0 ? (
              <div className="py-6 text-sm text-[#9A9A9A]">
                {products.length === 0
                  ? 'No products are currently published in the catalogue. Check back shortly.'
                  : `No published pieces matched “${queryText}”. Try browsing a department above.`}
              </div>
            ) : (
              <div>
                <p className="text-xs text-[#9A9A9A] mb-4">
                  {matches.length} {matches.length === 1 ? 'result' : 'results'}
                </p>
                <ul className="divide-y divide-white/10 max-h-[50vh] overflow-y-auto">
                  {matches.slice(0, 12).map((product) => (
                    <li key={product.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigate({ page: 'product', productId: product.id });
                        }}
                        className="w-full py-3.5 rounded-[16px] flex items-center justify-between gap-4 text-left hover:bg-white/[0.05] px-3 transition-colors"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-16 rounded-[12px] object-cover bg-[#1A1A1A] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-sans text-[15px] font-medium text-white truncate">
                              {product.name}
                            </p>
                            <p className="text-xs text-[#9A9A9A] mt-0.5">
                              {CATEGORY_LABELS[product.category]} ·{' '}
                              <span className="tabular-nums text-[#D8B66D]">
                                {formatMoney(product.price, product.currency)}
                              </span>
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#D8B66D] shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="flex-1 w-full cursor-default"
        aria-label="Dismiss search backdrop"
        onClick={onClose}
      />
    </div>
  );
}
