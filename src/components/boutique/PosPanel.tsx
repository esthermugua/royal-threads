import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  POS_PAYMENT_METHOD_LABELS,
  type PhysicalSaleRecord,
  type PosPaymentMethod,
  type Product,
  type StockVariantRecord,
} from '../../types/store';
import { formatMoney } from '../../lib/validation';
import { formatDateTime } from '../../lib/exportUtils';
import { RoyalThreadsLogo } from '../RoyalThreadsLogo';
import {
  buildVariantId,
  reconcileFifoAllocations,
  recordPhysicalSaleTransactional,
} from '../../lib/storeService';

interface PosPanelProps {
  products: Product[];
  variants: StockVariantRecord[];
  recentSales: PhysicalSaleRecord[];
  staffUid: string;
  staffName: string;
  canViewProfit?: boolean;
  onSaleCompleted: () => Promise<void> | void;
}

interface CartRow {
  productId: string;
  productName: string;
  size: string;
  colour: string;
  quantity: number;
  unitListPrice: number;
  discountAmount: number;
  currency: string;
  maxAvailable: number;
}

export const PosPanel: React.FC<PosPanelProps> = ({
  products,
  variants,
  recentSales,
  staffUid,
  staffName,
  canViewProfit = false,
  onSaleCompleted,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColour, setSelectedColour] = useState('Standard');
  const [qtyInput, setQtyInput] = useState(1);
  const [discountInput, setDiscountInput] = useState(0);

  const [cart, setCart] = useState<CartRow[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('mpesa');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PhysicalSaleRecord | null>(null);

  const variantMap = useMemo(() => {
    const map = new Map<string, StockVariantRecord>();
    variants.forEach((v) => map.set(v.id, v));
    return map;
  }, [variants]);

  const sellableProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status === 'archived') return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        (p.productCode || '').toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term)
      );
    });
  }, [products, searchTerm]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const availableSizes = useMemo(() => {
    if (!activeProduct) return [];
    const fromVariants = variants
      .filter((v) => v.productId === activeProduct.id)
      .map((v) => v.size);
    return Array.from(new Set([...(activeProduct.sizes || []), ...fromVariants])).filter(Boolean);
  }, [activeProduct, variants]);

  const availableColours = useMemo(() => {
    if (!activeProduct) return ['Standard'];
    const fromVariants = variants
      .filter((v) => v.productId === activeProduct.id)
      .map((v) => v.colour);
    const merged = Array.from(new Set([...(activeProduct.colours || []), ...fromVariants])).filter(
      Boolean
    );
    return merged.length > 0 ? merged : ['Standard'];
  }, [activeProduct, variants]);

  const currentVariantInfo = useMemo(() => {
    if (!activeProduct) return null;
    const size = selectedSize || availableSizes[0] || 'Standard';
    const colour = selectedColour || availableColours[0] || 'Standard';
    const vid = buildVariantId(activeProduct.id, size, colour);
    const variant = variantMap.get(vid);
    const maxAvailable = variant ? variant.availableQty : activeProduct.stockCount;
    return { size, colour, variant, maxAvailable };
  }, [activeProduct, selectedSize, selectedColour, availableSizes, availableColours, variantMap]);

  const cartTotals = useMemo(() => {
    const subtotal = cart.reduce((acc, r) => acc + r.unitListPrice * r.quantity, 0);
    const discountTotal = cart.reduce((acc, r) => acc + r.discountAmount, 0);
    const total = Math.max(0, subtotal - discountTotal);
    const itemCount = cart.reduce((acc, r) => acc + r.quantity, 0);
    const currency = cart[0]?.currency || 'KES';
    return { subtotal, discountTotal, total, itemCount, currency };
  }, [cart]);

  const handleSelectProduct = (pid: string) => {
    setSelectedProductId(pid);
    const prod = products.find((p) => p.id === pid);
    if (!prod) {
      setSelectedSize('');
      setSelectedColour('Standard');
      return;
    }
    const firstVar = variants.find((v) => v.productId === pid && v.availableQty > 0);
    setSelectedSize(firstVar?.size || prod.sizes?.[0] || 'Standard');
    setSelectedColour(firstVar?.colour || prod.colours?.[0] || 'Standard');
    setQtyInput(1);
    setDiscountInput(0);
    setError(null);
  };

  const handleAddLine = () => {
    if (!activeProduct || !currentVariantInfo) {
      setError('Select a product first.');
      return;
    }
    const qty = Math.max(1, Math.round(Number(qtyInput) || 1));
    const maxAvail = currentVariantInfo.maxAvailable;
    const existingIdx = cart.findIndex(
      (r) =>
        r.productId === activeProduct.id &&
        r.size === currentVariantInfo.size &&
        r.colour === currentVariantInfo.colour
    );
    const alreadyInCart = existingIdx >= 0 ? cart[existingIdx].quantity : 0;
    if (alreadyInCart + qty > maxAvail) {
      setError(
        maxAvail <= 0
          ? `${activeProduct.name} (${currentVariantInfo.size}, ${currentVariantInfo.colour}) is out of stock.`
          : `Only ${maxAvail} available in stock.`
      );
      return;
    }
    const grossAdd = activeProduct.price * qty;
    const cleanDiscount = Math.min(grossAdd, Math.max(0, Number(discountInput) || 0));

    if (existingIdx >= 0) {
      setCart((prev) =>
        prev.map((row, idx) =>
          idx === existingIdx
            ? {
                ...row,
                quantity: row.quantity + qty,
                discountAmount: row.discountAmount + cleanDiscount,
              }
            : row
        )
      );
    } else {
      setCart((prev) => [
        ...prev,
        {
          productId: activeProduct.id,
          productName: activeProduct.name,
          size: currentVariantInfo.size,
          colour: currentVariantInfo.colour,
          quantity: qty,
          unitListPrice: activeProduct.price,
          discountAmount: cleanDiscount,
          currency: activeProduct.currency || 'KES',
          maxAvailable: maxAvail,
        },
      ]);
    }
    setQtyInput(1);
    setDiscountInput(0);
    setError(null);
  };

  const handleUpdateCartQty = (idx: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((row, i) => {
          if (i !== idx) return row;
          const next = row.quantity + delta;
          if (next <= 0) return null;
          if (next > row.maxAvailable) return row;
          const maxDisc = row.unitListPrice * next;
          return {
            ...row,
            quantity: next,
            discountAmount: Math.min(row.discountAmount, maxDisc),
          };
        })
        .filter(Boolean) as CartRow[]
    );
  };

  const handleCompleteSale = async () => {
    if (!cart.length) {
      setError('Add at least one item to record a walk-in sale.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const sale = await recordPhysicalSaleTransactional({
        items: cart.map((r) => ({
          productId: r.productId,
          size: r.size,
          colour: r.colour,
          quantity: r.quantity,
          discountAmount: r.discountAmount,
        })),
        paymentMethod,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        notes: notes.trim() || undefined,
        staffUid,
        staffName,
      });

      // Automatically reconcile FIFO only for Admin/Finance users who can read cost batches
      if (canViewProfit) {
        try {
          await reconcileFifoAllocations();
        } catch {
          // Non-blocking: admin can also reconcile later in Profit & Loss
        }
      }

      setActiveReceipt(sale);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
      await onSaleCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete walk-in sale.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Printable Receipt Modal */}
      {activeReceipt && (
        <div className="rounded-lg border border-[#D8B66D]/50 bg-[#121212] p-6 print:border-black print:bg-white print:text-black">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4 print:border-black/20">
            <div>
              <div className="mb-2">
                <RoyalThreadsLogo compact showSubtitle className="print:hidden" />
                <p className="hidden print:block font-editorial text-lg font-semibold tracking-[0.18em] text-black">
                  PREMIER COLLECTION
                </p>
                <p className="hidden print:block text-[9px] uppercase tracking-[0.24em] text-black/70">
                  Men&apos;s Fashion Store · Style. Quality. Confidence.
                </p>
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D8B66D] print:text-black">
                Boutique Receipt
              </p>
              <h3 className="mt-1 font-serif text-2xl font-medium text-white print:text-black">
                {activeReceipt.receiptNumber}
              </h3>
              <p className="mt-1 text-xs text-white/60 print:text-black/70">
                {formatDateTime(activeReceipt.createdAt)} · Served by {activeReceipt.staffName}
              </p>
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded bg-[#D8B66D] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-[#E8D39C]"
              >
                <Printer className="h-4 w-4" />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="rounded border border-white/15 px-3 py-2 text-xs text-white/80 hover:border-white/30"
              >
                Close
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-2 text-xs text-white/80 sm:grid-cols-3 print:text-black">
            <div>
              <span className="text-white/50 print:text-black/60">Payment:</span>{' '}
              {POS_PAYMENT_METHOD_LABELS[activeReceipt.paymentMethod]}
            </div>
            {activeReceipt.customerName && (
              <div>
                <span className="text-white/50 print:text-black/60">Customer:</span>{' '}
                {activeReceipt.customerName}
              </div>
            )}
            {activeReceipt.customerPhone && (
              <div>
                <span className="text-white/50 print:text-black/60">Phone:</span>{' '}
                {activeReceipt.customerPhone}
              </div>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/50 print:border-black/20 print:text-black/70">
                  <th className="py-2 pr-3 font-medium">Item</th>
                  <th className="py-2 pr-3 font-medium">Size / Colour</th>
                  <th className="py-2 pr-3 font-medium">Qty</th>
                  <th className="py-2 pr-3 font-medium">Price</th>
                  <th className="py-2 pr-3 font-medium">Discount</th>
                  <th className="py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 print:divide-black/10">
                {activeReceipt.items.map((item, idx) => (
                  <tr key={`${item.variantId}-${idx}`} className="text-white/90 print:text-black">
                    <td className="py-2 pr-3">{item.productName}</td>
                    <td className="py-2 pr-3">
                      {item.size} / {item.colour}
                    </td>
                    <td className="py-2 pr-3">{item.quantity}</td>
                    <td className="py-2 pr-3">
                      {formatMoney(item.listPrice, activeReceipt.currency)}
                    </td>
                    <td className="py-2 pr-3">
                      {item.discountAmount > 0
                        ? `-${formatMoney(item.discountAmount, activeReceipt.currency)}`
                        : '—'}
                    </td>
                    <td className="py-2 text-right font-medium">
                      {formatMoney(item.lineTotal, activeReceipt.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-col items-end gap-1 border-t border-white/10 pt-3 text-sm print:border-black/20">
            <p className="text-xs text-white/60 print:text-black/70">
              Subtotal: {formatMoney(activeReceipt.subtotal, activeReceipt.currency)}
            </p>
            {activeReceipt.discountTotal > 0 && (
              <p className="text-xs text-[#D8B66D] print:text-black">
                Discount: -{formatMoney(activeReceipt.discountTotal, activeReceipt.currency)}
              </p>
            )}
            <p className="font-serif text-xl font-medium text-white print:text-black">
              Total Paid: {formatMoney(activeReceipt.totalAmount, activeReceipt.currency)}
            </p>
          </div>
          <p className="mt-4 text-center text-[11px] uppercase tracking-[0.2em] text-white/50 print:text-black/60">
            Thank you for shopping at PREMIER COLLECTION · Style. Quality. Confidence.
          </p>
        </div>
      )}

      {/* Main Walk-In Sale Builder */}
      <div className="grid gap-6 lg:grid-cols-5 print:hidden">
        {/* Left: Product Picker */}
        <div className="space-y-4 rounded-lg border border-white/10 bg-[#121212] p-5 lg:col-span-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-medium text-white">Record Walk-In Sale</h2>
              <p className="text-xs text-white/55">
                Deducts immediately from shared online & boutique stock.
              </p>
            </div>
            <ShoppingBag className="h-5 w-5 text-[#D8B66D]" />
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search garment by name, code, or category..."
              className="w-full rounded border border-white/15 bg-[#191919] py-2 pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-white/60">Product</label>
              <select
                value={selectedProductId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              >
                <option value="">Choose a product...</option>
                {sellableProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.productCode ? ` [${p.productCode}]` : ''} — {formatMoney(p.price, p.currency)}{' '}
                    ({p.stockCount} in stock)
                  </option>
                ))}
              </select>
            </div>

            {activeProduct && (
              <>
                <div>
                  <label className="mb-1 block text-xs text-white/60">Size</label>
                  <select
                    value={selectedSize}
                    onChange={(e) => setSelectedSize(e.target.value)}
                    className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                  >
                    {(availableSizes.length > 0 ? availableSizes : ['Standard']).map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-white/60">Colour</label>
                  <select
                    value={selectedColour}
                    onChange={(e) => setSelectedColour(e.target.value)}
                    className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                  >
                    {availableColours.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-white/60">
                    Quantity (Live Available: {currentVariantInfo?.maxAvailable ?? 0})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, currentVariantInfo?.maxAvailable ?? 1)}
                    value={qtyInput}
                    onChange={(e) => setQtyInput(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-white/60">
                    Authorized Line Discount ({activeProduct.currency || 'KES'})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center justify-between gap-3 rounded border border-white/10 bg-[#191919] px-4 py-3 text-xs">
                  <div className="text-white/75">
                    Unit Price:{' '}
                    <span className="font-semibold text-white">
                      {formatMoney(activeProduct.price, activeProduct.currency)}
                    </span>
                    {currentVariantInfo?.variant && (
                      <span className="ml-3 text-[#D8B66D]">Variant tracked</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    disabled={(currentVariantInfo?.maxAvailable ?? 0) <= 0}
                    className="inline-flex items-center gap-1.5 rounded bg-[#D8B66D] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-[#E8D39C] disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add to Sale
                  </button>
                </div>
              </>
            )}
          </div>

          {error && (
            <div className="rounded border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}
        </div>

        {/* Right: Active Cart & Payment */}
        <div className="flex flex-col justify-between space-y-4 rounded-lg border border-white/10 bg-[#121212] p-5 lg:col-span-2">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-serif text-lg font-medium text-white">Current Sale Bag</h3>
              <span className="text-xs text-[#D8B66D]">{cartTotals.itemCount} item(s)</span>
            </div>

            {cart.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/45">
                No items added yet. Select a garment on the left to start a walk-in sale.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {cart.map((row, idx) => (
                  <div
                    key={`${row.productId}-${row.size}-${row.colour}`}
                    className="flex items-start justify-between gap-2 rounded border border-white/10 bg-[#191919] p-3 text-xs"
                  >
                    <div>
                      <p className="font-medium text-white">{row.productName}</p>
                      <p className="text-white/55">
                        {row.size} · {row.colour} · {formatMoney(row.unitListPrice, row.currency)}
                      </p>
                      {row.discountAmount > 0 && (
                        <p className="text-[#D8B66D]">
                          Discount: -{formatMoney(row.discountAmount, row.currency)}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleUpdateCartQty(idx, -1)}
                        className="rounded border border-white/15 p-1 text-white/70 hover:text-white"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-medium text-white">{row.quantity}</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateCartQty(idx, 1)}
                        className="rounded border border-white/15 p-1 text-white/70 hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                        className="ml-1 rounded p-1 text-red-300/70 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-3 border-t border-white/10 pt-3">
              <div>
                <label className="mb-1 block text-xs text-white/60">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PosPaymentMethod)}
                  className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  {(Object.keys(POS_PAYMENT_METHOD_LABELS) as PosPaymentMethod[]).map((method) => (
                    <option key={method} value={method}>
                      {POS_PAYMENT_METHOD_LABELS[method]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer name (optional)"
                  className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                />
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Sale note / reference (optional)"
                className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-white/10 pt-3">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-white/60">
                <span>Subtotal</span>
                <span>{formatMoney(cartTotals.subtotal, cartTotals.currency)}</span>
              </div>
              {cartTotals.discountTotal > 0 && (
                <div className="flex justify-between text-[#D8B66D]">
                  <span>Discount</span>
                  <span>-{formatMoney(cartTotals.discountTotal, cartTotals.currency)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 font-serif text-lg font-medium text-white">
                <span>Total Due</span>
                <span>{formatMoney(cartTotals.total, cartTotals.currency)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting || cart.length === 0}
              onClick={handleCompleteSale}
              className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#D8B66D] px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-black transition hover:bg-[#E8D39C] disabled:opacity-40"
            >
              <CreditCard className="h-4 w-4" />
              {submitting ? 'Completing Sale...' : 'Complete Sale & Print Receipt'}
            </button>
          </div>
        </div>
      </div>

      {/* Recent Walk-In Sales */}
      <div className="rounded-lg border border-white/10 bg-[#121212] p-5 print:hidden">
        <h3 className="font-serif text-lg font-medium text-white">Recent Walk-In Sales</h3>
        {recentSales.length === 0 ? (
          <p className="mt-3 text-xs text-white/45">No physical boutique sales recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/50">
                  <th className="py-2 pr-3 font-medium">Receipt</th>
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Items</th>
                  <th className="py-2 pr-3 font-medium">Payment</th>
                  <th className="py-2 pr-3 font-medium">Staff</th>
                  <th className="py-2 pr-3 font-medium">Total</th>
                  {canViewProfit && <th className="py-2 pr-3 font-medium">Profit (FIFO)</th>}
                  <th className="py-2 text-right font-medium">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {recentSales.slice(0, 25).map((sale) => (
                  <tr key={sale.id} className="text-white/85">
                    <td className="py-2.5 pr-3 font-medium text-[#D8B66D]">{sale.receiptNumber}</td>
                    <td className="py-2.5 pr-3 text-white/60">{formatDateTime(sale.createdAt)}</td>
                    <td className="py-2.5 pr-3">{sale.itemCount}</td>
                    <td className="py-2.5 pr-3">
                      {POS_PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                    </td>
                    <td className="py-2.5 pr-3 text-white/70">{sale.staffName}</td>
                    <td className="py-2.5 pr-3 font-medium">
                      {formatMoney(sale.totalAmount, sale.currency)}
                    </td>
                    {canViewProfit && (
                      <td className="py-2.5 pr-3">
                        {sale.fifoAllocated && typeof sale.grossProfit === 'number' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {formatMoney(sale.grossProfit, sale.currency)}
                          </span>
                        ) : (
                          <span className="text-amber-300/80">Pending FIFO</span>
                        )}
                      </td>
                    )}
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveReceipt(sale)}
                        className="rounded border border-white/15 px-2.5 py-1 text-[11px] text-white/80 hover:border-[#D8B66D] hover:text-[#D8B66D]"
                      >
                        View / Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
