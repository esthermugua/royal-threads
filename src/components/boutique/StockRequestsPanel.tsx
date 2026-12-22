import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Info,
  Plus,
  Send,
  XCircle,
} from 'lucide-react';
import {
  STOCK_REQUEST_STATUS_LABELS,
  type CategoryRecord,
  type Product,
  type StockRequestRecord,
  type StockRequestStatus,
} from '../../types/store';
import {
  COMMON_CLOTHING_SIZES,
  COMMON_COLOURS,
  COMMON_SHOE_SIZES,
  DEFAULT_MENS_CATEGORIES,
  getCategoryLabel,
  mergeCategoriesWithDefaults,
} from '../../lib/assets';
import { formatDateTime } from '../../lib/exportUtils';
import {
  submitStockRequest,
  updateStockRequestStatus,
} from '../../lib/storeService';

interface StockRequestsPanelProps {
  mode: 'staff' | 'admin';
  requests: StockRequestRecord[];
  products: Product[];
  categories: CategoryRecord[];
  actorUid: string;
  actorName: string;
  onRefresh: () => Promise<void>;
}

const BADGE_CLASSES: Record<StockRequestStatus, string> = {
  pending: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
  approved: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  rejected: 'bg-red-500/15 text-red-300 border-red-400/35',
  fulfilled: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
};

const FOOTWEAR_SLUGS = new Set(['sneakers', 'formal-shoes', 'boots', 'loafers', 'shoes']);

export const StockRequestsPanel: React.FC<StockRequestsPanelProps> = ({
  mode,
  requests,
  products,
  categories,
  actorUid,
  actorName,
  onRefresh,
}) => {
  const categoryOptions = useMemo(
    () => (categories.length ? mergeCategoriesWithDefaults(categories) : DEFAULT_MENS_CATEGORIES),
    [categories]
  );

  // Staff submission state
  const [productId, setProductId] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('formal-shirts');
  const [size, setSize] = useState('M');
  const [colour, setColour] = useState('Black');
  const [quantityRequested, setQuantityRequested] = useState('5');
  const [reason, setReason] = useState('Low stock');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Admin review state
  const [filterStatus, setFilterStatus] = useState<'all' | StockRequestStatus>('all');
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isFootwear = FOOTWEAR_SLUGS.has(category);
  const sizeOptions = isFootwear ? COMMON_SHOE_SIZES : COMMON_CLOTHING_SIZES;

  const filteredRequests = useMemo(
    () => requests.filter((r) => filterStatus === 'all' || r.status === filterStatus),
    [requests, filterStatus]
  );

  const handleProductPick = (id: string) => {
    setProductId(id);
    const prod = products.find((p) => p.id === id);
    if (prod) {
      setItemName(prod.name);
      setCategory(prod.category || 'other');
      if (prod.sizes.length > 0) setSize(prod.sizes[0]);
      if (prod.colours && prod.colours.length > 0) setColour(prod.colours[0]);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itemName.trim().length < 2) {
      setFeedback({ type: 'err', text: 'Please enter the item name to request.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await submitStockRequest({
        staffUid: actorUid,
        staffName: actorName,
        productId: productId || undefined,
        itemName: itemName.trim(),
        category,
        size,
        colour,
        quantityRequested: Math.max(1, Math.round(Number(quantityRequested) || 1)),
        reason: reason.trim() || 'Restock needed',
        notes: notes.trim() || undefined,
      });
      setFeedback({ type: 'ok', text: 'Stock request submitted for administrator review.' });
      setProductId('');
      setItemName('');
      setQuantityRequested('5');
      setNotes('');
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit stock request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (req: StockRequestRecord, nextStatus: StockRequestStatus) => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await updateStockRequestStatus(req, nextStatus, adminNote, actorUid, actorName);
      setFeedback({
        type: 'ok',
        text: `Request marked as ${STOCK_REQUEST_STATUS_LABELS[nextStatus]}. Remember: inventory only updates when a real stock purchase is recorded.`,
      });
      setReviewingId(null);
      setAdminNote('');
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update stock request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">
          {mode === 'admin' ? 'Replenishment Review' : 'Boutique Replenishment'}
        </p>
        <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">
          Stock Requests
        </h2>
        <p className="mt-1 text-sm text-white/60">
          {mode === 'admin'
            ? 'Review restock and new-item requests submitted by staff.'
            : 'Request low-stock items or new customer-requested styles. Track approval status here.'}
        </p>
      </div>

      {/* Important Integrity Rule */}
      <div className="rounded-xl border border-[#D8B66D]/30 bg-[#D8B66D]/5 px-4 py-3 flex items-start gap-3 text-xs text-white/80">
        <Info className="w-4 h-4 text-[#D8B66D] shrink-0 mt-0.5" />
        <span>
          <strong>Inventory Integrity:</strong> Approving a stock request does <strong>not</strong> increase stock quantities. Inventory only increases when a real purchase is recorded in <strong>Stock Purchases</strong>.
        </span>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
              : 'border-red-400/30 bg-red-500/10 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Staff Submission Form */}
      {mode === 'staff' && (
        <form
          onSubmit={handleSubmitRequest}
          className="rounded-xl border border-white/10 bg-[#121212] p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Plus className="w-4 h-4 text-[#D8B66D]" />
            Submit New Stock Request
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                Link Existing Product (Optional)
              </label>
              <select
                value={productId}
                onChange={(e) => handleProductPick(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              >
                <option value="">— Custom / New Item —</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.stockCount} left)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                Item Name *
              </label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Royal Navy Slim Blazer"
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                Category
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
              <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                Size *
              </label>
              <select
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              >
                {sizeOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                Colour *
              </label>
              <select
                value={colour}
                onChange={(e) => setColour(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              >
                {COMMON_COLOURS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                Quantity Needed *
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                required
                value={quantityRequested}
                onChange={(e) => setQuantityRequested(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                Reason *
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
              >
                <option value="Low stock">Low stock</option>
                <option value="Out of stock">Out of stock</option>
                <option value="High customer demand">High customer demand</option>
                <option value="Specific customer order request">Specific customer order request</option>
                <option value="Missing size or colour">Missing size or colour</option>
                <option value="New seasonal style">New seasonal style</option>
              </select>
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                Additional Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Urgency, customer preferences, etc."
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D8B66D] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#080808] hover:bg-[#E8D097] disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm text-white/75">
          <ClipboardList className="w-4 h-4 text-[#D8B66D]" />
          <span>{filteredRequests.length} request(s)</span>
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
          className="rounded-lg border border-white/15 bg-[#121212] px-3.5 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending Review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="fulfilled">Fulfilled</option>
        </select>
      </div>

      {/* Request List */}
      <div className="rounded-xl border border-white/10 bg-[#121212] overflow-hidden">
        {filteredRequests.length === 0 ? (
          <div className="p-10 text-center text-sm text-white/55">
            No stock requests recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {filteredRequests.map((req) => (
              <div key={req.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-white">{req.itemName}</p>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] font-medium ${BADGE_CLASSES[req.status]}`}
                      >
                        {STOCK_REQUEST_STATUS_LABELS[req.status]}
                      </span>
                    </div>
                    <p className="text-xs text-white/60">
                      {req.category ? `${getCategoryLabel(req.category, categories)} · ` : ''}
                      Size: <strong className="text-white/85">{req.size}</strong> · Colour:{' '}
                      <strong className="text-white/85">{req.colour}</strong> · Qty:{' '}
                      <strong className="text-[#E8D097]">{req.quantityRequested}</strong>
                    </p>
                    <p className="text-xs text-white/50">
                      Reason: {req.reason}
                      {mode === 'admin' ? ` · Requested by ${req.staffName}` : ''} ·{' '}
                      {formatDateTime(req.createdAt)}
                    </p>
                    {req.notes && <p className="text-xs text-white/65 italic">&ldquo;{req.notes}&rdquo;</p>}
                    {req.adminNote && (
                      <p className="text-xs text-sky-200/90 pt-1">
                        Admin Note ({req.reviewedByName || 'Admin'}): {req.adminNote}
                      </p>
                    )}
                  </div>

                  {mode === 'admin' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingId(reviewingId === req.id ? null : req.id);
                          setAdminNote(req.adminNote || '');
                        }}
                        className="rounded-lg border border-[#D8B66D]/40 bg-[#D8B66D]/10 px-3 py-1.5 text-[11px] text-[#E8D097] hover:bg-[#D8B66D]/20 cursor-pointer"
                      >
                        {reviewingId === req.id ? 'Close' : 'Review'}
                      </button>
                    </div>
                  )}
                </div>

                {mode === 'admin' && reviewingId === req.id && (
                  <div className="rounded-lg border border-white/10 bg-[#080808] p-4 space-y-3">
                    <input
                      type="text"
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder="Optional note sent to the staff member..."
                      className="w-full rounded-lg border border-white/15 bg-[#121212] px-3.5 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleReview(req, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3.5 py-1.5 text-[11px] font-semibold text-[#080808] hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleReview(req, 'fulfilled')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-1.5 text-[11px] font-semibold text-[#080808] hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Fulfilled
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleReview(req, 'rejected')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-red-400/50 bg-red-500/15 px-3.5 py-1.5 text-[11px] font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
