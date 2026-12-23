import { ArrowRight, Minus, Plus, Shirt, ShoppingBag, Trash2 } from 'lucide-react';
import { formatMoney } from '../lib/validation';
import type { BagLineItem, PageRoute } from '../types/store';

export function CartPage({
  items,
  onUpdateQty,
  onRemoveItem,
  onNavigate,
}: {
  items: BagLineItem[];
  onUpdateQty: (itemId: string, quantity: number) => void;
  onRemoveItem: (itemId: string) => void;
  onNavigate: (route: PageRoute) => void;
}) {
  const populated = items.filter((item) => item.product);
  const currency = populated[0]?.product?.currency || 'KES';
  const subtotal = populated.reduce(
    (sum, item) => sum + (item.product?.price ?? 0) * item.quantity,
    0
  );
  const hasStockIssue = populated.some(
    (item) =>
      !item.product?.inStock ||
      (item.product?.stockCount ?? 0) < item.quantity
  );

  return (
    <main className="min-h-[70vh] bg-[#F6F5F2] text-[#101010] py-12 lg:py-20">
      <div className="max-w-[1200px] mx-auto px-6 lg:px-10">
        <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#9A7A35] mb-2">
          PREMIER COLLECTION
        </p>
        <h1 className="font-editorial text-[38px] sm:text-[48px] font-medium leading-tight mb-8">
          Shopping Cart
        </h1>

        {populated.length === 0 ? (
          <div className="rounded-[24px] bg-white border border-[#101010]/10 p-12 text-center shadow-[0_10px_32px_rgba(0,0,0,0.04)]">
            <ShoppingBag className="w-10 h-10 text-[#9A7A35] mx-auto mb-4" strokeWidth={1.3} />
            <h2 className="font-editorial text-3xl mb-2">Your cart is empty</h2>
            <p className="text-sm text-[#666666] max-w-md mx-auto mb-7">
              Explore our curated menswear collection and add pieces in your preferred size and colour.
            </p>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
              className="inline-flex items-center gap-2 rounded-full bg-[#101010] px-7 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
            >
              <span>Browse Shop</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-4">
              {populated.map((item) => {
                const prod = item.product!;
                const outOfStock = !prod.inStock || prod.stockCount <= 0;
                const exceedsStock = prod.stockCount < item.quantity;
                return (
                  <div
                    key={item.id}
                    className="flex gap-5 rounded-[22px] bg-white border border-[#101010]/10 p-4 sm:p-5 shadow-[0_8px_24px_rgba(0,0,0,0.04)]"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'product', productId: prod.id })}
                      className="h-28 w-24 shrink-0 overflow-hidden rounded-[16px] bg-[#EAE7E1]"
                    >
                      {prod.imageUrl ? (
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#777777]">
                          <Shirt className="w-6 h-6" strokeWidth={1.3} />
                        </div>
                      )}
                    </button>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onNavigate({ page: 'product', productId: prod.id })}
                            className="font-editorial text-xl font-medium text-left hover:text-[#9A7A35] transition-colors truncate block max-w-full"
                          >
                            {prod.name}
                          </button>
                          <p className="text-xs text-[#666666] mt-0.5">
                            Size: {item.size}
                            {item.colour && item.colour !== 'Standard' ? ` · Colour: ${item.colour}` : ''}
                          </p>
                          {(outOfStock || exceedsStock) && (
                            <p className="mt-1.5 text-xs font-medium text-[#A84444]">
                              {outOfStock
                                ? 'Currently out of stock. Remove to continue.'
                                : `Only ${prod.stockCount} available in stock.`}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${prod.name}`}
                          className="rounded-full p-2 text-[#777777] hover:bg-[#F6F5F2] hover:text-[#A84444] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded-full border border-[#D4D0C7] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="w-9 h-9 flex items-center justify-center hover:bg-[#F6F5F2]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-9 text-center text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= Math.min(20, Math.max(1, prod.stockCount))}
                            onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                            aria-label="Increase quantity"
                            className="w-9 h-9 flex items-center justify-center hover:bg-[#F6F5F2] disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="text-sm font-semibold tabular-nums">
                          {formatMoney(prod.price * item.quantity, prod.currency || currency)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <aside className="lg:col-span-4 rounded-[24px] bg-white border border-[#101010]/10 p-7 shadow-[0_12px_36px_rgba(0,0,0,0.05)] space-y-5 lg:sticky lg:top-28">
              <h2 className="font-editorial text-2xl font-medium">Order Summary</h2>
              <div className="space-y-2.5 text-sm border-y border-[#101010]/10 py-4">
                <div className="flex justify-between">
                  <span className="text-[#666666]">Items</span>
                  <span className="tabular-nums">
                    {populated.reduce((s, i) => s + i.quantity, 0)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-base pt-1">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatMoney(subtotal, currency)}</span>
                </div>
              </div>
              <p className="text-xs text-[#666666] leading-relaxed">
                Delivery fees and payment options are confirmed during checkout based on your delivery location.
              </p>
              {hasStockIssue && (
                <p className="rounded-[16px] border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
                  Please adjust quantities or remove out-of-stock items before checking out.
                </p>
              )}
              <button
                type="button"
                disabled={hasStockIssue}
                onClick={() => onNavigate({ page: 'checkout' })}
                className="w-full rounded-full bg-[#D8B66D] py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#080808] hover:bg-[#E8D39C] disabled:bg-[#DDD9D0] disabled:text-[#777777] transition-colors"
              >
                Proceed to Checkout
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
                className="w-full rounded-full border border-[#101010]/15 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#101010] hover:border-[#D8B66D] transition-colors"
              >
                Continue Shopping
              </button>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
