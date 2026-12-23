import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  Mail,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { downloadCsv, formatDateTime, toMillis } from '../../lib/exportUtils';
import { formatMoney } from '../../lib/validation';
import {
  ORDER_STATUS_LABELS,
  type AccountStatus,
  type OrderRecord,
  type UserAccount,
} from '../../types/store';

type CustomerFilter = 'all' | 'active' | 'suspended' | 'disabled' | 'verified' | 'unverified';

export function AdminCustomersPanel({
  adminUid,
  customers,
  orders,
  onSetAccountStatus,
  onSaveAdminNote,
  showNotice,
}: {
  adminUid: string;
  customers: UserAccount[];
  orders: OrderRecord[];
  onSetAccountStatus: (
    actorUid: string,
    targetUid: string,
    newStatus: AccountStatus,
    reason?: string
  ) => Promise<void>;
  onSaveAdminNote: (
    actorUid: string,
    targetUid: string,
    note: string
  ) => Promise<void>;
  showNotice: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const ordersByCustomer = useMemo(() => {
    const map = new Map<string, OrderRecord[]>();
    for (const o of orders) {
      if (!o.customerId) continue;
      const list = map.get(o.customerId) || [];
      list.push(o);
      map.set(o.customerId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    }
    return map;
  }, [orders]);

  const stats = useMemo(() => {
    const total = customers.length;
    const active = customers.filter((c) => c.accountStatus === 'active').length;
    const suspended = customers.filter((c) => c.accountStatus === 'suspended').length;
    const disabled = customers.filter((c) => c.accountStatus === 'disabled').length;
    const verified = customers.filter((c) => c.emailVerified === true).length;
    const unverified = customers.filter((c) => c.emailVerified !== true).length;
    return { total, active, suspended, disabled, verified, unverified };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter === 'active' && c.accountStatus !== 'active') return false;
      if (filter === 'suspended' && c.accountStatus !== 'suspended') return false;
      if (filter === 'disabled' && c.accountStatus !== 'disabled') return false;
      if (filter === 'verified' && c.emailVerified !== true) return false;
      if (filter === 'unverified' && c.emailVerified === true) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phoneNumber || '').toLowerCase().includes(q) ||
        c.uid.toLowerCase().includes(q)
      );
    });
  }, [customers, search, filter]);

  const selected = useMemo(
    () => (selectedUid ? customers.find((c) => c.uid === selectedUid) || null : null),
    [customers, selectedUid]
  );

  const openDetails = (c: UserAccount) => {
    setSelectedUid(c.uid);
    setNoteDraft(c.adminNote || '');
    setActionReason('');
  };

  const handleStatusChange = async (c: UserAccount, next: AccountStatus) => {
    setBusyUid(c.uid);
    try {
      await onSetAccountStatus(adminUid, c.uid, next, actionReason.trim() || undefined);
      setActionReason('');
      showNotice(`Updated ${c.fullName}'s account status to ${next}.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not update customer status.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveNote = async (c: UserAccount) => {
    setBusyUid(c.uid);
    try {
      await onSaveAdminNote(adminUid, c.uid, noteDraft.trim().slice(0, 500));
      showNotice(`Saved administrative note for ${c.fullName}.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not save administrative note.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'UID',
      'Full Name',
      'Email',
      'Phone',
      'Email Verified',
      'Account Status',
      'Registered At',
      'Last Login',
      'Order Count',
      'Admin Note',
    ];
    const rows = filtered.map((c) => [
      c.uid,
      c.fullName,
      c.email,
      c.phoneNumber || 'Not provided',
      c.emailVerified === true ? 'Verified' : c.emailVerified === false ? 'Unverified' : 'Not yet synced',
      c.accountStatus,
      formatDateTime(c.createdAt),
      formatDateTime(c.lastLoginAt),
      (ordersByCustomer.get(c.uid) || []).length,
      c.adminNote || '',
    ]);
    downloadCsv(`royal-threads-customers-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showNotice(`Exported ${filtered.length} customer record(s) to CSV.`);
  };

  return (
    <div className="space-y-6">
      {/* Live KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Customers', value: stats.total, tone: 'text-[#101010]' },
          { label: 'Email Verified', value: stats.verified, tone: 'text-emerald-700' },
          { label: 'Unverified / Pending', value: stats.unverified, tone: 'text-amber-700' },
          { label: 'Active Accounts', value: stats.active, tone: 'text-[#101010]' },
          { label: 'Suspended / Disabled', value: stats.suspended + stats.disabled, tone: 'text-red-700' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-[20px] bg-white border border-[#101010]/10 p-5 shadow-sm"
          >
            <p className="text-[11px] uppercase tracking-[0.1em] text-[#777777]">{kpi.label}</p>
            <p className={`mt-2 font-editorial text-3xl tabular-nums ${kpi.tone}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="rounded-[20px] bg-white border border-[#101010]/10 p-4 shadow-sm flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone, or UID…"
            className="w-full rounded-full border border-[#D4D0C7] pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-[#D8B66D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as CustomerFilter)}
            className="rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs focus:outline-none focus:border-[#D8B66D]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="disabled">Disabled</option>
            <option value="verified">Email Verified</option>
            <option value="unverified">Unverified / Pending</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#101010]/20 px-4 py-2 text-xs font-medium hover:border-[#D8B66D] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Note on phone verification & email verification */}
      <p className="text-[11px] text-[#666666] px-1">
        Live directory synchronized with Firebase Authentication accounts. Email verification updates automatically once a customer confirms their link and signs in or refreshes. Phone OTP verification is not currently enabled.
      </p>

      {/* Customer Table */}
      <div className="rounded-[20px] bg-white border border-[#101010]/10 p-5 overflow-x-auto shadow-sm">
        {filtered.length === 0 ? (
          <p className="text-sm text-[#666666] py-10 text-center">
            {customers.length === 0
              ? 'No registered customers yet. New customer sign-ups will appear here live.'
              : 'No customers match your current search or filter.'}
          </p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#101010]/12 text-left text-[11px] uppercase tracking-[0.08em] text-[#777777]">
                <th className="py-3 pr-4">Customer</th>
                <th className="py-3 pr-4">Contact</th>
                <th className="py-3 pr-4">Registered</th>
                <th className="py-3 pr-4">Verification</th>
                <th className="py-3 pr-4">Account</th>
                <th className="py-3 pr-4">Last Login</th>
                <th className="py-3 pr-4 text-right">Orders</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#101010]/8">
              {filtered.map((c) => {
                const cOrders = ordersByCustomer.get(c.uid) || [];
                const isVerified = c.emailVerified === true;
                return (
                  <tr key={c.uid} className="hover:bg-[#FBF9F4]/60 transition-colors">
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-[#101010]">{c.fullName}</p>
                      <p className="text-[10px] font-mono text-[#888888] mt-0.5">
                        {c.uid.slice(0, 12)}…
                      </p>
                    </td>
                    <td className="py-3.5 pr-4">
                      <p className="text-[#101010] flex items-center gap-1">
                        <Mail className="w-3 h-3 text-[#9A7A35] shrink-0" />
                        <span>{c.email}</span>
                      </p>
                      <p className="text-[#666666] mt-0.5">
                        {c.phoneNumber || 'Phone not provided'}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap text-[#555555]">
                      {formatDateTime(c.createdAt)}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${
                          isVerified
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        {isVerified ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <ShieldAlert className="w-3 h-3" />
                        )}
                        {isVerified
                          ? 'Email Verified'
                          : c.emailVerified === false
                            ? 'Unverified'
                            : 'Pending Sync'}
                      </span>
                      <p className="text-[10px] text-[#888888] mt-1">Phone: Not enabled</p>
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] capitalize ${
                          c.accountStatus === 'active'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : c.accountStatus === 'suspended'
                              ? 'bg-amber-50 border-amber-200 text-amber-800'
                              : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                      >
                        {c.accountStatus}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap text-[#555555]">
                      {c.lastLoginAt ? formatDateTime(c.lastLoginAt) : '—'}
                    </td>
                    <td className="py-3.5 pr-4 text-right font-semibold tabular-nums">
                      {cOrders.length}
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetails(c)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#101010]/20 px-3 py-1 text-[11px] hover:border-[#D8B66D] transition-colors cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          Details
                        </button>
                        <button
                          type="button"
                          disabled={busyUid === c.uid}
                          onClick={() =>
                            void handleStatusChange(
                              c,
                              c.accountStatus === 'active' ? 'suspended' : 'active'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-[#101010]/20 px-3 py-1 text-[11px] hover:border-[#D8B66D] disabled:opacity-40 transition-colors cursor-pointer"
                        >
                          {c.accountStatus === 'active' ? (
                            <>
                              <UserX className="w-3 h-3" />
                              Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3 h-3" />
                              Restore
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Customer Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedUid(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[24px] bg-white border border-[#101010]/10 shadow-2xl p-6 sm:p-8 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#101010]/10 pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#9A7A35] font-semibold">
                  Customer Account Profile
                </p>
                <h2 className="mt-1 font-editorial text-2xl text-[#101010]">
                  {selected.fullName}
                </h2>
                <p className="text-xs font-mono text-[#777777] mt-0.5">{selected.uid}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUid(null)}
                className="rounded-full p-2 border border-[#101010]/15 hover:border-[#D8B66D] cursor-pointer"
                aria-label="Close customer details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-[16px] bg-[#F6F5F2] p-4 space-y-1.5">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#777777]">Email</p>
                <p className="font-medium break-all">{selected.email}</p>
                <p className="text-[11px] text-[#555555]">
                  {selected.emailVerified === true
                    ? `Verified${selected.emailVerifiedAt ? ` (${formatDateTime(selected.emailVerifiedAt)})` : ''}`
                    : selected.emailVerified === false
                      ? 'Not yet verified'
                      : 'Pending client sync'}
                </p>
              </div>
              <div className="rounded-[16px] bg-[#F6F5F2] p-4 space-y-1.5">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#777777]">Phone &amp; Status</p>
                <p className="font-medium">{selected.phoneNumber || 'Not provided'}</p>
                <p className="text-[11px] text-[#555555]">
                  Phone verification: Not enabled · Account:{' '}
                  <span className="capitalize font-semibold">{selected.accountStatus}</span>
                </p>
              </div>
              <div className="rounded-[16px] bg-[#F6F5F2] p-4 space-y-1">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#777777]">Registered</p>
                <p className="font-medium">{formatDateTime(selected.createdAt)}</p>
              </div>
              <div className="rounded-[16px] bg-[#F6F5F2] p-4 space-y-1">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#777777]">Last Login</p>
                <p className="font-medium">
                  {selected.lastLoginAt ? formatDateTime(selected.lastLoginAt) : 'Not recorded'}
                </p>
              </div>
            </div>

            {/* Account Status Control */}
            <div className="rounded-[18px] border border-[#101010]/10 p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#9A7A35]" />
                Account Status Control
              </p>
              <input
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Optional reason logged to security audit trail…"
                className="w-full rounded-[12px] border border-[#D4D0C7] px-3.5 py-2 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                {(['active', 'suspended', 'disabled'] as AccountStatus[]).map((statusOption) => (
                  <button
                    key={statusOption}
                    type="button"
                    disabled={busyUid === selected.uid || selected.accountStatus === statusOption}
                    onClick={() => void handleStatusChange(selected, statusOption)}
                    className={`rounded-full px-4 py-1.5 text-xs font-medium capitalize border transition-colors cursor-pointer disabled:opacity-40 ${
                      selected.accountStatus === statusOption
                        ? 'bg-[#080808] text-white border-[#080808]'
                        : 'border-[#101010]/20 hover:border-[#D8B66D]'
                    }`}
                  >
                    Set {statusOption}
                  </button>
                ))}
              </div>
            </div>

            {/* Admin Note */}
            <div className="rounded-[18px] border border-[#101010]/10 p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em]">
                Internal Administrative Note
              </p>
              <textarea
                rows={3}
                maxLength={500}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Private notes visible only to the administrator (max 500 chars)…"
                className="w-full rounded-[12px] border border-[#D4D0C7] px-3.5 py-2 text-xs"
              />
              <button
                type="button"
                disabled={busyUid === selected.uid}
                onClick={() => void handleSaveNote(selected)}
                className="rounded-full bg-[#D8B66D] text-[#080808] px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#E8D39C] disabled:opacity-50 transition-colors cursor-pointer"
              >
                Save Note
              </button>
            </div>

            {/* Order History */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em]">
                Order History ({(ordersByCustomer.get(selected.uid) || []).length})
              </h3>
              {(ordersByCustomer.get(selected.uid) || []).length === 0 ? (
                <p className="text-xs text-[#666666] rounded-[14px] bg-[#F6F5F2] p-4">
                  This customer has not placed any online orders yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {(ordersByCustomer.get(selected.uid) || []).map((o) => (
                    <div
                      key={o.id}
                      className="rounded-[14px] border border-[#101010]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold">{o.orderNumber}</p>
                        <p className="text-[11px] text-[#666666]">{formatDateTime(o.createdAt)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">
                          {formatMoney(o.totalAmount, o.currency || 'KES')}
                        </p>
                        <p className="text-[11px] text-[#666666]">
                          {ORDER_STATUS_LABELS[o.status] || o.status}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
