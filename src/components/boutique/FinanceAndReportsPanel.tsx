import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Printer,
  RefreshCw,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  EXPENSE_CATEGORY_LABELS,
  ORDER_STATUS_LABELS,
  POS_PAYMENT_METHOD_LABELS,
  type ExpenseCategory,
  type ExpenseRecord,
  type OrderRecord,
  type PhysicalSaleRecord,
  type PosPaymentMethod,
  type Product,
  type StockBatchRecord,
  type StockPurchaseRecord,
  type StockVariantRecord,
  type SupplierRecord,
} from '../../types/store';
import { formatMoney } from '../../lib/validation';
import {
  downloadCsv,
  formatShortDate,
  isInDateRange,
  periodKey,
  todayIsoDate,
} from '../../lib/exportUtils';
import {
  createExpense,
  deleteExpense,
  reconcileFifoAllocations,
  uploadBusinessReceipt,
  type FifoReconciliationResult,
} from '../../lib/storeService';

interface FinanceAndReportsPanelProps {
  view: 'profit' | 'expenses' | 'valuation' | 'reports';
  products: Product[];
  variants: StockVariantRecord[];
  batches: StockBatchRecord[];
  purchases: StockPurchaseRecord[];
  suppliers: SupplierRecord[];
  orders: OrderRecord[];
  physicalSales: PhysicalSaleRecord[];
  expenses: ExpenseRecord[];
  userUid: string;
  userName: string;
  canDeleteExpenses?: boolean;
  onChanged: () => Promise<void> | void;
}

type ReportKey =
  | 'current_inventory'
  | 'stock_purchases'
  | 'stock_valuation'
  | 'physical_sales'
  | 'online_orders'
  | 'combined_sales'
  | 'gross_profit'
  | 'net_profit'
  | 'expenses'
  | 'suppliers'
  | 'low_stock';

const REPORT_LABELS: Record<ReportKey, string> = {
  current_inventory: 'Current Inventory Report',
  stock_purchases: 'Stock Purchases Report',
  stock_valuation: 'Stock Valuation Report',
  physical_sales: 'Physical Boutique Sales Report',
  online_orders: 'Online Orders Report',
  combined_sales: 'Combined Sales Report',
  gross_profit: 'Gross Profit Report (FIFO)',
  net_profit: 'Net Profit Report',
  expenses: 'Operating Expenses Report',
  suppliers: 'Suppliers & Balances Report',
  low_stock: 'Low-Stock Alert Report',
};

export const FinanceAndReportsPanel: React.FC<FinanceAndReportsPanelProps> = ({
  view,
  products,
  variants,
  batches,
  purchases,
  suppliers,
  orders,
  physicalSales,
  expenses,
  userUid,
  userName,
  canDeleteExpenses = true,
  onChanged,
}) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [periodMode, setPeriodMode] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [reportKey, setReportKey] = useState<ReportKey>('combined_sales');

  // FIFO sync state
  const [reconciling, setReconciling] = useState(false);
  const [fifoResult, setFifoResult] = useState<FifoReconciliationResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Expense form
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('rent');
  const [expAmount, setExpAmount] = useState(0);
  const [expDate, setExpDate] = useState(todayIsoDate());
  const [expPayment, setExpPayment] = useState<PosPaymentMethod>('mpesa');
  const [expDesc, setExpDesc] = useState('');
  const [expReceipt, setExpReceipt] = useState<File | null>(null);
  const [savingExp, setSavingExp] = useState(false);

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const activeOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status !== 'cancelled' && isInDateRange(o.createdAt, fromDate, toDate)
      ),
    [orders, fromDate, toDate]
  );

  const verifiedPhysicalSales = useMemo(
    () =>
      physicalSales.filter(
        (s) =>
          s.paymentStatus !== 'pending_verification' &&
          s.paymentStatus !== 'rejected'
      ),
    [physicalSales]
  );

  const filteredSales = useMemo(
    () => verifiedPhysicalSales.filter((s) => isInDateRange(s.createdAt, fromDate, toDate)),
    [verifiedPhysicalSales, fromDate, toDate]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => isInDateRange(e.expenseDate, fromDate, toDate)),
    [expenses, fromDate, toDate]
  );

  const filteredPurchases = useMemo(
    () => purchases.filter((p) => isInDateRange(p.receivingDate, fromDate, toDate)),
    [purchases, fromDate, toDate]
  );

  const unallocatedCount = useMemo(
    () =>
      orders.filter((o) => o.status !== 'cancelled' && !o.fifoAllocated).length +
      verifiedPhysicalSales.filter((s) => !s.fifoAllocated && !s.isManualItem).length,
    [orders, verifiedPhysicalSales]
  );

  const profitSummary = useMemo(() => {
    const onlineRevenue = activeOrders.reduce((acc, o) => acc + (Number(o.subtotal) || 0), 0);
    const physicalRevenue = filteredSales.reduce((acc, s) => acc + (Number(s.totalAmount) || 0), 0);
    const totalRevenue = onlineRevenue + physicalRevenue;

    const onlineCogs = activeOrders.reduce((acc, o) => acc + (o.fifoAllocated ? Number(o.costOfGoodsSold) || 0 : 0), 0);
    const physicalCogs = filteredSales.reduce((acc, s) => acc + (s.fifoAllocated ? Number(s.costOfGoodsSold) || 0 : 0), 0);
    const totalCogs = onlineCogs + physicalCogs;

    const allocatedRevenue =
      activeOrders.reduce((acc, o) => acc + (o.fifoAllocated ? Number(o.subtotal) || 0 : 0), 0) +
      filteredSales.reduce((acc, s) => acc + (s.fifoAllocated ? Number(s.totalAmount) || 0 : 0), 0);

    const grossProfit = allocatedRevenue - totalCogs;
    const totalExpenses = filteredExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
    const netProfit = grossProfit - totalExpenses;

    const byPeriod = new Map<string, { revenue: number; cogs: number; gross: number; expenses: number }>();
    const addPeriod = (key: string, field: 'revenue' | 'cogs' | 'gross' | 'expenses', amt: number) => {
      const cur = byPeriod.get(key) || { revenue: 0, cogs: 0, gross: 0, expenses: 0 };
      cur[field] += amt;
      byPeriod.set(key, cur);
    };

    activeOrders.forEach((o) => {
      const k = periodKey(o.createdAt, periodMode);
      addPeriod(k, 'revenue', Number(o.subtotal) || 0);
      if (o.fifoAllocated) {
        addPeriod(k, 'cogs', Number(o.costOfGoodsSold) || 0);
        addPeriod(k, 'gross', Number(o.grossProfit) || 0);
      }
    });
    filteredSales.forEach((s) => {
      const k = periodKey(s.createdAt, periodMode);
      addPeriod(k, 'revenue', Number(s.totalAmount) || 0);
      if (s.fifoAllocated) {
        addPeriod(k, 'cogs', Number(s.costOfGoodsSold) || 0);
        addPeriod(k, 'gross', Number(s.grossProfit) || 0);
      }
    });
    filteredExpenses.forEach((e) => {
      const k = periodKey(e.expenseDate, periodMode);
      addPeriod(k, 'expenses', Number(e.amount) || 0);
    });

    const byProduct = new Map<string, { name: string; qty: number; revenue: number; cogs: number }>();
    const byCategory = new Map<string, { qty: number; revenue: number; cogs: number }>();

    const trackItem = (pid: string, name: string, qty: number, rev: number, cogs: number) => {
      const curP = byProduct.get(pid) || { name, qty: 0, revenue: 0, cogs: 0 };
      curP.qty += qty;
      curP.revenue += rev;
      curP.cogs += cogs;
      byProduct.set(pid, curP);

      const cat = productMap.get(pid)?.category || 'uncategorized';
      const curC = byCategory.get(cat) || { qty: 0, revenue: 0, cogs: 0 };
      curC.qty += qty;
      curC.revenue += rev;
      curC.cogs += cogs;
      byCategory.set(cat, curC);
    };

    activeOrders.forEach((o) =>
      o.items.forEach((it) =>
        trackItem(
          it.productId,
          it.name,
          it.quantity,
          it.unitPrice * it.quantity,
          it.fifoAllocated ? Number(it.costOfGoodsSold) || 0 : 0
        )
      )
    );
    filteredSales.forEach((s) =>
      s.items.forEach((it) =>
        trackItem(
          it.productId,
          it.productName,
          it.quantity,
          it.lineTotal,
          it.fifoAllocated ? Number(it.costOfGoodsSold) || 0 : 0
        )
      )
    );

    return {
      onlineRevenue,
      physicalRevenue,
      totalRevenue,
      allocatedRevenue,
      totalCogs,
      grossProfit,
      totalExpenses,
      netProfit,
      periods: Array.from(byPeriod.entries()).sort((a, b) => b[0].localeCompare(a[0])),
      products: Array.from(byProduct.values()).sort((a, b) => b.revenue - a.revenue),
      categories: Array.from(byCategory.entries()).sort((a, b) => b[1].revenue - a[1].revenue),
    };
  }, [activeOrders, filteredSales, filteredExpenses, periodMode, productMap]);

  const valuation = useMemo(() => {
    const activeBatches = batches.filter((b) => b.remainingQty > 0);
    let totalPieces = 0;
    let totalCost = 0;
    let potentialSelling = 0;
    const catMap = new Map<string, { pieces: number; cost: number; selling: number }>();

    activeBatches.forEach((b) => {
      const prod = productMap.get(b.productId);
      const sellPrice = Number(prod?.price) || 0;
      const cat = prod?.category || 'uncategorized';
      const batchCost = b.remainingQty * b.buyingPrice;
      const batchSell = b.remainingQty * sellPrice;

      totalPieces += b.remainingQty;
      totalCost += batchCost;
      potentialSelling += batchSell;

      const cur = catMap.get(cat) || { pieces: 0, cost: 0, selling: 0 };
      cur.pieces += b.remainingQty;
      cur.cost += batchCost;
      cur.selling += batchSell;
      catMap.set(cat, cur);
    });

    return {
      totalPieces,
      totalCost,
      potentialSelling,
      potentialGrossProfit: potentialSelling - totalCost,
      categories: Array.from(catMap.entries()).sort((a, b) => b[1].cost - a[1].cost),
    };
  }, [batches, productMap]);

  const handleRunFifo = async () => {
    setReconciling(true);
    setError(null);
    setMessage(null);
    try {
      const res = await reconcileFifoAllocations();
      setFifoResult(res);
      setMessage(
        `FIFO allocation completed: ${res.allocatedSales} walk-in sale(s) and ${res.allocatedOrders} online order(s) allocated.`
      );
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'FIFO reconciliation failed.');
    } finally {
      setReconciling(false);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDesc.trim() || expAmount <= 0) {
      setError('Enter a valid expense amount and description.');
      return;
    }
    setSavingExp(true);
    setError(null);
    setMessage(null);
    try {
      let receiptUrl: string | undefined;
      if (expReceipt) {
        receiptUrl = await uploadBusinessReceipt('expenses', expReceipt);
      }
      await createExpense({
        category: expCategory,
        amount: expAmount,
        currency: 'KES',
        expenseDate: expDate,
        description: expDesc,
        paymentMethod: expPayment,
        receiptUrl,
        recordedByUid: userUid,
        recordedByName: userName,
      });
      setExpAmount(0);
      setExpDesc('');
      setExpReceipt(null);
      setMessage('Operating expense recorded.');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record expense.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    setError(null);
    try {
      await deleteExpense(id);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete expense.');
    }
  };

  const reportTable = useMemo((): { headers: string[]; rows: (string | number)[][] } => {
    switch (reportKey) {
      case 'current_inventory':
        return {
          headers: ['Product', 'Code', 'Category', 'Size', 'Colour', 'Available', 'Sold', 'Reorder At', 'Selling Price'],
          rows: variants.map((v) => [
            v.productName,
            v.productCode || '',
            v.category,
            v.size,
            v.colour,
            v.availableQty,
            v.soldQty,
            v.reorderThreshold,
            v.sellingPrice,
          ]),
        };
      case 'low_stock':
        return {
          headers: ['Product', 'Code', 'Size', 'Colour', 'Available', 'Reorder At'],
          rows: variants
            .filter((v) => v.availableQty <= v.reorderThreshold)
            .map((v) => [v.productName, v.productCode || '', v.size, v.colour, v.availableQty, v.reorderThreshold]),
        };
      case 'stock_purchases':
        return {
          headers: ['Received Date', 'Ref', 'Supplier', 'Product', 'Size', 'Colour', 'Qty', 'Unit Cost', 'Total Cost', 'Status', 'Paid'],
          rows: filteredPurchases.map((p) => [
            p.receivingDate,
            p.purchaseRef,
            p.supplierName,
            p.productName,
            p.size,
            p.colour,
            p.quantity,
            p.buyingPrice,
            p.totalCost,
            p.paymentStatus,
            p.amountPaid,
          ]),
        };
      case 'stock_valuation':
        return {
          headers: ['Category', 'Remaining Pieces', 'Purchase Cost Value', 'Potential Selling Value', 'Potential Gross Profit'],
          rows: valuation.categories.map(([cat, info]) => [
            cat,
            info.pieces,
            info.cost,
            info.selling,
            info.selling - info.cost,
          ]),
        };
      case 'physical_sales':
        return {
          headers: ['Receipt', 'Date', 'Items', 'Payment', 'Discount', 'Total', 'COGS (FIFO)', 'Gross Profit', 'Staff'],
          rows: filteredSales.map((s) => [
            s.receiptNumber,
            formatShortDate(s.createdAt),
            s.itemCount,
            POS_PAYMENT_METHOD_LABELS[s.paymentMethod],
            s.discountTotal,
            s.totalAmount,
            s.fifoAllocated ? s.costOfGoodsSold ?? 0 : 'Pending',
            s.fifoAllocated ? s.grossProfit ?? 0 : 'Pending',
            s.staffName,
          ]),
        };
      case 'online_orders':
        return {
          headers: ['Order #', 'Date', 'Customer', 'Status', 'Payment', 'Subtotal', 'Delivery', 'Total', 'COGS (FIFO)', 'Gross Profit'],
          rows: activeOrders.map((o) => [
            o.orderNumber,
            formatShortDate(o.createdAt),
            o.customerName,
            ORDER_STATUS_LABELS[o.status],
            o.paymentStatus,
            o.subtotal,
            o.deliveryFee,
            o.totalAmount,
            o.fifoAllocated ? o.costOfGoodsSold ?? 0 : 'Pending',
            o.fifoAllocated ? o.grossProfit ?? 0 : 'Pending',
          ]),
        };
      case 'combined_sales':
        return {
          headers: ['Channel', 'Reference', 'Date', 'Revenue', 'COGS (FIFO)', 'Gross Profit'],
          rows: [
            ...activeOrders.map((o) => [
              'Online',
              o.orderNumber,
              formatShortDate(o.createdAt),
              o.subtotal,
              o.fifoAllocated ? o.costOfGoodsSold ?? 0 : 'Pending',
              o.fifoAllocated ? o.grossProfit ?? 0 : 'Pending',
            ]),
            ...filteredSales.map((s) => [
              'Physical POS',
              s.receiptNumber,
              formatShortDate(s.createdAt),
              s.totalAmount,
              s.fifoAllocated ? s.costOfGoodsSold ?? 0 : 'Pending',
              s.fifoAllocated ? s.grossProfit ?? 0 : 'Pending',
            ]),
          ],
        };
      case 'gross_profit':
        return {
          headers: ['Product', 'Units Sold', 'Revenue', 'COGS (FIFO)', 'Gross Profit'],
          rows: profitSummary.products.map((p) => [p.name, p.qty, p.revenue, p.cogs, p.revenue - p.cogs]),
        };
      case 'net_profit':
        return {
          headers: ['Metric', 'Amount (KES)'],
          rows: [
            ['Online Sales Revenue', profitSummary.onlineRevenue],
            ['Physical Boutique Sales Revenue', profitSummary.physicalRevenue],
            ['Total Sales Revenue', profitSummary.totalRevenue],
            ['FIFO Cost of Goods Sold (Allocated Sales)', profitSummary.totalCogs],
            ['Gross Profit (Allocated Sales)', profitSummary.grossProfit],
            ['Operating Expenses', profitSummary.totalExpenses],
            ['Net Profit (Gross Profit - Expenses)', profitSummary.netProfit],
          ],
        };
      case 'expenses':
        return {
          headers: ['Date', 'Category', 'Description', 'Payment', 'Amount', 'Recorded By'],
          rows: filteredExpenses.map((e) => [
            e.expenseDate,
            EXPENSE_CATEGORY_LABELS[e.category],
            e.description,
            POS_PAYMENT_METHOD_LABELS[e.paymentMethod],
            e.amount,
            e.recordedByName,
          ]),
        };
      case 'suppliers':
        return {
          headers: ['Supplier', 'Contact Person', 'Phone', 'Email', 'Balance Owed'],
          rows: suppliers.map((s) => [
            s.name,
            s.contactPerson || '',
            s.phone,
            s.email || '',
            s.balanceOwed || 0,
          ]),
        };
    }
  }, [reportKey, variants, filteredPurchases, valuation, filteredSales, activeOrders, profitSummary, filteredExpenses, suppliers]);

  // Shared date range filter bar
  const dateFilterBar = (
    <div className="flex flex-wrap items-center gap-3 print:hidden">
      <div className="flex items-center gap-2 text-xs text-white/60">
        <span>From</span>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded border border-white/15 bg-[#191919] px-2.5 py-1.5 text-xs text-white"
        />
      </div>
      <div className="flex items-center gap-2 text-xs text-white/60">
        <span>To</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded border border-white/15 bg-[#191919] px-2.5 py-1.5 text-xs text-white"
        />
      </div>
      {(fromDate || toDate) && (
        <button
          type="button"
          onClick={() => {
            setFromDate('');
            setToDate('');
          }}
          className="text-xs text-[#D8B66D] hover:underline"
        >
          Clear Dates
        </button>
      )}
    </div>
  );

  if (view === 'expenses') {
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

        <form
          onSubmit={handleCreateExpense}
          className="space-y-4 rounded-lg border border-white/10 bg-[#121212] p-5"
        >
          <h3 className="font-serif text-lg font-medium text-white">Record Operating Expense</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white"
            >
              {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              step="0.01"
              value={expAmount || ''}
              onChange={(e) => setExpAmount(Math.max(0, Number(e.target.value) || 0))}
              placeholder="Amount (KES) *"
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35"
            />
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white"
            />
            <select
              value={expPayment}
              onChange={(e) => setExpPayment(e.target.value as PosPaymentMethod)}
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white"
            >
              {(Object.keys(POS_PAYMENT_METHOD_LABELS) as PosPaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {POS_PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="Description (e.g. Monthly shop rent) *"
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white placeholder:text-white/35 sm:col-span-2 lg:col-span-3"
            />
            <label className="flex cursor-pointer items-center gap-2 rounded border border-dashed border-white/20 bg-[#191919] px-3 py-2 text-xs text-white/70 hover:border-[#D8B66D]">
              <Upload className="h-3.5 w-3.5 text-[#D8B66D]" />
              <span className="truncate">{expReceipt ? expReceipt.name : 'Receipt (opt.)'}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => setExpReceipt(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingExp}
              className="rounded bg-[#D8B66D] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#E8D39C] disabled:opacity-40"
            >
              {savingExp ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>

        <div className="space-y-4 rounded-lg border border-white/10 bg-[#121212] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg font-medium text-white">Expenses Ledger</h3>
              <p className="text-xs text-[#D8B66D]">
                Total Filtered: {formatMoney(profitSummary.totalExpenses, 'KES')}
              </p>
            </div>
            {dateFilterBar}
          </div>
          {filteredExpenses.length === 0 ? (
            <p className="text-xs text-white/45">No operating expenses recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/50">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Category</th>
                    <th className="py-2 pr-3 font-medium">Description</th>
                    <th className="py-2 pr-3 font-medium">Payment</th>
                    <th className="py-2 pr-3 font-medium">Amount</th>
                    <th className="py-2 pr-3 font-medium">By</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredExpenses.map((e) => (
                    <tr key={e.id} className="text-white/85">
                      <td className="py-2.5 pr-3 whitespace-nowrap text-white/60">
                        {formatShortDate(e.expenseDate)}
                      </td>
                      <td className="py-2.5 pr-3">{EXPENSE_CATEGORY_LABELS[e.category]}</td>
                      <td className="py-2.5 pr-3 text-white/75">{e.description}</td>
                      <td className="py-2.5 pr-3">{POS_PAYMENT_METHOD_LABELS[e.paymentMethod]}</td>
                      <td className="py-2.5 pr-3 font-medium">
                        {formatMoney(e.amount, e.currency)}
                      </td>
                      <td className="py-2.5 pr-3 text-white/60">{e.recordedByName}</td>
                      <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                        {e.receiptUrl && (
                          <a
                            href={e.receiptUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#D8B66D] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" /> File
                          </a>
                        )}
                        {canDeleteExpenses && (
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(e.id)}
                            className="rounded p-1 text-white/45 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
  }

  if (view === 'valuation') {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
            <p className="text-[11px] uppercase tracking-wider text-white/50">Remaining Pieces</p>
            <p className="mt-1 font-serif text-2xl text-white">{valuation.totalPieces}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
            <p className="text-[11px] uppercase tracking-wider text-white/50">
              Purchase Cost Value
            </p>
            <p className="mt-1 font-serif text-2xl text-white">
              {formatMoney(valuation.totalCost, 'KES')}
            </p>
          </div>
          <div className="rounded-lg border border-[#D8B66D]/30 bg-[#121212] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#D8B66D]">
              Potential Selling Value
            </p>
            <p className="mt-1 font-serif text-2xl text-[#D8B66D]">
              {formatMoney(valuation.potentialSelling, 'KES')}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-[#121212] p-4">
            <p className="text-[11px] uppercase tracking-wider text-emerald-300">
              Potential Gross Profit
            </p>
            <p className="mt-1 font-serif text-2xl text-emerald-300">
              {formatMoney(valuation.potentialGrossProfit, 'KES')}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#121212] p-5">
          <h3 className="font-serif text-lg font-medium text-white">
            Stock Valuation by Category (From Remaining FIFO Batches)
          </h3>
          {valuation.categories.length === 0 ? (
            <p className="mt-3 text-xs text-white/45">
              No unconsumed stock batches found. Record stock purchases to calculate exact purchase
              cost valuation.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/50">
                    <th className="py-2 pr-3 font-medium">Category</th>
                    <th className="py-2 pr-3 font-medium">Remaining Pieces</th>
                    <th className="py-2 pr-3 font-medium">Remaining Cost Value</th>
                    <th className="py-2 pr-3 font-medium">Potential Selling Value</th>
                    <th className="py-2 text-right font-medium">Potential Gross Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {valuation.categories.map(([cat, info]) => (
                    <tr key={cat} className="text-white/85">
                      <td className="py-2.5 pr-3 capitalize font-medium text-white">{cat}</td>
                      <td className="py-2.5 pr-3">{info.pieces}</td>
                      <td className="py-2.5 pr-3">{formatMoney(info.cost, 'KES')}</td>
                      <td className="py-2.5 pr-3 text-[#D8B66D]">
                        {formatMoney(info.selling, 'KES')}
                      </td>
                      <td className="py-2.5 text-right font-medium text-emerald-400">
                        {formatMoney(info.selling - info.cost, 'KES')}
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
  }

  if (view === 'reports') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#121212] p-5 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={reportKey}
              onChange={(e) => setReportKey(e.target.value as ReportKey)}
              className="rounded border border-white/15 bg-[#191919] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
            >
              {(Object.keys(REPORT_LABELS) as ReportKey[]).map((key) => (
                <option key={key} value={key}>
                  {REPORT_LABELS[key]}
                </option>
              ))}
            </select>
            {dateFilterBar}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `royal-threads-${reportKey}-${todayIsoDate()}`,
                  reportTable.headers,
                  reportTable.rows
                )
              }
              className="inline-flex items-center gap-1.5 rounded border border-[#D8B66D]/50 px-4 py-2 text-xs font-medium text-[#D8B66D] hover:bg-[#D8B66D]/10"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded bg-[#D8B66D] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#E8D39C]"
            >
              <Printer className="h-3.5 w-3.5" /> Print / Save PDF
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#121212] p-5 print:border-0 print:bg-white print:text-black">
          <div className="mb-4 border-b border-white/10 pb-3 print:border-black/20">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#D8B66D] print:text-black">
              PREMIER COLLECTION — Printable Report
            </p>
            <h3 className="mt-1 font-serif text-xl font-medium text-white print:text-black">
              {REPORT_LABELS[reportKey]}
            </h3>
            {(fromDate || toDate) && (
              <p className="text-xs text-white/55 print:text-black/70">
                Date range: {fromDate || 'Beginning'} to {toDate || 'Today'}
              </p>
            )}
          </div>
          {reportTable.rows.length === 0 ? (
            <p className="py-6 text-center text-xs text-white/45 print:text-black/60">
              No records match this report and date range.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/50 print:border-black/30 print:text-black">
                    {reportTable.headers.map((h) => (
                      <th key={h} className="py-2 pr-3 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 print:divide-black/15">
                  {reportTable.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="text-white/85 print:text-black">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 pr-3 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Default: Profit & Loss view
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#121212] p-4">
        <div className="flex flex-wrap items-center gap-3">
          {dateFilterBar}
          <select
            value={periodMode}
            onChange={(e) => setPeriodMode(e.target.value as 'daily' | 'weekly' | 'monthly')}
            className="rounded border border-white/15 bg-[#191919] px-3 py-1.5 text-xs text-white"
          >
            <option value="daily">Daily Breakdown</option>
            <option value="weekly">Weekly Breakdown</option>
            <option value="monthly">Monthly Breakdown</option>
          </select>
        </div>
        <button
          type="button"
          onClick={handleRunFifo}
          disabled={reconciling}
          className="inline-flex items-center gap-2 rounded bg-[#D8B66D] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#E8D39C] disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${reconciling ? 'animate-spin' : ''}`} />
          {reconciling ? 'Allocating...' : `Run FIFO Cost Allocation (${unallocatedCount})`}
        </button>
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

      {fifoResult && fifoResult.shortageItems.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-950/25 p-4 text-xs text-amber-200">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4" />
            Some sales lack recorded stock purchase batches (no fake costs assigned):
          </div>
          <ul className="list-inside list-disc space-y-1 text-amber-100/80">
            {fifoResult.shortageItems.slice(0, 8).map((sh, i) => (
              <li key={i}>
                {sh.reference}: {sh.productName} ({sh.size}/{sh.colour}) needed {sh.neededQty},
                available in batches: {sh.availableBatchQty}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Total Revenue</p>
          <p className="mt-1 font-serif text-xl text-white">
            {formatMoney(profitSummary.totalRevenue, 'KES')}
          </p>
          <p className="mt-1 text-[11px] text-white/45">
            Online {formatMoney(profitSummary.onlineRevenue, 'KES')} · POS{' '}
            {formatMoney(profitSummary.physicalRevenue, 'KES')}
          </p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/50">FIFO Cost (COGS)</p>
          <p className="mt-1 font-serif text-xl text-white">
            {formatMoney(profitSummary.totalCogs, 'KES')}
          </p>
        </div>
        <div className="rounded-lg border border-[#D8B66D]/30 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#D8B66D]">Gross Profit</p>
          <p className="mt-1 font-serif text-xl text-[#D8B66D]">
            {formatMoney(profitSummary.grossProfit, 'KES')}
          </p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Operating Expenses</p>
          <p className="mt-1 font-serif text-xl text-white">
            {formatMoney(profitSummary.totalExpenses, 'KES')}
          </p>
        </div>
        <div className="rounded-lg border border-emerald-500/30 bg-[#121212] p-4">
          <p className="text-[11px] uppercase tracking-wider text-emerald-300">Net Profit</p>
          <p
            className={`mt-1 font-serif text-xl ${profitSummary.netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'}`}
          >
            {formatMoney(profitSummary.netProfit, 'KES')}
          </p>
        </div>
      </div>

      {/* Period Breakdown */}
      <div className="rounded-lg border border-white/10 bg-[#121212] p-5">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[#D8B66D]" />
          <h3 className="font-serif text-lg font-medium text-white capitalize">
            {periodMode} Profit & Loss Breakdown
          </h3>
        </div>
        {profitSummary.periods.length === 0 ? (
          <p className="mt-3 text-xs text-white/45">No sales or expense records for this period.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/50">
                  <th className="py-2 pr-3 font-medium">Period</th>
                  <th className="py-2 pr-3 font-medium">Revenue</th>
                  <th className="py-2 pr-3 font-medium">COGS (FIFO)</th>
                  <th className="py-2 pr-3 font-medium">Gross Profit</th>
                  <th className="py-2 pr-3 font-medium">Expenses</th>
                  <th className="py-2 text-right font-medium">Net Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {profitSummary.periods.map(([k, info]) => (
                  <tr key={k} className="text-white/85">
                    <td className="py-2.5 pr-3 font-medium text-white">{k}</td>
                    <td className="py-2.5 pr-3">{formatMoney(info.revenue, 'KES')}</td>
                    <td className="py-2.5 pr-3">{formatMoney(info.cogs, 'KES')}</td>
                    <td className="py-2.5 pr-3 text-[#D8B66D]">{formatMoney(info.gross, 'KES')}</td>
                    <td className="py-2.5 pr-3">{formatMoney(info.expenses, 'KES')}</td>
                    <td
                      className={`py-2.5 text-right font-medium ${info.gross - info.expenses >= 0 ? 'text-emerald-400' : 'text-red-300'}`}
                    >
                      {formatMoney(info.gross - info.expenses, 'KES')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Product & Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-white/10 bg-[#121212] p-5">
          <h3 className="font-serif text-lg font-medium text-white">Per-Product Performance</h3>
          {profitSummary.products.length === 0 ? (
            <p className="mt-3 text-xs text-white/45">No product sales yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/50">
                    <th className="py-2 pr-2 font-medium">Product</th>
                    <th className="py-2 pr-2 font-medium">Qty</th>
                    <th className="py-2 pr-2 font-medium">Revenue</th>
                    <th className="py-2 text-right font-medium">Gross</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {profitSummary.products.slice(0, 15).map((p) => (
                    <tr key={p.name} className="text-white/85">
                      <td className="py-2 pr-2 text-white">{p.name}</td>
                      <td className="py-2 pr-2">{p.qty}</td>
                      <td className="py-2 pr-2">{formatMoney(p.revenue, 'KES')}</td>
                      <td className="py-2 text-right text-emerald-400">
                        {formatMoney(p.revenue - p.cogs, 'KES')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-white/10 bg-[#121212] p-5">
          <h3 className="font-serif text-lg font-medium text-white">Per-Category Performance</h3>
          {profitSummary.categories.length === 0 ? (
            <p className="mt-3 text-xs text-white/45">No category sales yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/50">
                    <th className="py-2 pr-2 font-medium">Category</th>
                    <th className="py-2 pr-2 font-medium">Qty</th>
                    <th className="py-2 pr-2 font-medium">Revenue</th>
                    <th className="py-2 text-right font-medium">Gross</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {profitSummary.categories.map(([cat, info]) => (
                    <tr key={cat} className="text-white/85">
                      <td className="py-2 pr-2 capitalize text-white">{cat}</td>
                      <td className="py-2 pr-2">{info.qty}</td>
                      <td className="py-2 pr-2">{formatMoney(info.revenue, 'KES')}</td>
                      <td className="py-2 text-right text-emerald-400">
                        {formatMoney(info.revenue - info.cogs, 'KES')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
