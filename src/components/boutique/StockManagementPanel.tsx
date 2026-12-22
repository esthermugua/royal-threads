import React, { useMemo, useState } from 'react';
import { AlertTriangle, History, Plus, RefreshCw, Search } from 'lucide-react';
import {
  MOVEMENT_TYPE_LABELS,
  type InventoryMovementRecord,
  type MovementType,
  type Product,
  type StockVariantRecord,
} from '../../types/store';
import { formatMoney } from '../../lib/validation';
import { formatDateTime } from '../../lib/exportUtils';
import { adjustVariantStock, upsertStockVariant } from '../../lib/storeService';

interface StockManagementPanelProps {
  products: Product[];
  variants: StockVariantRecord[];
  movements: InventoryMovementRecord[];
  userLabel: string;
  onChanged: () => Promise<void> | void;
}

export const StockManagementPanel: React.FC<StockManagementPanelProps> = ({
  products,
  variants,
  movements,
  userLabel,
  onChanged,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);

  // Add / Initialize Variant form
  const [productId, setProductId] = useState('');
  const [size, setSize] = useState('');
  const [colour, setColour] = useState('Black');
  const [initialQty, setInitialQty] = useState(0);
  const [reorderThreshold, setReorderThreshold] = useState(3);
  const [savingVariant, setSavingVariant] = useState(false);

  // Adjustment modal/inline state
  const [adjusting, setAdjusting] = useState<StockVariantRecord | null>(null);
  const [adjustType, setAdjustType] = useState<MovementType>('return');
  const [adjustQty, setAdjustQty] = useState(1);
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustRef, setAdjustRef] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lowStockCount = useMemo(
    () => variants.filter((v) => v.availableQty <= v.reorderThreshold).length,
    [variants]
  );

  const filteredVariants = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return variants.filter((v) => {
      if (showLowStockOnly && v.availableQty > v.reorderThreshold) return false;
      if (!term) return true;
      return (
        v.productName.toLowerCase().includes(term) ||
        (v.productCode || '').toLowerCase().includes(term) ||
        v.size.toLowerCase().includes(term) ||
        v.colour.toLowerCase().includes(term) ||
        v.category.toLowerCase().includes(term)
      );
    });
  }, [variants, searchTerm, showLowStockOnly]);

  const handleSaveVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find((p) => p.id === productId);
    if (!product) {
      setError('Select a product first.');
      return;
    }
    if (!size.trim()) {
      setError('Enter a garment size.');
      return;
    }
    setSavingVariant(true);
    setError(null);
    setMessage(null);
    try {
      await upsertStockVariant({
        product,
        size: size.trim(),
        colour: colour.trim() || 'Standard',
        availableQty: Math.max(0, Math.round(Number(initialQty) || 0)),
        reorderThreshold: Math.max(0, Math.round(Number(reorderThreshold) || 0)),
        userLabel,
      });
      setMessage(`Variant saved for ${product.name} (${size.trim()} / ${colour.trim() || 'Standard'}).`);
      setSize('');
      setInitialQty(0);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save variant.');
    } finally {
      setSavingVariant(false);
    }
  };

  const handleApplyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    const rawQty = Math.max(1, Math.round(Math.abs(Number(adjustQty) || 0)));
    const signedDelta =
      adjustType === 'damage' || adjustType === 'loss' ? -rawQty : rawQty;
    // Allow negative manual adjustment if user entered negative
    const finalDelta =
      adjustType === 'adjustment' ? Math.round(Number(adjustQty) || 0) : signedDelta;
    if (finalDelta === 0) {
      setError('Enter a non-zero quantity adjustment.');
      return;
    }
    setSavingAdjust(true);
    setError(null);
    setMessage(null);
    try {
      await adjustVariantStock({
        variant: adjusting,
        change: finalDelta,
        movementType: adjustType,
        reason: adjustReason.trim() || MOVEMENT_TYPE_LABELS[adjustType],
        reference: adjustRef.trim() || undefined,
        userLabel,
      });
      setMessage(
        `Updated ${adjusting.productName} (${adjusting.size}/${adjusting.colour}) by ${finalDelta > 0 ? `+${finalDelta}` : finalDelta}.`
      );
      setAdjusting(null);
      setAdjustQty(1);
      setAdjustReason('');
      setAdjustRef('');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock adjustment failed.');
    } finally {
      setSavingAdjust(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Tracked Variants</p>
          <p className="mt-1 font-serif text-2xl text-white">{variants.length}</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Available Units</p>
          <p className="mt-1 font-serif text-2xl text-white">
            {variants.reduce((acc, v) => acc + v.availableQty, 0)}
          </p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Total Sold (Tracked)</p>
          <p className="mt-1 font-serif text-2xl text-[#D8B66D]">
            {variants.reduce((acc, v) => acc + v.soldQty, 0)}
          </p>
        </div>
        <div className="rounded-lg border border-amber-500/30 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-amber-300/80">Low Stock Alerts</p>
          <p className="mt-1 font-serif text-2xl text-amber-300">{lowStockCount}</p>
        </div>
      </div>

      {message && (
        <div className="rounded border border-emerald-500/40 bg-emerald-950/30 px-4 py-2 text-xs text-emerald-200">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded border border-red-500/40 bg-red-950/30 px-4 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Initialize / Add Variant Form */}
      <form
        onSubmit={handleSaveVariant}
        className="space-y-4 rounded-lg border border-white/10 bg-[#121212] p-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-serif text-lg font-medium text-white">
              Add or Update Stock Variant (Size & Colour)
            </h3>
            <p className="text-xs text-white/55">
              Each variant is shared live across the online store and physical boutique POS.
            </p>
          </div>
          <Plus className="h-5 w-5 text-[#D8B66D]" />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs text-white/60">Product</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.productCode ? ` [${p.productCode}]` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Size</label>
            <input
              type="text"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              placeholder="e.g. M, L, 42"
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Colour</label>
            <input
              type="text"
              value={colour}
              onChange={(e) => setColour(e.target.value)}
              placeholder="e.g. Black"
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Available Qty</label>
            <input
              type="number"
              min={0}
              value={initialQty}
              onChange={(e) => setInitialQty(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Reorder Alert At</label>
            <input
              type="number"
              min={0}
              value={reorderThreshold}
              onChange={(e) => setReorderThreshold(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingVariant}
            className="rounded bg-[#D8B66D] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-[#E8D39C] disabled:opacity-40"
          >
            {savingVariant ? 'Saving...' : 'Save Variant'}
          </button>
        </div>
      </form>

      {/* Inline Adjustment Drawer */}
      {adjusting && (
        <form
          onSubmit={handleApplyAdjustment}
          className="space-y-4 rounded-lg border border-[#D8B66D]/50 bg-[#161510] p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg text-white">
              Adjust Stock: {adjusting.productName} ({adjusting.size} / {adjusting.colour}) —{' '}
              <span className="text-[#D8B66D]">{adjusting.availableQty} available</span>
            </h3>
            <button
              type="button"
              onClick={() => setAdjusting(null)}
              className="text-xs text-white/60 hover:text-white"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-white/60">Movement Type</label>
              <select
                value={adjustType}
                onChange={(e) => setAdjustType(e.target.value as MovementType)}
                className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
              >
                <option value="return">Customer Return (+)</option>
                <option value="damage">Damaged Product (-)</option>
                <option value="loss">Lost / Missing (-)</option>
                <option value="adjustment">Manual Adjustment (+/-)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-white/60">
                Quantity {adjustType === 'adjustment' ? '(use - to deduct)' : ''}
              </label>
              <input
                type="number"
                value={adjustQty}
                onChange={(e) => setAdjustQty(Number(e.target.value) || 0)}
                className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-white/60">Reference (Optional)</label>
              <input
                type="text"
                value={adjustRef}
                onChange={(e) => setAdjustRef(e.target.value)}
                placeholder="e.g. RT-2026-000012"
                className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-white/60">Reason</label>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Brief reason..."
                className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingAdjust}
              className="inline-flex items-center gap-1.5 rounded bg-[#D8B66D] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#E8D39C] disabled:opacity-40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {savingAdjust ? 'Applying...' : 'Record Movement'}
            </button>
          </div>
        </form>
      )}

      {/* Variants Table */}
      <div className="rounded-lg border border-white/10 bg-[#121212] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-serif text-lg font-medium text-white">Central Stock Inventory</h3>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter SKU, size, colour..."
                className="rounded border border-white/15 bg-[#191919] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-white/75">
              <input
                type="checkbox"
                checked={showLowStockOnly}
                onChange={(e) => setShowLowStockOnly(e.target.checked)}
                className="accent-[#D8B66D]"
              />
              Low Stock Only ({lowStockCount})
            </label>
          </div>
        </div>

        {filteredVariants.length === 0 ? (
          <p className="mt-4 text-xs text-white/45">
            No stock variants recorded yet. Add a variant above or record a stock purchase to begin
            tracking exact size & colour inventory.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/50">
                  <th className="py-2 pr-3 font-medium">Product</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Size</th>
                  <th className="py-2 pr-3 font-medium">Colour</th>
                  <th className="py-2 pr-3 font-medium">Available</th>
                  <th className="py-2 pr-3 font-medium">Sold</th>
                  <th className="py-2 pr-3 font-medium">Reorder At</th>
                  <th className="py-2 pr-3 font-medium">Selling Price</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredVariants.map((v) => {
                  const isOut = v.availableQty <= 0;
                  const isLow = !isOut && v.availableQty <= v.reorderThreshold;
                  return (
                    <tr key={v.id} className="text-white/85">
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-white">{v.productName}</p>
                        {v.productCode && (
                          <p className="text-[11px] text-white/45">{v.productCode}</p>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 capitalize text-white/65">{v.category}</td>
                      <td className="py-2.5 pr-3">{v.size}</td>
                      <td className="py-2.5 pr-3">{v.colour}</td>
                      <td className="py-2.5 pr-3 font-semibold text-white">{v.availableQty}</td>
                      <td className="py-2.5 pr-3 text-white/70">{v.soldQty}</td>
                      <td className="py-2.5 pr-3 text-white/60">{v.reorderThreshold}</td>
                      <td className="py-2.5 pr-3">{formatMoney(v.sellingPrice, v.currency)}</td>
                      <td className="py-2.5 pr-3">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 text-[11px] text-red-300">
                            <AlertTriangle className="h-3 w-3" /> Out
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-300">
                            <AlertTriangle className="h-3 w-3" /> Low
                          </span>
                        ) : (
                          <span className="text-[11px] text-emerald-400">Healthy</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjusting(v);
                            setAdjustType('return');
                            setAdjustQty(1);
                          }}
                          className="rounded border border-white/15 px-2.5 py-1 text-[11px] text-white/80 hover:border-[#D8B66D] hover:text-[#D8B66D]"
                        >
                          Adjust
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Permanent Inventory Movement Ledger */}
      <div className="rounded-lg border border-white/10 bg-[#121212] p-5">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#D8B66D]" />
          <h3 className="font-serif text-lg font-medium text-white">
            Inventory Movement History (Permanent Ledger)
          </h3>
        </div>
        {movements.length === 0 ? (
          <p className="mt-3 text-xs text-white/45">No stock movements logged yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/50">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Product / Variant</th>
                  <th className="py-2 pr-3 font-medium">Qty</th>
                  <th className="py-2 pr-3 font-medium">Reason</th>
                  <th className="py-2 pr-3 font-medium">Reference</th>
                  <th className="py-2 font-medium">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {movements.slice(0, 60).map((m) => (
                  <tr key={m.id} className="text-white/80">
                    <td className="py-2 pr-3 whitespace-nowrap text-white/55">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="py-2 pr-3">
                      {m.movementType ? MOVEMENT_TYPE_LABELS[m.movementType] : 'Adjustment'}
                    </td>
                    <td className="py-2 pr-3">
                      {m.productName}
                      {m.size ? ` (${m.size}${m.colour ? ` / ${m.colour}` : ''})` : ''}
                    </td>
                    <td
                      className={`py-2 pr-3 font-semibold ${m.change >= 0 ? 'text-emerald-400' : 'text-red-300'}`}
                    >
                      {m.change > 0 ? `+${m.change}` : m.change}
                    </td>
                    <td className="py-2 pr-3 text-white/65">{m.reason}</td>
                    <td className="py-2 pr-3 text-[#D8B66D]">{m.reference || m.orderNumber || '—'}</td>
                    <td className="py-2 text-white/60">{m.userLabel || '—'}</td>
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
