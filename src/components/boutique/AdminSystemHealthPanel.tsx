import { useEffect, useState } from 'react';
import { Database, Download, HardDrive, Info, ShieldCheck } from 'lucide-react';
import { downloadCsv, formatDateTime } from '../../lib/exportUtils';
import type { OrderRecord, PhysicalSaleRecord, Product, UserAccount } from '../../types/store';
import type { SyncStatus } from '../LiveSyncIndicator';

interface VersionInfo {
  version: string;
  buildId: string;
  environment?: string;
}

function downloadJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function AdminSystemHealthPanel({
  syncStatus,
  lastSyncedAt,
  customers,
  products,
  orders,
  physicalSales,
  showNotice,
}: {
  syncStatus: SyncStatus;
  lastSyncedAt: Date | null;
  customers: UserAccount[];
  products: Product[];
  orders: OrderRecord[];
  physicalSales: PhysicalSaleRecord[];
  showNotice: (msg: string) => void;
}) {
  const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);

  useEffect(() => {
    fetch('/api/app/version', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setVersionInfo(data as VersionInfo | null))
      .catch(() => setVersionInfo(null));
  }, []);

  const stamp = new Date().toISOString().slice(0, 10);

  const exportFullJsonBackup = () => {
    downloadJson(`royal-threads-backup-${stamp}.json`, {
      exportedAt: new Date().toISOString(),
      version: versionInfo?.version || '0.0.0',
      recordCounts: {
        customers: customers.length,
        products: products.length,
        orders: orders.length,
        physicalSales: physicalSales.length,
      },
      customers,
      products,
      orders,
      physicalSales,
    });
    showNotice('Downloaded JSON backup snapshot of customers, products, orders, and walk-in sales.');
  };

  const exportOrdersCsv = () => {
    downloadCsv(
      `royal-threads-orders-${stamp}.csv`,
      ['Order Number', 'Customer Name', 'Email', 'Phone', 'Status', 'Payment Status', 'Total', 'Currency', 'Created At'],
      orders.map((o) => [
        o.orderNumber,
        o.customerName,
        o.customerEmail || '',
        o.whatsappPhone,
        o.status,
        o.paymentStatus,
        o.totalAmount,
        o.currency || 'KES',
        formatDateTime(o.createdAt),
      ])
    );
    showNotice(`Exported ${orders.length} online order(s) to CSV.`);
  };

  const exportProductsCsv = () => {
    downloadCsv(
      `royal-threads-products-${stamp}.csv`,
      ['ID', 'Name', 'Category', 'Status', 'Selling Price', 'Currency', 'Stock Count'],
      products.map((p) => [
        p.id,
        p.name,
        p.category,
        p.status,
        p.price,
        p.currency || 'KES',
        p.stockCount,
      ])
    );
    showNotice(`Exported ${products.length} product(s) to CSV.`);
  };

  return (
    <div className="rounded-[24px] bg-white border border-[#101010]/10 p-6 sm:p-8 space-y-6 shadow-sm max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#101010]/10 pb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#9A7A35] font-semibold">
            Central Cloud Backend
          </p>
          <h2 className="mt-1 font-editorial text-2xl">System Health, Quotas &amp; Backups</h2>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F5F2] border border-[#101010]/10 px-3 py-1 text-[11px] font-medium">
          <Database className="w-3.5 h-3.5 text-[#9A7A35]" />
          App v{versionInfo?.version || '0.0.0'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="rounded-[18px] bg-[#F6F5F2] p-4 space-y-1">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#777777]">Live Stream</p>
          <p className="font-semibold capitalize">{syncStatus}</p>
          <p className="text-[11px] text-[#666666]">
            {lastSyncedAt
              ? `Last server sync: ${lastSyncedAt.toLocaleTimeString('en-KE')}`
              : 'Awaiting first server confirmation'}
          </p>
        </div>
        <div className="rounded-[18px] bg-[#F6F5F2] p-4 space-y-1">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#777777]">Active Records Loaded</p>
          <p className="font-semibold tabular-nums">
            {customers.length} customers · {products.length} products
          </p>
          <p className="text-[11px] text-[#666666] tabular-nums">
            {orders.length} online orders · {physicalSales.length} walk-in sales
          </p>
        </div>
        <div className="rounded-[18px] bg-[#F6F5F2] p-4 space-y-1">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#777777]">Environment</p>
          <p className="font-semibold capitalize">{versionInfo?.environment || 'production'}</p>
          <p className="text-[11px] text-[#666666] truncate font-mono">
            Build {versionInfo?.buildId || '—'}
          </p>
        </div>
      </div>

      {/* Honest Backup & Billing Disclosures */}
      <div className="rounded-[18px] border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 space-y-2">
        <p className="font-semibold uppercase tracking-[0.12em] flex items-center gap-1.5">
          <Info className="w-4 h-4 shrink-0" />
          Hosting, Quotas &amp; Backup Notes
        </p>
        <ul className="list-disc pl-5 space-y-1 text-[11px] leading-relaxed">
          <li>
            <strong>Firebase Spark Free Limits:</strong> 50,000 document reads/day, 20,000 writes/day, and 1 GiB storage. Live listeners in this portal use bounded queries to conserve quota.
          </li>
          <li>
            <strong>Automatic Backups:</strong> Automated scheduled cloud backups are <em>not</em> currently enabled on the free tier. Use the manual export buttons below regularly.
          </li>
          <li>
            <strong>Storage &amp; Commercial Hosting:</strong> Provisioning new Firebase Storage buckets requires the Blaze plan, and Vercel Hobby is restricted to non-commercial use (consider Vercel Pro or Cloudflare Pages for commercial hosting).
          </li>
        </ul>
      </div>

      {/* Authorized Manual Exports */}
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#9A7A35]" />
          Authorized Administrator Data Exports
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={exportFullJsonBackup}
            className="inline-flex items-center gap-2 rounded-full bg-[#080808] text-white px-5 py-2.5 text-xs font-medium hover:bg-[#1E1E1E] transition-colors cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5 text-[#D8B66D]" />
            Download Full JSON Snapshot
          </button>
          <button
            type="button"
            onClick={exportOrdersCsv}
            className="inline-flex items-center gap-2 rounded-full border border-[#101010]/20 px-5 py-2.5 text-xs font-medium hover:border-[#D8B66D] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Orders CSV
          </button>
          <button
            type="button"
            onClick={exportProductsCsv}
            className="inline-flex items-center gap-2 rounded-full border border-[#101010]/20 px-5 py-2.5 text-xs font-medium hover:border-[#D8B66D] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Products CSV
          </button>
        </div>
      </div>
    </div>
  );
}
