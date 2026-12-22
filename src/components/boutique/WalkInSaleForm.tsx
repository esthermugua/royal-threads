import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  PackageSearch,
  ShoppingBag,
  Smartphone,
} from 'lucide-react';
import type {
  CategoryRecord,
  PhysicalSaleRecord,
  Product,
  StockVariantRecord,
} from '../../types/store';
import {
  COMMON_CLOTHING_SIZES,
  COMMON_COLOURS,
  COMMON_SHOE_SIZES,
  DEFAULT_MENS_CATEGORIES,
  mergeCategoriesWithDefaults,
} from '../../lib/assets';
import { formatPrice } from '../../lib/validation';
import {
  normalizeMpesaCode,
  recordWalkInSaleTransactional,
} from '../../lib/storeService';

interface WalkInSaleFormProps {
  products: Product[];
  variants: StockVariantRecord[];
  categories: CategoryRecord[];
  staffUid: string;
  staffName: string;
  onRecorded: (sale: PhysicalSaleRecord) => void;
}

const FOOTWEAR_SLUGS = new Set(['sneakers', 'formal-shoes', 'boots', 'loafers', 'shoes']);

export const WalkInSaleForm: React.FC<WalkInSaleFormProps> = ({
  products,
  variants,
  categories,
  staffUid,
  staffName,
  onRecorded,
}) => {
  const categoryOptions = useMemo(
    () => (categories.length ? mergeCategoriesWithDefaults(categories) : DEFAULT_MENS_CATEGORIES),
    [categories]
  );

  const [mode, setMode] = useState<'registered' | 'manual'>('registered');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<string>('formal-shirts');
  const [sizeChoice, setSizeChoice] = useState('M');
  const [customSize, setCustomSize] = useState('');
  const [colourChoice, setColourChoice] = useState('Black');
  const [customColour, setCustomColour] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [sellingPrice, setSellingPrice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'mpesa'>('cash');
  const [customerName, setCustomerName] = useState('');
  const [mpesaCode, setMpesaCode] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<PhysicalSaleRecord | null>(null);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products
      .filter((p) => p.status !== 'archived')
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.productCode || '').toLowerCase().includes(q) ||
          (p.brandName || '').toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [products, productSearch]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const isFootwear = FOOTWEAR_SLUGS.has(category);
  const sizeOptions = useMemo(() => {
    if (mode === 'registered' && selectedProduct && selectedProduct.sizes.length > 0) {
      const merged = new Set([...selectedProduct.sizes, 'Other']);
      return Array.from(merged);
    }
    return isFootwear ? COMMON_SHOE_SIZES : COMMON_CLOTHING_SIZES;
  }, [mode, selectedProduct, isFootwear]);

  const colourOptions = useMemo(() => {
    if (mode === 'registered' && selectedProduct && selectedProduct.colours && selectedProduct.colours.length > 0) {
      const merged = new Set([...selectedProduct.colours, 'Other']);
      return Array.from(merged);
    }
    return COMMON_COLOURS;
  }, [mode, selectedProduct]);

  const resolvedSize = sizeChoice === 'Other' ? customSize.trim() : sizeChoice;
  const resolvedColour = colourChoice === 'Other' ? customColour.trim() : colourChoice;

  const matchingVariant = useMemo(() => {
    if (mode !== 'registered' || !selectedProduct) return null;
    return (
      variants.find(
        (v) =>
          v.productId === selectedProduct.id &&
          v.size.toLowerCase() === resolvedSize.toLowerCase() &&
          v.colour.toLowerCase() === resolvedColour.toLowerCase()
      ) || null
    );
  }, [mode, selectedProduct, variants, resolvedSize, resolvedColour]);

  const handleSelectProduct = (prod: Product) => {
    setSelectedProductId(prod.id);
    setItemName(prod.name);
    setCategory(prod.category || 'other');
    setSellingPrice(String(prod.price || ''));
    if (prod.sizes.length > 0) setSizeChoice(prod.sizes[0]);
    if (prod.colours && prod.colours.length > 0) setColourChoice(prod.colours[0]);
    setError(null);
  };

  const totalPreview = Math.max(0, (Number(sellingPrice) || 0) * Math.max(1, Math.round(Number(quantity) || 1)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastReceipt(null);

    if (mode === 'registered' && !selectedProduct) {
      setError('Please select a boutique product, or switch to Manual Item Entry.');
      return;
    }
    if (mode === 'manual' && itemName.trim().length < 2) {
      setError('Please enter a description for the item sold.');
      return;
    }
    if (!resolvedSize) {
      setError('Please specify the item size.');
      return;
    }
    if (!resolvedColour) {
      setError('Please specify the item colour.');
      return;
    }
    const priceNum = Number(sellingPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setError('Please enter the actual selling price in KES.');
      return;
    }
    const qtyNum = Math.max(1, Math.round(Number(quantity) || 1));

    if (paymentMethod === 'mpesa') {
      if (customerName.trim().length < 2) {
        setError("Customer's full name is required for M-Pesa payments.");
        return;
      }
      const norm = normalizeMpesaCode(mpesaCode);
      if (norm.length < 6) {
        setError('Please enter a valid M-Pesa transaction code.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const sale = await recordWalkInSaleTransactional({
        mode,
        productId: mode === 'registered' ? selectedProduct?.id : undefined,
        itemName: mode === 'registered' ? selectedProduct!.name : itemName.trim(),
        category,
        size: resolvedSize,
        colour: resolvedColour,
        quantity: qtyNum,
        sellingPrice: priceNum,
        currency: selectedProduct?.currency || 'KES',
        paymentMethod,
        customerName: customerName.trim() || undefined,
        mpesaCode: paymentMethod === 'mpesa' ? mpesaCode : undefined,
        notes: notes.trim() || undefined,
        staffUid,
        staffName,
      });

      setLastReceipt(sale);
      onRecorded(sale);

      // Reset form cleanly for next walk-in customer
      setQuantity('1');
      setCustomerName('');
      setMpesaCode('');
      setNotes('');
      if (mode === 'manual') {
        setItemName('');
        setSellingPrice('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record this walk-in sale.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/10 bg-[#121212] p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-white/10">
          <div>
            <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D] font-medium">
              Boutique Counter
            </p>
            <h2 className="mt-1.5 font-serif text-2xl sm:text-3xl text-white">
              Record Walk-In Sale
            </h2>
            <p className="mt-1 text-sm text-white/60">
              Simple sale capture for in-store customers. M-Pesa entries are held for administrator verification.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-white/15 bg-[#080808] p-1 self-start">
            <button
              type="button"
              onClick={() => {
                setMode('registered');
                setError(null);
              }}
              className={`px-3.5 py-2 rounded-md text-xs font-medium tracking-wide transition-colors cursor-pointer ${
                mode === 'registered'
                  ? 'bg-[#D8B66D] text-[#080808]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Boutique Stock Item
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('manual');
                setSelectedProductId('');
                setError(null);
              }}
              className={`px-3.5 py-2 rounded-md text-xs font-medium tracking-wide transition-colors cursor-pointer ${
                mode === 'manual'
                  ? 'bg-[#D8B66D] text-[#080808]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Manual Item Entry
            </button>
          </div>
        </div>

        {lastReceipt && (
          <div
            className={`mt-6 rounded-xl border p-5 ${
              lastReceipt.paymentStatus === 'pending_verification'
                ? 'border-amber-400/40 bg-amber-500/10'
                : 'border-emerald-400/40 bg-emerald-500/10'
            }`}
          >
            <div className="flex items-start gap-3">
              <CheckCircle2
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  lastReceipt.paymentStatus === 'pending_verification'
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              />
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-white">
                  Sale Recorded — {lastReceipt.receiptNumber}
                </p>
                <p className="text-white/80">
                  {lastReceipt.items[0]?.productName} ({lastReceipt.items[0]?.size},{' '}
                  {lastReceipt.items[0]?.colour}) × {lastReceipt.itemCount} —{' '}
                  <span className="font-semibold text-[#E8D097]">
                    {formatPrice(lastReceipt.totalAmount, lastReceipt.currency)}
                  </span>
                </p>
                {lastReceipt.paymentStatus === 'pending_verification' ? (
                  <p className="text-amber-200 text-xs pt-1">
                    Status: <strong>Pending Verification</strong> (M-Pesa Code:{' '}
                    <span className="font-mono">{lastReceipt.mpesaCode}</span> · Customer:{' '}
                    {lastReceipt.customerName}). An administrator will verify this payment.
                  </p>
                ) : (
                  <p className="text-emerald-200 text-xs pt-1">
                    Status: <strong>Cash Received</strong>. Recorded successfully in central sales history.
                  </p>
                )}
                {lastReceipt.isManualItem && (
                  <p className="text-xs text-white/70 pt-0.5">
                    Note: Manual entry flagged for admin stock reconciliation.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-6 rounded-xl border border-red-400/40 bg-red-500/10 p-4 flex items-start gap-3 text-sm text-red-200">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-300" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* Product Picker or Manual Entry */}
          {mode === 'registered' ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-xs uppercase tracking-[0.2em] text-[#D8B66D] font-medium">
                  Select Boutique Product *
                </label>
                <div className="relative w-full sm:w-64">
                  <PackageSearch className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search name, code, brand..."
                    className="w-full rounded-lg border border-white/15 bg-[#080808] pl-9 pr-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                  />
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/15 bg-[#080808] p-5 text-center text-sm text-white/55">
                  No matching products found. Switch to <strong>Manual Item Entry</strong> to record an unlisted item.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {filteredProducts.map((p) => {
                    const active = selectedProductId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectProduct(p)}
                        className={`text-left rounded-lg border p-3 transition-all cursor-pointer flex items-center gap-3 ${
                          active
                            ? 'border-[#D8B66D] bg-[#D8B66D]/10'
                            : 'border-white/10 bg-[#080808] hover:border-white/30'
                        }`}
                      >
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="w-11 h-11 rounded-md object-cover bg-white/5 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">{p.name}</p>
                          <p className="text-[11px] text-[#D8B66D] mt-0.5">
                            {formatPrice(p.price, p.currency)}
                          </p>
                          <p
                            className={`text-[10px] mt-0.5 ${
                              p.stockCount > 0 ? 'text-white/50' : 'text-red-300'
                            }`}
                          >
                            {p.stockCount > 0 ? `${p.stockCount} in stock` : 'Out of stock'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedProduct && (
                <div className="rounded-lg border border-white/10 bg-[#080808] px-4 py-2.5 text-xs text-white/75 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Selected: <strong className="text-white">{selectedProduct.name}</strong>
                    {selectedProduct.brandName ? ` · ${selectedProduct.brandName}` : ''}
                  </span>
                  <span>
                    {matchingVariant ? (
                      <span
                        className={
                          matchingVariant.availableQty > 0
                            ? 'text-emerald-300'
                            : 'text-red-300'
                        }
                      >
                        Variant ({resolvedSize}, {resolvedColour}):{' '}
                        <strong>{matchingVariant.availableQty}</strong> available
                      </span>
                    ) : (
                      <span className="text-white/55">
                        Total product stock: <strong>{selectedProduct.stockCount}</strong>
                      </span>
                    )}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                Manual items are flagged for <strong>admin reconciliation</strong> and do not automatically deduct unrelated catalogue stock.
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.2em] text-[#D8B66D] font-medium mb-1.5">
                  Item Name / Description *
                </label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Black slim-fit formal shirt"
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Core Mandatory Sale Attributes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-[0.18em] text-white/65 mb-1.5">
                Item Type / Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              >
                {categoryOptions.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.18em] text-white/65 mb-1.5">
                Size *
              </label>
              <select
                value={sizeChoice}
                onChange={(e) => setSizeChoice(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              >
                {sizeOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {sizeChoice === 'Other' && (
                <input
                  type="text"
                  required
                  value={customSize}
                  onChange={(e) => setCustomSize(e.target.value)}
                  placeholder="Enter custom size"
                  className="mt-2 w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                />
              )}
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.18em] text-white/65 mb-1.5">
                Colour *
              </label>
              <select
                value={colourChoice}
                onChange={(e) => setColourChoice(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              >
                {colourOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {colourChoice === 'Other' && (
                <input
                  type="text"
                  required
                  value={customColour}
                  onChange={(e) => setCustomColour(e.target.value)}
                  placeholder="Enter custom colour"
                  className="mt-2 w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                />
              )}
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.18em] text-white/65 mb-1.5">
                Quantity *
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-[0.18em] text-white/65 mb-1.5">
                Actual Selling Price per Unit (KES) *
              </label>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="e.g. 2500"
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.18em] text-white/65 mb-1.5">
                Payment Method *
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('cash');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 px-3 text-sm font-medium transition-colors cursor-pointer ${
                    paymentMethod === 'cash'
                      ? 'border-[#D8B66D] bg-[#D8B66D]/15 text-[#E8D097]'
                      : 'border-white/15 bg-[#080808] text-white/65 hover:border-white/30'
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  Cash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('mpesa');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 px-3 text-sm font-medium transition-colors cursor-pointer ${
                    paymentMethod === 'mpesa'
                      ? 'border-[#D8B66D] bg-[#D8B66D]/15 text-[#E8D097]'
                      : 'border-white/15 bg-[#080808] text-white/65 hover:border-white/30'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  M-Pesa
                </button>
              </div>
            </div>
          </div>

          {/* Dynamic M-Pesa Fields */}
          {paymentMethod === 'mpesa' ? (
            <div className="rounded-xl border border-[#D8B66D]/35 bg-[#D8B66D]/5 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#D8B66D] font-medium">
                    M-Pesa Payment Verification Details
                  </p>
                  <p className="text-xs text-white/60 mt-1">
                    Status will be saved as <strong className="text-amber-300">Pending Verification</strong> until confirmed by an Administrator. Duplicate codes are automatically blocked.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-[0.16em] text-white/75 mb-1.5">
                    Customer&apos;s Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Exact name on M-Pesa message"
                    className="w-full rounded-lg border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-[0.16em] text-white/75 mb-1.5">
                    M-Pesa Transaction Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={mpesaCode}
                    onChange={(e) => setMpesaCode(e.target.value.toUpperCase())}
                    placeholder="e.g. UBA7K92M4P"
                    className="w-full rounded-lg border border-white/15 bg-[#080808] px-4 py-2.5 text-sm font-mono uppercase text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/55 mb-1.5">
                  Customer Name (Optional)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Optional for cash sales"
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/55 mb-1.5">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any helpful context..."
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
            </div>
          )}

          {paymentMethod === 'mpesa' && (
            <div>
              <label className="block text-xs uppercase tracking-[0.16em] text-white/55 mb-1.5">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any helpful context for admin verification..."
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
          )}

          {/* Summary & Submit */}
          <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-white/50">Total Sale Amount</p>
              <p className="font-serif text-2xl text-[#E8D097] mt-0.5">
                {formatPrice(totalPreview, selectedProduct?.currency || 'KES')}
              </p>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D8B66D] px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#080808] hover:bg-[#E8D097] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {submitting
                ? 'Recording Sale...'
                : paymentMethod === 'mpesa'
                  ? 'Submit M-Pesa Sale'
                  : 'Record Cash Sale'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
