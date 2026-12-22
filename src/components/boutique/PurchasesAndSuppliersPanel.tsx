import React, { useState } from 'react';
import { ExternalLink, PackagePlus, Trash2, Upload, Users } from 'lucide-react';
import type {
  Product,
  PurchasePaymentStatus,
  StockPurchaseRecord,
  SupplierRecord,
} from '../../types/store';
import { formatMoney } from '../../lib/validation';
import { formatShortDate, todayIsoDate } from '../../lib/exportUtils';
import {
  deleteSupplier,
  recordStockPurchase,
  saveSupplier,
  updatePurchasePayment,
  uploadBusinessReceipt,
} from '../../lib/storeService';

interface PurchasesAndSuppliersPanelProps {
  mode: 'purchases' | 'suppliers';
  products: Product[];
  suppliers: SupplierRecord[];
  purchases: StockPurchaseRecord[];
  userUid: string;
  userName: string;
  canManagePayments?: boolean;
  onChanged: () => Promise<void> | void;
}

export const PurchasesAndSuppliersPanel: React.FC<PurchasesAndSuppliersPanelProps> = ({
  mode,
  products,
  suppliers,
  purchases,
  userUid,
  userName,
  canManagePayments = true,
  onChanged,
}) => {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supNotes, setSupNotes] = useState('');
  const [savingSupplier, setSavingSupplier] = useState(false);

  // Purchase form
  const [purchaseRef, setPurchaseRef] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [productId, setProductId] = useState('');
  const [size, setSize] = useState('M');
  const [colour, setColour] = useState('Black');
  const [quantity, setQuantity] = useState(1);
  const [buyingPrice, setBuyingPrice] = useState(0);
  const [purchaseDate, setPurchaseDate] = useState(todayIsoDate());
  const [receivingDate, setReceivingDate] = useState(todayIsoDate());
  const [paymentStatus, setPaymentStatus] = useState<PurchasePaymentStatus>('paid');
  const [amountPaid, setAmountPaid] = useState(0);
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [savingPurchase, setSavingPurchase] = useState(false);

  // Payment update modal
  const [editingPayment, setEditingPayment] = useState<StockPurchaseRecord | null>(null);
  const [editStatus, setEditStatus] = useState<PurchasePaymentStatus>('paid');
  const [editPaid, setEditPaid] = useState(0);
  const [savingPayment, setSavingPayment] = useState(false);

  const selectedProduct = products.find((p) => p.id === productId);
  const computedTotalCost = Math.max(0, (Number(quantity) || 0) * (Number(buyingPrice) || 0));

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim() || !supPhone.trim()) {
      setError('Supplier name and phone number are required.');
      return;
    }
    setSavingSupplier(true);
    setError(null);
    setMessage(null);
    try {
      await saveSupplier({
        name: supName,
        contactPerson: supContact,
        phone: supPhone,
        email: supEmail,
        address: supAddress,
        notes: supNotes,
      });
      setSupName('');
      setSupContact('');
      setSupPhone('');
      setSupEmail('');
      setSupAddress('');
      setSupNotes('');
      setMessage('Supplier added successfully.');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save supplier.');
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleDeleteSupplier = async (sup: SupplierRecord) => {
    setError(null);
    setMessage(null);
    try {
      await deleteSupplier(sup.id);
      setMessage(`Removed supplier "${sup.name}".`);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete supplier.');
    }
  };

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || !productId) {
      setError('Select both a supplier and a product.');
      return;
    }
    if (!purchaseRef.trim()) {
      setError('Enter a purchase reference or invoice number.');
      return;
    }
    if (quantity < 1 || buyingPrice < 0) {
      setError('Quantity must be at least 1 and buying price cannot be negative.');
      return;
    }
    setSavingPurchase(true);
    setError(null);
    setMessage(null);
    try {
      let receiptUrl: string | undefined;
      if (receiptFile) {
        receiptUrl = await uploadBusinessReceipt('purchases', receiptFile);
      }
      await recordStockPurchase({
        purchaseRef: purchaseRef.trim(),
        supplierId,
        productId,
        size: size.trim() || 'Standard',
        colour: colour.trim() || 'Standard',
        quantity,
        buyingPrice,
        purchaseDate,
        receivingDate,
        paymentStatus,
        amountPaid: paymentStatus === 'partial' ? amountPaid : paymentStatus === 'paid' ? computedTotalCost : 0,
        receiptUrl,
        notes,
        createdByUid: userUid,
        createdByName: userName,
      });
      setPurchaseRef('');
      setQuantity(1);
      setBuyingPrice(0);
      setAmountPaid(0);
      setNotes('');
      setReceiptFile(null);
      setMessage(
        'Stock purchase recorded. A new FIFO cost batch was created and shared inventory was updated.'
      );
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record stock purchase.');
    } finally {
      setSavingPurchase(false);
    }
  };

  const handleUpdatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment) return;
    setSavingPayment(true);
    setError(null);
    setMessage(null);
    try {
      await updatePurchasePayment(
        editingPayment,
        editStatus,
        editStatus === 'partial' ? editPaid : editStatus === 'paid' ? editingPayment.totalCost : 0
      );
      setMessage(`Payment updated for purchase ${editingPayment.purchaseRef}. Historical buying cost preserved.`);
      setEditingPayment(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update payment status.');
    } finally {
      setSavingPayment(false);
    }
  };

  if (mode === 'suppliers') {
    const totalOwed = suppliers.reduce((acc, s) => acc + (Number(s.balanceOwed) || 0), 0);
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
            <p className="text-[11px] uppercase tracking-wider text-white/50">Total Suppliers</p>
            <p className="mt-1 font-serif text-2xl text-white">{suppliers.length}</p>
          </div>
          <div className="rounded-lg border border-[#D8B66D]/30 bg-[#121212] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#D8B66D]">
              Total Outstanding Balance Owed
            </p>
            <p className="mt-1 font-serif text-2xl text-white">{formatMoney(totalOwed, 'KES')}</p>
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

        <form
          onSubmit={handleSaveSupplier}
          className="space-y-4 rounded-lg border border-white/10 bg-[#121212] p-5"
        >
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#D8B66D]" />
            <h3 className="font-serif text-lg font-medium text-white">Add New Supplier</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              placeholder="Supplier / Business Name *"
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
            <input
              type="text"
              value={supContact}
              onChange={(e) => setSupContact(e.target.value)}
              placeholder="Contact Person"
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
            <input
              type="text"
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              placeholder="Phone / WhatsApp *"
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
            <input
              type="email"
              value={supEmail}
              onChange={(e) => setSupEmail(e.target.value)}
              placeholder="Email (optional)"
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
            <input
              type="text"
              value={supAddress}
              onChange={(e) => setSupAddress(e.target.value)}
              placeholder="Location / Address"
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
            <input
              type="text"
              value={supNotes}
              onChange={(e) => setSupNotes(e.target.value)}
              placeholder="Notes (terms, lead time)"
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSupplier}
              className="rounded bg-[#D8B66D] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#E8D39C] disabled:opacity-40"
            >
              {savingSupplier ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>

        <div className="rounded-lg border border-white/10 bg-[#121212] p-5">
          <h3 className="font-serif text-lg font-medium text-white">Suppliers Directory</h3>
          {suppliers.length === 0 ? (
            <p className="mt-3 text-xs text-white/45">No suppliers recorded yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/50">
                    <th className="py-2 pr-3 font-medium">Supplier</th>
                    <th className="py-2 pr-3 font-medium">Contact</th>
                    <th className="py-2 pr-3 font-medium">Phone</th>
                    <th className="py-2 pr-3 font-medium">Purchases</th>
                    <th className="py-2 pr-3 font-medium">Balance Owed</th>
                    {canManagePayments && <th className="py-2 text-right font-medium">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {suppliers.map((sup) => {
                    const count = purchases.filter((p) => p.supplierId === sup.id).length;
                    return (
                      <tr key={sup.id} className="text-white/85">
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-white">{sup.name}</p>
                          {sup.address && <p className="text-[11px] text-white/45">{sup.address}</p>}
                        </td>
                        <td className="py-2.5 pr-3 text-white/70">
                          {sup.contactPerson || '—'}
                          {sup.email && <p className="text-[11px] text-white/45">{sup.email}</p>}
                        </td>
                        <td className="py-2.5 pr-3">{sup.phone}</td>
                        <td className="py-2.5 pr-3">{count}</td>
                        <td
                          className={`py-2.5 pr-3 font-medium ${sup.balanceOwed > 0 ? 'text-amber-300' : 'text-emerald-400'}`}
                        >
                          {formatMoney(sup.balanceOwed || 0, 'KES')}
                        </td>
                        {canManagePayments && (
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteSupplier(sup)}
                              className="rounded p-1.5 text-white/45 hover:text-red-300"
                              title="Delete supplier"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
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

      {/* Stock Purchase Form */}
      <form
        onSubmit={handleRecordPurchase}
        className="space-y-4 rounded-lg border border-white/10 bg-[#121212] p-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-serif text-lg font-medium text-white">Record Stock Purchase</h3>
            <p className="text-xs text-white/55">
              Every purchase creates its own immutable FIFO cost batch — historical buying prices
              are never overwritten.
            </p>
          </div>
          <PackagePlus className="h-5 w-5 text-[#D8B66D]" />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-white/60">Supplier *</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            >
              <option value="">Select supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Invoice / Purchase Ref *</label>
            <input
              type="text"
              value={purchaseRef}
              onChange={(e) => setPurchaseRef(e.target.value)}
              placeholder="e.g. INV-2026-041"
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-white/60">Product *</label>
            <select
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                const prod = products.find((p) => p.id === e.target.value);
                if (prod) {
                  setSize(prod.sizes?.[0] || 'M');
                  setColour(prod.colours?.[0] || 'Black');
                }
              }}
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
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Colour</label>
            <input
              type="text"
              value={colour}
              onChange={(e) => setColour(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Quantity *</label>
            <input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">
              Buying Price / Unit ({selectedProduct?.currency || 'KES'}) *
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={buyingPrice}
              onChange={(e) => setBuyingPrice(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-white/60">Purchase Date</label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Receiving Date</label>
            <input
              type="date"
              value={receivingDate}
              onChange={(e) => setReceivingDate(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/60">Payment Status</label>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as PurchasePaymentStatus)}
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            >
              <option value="paid">Paid</option>
              <option value="partial">Partial Payment</option>
              <option value="unpaid">Unpaid (Credit)</option>
            </select>
          </div>
          {paymentStatus === 'partial' ? (
            <div>
              <label className="mb-1 block text-xs text-white/60">Amount Paid</label>
              <input
                type="number"
                min={0}
                max={computedTotalCost}
                step="0.01"
                value={amountPaid}
                onChange={(e) => setAmountPaid(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs text-white/60">Receipt Attachment</label>
              <label className="flex cursor-pointer items-center gap-2 rounded border border-dashed border-white/20 bg-[#191919] px-3 py-2 text-xs text-white/70 hover:border-[#D8B66D]">
                <Upload className="h-3.5 w-3.5 text-[#D8B66D]" />
                <span className="truncate">{receiptFile ? receiptFile.name : 'Upload receipt'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          )}

          <div className="sm:col-span-2 lg:col-span-4">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional purchase notes..."
              className="w-full rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <p className="text-sm text-white/75">
            Total Purchase Cost:{' '}
            <span className="font-serif text-xl text-[#D8B66D]">
              {formatMoney(computedTotalCost, selectedProduct?.currency || 'KES')}
            </span>
          </p>
          <button
            type="submit"
            disabled={savingPurchase || suppliers.length === 0}
            className="rounded bg-[#D8B66D] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#E8D39C] disabled:opacity-40"
          >
            {savingPurchase ? 'Recording...' : 'Record Stock Purchase'}
          </button>
        </div>
        {suppliers.length === 0 && (
          <p className="text-[11px] text-amber-300">
            Add at least one supplier in the Suppliers section before recording a purchase.
          </p>
        )}
      </form>

      {/* Payment Update Inline Modal */}
      {editingPayment && (
        <form
          onSubmit={handleUpdatePayment}
          className="space-y-3 rounded-lg border border-[#D8B66D]/50 bg-[#161510] p-5"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-serif text-base text-white">
              Update Payment — {editingPayment.purchaseRef} ({formatMoney(editingPayment.totalCost, editingPayment.currency)})
            </h4>
            <button
              type="button"
              onClick={() => setEditingPayment(null)}
              className="text-xs text-white/60 hover:text-white"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as PurchasePaymentStatus)}
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white"
            >
              <option value="unpaid">Unpaid</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
            </select>
            {editStatus === 'partial' && (
              <input
                type="number"
                min={0}
                max={editingPayment.totalCost}
                step="0.01"
                value={editPaid}
                onChange={(e) => setEditPaid(Math.max(0, Number(e.target.value) || 0))}
                className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white"
              />
            )}
            <button
              type="submit"
              disabled={savingPayment}
              className="rounded bg-[#D8B66D] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#E8D39C]"
            >
              {savingPayment ? 'Updating...' : 'Save Payment'}
            </button>
          </div>
        </form>
      )}

      {/* Restock / Purchase History */}
      <div className="rounded-lg border border-white/10 bg-[#121212] p-5">
        <h3 className="font-serif text-lg font-medium text-white">Restock & Purchase History</h3>
        {purchases.length === 0 ? (
          <p className="mt-3 text-xs text-white/45">No stock purchases recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/50">
                  <th className="py-2 pr-3 font-medium">Received</th>
                  <th className="py-2 pr-3 font-medium">Ref</th>
                  <th className="py-2 pr-3 font-medium">Supplier</th>
                  <th className="py-2 pr-3 font-medium">Product / Variant</th>
                  <th className="py-2 pr-3 font-medium">Qty</th>
                  <th className="py-2 pr-3 font-medium">Unit Cost</th>
                  <th className="py-2 pr-3 font-medium">Total</th>
                  <th className="py-2 pr-3 font-medium">Payment</th>
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {purchases.map((p) => (
                  <tr key={p.id} className="text-white/85">
                    <td className="py-2.5 pr-3 whitespace-nowrap text-white/60">
                      {formatShortDate(p.receivingDate)}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[#D8B66D]">{p.purchaseRef}</td>
                    <td className="py-2.5 pr-3">{p.supplierName}</td>
                    <td className="py-2.5 pr-3">
                      {p.productName} ({p.size} / {p.colour})
                    </td>
                    <td className="py-2.5 pr-3">{p.quantity}</td>
                    <td className="py-2.5 pr-3">{formatMoney(p.buyingPrice, p.currency)}</td>
                    <td className="py-2.5 pr-3 font-medium">
                      {formatMoney(p.totalCost, p.currency)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] capitalize ${
                          p.paymentStatus === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : p.paymentStatus === 'partial'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-red-500/20 text-red-300'
                        }`}
                      >
                        {p.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                      {p.receiptUrl && (
                        <a
                          href={p.receiptUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#D8B66D] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" /> Receipt
                        </a>
                      )}
                      {canManagePayments && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPayment(p);
                            setEditStatus(p.paymentStatus);
                            setEditPaid(p.amountPaid);
                          }}
                          className="rounded border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:border-[#D8B66D]"
                        >
                          Pay
                        </button>
                      )}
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
