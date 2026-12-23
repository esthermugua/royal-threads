import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { LiveSyncIndicator, type SyncStatus } from './LiveSyncIndicator';
import {
  ArrowRight,
  Bell,
  Boxes,
  Camera,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingBag,
  ShoppingCart,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  changeCurrentPassword,
  evaluatePasswordStrength,
  mapAuthError,
  type ResolvedAccount,
} from '../lib/authService';
import {
  fetchAllOrders,
  fetchAllProductsForAdmin,
  fetchCategories,
  fetchOwnPhysicalSales,
  fetchPhysicalSales,
  fetchStaffNotifications,
  fetchStockRequests,
  fetchStockVariants,
  markAllNotificationsRead,
  markNotificationRead,
  updateOrderStatus,
  updateOwnStaffProfile,
  updateOwnUserAccount,
  uploadStaffAvatar,
} from '../lib/storeService';
import { getCategoryLabel } from '../lib/assets';
import { formatDateTime, todayIsoDate, toMillis } from '../lib/exportUtils';
import { formatMoney } from '../lib/validation';
import { RoyalThreadsLogo } from './RoyalThreadsLogo';
import { WalkInSaleForm } from './boutique/WalkInSaleForm';
import { StockRequestsPanel } from './boutique/StockRequestsPanel';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  STAFF_PERMISSION_LABELS,
  WALK_IN_PAYMENT_STATUS_LABELS,
  type CategoryRecord,
  type OrderRecord,
  type OrderStatus,
  type PageRoute,
  type PhysicalSaleRecord,
  type Product,
  type StaffNotificationRecord,
  type StaffTabId,
  type StockRequestRecord,
  type StockVariantRecord,
  type WalkInPaymentStatus,
} from '../types/store';

function getSalePaymentStatus(s: PhysicalSaleRecord): WalkInPaymentStatus {
  if (s.paymentStatus) return s.paymentStatus;
  return s.paymentMethod === 'cash' ? 'cash_received' : 'verified';
}

const PAYMENT_BADGE_MAP: Record<WalkInPaymentStatus, string> = {
  cash_received: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  pending_verification: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
  verified: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  rejected: 'bg-red-500/15 text-red-300 border-red-400/30',
};

export function StaffWorkspace({
  account,
  activeTab,
  onNavigate,
  onSignOut,
  onAccountRefresh,
}: {
  account: ResolvedAccount;
  activeTab: StaffTabId;
  onNavigate: (route: PageRoute) => void;
  onSignOut: () => Promise<void>;
  onAccountRefresh: () => Promise<void>;
}) {
  const perms = account.staffProfile?.permissions || [];
  const canViewOrders = perms.includes('orders_view') || perms.includes('orders_process');
  const canProcessOrders = perms.includes('orders_process');
  const canViewInventory =
    perms.includes('inventory_view') ||
    perms.includes('inventory_edit') ||
    perms.includes('pos_sell');
  const canPosSell = perms.includes('pos_sell');
  const canViewAllSales = perms.includes('sales_view_all');

  // Navigation state
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Live Firestore data
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<StockVariantRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [sales, setSales] = useState<PhysicalSaleRecord[]>([]);
  const [stockRequests, setStockRequests] = useState<StockRequestRecord[]>([]);
  const [notifications, setNotifications] = useState<StaffNotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synchronizing');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncRetryKey, setSyncRetryKey] = useState(0);

  // Filters
  const [productQuery, setProductQuery] = useState('');
  const [productCategory, setProductCategory] = useState('all');
  const [productSizeFilter, setProductSizeFilter] = useState('');
  const [productColourFilter, setProductColourFilter] = useState('');
  const [productStockFilter, setProductStockFilter] = useState<'all' | 'in' | 'out'>('all');

  const [stockQuery, setStockQuery] = useState('');

  const [salesDateFilter, setSalesDateFilter] = useState('');
  const [salesMethodFilter, setSalesMethodFilter] = useState<'all' | 'cash' | 'mpesa'>('all');
  const [salesStatusFilter, setSalesStatusFilter] = useState<'all' | WalkInPaymentStatus>('all');
  const [salesCategoryFilter, setSalesCategoryFilter] = useState('all');

  // Profile & password state
  const [fullName, setFullName] = useState(account.fullName);
  const [phoneNumber, setPhoneNumber] = useState(account.staffProfile?.phoneNumber || '');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [orderFeedback, setOrderFeedback] = useState<string | null>(null);

  const effectiveTab: StaffTabId = useMemo(() => {
    if (activeTab === 'inventory') return 'stock';
    if (activeTab === 'settings') return 'profile';
    return activeTab;
  }, [activeTab]);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    const tasks: Promise<void>[] = [
      fetchCategories().then(setCategories).catch(() => setCategories([])),
      fetchStockRequests(account.uid).then(setStockRequests).catch(() => setStockRequests([])),
      fetchStaffNotifications(account.uid).then(setNotifications).catch(() => setNotifications([])),
    ];

    if (canViewInventory || canPosSell) {
      tasks.push(fetchAllProductsForAdmin().then(setProducts).catch(() => setProducts([])));
      tasks.push(fetchStockVariants().then(setVariants).catch(() => setVariants([])));
    }
    if (canViewOrders) {
      tasks.push(fetchAllOrders().then(setOrders).catch(() => setOrders([])));
    }
    if (canViewAllSales) {
      tasks.push(fetchPhysicalSales().then(setSales).catch(() => setSales([])));
    } else if (canPosSell) {
      tasks.push(fetchOwnPhysicalSales(account.uid).then(setSales).catch(() => setSales([])));
    }

    await Promise.all(tasks);
    setLoading(false);
  }, [account.uid, canViewInventory, canPosSell, canViewOrders, canViewAllSales]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Real-time bounded listeners for authorized staff collections
  useEffect(() => {
    setSyncStatus('synchronizing');
    const pendingSources = new Set<string>();
    const markMeta = (source: string, fromCache: boolean, hasPendingWrites: boolean) => {
      if (hasPendingWrites) pendingSources.add(source);
      else pendingSources.delete(source);
      if (pendingSources.size > 0) setSyncStatus('pending');
      else if (!fromCache) {
        setSyncStatus('connected');
        setLastSyncedAt(new Date());
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
      }
    };
    const onErr = () => setSyncStatus('error');

    const unsubs: (() => void)[] = [
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientUid', '==', account.uid), limit(50)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffNotificationRecord, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setNotifications(list);
          markMeta('notifications', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        onErr
      ),
      onSnapshot(
        query(collection(db, 'stock_requests'), where('staffUid', '==', account.uid), limit(100)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StockRequestRecord, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setStockRequests(list);
          markMeta('requests', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        onErr
      ),
    ];

    if (canViewInventory || canPosSell) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'stock_variants'), limit(200)),
          { includeMetadataChanges: true },
          (snap) => {
            setVariants(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockVariantRecord, 'id'>) }))
            );
            markMeta('variants', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
          },
          onErr
        )
      );
    }

    if (canViewOrders) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'orders'), limit(100)),
          { includeMetadataChanges: true },
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
            setOrders(list);
            markMeta('orders', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
          },
          onErr
        )
      );
    }

    if (canViewAllSales) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'physical_sales'), limit(150)),
          { includeMetadataChanges: true },
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<PhysicalSaleRecord, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
            setSales(list);
            markMeta('sales', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
          },
          onErr
        )
      );
    } else if (canPosSell) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'physical_sales'), where('staffUid', '==', account.uid), limit(100)),
          { includeMetadataChanges: true },
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<PhysicalSaleRecord, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
            setSales(list);
            markMeta('sales', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
          },
          onErr
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [account.uid, canViewInventory, canPosSell, canViewOrders, canViewAllSales, syncRetryKey]);

  // Derived today KPIs (strictly genuine Firestore data)
  const todayStr = todayIsoDate();
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const kpis = useMemo(() => {
    const myTodaySales = sales.filter((s) => {
      if (s.staffUid !== account.uid) return false;
      const ms = toMillis(s.createdAt);
      if (!ms) return false;
      const d = new Date(ms).toISOString().slice(0, 10);
      return d === todayStr;
    });

    const todayTotal = myTodaySales
      .filter((s) => getSalePaymentStatus(s) !== 'rejected')
      .reduce((sum, s) => sum + s.totalAmount, 0);

    const todayCash = myTodaySales
      .filter((s) => s.paymentMethod === 'cash')
      .reduce((sum, s) => sum + s.totalAmount, 0);

    const todayMpesa = myTodaySales
      .filter((s) => s.paymentMethod === 'mpesa' && getSalePaymentStatus(s) !== 'rejected')
      .reduce((sum, s) => sum + s.totalAmount, 0);

    const pendingVerifications = sales.filter(
      (s) => s.staffUid === account.uid && getSalePaymentStatus(s) === 'pending_verification'
    ).length;

    const assignedAwaiting = orders.filter(
      (o) =>
        (o.assignedStaffUid === account.uid || !o.assignedStaffUid) &&
        !['delivered', 'cancelled'].includes(o.status)
    ).length;

    const pendingRequests = stockRequests.filter((r) => r.status === 'pending').length;

    return {
      todayTotal,
      todayCount: myTodaySales.length,
      todayCash,
      todayMpesa,
      pendingVerifications,
      assignedAwaiting,
      pendingRequests,
    };
  }, [sales, orders, stockRequests, account.uid, todayStr]);

  const recentActivities = useMemo(() => {
    type Activity = {
      id: string;
      timeMs: number;
      dateLabel: string;
      type: string;
      title: string;
      detail: string;
      statusLabel: string;
      badgeClass: string;
    };
    const items: Activity[] = [];

    for (const s of sales.slice(0, 8)) {
      const st = getSalePaymentStatus(s);
      items.push({
        id: `sale_${s.id}`,
        timeMs: toMillis(s.createdAt),
        dateLabel: formatDateTime(s.createdAt),
        type: 'Walk-in Sale',
        title: `${s.receiptNumber} · ${s.items[0]?.productName || 'Item'}`,
        detail: `${s.paymentMethod.toUpperCase()} · ${formatMoney(s.totalAmount, s.currency)}`,
        statusLabel: WALK_IN_PAYMENT_STATUS_LABELS[st],
        badgeClass: PAYMENT_BADGE_MAP[st],
      });
    }
    for (const r of stockRequests.slice(0, 5)) {
      items.push({
        id: `req_${r.id}`,
        timeMs: toMillis(r.createdAt),
        dateLabel: formatDateTime(r.createdAt),
        type: 'Stock Request',
        title: `${r.quantityRequested}× ${r.itemName}`,
        detail: `${r.size} · ${r.colour}`,
        statusLabel: r.status.toUpperCase(),
        badgeClass:
          r.status === 'fulfilled'
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
            : r.status === 'rejected'
              ? 'bg-red-500/15 text-red-300 border-red-400/30'
              : 'bg-amber-500/15 text-amber-300 border-amber-400/35',
      });
    }
    for (const o of orders.filter((ord) => ord.assignedStaffUid === account.uid).slice(0, 5)) {
      items.push({
        id: `ord_${o.id}`,
        timeMs: toMillis(o.updatedAt || o.createdAt),
        dateLabel: formatDateTime(o.updatedAt || o.createdAt),
        type: 'Online Order',
        title: `${o.orderNumber} · ${o.customerName}`,
        detail: `${o.itemCount} item(s) · ${formatMoney(o.totalAmount, o.currency)}`,
        statusLabel: ORDER_STATUS_LABELS[o.status],
        badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
      });
    }

    return items.sort((a, b) => b.timeMs - a.timeMs).slice(0, 10);
  }, [sales, stockRequests, orders, account.uid]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const sFilter = productSizeFilter.trim().toLowerCase();
    const cFilter = productColourFilter.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status === 'archived') return false;
      if (productCategory !== 'all' && p.category !== productCategory) return false;
      if (productStockFilter === 'in' && p.stockCount <= 0) return false;
      if (productStockFilter === 'out' && p.stockCount > 0) return false;
      if (sFilter && !p.sizes.some((s) => s.toLowerCase().includes(sFilter))) return false;
      if (cFilter && !(p.colours || []).some((c) => c.toLowerCase().includes(cFilter))) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.productCode || '').toLowerCase().includes(q) ||
        (p.brandName || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, productQuery, productCategory, productSizeFilter, productColourFilter, productStockFilter]);

  const filteredVariants = useMemo(() => {
    const q = stockQuery.trim().toLowerCase();
    return variants.filter((v) => {
      if (!q) return true;
      return (
        v.productName.toLowerCase().includes(q) ||
        (v.productCode || '').toLowerCase().includes(q) ||
        v.size.toLowerCase().includes(q) ||
        v.colour.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q)
      );
    });
  }, [variants, stockQuery]);

  const filteredSalesHistory = useMemo(() => {
    return sales.filter((s) => {
      const st = getSalePaymentStatus(s);
      if (salesMethodFilter !== 'all' && s.paymentMethod !== salesMethodFilter) return false;
      if (salesStatusFilter !== 'all' && st !== salesStatusFilter) return false;
      if (salesCategoryFilter !== 'all' && s.itemType !== salesCategoryFilter && !s.items.some((i) => i.category === salesCategoryFilter)) {
        return false;
      }
      if (salesDateFilter) {
        const ms = toMillis(s.createdAt);
        const day = ms ? new Date(ms).toISOString().slice(0, 10) : '';
        if (day !== salesDateFilter) return false;
      }
      return true;
    });
  }, [sales, salesMethodFilter, salesStatusFilter, salesCategoryFilter, salesDateFilter]);

  const handleAvatarUpload = async (file?: File) => {
    if (!file) return;
    setPhotoUploading(true);
    setProfileMsg(null);
    try {
      const url = await uploadStaffAvatar(account.uid, file);
      await updateOwnStaffProfile(account.uid, {
        fullName: fullName.trim() || account.fullName,
        phoneNumber: phoneNumber.trim(),
        photoUrl: url,
      });
      await onAccountRefresh();
      setProfileMsg({ type: 'ok', text: 'Profile photo updated successfully.' });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to upload photo.',
      });
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    try {
      await updateOwnStaffProfile(account.uid, {
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
      });
      await updateOwnUserAccount(account.uid, {
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
      });
      await onAccountRefresh();
      setProfileMsg({ type: 'ok', text: 'Personal details saved.' });
    } catch {
      setProfileMsg({ type: 'err', text: 'Could not update your profile.' });
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    const strength = evaluatePasswordStrength(newPass);
    if (!strength.valid) {
      setPassMsg({
        type: 'err',
        text: 'Use at least 8 characters with uppercase, lowercase, and a number.',
      });
      return;
    }
    try {
      await changeCurrentPassword(newPass);
      setNewPass('');
      setPassMsg({ type: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setPassMsg({ type: 'err', text: mapAuthError(err) });
    }
  };

  const handleOrderStatusChange = async (order: OrderRecord, nextStatus: OrderStatus) => {
    setOrderFeedback(null);
    try {
      await updateOrderStatus(order, nextStatus, account.fullName, `Status updated by ${account.fullName}`);
      setOrderFeedback(`Order ${order.orderNumber} updated to ${ORDER_STATUS_LABELS[nextStatus]}.`);
      await loadWorkspaceData();
    } catch (err) {
      setOrderFeedback(err instanceof Error ? err.message : 'Unable to update order.');
    }
  };

  // Exact 10-item Staff Workplace Sidebar Order
  const navItems: {
    id: StaffTabId | 'logout';
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'pos', label: 'Record Walk-in Sale', icon: ShoppingBag },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'stock', label: 'Stock Availability', icon: Boxes },
    { id: 'orders', label: 'Online Orders', icon: ShoppingCart, badge: kpis.assignedAwaiting || undefined },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'sales-history', label: 'Sales History', icon: History },
    { id: 'requests', label: 'Stock Requests', icon: ClipboardList, badge: kpis.pendingRequests || undefined },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount || undefined },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'logout', label: 'Logout', icon: LogOut },
  ];

  const handleSelectNav = (id: StaffTabId | 'logout') => {
    setMobileOpen(false);
    if (id === 'logout') {
      void onSignOut();
      return;
    }
    onNavigate({ page: 'staff', tab: id });
  };

  const currentDateText = new Date().toLocaleDateString('en-KE', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const profilePhoto = account.staffProfile?.photoUrl;
  const staffIdCode = account.staffProfile?.staffId || account.uid.slice(0, 8).toUpperCase();
  const jobTitle = account.staffProfile?.jobTitle || 'Boutique Associate';
  const department = account.staffProfile?.department || 'Boutique Operations';

  return (
    <div className="min-h-screen bg-[#080808] text-white flex">
      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Collapsible Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#0E0E0E] border-r border-white/10 flex flex-col transition-all duration-200 ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-[264px]'
        } ${mobileOpen ? 'translate-x-0 w-[272px]' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-20 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          {!collapsed ? (
            <button
              type="button"
              onClick={() => handleSelectNav('dashboard')}
              className="text-left cursor-pointer"
            >
              <RoyalThreadsLogo compact />
              <p className="text-[9px] uppercase tracking-[0.26em] text-[#D8B66D] mt-1">
                Staff Workplace
              </p>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSelectNav('dashboard')}
              className="mx-auto w-9 h-9 rounded-[12px] border border-[#D8B66D]/50 bg-[#D8B66D]/10 text-[#E8D097] font-serif text-sm cursor-pointer"
              title="Royal Threads Staff"
            >
              RT
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links (Exact 10 items) */}
        <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id !== 'logout' && effectiveTab === item.id;
            const isLogout = item.id === 'logout';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 rounded-[15px] px-3 py-2.5 text-xs font-medium tracking-wide transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#D8B66D] text-[#080808] font-semibold'
                    : isLogout
                      ? 'text-red-300/90 hover:bg-red-500/10 hover:text-red-200 mt-4'
                      : 'text-white/70 hover:bg-white/5 hover:text-white'
                } ${collapsed ? 'lg:justify-center' : ''}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                {!collapsed && item.badge && item.badge > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isActive ? 'bg-[#080808]/20 text-[#080808]' : 'bg-[#D8B66D]/20 text-[#E8D097]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Collapse toggle (Desktop) */}
        <div className="hidden lg:flex border-t border-white/10 p-3 justify-end">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="w-full flex items-center justify-center gap-2 rounded-[15px] border border-white/10 bg-[#141414] py-2 text-[11px] text-white/60 hover:text-[#E8D097] hover:border-[#D8B66D]/40 transition-colors cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span>Collapse Menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Welcome / Utility Header */}
        <header className="sticky top-0 z-30 h-20 bg-[#0C0C0C]/95 backdrop-blur-md border-b border-white/10 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-[15px] border border-white/10 text-white/80 hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.24em] text-[#D8B66D] truncate">
                {department} · {jobTitle}
              </p>
              <h1 className="font-serif text-lg sm:text-xl text-white truncate">
                Welcome, {account.fullName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <LiveSyncIndicator
              dark
              status={syncStatus}
              lastSyncedAt={lastSyncedAt}
              onRetry={() => setSyncRetryKey((k) => k + 1)}
            />
            <span className="hidden md:inline-block text-xs text-white/50">
              {currentDateText}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {account.accountStatus}
            </span>
            <button
              type="button"
              onClick={() => handleSelectNav('notifications')}
              className="relative p-2.5 rounded-full border border-white/15 bg-[#121212] text-white/80 hover:border-[#D8B66D] hover:text-[#E8D097] cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D8B66D] text-[#080808] text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSelectNav('profile')}
              className="flex items-center gap-2 rounded-full border border-white/10 bg-[#121212] p-1 pr-3 hover:border-[#D8B66D]/50 transition-colors cursor-pointer"
            >
              {profilePhoto ? (
                <img
                  src={profilePhoto}
                  alt={account.fullName}
                  className="w-8 h-8 rounded-full object-cover"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#D8B66D]/15 text-[#E8D097] flex items-center justify-center text-xs font-serif">
                  {account.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <span className="hidden sm:inline text-xs text-white/80 font-mono">
                {staffIdCode}
              </span>
            </button>
          </div>
        </header>

        {/* Active Section Body */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {loading && effectiveTab === 'dashboard' && (
            <p className="text-xs uppercase tracking-[0.22em] text-[#D8B66D]">
              Loading live boutique data...
            </p>
          )}

          {/* 1. DASHBOARD */}
          {effectiveTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Primary Call-To-Action Card */}
              <div className="rounded-[24px] border border-[#D8B66D]/35 bg-gradient-to-r from-[#1A160D] via-[#121212] to-[#121212] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">
                    Royal Threads · Wear Confidence. Wear Royalty.
                  </p>
                  <h2 className="mt-2 font-serif text-2xl sm:text-3xl text-white">
                    Ready to assist our next client?
                  </h2>
                  <p className="mt-1 text-sm text-white/65">
                    Record Cash or M-Pesa walk-in sales cleanly, check live stock across all 25 categories, and track your requests.
                  </p>
                </div>
                {canPosSell && (
                  <button
                    type="button"
                    onClick={() => handleSelectNav('pos')}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D8B66D] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#080808] hover:bg-[#E8D097] transition-colors shrink-0 cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Record Walk-In Sale
                  </button>
                )}
              </div>

              {/* Today's KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-5">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                    My Total Sales Today
                  </p>
                  <p className="mt-2 font-serif text-2xl text-[#E8D097]">
                    {formatMoney(kpis.todayTotal, 'KES')}
                  </p>
                  <p className="mt-1 text-xs text-white/45">{kpis.todayCount} transaction(s) recorded today</p>
                </div>

                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-5">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                    Cash Sales Today
                  </p>
                  <p className="mt-2 font-serif text-2xl text-emerald-300">
                    {formatMoney(kpis.todayCash, 'KES')}
                  </p>
                  <p className="mt-1 text-xs text-white/45">Status: Cash Received</p>
                </div>

                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-5">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                    M-Pesa Sales Today
                  </p>
                  <p className="mt-2 font-serif text-2xl text-sky-300">
                    {formatMoney(kpis.todayMpesa, 'KES')}
                  </p>
                  <p className="mt-1 text-xs text-white/45">Excludes rejected entries</p>
                </div>

                <div className="rounded-[20px] border border-amber-400/25 bg-[#121212] p-5">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-amber-200/80">
                    Pending M-Pesa Verifications
                  </p>
                  <p className="mt-2 font-serif text-2xl text-amber-300">
                    {kpis.pendingVerifications}
                  </p>
                  <p className="mt-1 text-xs text-white/45">Awaiting administrator confirmation</p>
                </div>

                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-5">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                    Online Orders Awaiting Action
                  </p>
                  <p className="mt-2 font-serif text-2xl text-white">
                    {kpis.assignedAwaiting}
                  </p>
                  <p className="mt-1 text-xs text-white/45">Active online orders in queue</p>
                </div>

                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-5">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                    Pending Stock Requests
                  </p>
                  <p className="mt-2 font-serif text-2xl text-white">
                    {kpis.pendingRequests}
                  </p>
                  <p className="mt-1 text-xs text-white/45">Submitted to administrator</p>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { id: 'pos' as StaffTabId, label: 'Record Walk-In Sale', desc: 'Cash or M-Pesa' },
                  { id: 'stock' as StaffTabId, label: 'Check Stock', desc: 'Live quantities' },
                  { id: 'requests' as StaffTabId, label: 'Request Stock', desc: 'Low or new items' },
                  { id: 'orders' as StaffTabId, label: 'Online Orders', desc: 'Fulfilment queue' },
                ].map((qa) => (
                  <button
                    key={qa.id}
                    type="button"
                    onClick={() => handleSelectNav(qa.id)}
                    className="group rounded-[20px] border border-white/10 bg-[#121212] p-4 text-left hover:border-[#D8B66D]/50 transition-all cursor-pointer"
                  >
                    <p className="text-xs font-medium text-white group-hover:text-[#E8D097] flex items-center justify-between gap-1">
                      <span>{qa.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                    </p>
                    <p className="text-[11px] text-white/45 mt-1">{qa.desc}</p>
                  </button>
                ))}
              </div>

              {/* Recent Activities */}
              <div className="rounded-[20px] border border-white/10 bg-[#121212] overflow-hidden">
                <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                  <h3 className="font-serif text-lg text-white">Recent Activities</h3>
                  <span className="text-[11px] text-white/45">Live boutique records</span>
                </div>
                {recentActivities.length === 0 ? (
                  <div className="p-8 text-center text-sm text-white/50">
                    No activity recorded yet. Record your first walk-in sale or stock request to see updates here.
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {recentActivities.map((a) => (
                      <div key={a.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="text-white font-medium truncate">
                            <span className="text-[#D8B66D] mr-2">{a.type}</span>
                            {a.title}
                          </p>
                          <p className="text-[11px] text-white/50 mt-0.5">
                            {a.detail} · {a.dateLabel}
                          </p>
                        </div>
                        <span className={`self-start sm:self-center rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider shrink-0 ${a.badgeClass}`}>
                          {a.statusLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. RECORD WALK-IN SALE */}
          {effectiveTab === 'pos' && (
            canPosSell ? (
              <WalkInSaleForm
                products={products}
                variants={variants}
                categories={categories}
                staffUid={account.uid}
                staffName={account.fullName}
                onRecorded={() => {
                  void loadWorkspaceData();
                }}
              />
            ) : (
              <div className="rounded-[20px] border border-white/10 bg-[#121212] p-10 text-center text-sm text-white/60">
                Your account does not currently have the <strong>Record Walk-In Sales</strong> permission. Contact an administrator to enable access.
              </div>
            )
          )}

          {/* 3. PRODUCTS (Read-only, NO buying price or profit) */}
          {effectiveTab === 'products' && (
            <div className="space-y-5">
              <div>
                <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">Catalogue Lookup</p>
                <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">Products</h2>
                <p className="mt-1 text-sm text-white/60">
                  Browse selling prices, sizes, colours, and availability across all categories.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="relative lg:col-span-2">
                  <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder="Search name, code, brand..."
                    className="w-full rounded-full border border-white/15 bg-[#121212] pl-9 pr-3 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                  />
                </div>
                <select
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                  className="rounded-[15px] border border-white/15 bg-[#121212] px-3 py-2.5 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {Array.from(new Set(products.map((p) => p.category))).map((slug) => (
                    <option key={slug} value={slug}>
                      {getCategoryLabel(slug, categories)}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={productSizeFilter}
                  onChange={(e) => setProductSizeFilter(e.target.value)}
                  placeholder="Size (e.g. L, 42)"
                  className="rounded-[15px] border border-white/15 bg-[#121212] px-3 py-2.5 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={productColourFilter}
                    onChange={(e) => setProductColourFilter(e.target.value)}
                    placeholder="Colour"
                    className="w-full rounded-[15px] border border-white/15 bg-[#121212] px-3 py-2.5 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
                  />
                  <select
                    value={productStockFilter}
                    onChange={(e) => setProductStockFilter(e.target.value as 'all' | 'in' | 'out')}
                    className="rounded-[15px] border border-white/15 bg-[#121212] px-2.5 py-2.5 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
                  >
                    <option value="all">All</option>
                    <option value="in">In Stock</option>
                    <option value="out">Out</option>
                  </select>
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-10 text-center text-sm text-white/55">
                  No products match your search criteria.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredProducts.map((p) => (
                    <div key={p.id} className="rounded-[20px] border border-white/10 bg-[#121212] overflow-hidden flex flex-col">
                      <div className="aspect-[4/3] bg-[#080808] overflow-hidden">
                        <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#D8B66D]">
                            {getCategoryLabel(p.category, categories)}
                            {p.brandName ? ` · ${p.brandName}` : ''}
                          </p>
                          <h3 className="text-sm font-medium text-white mt-1">{p.name}</h3>
                          {p.productCode && (
                            <p className="text-[11px] font-mono text-white/40 mt-0.5">{p.productCode}</p>
                          )}
                          <p className="text-xs text-white/55 mt-2">
                            Sizes: {p.sizes.join(', ') || 'Standard'}
                          </p>
                          {p.colours && p.colours.length > 0 && (
                            <p className="text-xs text-white/55 mt-0.5">
                              Colours: {p.colours.join(', ')}
                            </p>
                          )}
                        </div>
                        <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                          <span className="font-sans font-semibold text-base text-[#E8D097] tabular-nums">
                            {formatMoney(p.price, p.currency)}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${
                              p.stockCount > 0
                                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                                : 'border-red-400/30 bg-red-500/10 text-red-300'
                            }`}
                          >
                            {p.stockCount > 0 ? `${p.stockCount} available` : 'Out of stock'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. STOCK AVAILABILITY (Exact variations, NO purchase costs) */}
          {effectiveTab === 'stock' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">Live Quantities</p>
                  <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">Stock Availability</h2>
                  <p className="mt-1 text-sm text-white/60">
                    Real-time size and colour counts shared with the online storefront.
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={stockQuery}
                    onChange={(e) => setStockQuery(e.target.value)}
                    placeholder="Search item, size, colour..."
                    className="w-full rounded-full border border-white/15 bg-[#121212] pl-9 pr-3 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-[20px] border border-white/10 bg-[#121212] overflow-hidden">
                {filteredVariants.length === 0 ? (
                  <div className="p-10 text-center text-sm text-white/55">
                    No size/colour stock variations tracked yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#080808] text-[10px] uppercase tracking-[0.18em] text-white/50 border-b border-white/10">
                        <tr>
                          <th className="px-4 py-3.5">Product</th>
                          <th className="px-4 py-3.5">Category</th>
                          <th className="px-4 py-3.5">Size</th>
                          <th className="px-4 py-3.5">Colour</th>
                          <th className="px-4 py-3.5">Available</th>
                          <th className="px-4 py-3.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredVariants.map((v) => {
                          const low = v.availableQty > 0 && v.availableQty <= v.reorderThreshold;
                          const out = v.availableQty <= 0;
                          return (
                            <tr key={v.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-3.5 text-white font-medium">
                                {v.productName}
                                {v.productCode && (
                                  <span className="ml-2 font-mono text-[10px] text-white/40">
                                    {v.productCode}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-white/60">
                                {getCategoryLabel(v.category, categories)}
                              </td>
                              <td className="px-4 py-3.5 text-white/85">{v.size}</td>
                              <td className="px-4 py-3.5 text-white/85">{v.colour}</td>
                              <td className="px-4 py-3.5 font-semibold text-white">{v.availableQty}</td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${
                                    out
                                      ? 'border-red-400/30 bg-red-500/10 text-red-300'
                                      : low
                                        ? 'border-amber-400/35 bg-amber-500/10 text-amber-300'
                                        : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                                  }`}
                                >
                                  {out ? 'Out of stock' : low ? 'Low stock' : 'In stock'}
                                </span>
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
          )}

          {/* 5. ONLINE ORDERS */}
          {effectiveTab === 'orders' && (
            <div className="space-y-5">
              <div>
                <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">Fulfilment</p>
                <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">Online Orders</h2>
                <p className="mt-1 text-sm text-white/60">
                  Update fulfilment status for assigned and permitted customer orders. Refunds and financial edits are restricted to administrators.
                </p>
              </div>

              {orderFeedback && (
                <div className="rounded-[18px] border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                  {orderFeedback}
                </div>
              )}

              {!canViewOrders ? (
                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-10 text-center text-sm text-white/60">
                  Your account does not currently have order viewing permission.
                </div>
              ) : orders.length === 0 ? (
                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-10 text-center text-sm text-white/55">
                  No online orders in the queue yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((ord) => (
                    <div key={ord.id} className="rounded-[20px] border border-white/10 bg-[#121212] p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-mono text-sm font-semibold text-white">{ord.orderNumber}</p>
                            <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] uppercase tracking-wider text-sky-300">
                              {ORDER_STATUS_LABELS[ord.status]}
                            </span>
                            {ord.assignedStaffUid === account.uid && (
                              <span className="rounded-full border border-[#D8B66D]/40 bg-[#D8B66D]/10 px-2.5 py-0.5 text-[10px] uppercase tracking-wider text-[#E8D097]">
                                Assigned to You
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-white/70 mt-1">
                            {ord.customerName} · {ord.town}, {ord.county} · {ord.itemCount} item(s) ·{' '}
                            <strong className="text-[#E8D097]">{formatMoney(ord.totalAmount, ord.currency)}</strong>
                          </p>
                          <p className="text-[11px] text-white/45 mt-0.5">
                            Payment: {PAYMENT_STATUS_LABELS[ord.paymentStatus]} · {formatDateTime(ord.createdAt)}
                          </p>
                        </div>

                        {canProcessOrders && (
                          <select
                            value={ord.status}
                            onChange={(e) => void handleOrderStatusChange(ord, e.target.value as OrderStatus)}
                            className="rounded-[15px] border border-white/15 bg-[#080808] px-3 py-2 text-xs text-white focus:border-[#D8B66D] focus:outline-none self-start"
                          >
                            {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <div className="text-xs text-white/60 border-t border-white/5 pt-2.5">
                        {ord.items.map((it, idx) => (
                          <span key={idx} className="inline-block mr-3">
                            {it.name} ({it.size}, {it.colour}) ×{it.quantity}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CUSTOMERS OVERVIEW (Operational contact info from authorized orders & own sales only) */}
          {effectiveTab === 'customers' && (
            <div className="space-y-5">
              <div>
                <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">
                  Boutique Operations
                </p>
                <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">Customers</h2>
                <p className="mt-1 text-sm text-white/60">
                  Customer contact details from your authorized orders and recorded walk-in sales.
                </p>
              </div>
              {(() => {
                const map = new Map<
                  string,
                  { name: string; phone: string; email?: string; ordersCount: number; walkInsCount: number; totalSpent: number }
                >();
                if (canViewOrders) {
                  for (const o of orders) {
                    const key = (o.whatsappPhone || o.customerEmail || o.customerName).trim().toLowerCase();
                    if (!key) continue;
                    const existing = map.get(key) || {
                      name: o.customerName,
                      phone: o.whatsappPhone,
                      email: o.customerEmail,
                      ordersCount: 0,
                      walkInsCount: 0,
                      totalSpent: 0,
                    };
                    existing.ordersCount += 1;
                    existing.totalSpent += o.totalAmount;
                    map.set(key, existing);
                  }
                }
                for (const s of sales) {
                  if (!s.customerName && !s.customerPhone) continue;
                  const key = (s.customerPhone || s.customerName || '').trim().toLowerCase();
                  if (!key) continue;
                  const existing = map.get(key) || {
                    name: s.customerName || 'Walk-In Customer',
                    phone: s.customerPhone || '—',
                    ordersCount: 0,
                    walkInsCount: 0,
                    totalSpent: 0,
                  };
                  existing.walkInsCount += 1;
                  existing.totalSpent += s.totalAmount;
                  map.set(key, existing);
                }
                const list = Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);

                if (!canViewOrders && !canPosSell) {
                  return (
                    <div className="rounded-[20px] border border-white/10 bg-[#121212] p-8 text-sm text-white/60">
                      Customer operational access requires order viewing or walk-in sales permission.
                    </div>
                  );
                }
                if (list.length === 0) {
                  return (
                    <div className="rounded-[20px] border border-white/10 bg-[#121212] p-8 text-sm text-white/60">
                      No customer records appear in your authorized orders or walk-in sales yet.
                    </div>
                  );
                }
                return (
                  <div className="rounded-[20px] border border-white/10 bg-[#121212] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-white/10 bg-[#0D0D0D] text-[10px] uppercase tracking-[0.16em] text-white/55">
                          <tr>
                            <th className="px-5 py-3.5">Customer</th>
                            <th className="px-5 py-3.5">Contact</th>
                            <th className="px-5 py-3.5">Online Orders</th>
                            <th className="px-5 py-3.5">Walk-Ins</th>
                            <th className="px-5 py-3.5 text-right">Total Spend</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {list.map((c, idx) => (
                            <tr key={`${c.phone}-${idx}`} className="hover:bg-white/[0.02]">
                              <td className="px-5 py-3.5 font-medium text-white">{c.name}</td>
                              <td className="px-5 py-3.5 text-white/70">
                                <p>{c.phone}</p>
                                {c.email && <p className="text-[11px] text-white/45">{c.email}</p>}
                              </td>
                              <td className="px-5 py-3.5 tabular-nums text-white/80">{c.ordersCount}</td>
                              <td className="px-5 py-3.5 tabular-nums text-white/80">{c.walkInsCount}</td>
                              <td className="px-5 py-3.5 text-right tabular-nums text-[#E8D097] font-medium">
                                {formatMoney(c.totalSpent, 'KES')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* 6. SALES HISTORY (Read-only, own by default) */}
          {effectiveTab === 'sales-history' && (
            <div className="space-y-5">
              <div>
                <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">
                  {canViewAllSales ? 'Boutique Sales Ledger' : 'My Recorded Sales'}
                </p>
                <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">Sales History</h2>
                <p className="mt-1 text-sm text-white/60">
                  Read-only record of walk-in transactions. Verified and rejected M-Pesa records cannot be altered or deleted.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="date"
                  value={salesDateFilter}
                  onChange={(e) => setSalesDateFilter(e.target.value)}
                  className="rounded-[15px] border border-white/15 bg-[#121212] px-3 py-2.5 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
                />
                <select
                  value={salesCategoryFilter}
                  onChange={(e) => setSalesCategoryFilter(e.target.value)}
                  className="rounded-[15px] border border-white/15 bg-[#121212] px-3 py-2.5 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  <option value="all">All Item Types</option>
                  {Array.from(new Set(sales.map((s) => s.itemType).filter(Boolean) as string[])).map((slug) => (
                    <option key={slug} value={slug}>
                      {getCategoryLabel(slug, categories)}
                    </option>
                  ))}
                </select>
                <select
                  value={salesMethodFilter}
                  onChange={(e) => setSalesMethodFilter(e.target.value as typeof salesMethodFilter)}
                  className="rounded-[15px] border border-white/15 bg-[#121212] px-3 py-2.5 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  <option value="all">All Payment Methods</option>
                  <option value="cash">Cash</option>
                  <option value="mpesa">M-Pesa</option>
                </select>
                <select
                  value={salesStatusFilter}
                  onChange={(e) => setSalesStatusFilter(e.target.value as typeof salesStatusFilter)}
                  className="rounded-[15px] border border-white/15 bg-[#121212] px-3 py-2.5 text-xs text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  <option value="all">All Payment Statuses</option>
                  <option value="cash_received">Cash Received</option>
                  <option value="pending_verification">Pending Verification</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div className="rounded-[20px] border border-white/10 bg-[#121212] overflow-hidden">
                {filteredSalesHistory.length === 0 ? (
                  <div className="p-10 text-center text-sm text-white/55">
                    No sales records match your filters.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#080808] text-[10px] uppercase tracking-[0.18em] text-white/50 border-b border-white/10">
                        <tr>
                          <th className="px-4 py-3.5">Receipt / Date</th>
                          <th className="px-4 py-3.5">Item</th>
                          <th className="px-4 py-3.5">Variation</th>
                          {canViewAllSales && <th className="px-4 py-3.5">Staff</th>}
                          <th className="px-4 py-3.5">Method / Ref</th>
                          <th className="px-4 py-3.5">Amount</th>
                          <th className="px-4 py-3.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredSalesHistory.map((s) => {
                          const st = getSalePaymentStatus(s);
                          const first = s.items[0];
                          return (
                            <tr key={s.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-3.5">
                                <p className="font-mono text-white font-medium">{s.receiptNumber}</p>
                                <p className="text-[11px] text-white/45">{formatDateTime(s.createdAt)}</p>
                              </td>
                              <td className="px-4 py-3.5 text-white">
                                {first?.productName || 'Walk-in Item'}
                                {s.isManualItem && (
                                  <span className="block text-[10px] text-amber-300 mt-0.5">Manual entry</span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-white/65">
                                {first?.size} · {first?.colour} · ×{s.itemCount}
                              </td>
                              {canViewAllSales && (
                                <td className="px-4 py-3.5 text-white/75">{s.staffName}</td>
                              )}
                              <td className="px-4 py-3.5">
                                <span className="uppercase text-white/85">{s.paymentMethod}</span>
                                {s.mpesaCode && (
                                  <span className="block font-mono text-[10px] text-[#E8D097]">
                                    {s.mpesaCode}
                                  </span>
                                )}
                                {s.customerName && (
                                  <span className="block text-[10px] text-white/45">
                                    {s.customerName}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 font-semibold text-white">
                                {formatMoney(s.totalAmount, s.currency)}
                              </td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${PAYMENT_BADGE_MAP[st]}`}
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
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7. STOCK REQUESTS */}
          {effectiveTab === 'requests' && (
            <StockRequestsPanel
              mode="staff"
              requests={stockRequests}
              products={products}
              categories={categories}
              actorUid={account.uid}
              actorName={account.fullName}
              onRefresh={loadWorkspaceData}
            />
          )}

          {/* 8. NOTIFICATIONS (Real Firestore records only) */}
          {effectiveTab === 'notifications' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">Updates</p>
                  <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">Notifications</h2>
                  <p className="mt-1 text-sm text-white/60">
                    Assigned orders, payment verifications, stock request reviews, and admin notices.
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ids = notifications.filter((n) => !n.isRead).map((n) => n.id);
                      await markAllNotificationsRead(ids);
                      await loadWorkspaceData();
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-[#D8B66D]/40 bg-[#D8B66D]/10 px-4 py-2 text-xs text-[#E8D097] hover:bg-[#D8B66D]/20 cursor-pointer self-start"
                  >
                    <CheckCheck className="w-4 h-4" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="rounded-[20px] border border-white/10 bg-[#121212] overflow-hidden">
                {notifications.length === 0 ? (
                  <div className="p-10 text-center text-sm text-white/55">
                    You have no notifications yet. Real updates will appear here automatically.
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-5 flex items-start justify-between gap-4 ${
                          !n.isRead ? 'bg-[#D8B66D]/[0.04]' : ''
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {!n.isRead && (
                              <span className="w-2 h-2 rounded-full bg-[#D8B66D] shrink-0" />
                            )}
                            <p className="text-sm font-medium text-white">{n.title}</p>
                          </div>
                          <p className="text-xs text-white/70">{n.message}</p>
                          <p className="text-[11px] text-white/40">{formatDateTime(n.createdAt)}</p>
                        </div>
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={async () => {
                              await markNotificationRead(n.id);
                              await loadWorkspaceData();
                            }}
                            className="text-[11px] text-[#D8B66D] hover:underline shrink-0 cursor-pointer"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 9. MY PROFILE */}
          {effectiveTab === 'profile' && (
            <div className="space-y-6">
              <div>
                <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">Account</p>
                <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">My Profile</h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Identity Summary Card */}
                <div className="rounded-[20px] border border-white/10 bg-[#121212] p-6 space-y-5">
                  <div className="flex flex-col items-center text-center">
                    <div className="relative">
                      {profilePhoto ? (
                        <img
                          src={profilePhoto}
                          alt={account.fullName}
                          className="w-24 h-24 rounded-full object-cover border-2 border-[#D8B66D]/50"
                        />
                      ) : (
                        <div className="w-24 h-24 rounded-full border-2 border-[#D8B66D]/40 bg-[#D8B66D]/10 text-[#E8D097] flex items-center justify-center font-serif text-2xl">
                          {account.fullName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <label
                        className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#D8B66D] text-[#080808] flex items-center justify-center cursor-pointer hover:bg-[#E8D097] transition-colors"
                        title="Upload profile photo"
                      >
                        <Camera className="w-4 h-4" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                        />
                      </label>
                    </div>
                    <h3 className="mt-4 font-serif text-xl text-white">{account.fullName}</h3>
                    <p className="text-xs text-[#D8B66D] mt-0.5">{jobTitle}</p>
                    <p className="text-xs text-white/50">{department}</p>
                    {photoUploading && (
                      <p className="text-[11px] text-amber-300 mt-2">Uploading photo...</p>
                    )}
                  </div>

                  <div className="border-t border-white/10 pt-4 space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-white/50">Staff ID</span>
                      <span className="font-mono text-white">{staffIdCode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/50">Email</span>
                      <span className="text-white truncate max-w-[160px]">{account.email}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/50">Status</span>
                      <span className="text-emerald-300 uppercase">{account.accountStatus}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/50">Joined</span>
                      <span className="text-white/80">
                        {account.staffProfile?.createdAt
                          ? formatDateTime(account.staffProfile.createdAt)
                          : 'Active'}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 space-y-2">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/45">
                      Assigned Permissions
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {perms.length === 0 ? (
                        <span className="text-xs text-white/45">No special permissions assigned.</span>
                      ) : (
                        perms.map((p) => (
                          <span
                            key={p}
                            className="rounded border border-white/15 bg-[#080808] px-2 py-0.5 text-[10px] text-white/75"
                          >
                            {STAFF_PERMISSION_LABELS[p] || p}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Editable Personal Details & Password */}
                <div className="lg:col-span-2 space-y-6">
                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-[20px] border border-white/10 bg-[#121212] p-6 space-y-4"
                  >
                    <h3 className="font-serif text-lg text-white">Personal Details</h3>
                    <p className="text-xs text-white/50">
                      You may update your name, phone number, and photo. Your role, staff ID, department, and permissions are managed by an administrator.
                    </p>
                    {profileMsg && (
                      <div
                        className={`rounded-[18px] border px-4 py-2.5 text-xs ${
                          profileMsg.type === 'ok'
                            ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                            : 'border-red-400/30 bg-red-500/10 text-red-200'
                        }`}
                      >
                        {profileMsg.text}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full rounded-[15px] border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          className="w-full rounded-[15px] border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="rounded-full bg-[#D8B66D] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#080808] hover:bg-[#E8D097] cursor-pointer"
                    >
                      Save Details
                    </button>
                  </form>

                  <form
                    onSubmit={handleChangePassword}
                    className="rounded-[20px] border border-white/10 bg-[#121212] p-6 space-y-4"
                  >
                    <h3 className="font-serif text-lg text-white">Change Password</h3>
                    {passMsg && (
                      <div
                        className={`rounded-[18px] border px-4 py-2.5 text-xs ${
                          passMsg.type === 'ok'
                            ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                            : 'border-red-400/30 bg-red-500/10 text-red-200'
                        }`}
                      >
                        {passMsg.text}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                        New Password
                      </label>
                      <input
                        type="password"
                        required
                        value={newPass}
                        onChange={(e) => setNewPass(e.target.value)}
                        placeholder="At least 8 characters with upper, lower, and number"
                        className="w-full rounded-[15px] border border-white/15 bg-[#080808] px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-full border border-[#D8B66D]/50 bg-[#D8B66D]/10 px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E8D097] hover:bg-[#D8B66D]/20 cursor-pointer"
                    >
                      Update Password
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
