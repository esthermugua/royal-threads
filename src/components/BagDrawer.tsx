import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatMoney } from '../lib/validation';
import type { BagLineItem, PageRoute } from '../types/store';

interface BagDrawerProps {
  open: boolean;
  onClose: () => void;
  items: BagLineItem[];
  onUpdateQty: (itemId: string, quantity: number) => void;
  onRemoveItem: (itemId: string) => void;
  onNavigate: (route: PageRoute) => void;
}

export function BagDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onNavigate,
}: BagDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + (item.product?.price ?? 0) * item.quantity,
    0
  );
  const currency = items.find((i) => i.product?.currency)?.product?.currency || 'KES';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full max-w-[440px] h-full bg-[#0C0C0C] border-l border-white/12 flex flex-col text-white">
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#D8B66D]" strokeWidth={1.6} />
            <h2 className="font-editorial text-[24px] font-medium">
              Shopping Bag
            </h2>
            <span className="text-xs text-[#9A9A9A] tabular-nums">
              ({items.reduce((sum, i) => sum + i.quantity, 0)})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="p-2 text-white/80 hover:text-[#D8B66D] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag
                className="w-10 h-10 text-[#D8B66D]/50 mb-4"
                strokeWidth={1.2}
              />
              <h3 className="font-editorial text-2xl text-white mb-2">
                Your Bag Is Empty
              </h3>
              <p className="text-sm text-[#9A9A9A] max-w-xs mb-8 leading-relaxed">
                Explore our departments to add shirts, trousers, suits, and
                footwear to your bag.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate({ page: 'shop', filter: 'all' });
                }}
                className="px-7 py-3 bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.15em] uppercase hover:bg-[#E5C98B] transition-colors"
              >
                Explore Catalogue
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-white/10">
              {items.map((item) => (
                <li key={item.id} className="py-5 flex gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate({ page: 'product', productId: item.productId });
                    }}
                    className="w-20 h-24 bg-[#1A1A1A] shrink-0 overflow-hidden"
                  >
                    {item.product?.imageUrl ? (
                      <img
                        src={item.product.imageUrl}
                        alt={item.product.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#666666]">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                    )}
                  </button>

                  <div className="flex-1 min-w-0 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigate({ page: 'product', productId: item.productId });
                        }}
                        className="font-editorial text-[19px] text-white hover:text-[#D8B66D] text-left leading-tight truncate"
                      >
                        {item.product?.name || 'Catalogue Piece'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`Remove ${item.product?.name || 'item'}`}
                        className="p-1 text-[#888888] hover:text-[#E08A8A]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#9A9A9A] mt-1">
                      Size: {item.size}
                      {item.colour && item.colour !== 'Standard' ? ` · ${item.colour}` : ''}
                    </p>
                    <div className="mt-auto pt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-white/20">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center text-white/80 hover:text-[#D8B66D]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center text-white/80 hover:text-[#D8B66D]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-white">
                        {item.product
                          ? formatMoney(
                              item.product.price * item.quantity,
                              item.product.currency
                            )
                          : '—'}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="px-6 py-6 border-t border-white/10 bg-[#080808]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs tracking-[0.12em] uppercase text-[#A8A8A8]">
                Subtotal
              </span>
              <span className="text-lg font-semibold tabular-nums text-white">
                {formatMoney(subtotal, currency)}
              </span>
            </div>
            <p className="text-xs text-[#888888] mb-5">
              Delivery details, payment method, and WhatsApp notifications are confirmed
              at checkout.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate({ page: 'checkout' });
                }}
                className="w-full py-3.5 bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E5C98B] transition-colors"
              >
                Proceed to Checkout
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 border border-white/20 text-white text-xs font-medium tracking-[0.14em] uppercase hover:border-[#D8B66D] hover:text-[#D8B66D] transition-colors"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
