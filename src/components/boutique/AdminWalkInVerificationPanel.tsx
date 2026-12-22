import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  WALK_IN_PAYMENT_STATUS_LABELS,
  type CategoryRecord,
  type PhysicalSaleRecord,
  type WalkInPaymentStatus,
} from '../../types/store';
import { getCategoryLabel } from '../../lib/assets';
import { formatDateTime } from '../../lib/exportUtils';
import { formatPrice } from '../../lib/validation';
import { markSaleReconciled, verifyOrRejectMpesaSale } from '../../lib/storeService';

interface AdminWalkInVerificationPanelProps {
  sales: PhysicalSaleRecord[];
  categories: CategoryRecord[];
  adminUid: string;
  adminName: string;
  onRefresh: () => Promise<void>;
}

const STATUS_BADGE: Record<WalkInPaymentStatus, string> = {
  cash_received: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  pending_verification: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  verified: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  rejected: 'bg-red-500/15 text-red-300 border-red-400/30',
};

function resolveStatus(sale: PhysicalSaleRecord): WalkInPaymentStatus {
  if (sale.paymentStatus) return sale.paymentStatus;
  return sale.paymentMethod === 'cash' ? 'cash_received' : 'verified';
}

export const AdminWalkInVerificationPanel: React.FC<AdminWalkInVerificationPanelProps> = ({
  sales,
  categories,
  adminUid,
  adminName,
  onRefresh,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | WalkInPaymentStatus | 'reconciliation'>('all');
  const [queryText, setQueryText] = useState('');
  const [activeSale, setActiveSale] = useState<PhysicalSaleRecord | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const summary = useMemo(() => {
    let cashTotal = 0;
    let verifiedMpesa = 0;
    let pendingMpesa = 0;
    let pendingCount = 0;
    let rejectedCount = 0;
    let reconcileCount = 0;
    for (const s of sales) {
      const st = resolveStatus(s);
      if (st === 'cash_received') cashTotal += s.totalAmount;
      else if (st === 'verified') verifiedMpesa += s.totalAmount;
      else if (st === 'pending_verification') {
        pendingMpesa += s.totalAmount;
        pendingCount += 1;
      } else if (st === 'rejected') {
        rejectedCount += 1;
      }
      if (s.reconciliationRequired) reconcileCount += 1;
    }
    return { cashTotal, verifiedMpesa, pendingMpesa, pendingCount, rejectedCount, reconcileCount };
  }, [sales]);

  const filteredSales = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return sales.filter((s) => {
      const st = resolveStatus(s);
      if (filterStatus === 'reconciliation' && !s.reconciliationRequired) return false;
      if (filterStatus !== 'all' && filterStatus !== 'reconciliation' && st !== filterStatus) return false;
      if (!q) return true;
      return (
        s.receiptNumber.toLowerCase().includes(q) ||
        (s.mpesaCode || '').toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q) ||
        s.staffName.toLowerCase().includes(q) ||
        s.items.some((it) => it.productName.toLowerCase().includes(q))
      );
    });
  }, [sales, filterStatus, queryText]);

  const handleDecision = async (sale: PhysicalSaleRecord, decision: 'verified' | 'rejected') => {
    if (decision === 'rejected' && verifyNote.trim().length < 3) {
      setMessage({ type: 'err', text: 'Please add a short internal reason before rejecting this payment.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await verifyOrRejectMpesaSale(sale, decision, verifyNote, adminUid, adminName);
      setMessage({
        type: 'ok',
        text: `${sale.receiptNumber} marked as ${decision}. Staff member has been notified.`,
      });
      setVerifyNote('');
      setActiveSale(null);
      await onRefresh();
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update verification status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async (sale: PhysicalSaleRecord) => {
    setBusy(true);
    setMessage(null);
    try {
      await markSaleReconciled(sale.id, adminUid, sale.receiptNumber);
      setMessage({ type: 'ok', text: `${sale.receiptNumber} marked as reconciled.` });
      await onRefresh();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Could not update.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">
          Administrator Control
        </p>
        <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">
          Walk-In Sales &amp; M-Pesa Verification
        </h2>
        <p className="mt-1 text-sm text-white/60">
          Pending and rejected M-Pesa payments are excluded from verified revenue reports. Rejected transactions are retained permanently for audit history.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#121212] p-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">Cash Received</p>
          <p className="mt-1.5 font-serif text-xl text-emerald-300">{formatPrice(summary.cashTotal, 'KES')}</p>
        </div>
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-amber-200/80">Pending M-Pesa</p>
          <p className="mt-1.5 font-serif text-xl text-amber-300">{formatPrice(summary.pendingMpesa, 'KES')}</p>
          <p className="text-[11px] text-amber-200/70 mt-0.5">{summary.pendingCount} awaiting review</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#121212] p-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">Verified M-Pesa</p>
          <p className="mt-1.5 font-serif text-xl text-sky-300">{formatPrice(summary.verifiedMpesa, 'KES')}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#121212] p-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">Rejected</p>
          <p className="mt-1.5 font-serif text-xl text-red-300">{summary.rejectedCount}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#121212] p-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">Need Reconcile</p>
          <p className="mt-1.5 font-serif text-xl text-[#E8D097]">{summary.reconcileCount}</p>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            message.type === 'ok'
              ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
              : 'border-red-400/30 bg-red-500/10 text-red-200'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search receipt, M-Pesa code, customer, staff, item..."
            className="w-full rounded-lg border border-white/15 bg-[#121212] pl-9 pr-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
          className="rounded-lg border border-white/15 bg-[#121212] px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="pending_verification">Pending Verification</option>
          <option value="cash_received">Cash Received</option>
          <option value="verified">Verified M-Pesa</option>
          <option value="rejected">Rejected M-Pesa</option>
          <option value="reconciliation">Manual Reconciliation Needed</option>
        </select>
      </div>

      {/* Verification Action Drawer */}
      {activeSale && (
        <div className="rounded-xl border border-[#D8B66D]/40 bg-[#161616] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#D8B66D]">
                Review M-Pesa Transaction
              </p>
              <h3 className="mt-1 font-serif text-xl text-white">
                {activeSale.receiptNumber} · {formatPrice(activeSale.totalAmount, activeSale.currency)}
              </h3>
              <p className="text-xs text-white/65 mt-1">
                Code: <span className="font-mono text-[#E8D097]">{activeSale.mpesaCode || '—'}</span> ·
                Customer: {activeSale.customerName || '—'} · Recorded by: {activeSale.staffName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveSale(null);
                setVerifyNote('');
              }}
              className="text-xs text-white/60 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          <textarea
            rows={2}
            value={verifyNote}
            onChange={(e) => setVerifyNote(e.target.value)}
            placeholder="Internal verification note (required when rejecting)..."
            className="w-full rounded-lg border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#D8B66D] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDecision(activeSale, 'verified')}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#080808] hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Verify Payment
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDecision(activeSale, 'rejected')}
              className="inline-flex items-center gap-2 rounded-lg border border-red-400/50 bg-red-500/15 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-red-200 hover:bg-red-500/25 disabled:opacity-50 cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              Reject Payment
            </button>
          </div>

          {activeSale.verificationHistory && activeSale.verificationHistory.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-1.5">
              <p className="text-[11px] uppercase tracking-[0.2em] text-white/50">
                Verification History
              </p>
              {activeSale.verificationHistory.map((ev, idx) => (
                <p key={idx} className="text-xs text-white/75">
                  <strong className={ev.decision === 'verified' ? 'text-emerald-300' : 'text-red-300'}>
                    {ev.decision.toUpperCase()}
                  </strong>{' '}
                  by {ev.actorName} ({new Date(ev.at).toLocaleString()}){ev.note ? ` — ${ev.note}` : ''}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-white/10 bg-[#121212] overflow-hidden">
        {filteredSales.length === 0 ? (
          <div className="p-10 text-center text-sm text-white/55">
            No walk-in sales match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#080808] text-[10px] uppercase tracking-[0.18em] text-white/50 border-b border-white/10">
                <tr>
                  <th className="px-4 py-3.5">Receipt / Date</th>
                  <th className="px-4 py-3.5">Item &amp; Variation</th>
                  <th className="px-4 py-3.5">Staff</th>
                  <th className="px-4 py-3.5">Payment</th>
                  <th className="px-4 py-3.5">Amount</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredSales.map((s) => {
                  const st = resolveStatus(s);
                  const first = s.items[0];
                  return (
                    <tr key={s.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-mono text-white font-medium">{s.receiptNumber}</p>
                        <p className="text-[11px] text-white/45 mt-0.5">{formatDateTime(s.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="text-white font-medium">
                          {first?.productName || 'Walk-In Item'}
                          {s.items.length > 1 ? ` (+${s.items.length - 1} more)` : ''}
                        </p>
                        <p className="text-[11px] text-white/55 mt-0.5">
                          {getCategoryLabel(s.itemType || first?.category || '', categories)} ·{' '}
                          {first?.size} · {first?.colour} · ×{s.itemCount}
                        </p>
                        {s.reconciliationRequired && (
                          <span className="inline-flex items-center gap-1 mt-1 text-[10px] text-amber-300">
                            <AlertTriangle className="w-3 h-3" /> Manual item — reconcile stock
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-white/80">{s.staffName}</td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="uppercase text-white/85">{s.paymentMethod}</p>
                        {s.mpesaCode && (
                          <p className="font-mono text-[11px] text-[#E8D097] mt-0.5">{s.mpesaCode}</p>
                        )}
                        {s.customerName && (
                          <p className="text-[11px] text-white/55 mt-0.5">{s.customerName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top font-semibold text-white">
                        {formatPrice(s.totalAmount, s.currency)}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] font-medium ${STATUS_BADGE[st]}`}
                        >
                          {st === 'pending_verification' && <Clock className="w-3 h-3" />}
                          {WALK_IN_PAYMENT_STATUS_LABELS[st]}
                        </span>
                        {s.verificationNote && (
                          <p className="text-[10px] text-white/50 mt-1 max-w-[160px] truncate">
                            {s.verificationNote}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right space-y-1.5">
                        {s.paymentMethod === 'mpesa' && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSale(s);
                              setVerifyNote('');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D8B66D]/40 bg-[#D8B66D]/10 px-3 py-1.5 text-[11px] text-[#E8D097] hover:bg-[#D8B66D]/20 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {st === 'pending_verification' ? 'Review' : 'History'}
                          </button>
                        )}
                        {s.reconciliationRequired && (
                          <div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReconcile(s)}
                              className="text-[10px] text-amber-300 underline hover:text-amber-200 cursor-pointer"
                            >
                              Mark reconciled
                            </button>
                          </div>
                        )}
                      </td>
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
};
