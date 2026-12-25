import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  Check,
  ClipboardList,
  Copy,
  CreditCard,
  Edit3,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  MessageCircle,
  Package,
  PackagePlus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Shirt,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { LiveSyncIndicator, type SyncStatus } from './LiveSyncIndicator';
import { AdminCustomersPanel } from './boutique/AdminCustomersPanel';
import { AdminSystemHealthPanel } from './boutique/AdminSystemHealthPanel';
import { PosPanel } from './boutique/PosPanel';
import { StockManagementPanel } from './boutique/StockManagementPanel';
import { PurchasesAndSuppliersPanel } from './boutique/PurchasesAndSuppliersPanel';
import { FinanceAndReportsPanel } from './boutique/FinanceAndReportsPanel';
import { AdminWalkInVerificationPanel } from './boutique/AdminWalkInVerificationPanel';
import { StockRequestsPanel } from './boutique/StockRequestsPanel';
import { CategoriesAndBrandsPanel } from './boutique/CategoriesAndBrandsPanel';
import { StaffManagementPanel } from './boutique/StaffManagementPanel';
import { AdminSecurityPanel } from './boutique/AdminSecurityPanel';
import { EmailManagementPanel } from './boutique/EmailManagementPanel';
import { AdminSharingCentrePanel } from './boutique/AdminSharingCentrePanel';
import { PromotionsCampaignsPanel } from './boutique/PromotionsCampaignsPanel';
import { AdminSeoPanel } from './AdminSeoPanel';
import {
  CAMPAIGN_IMAGES,
  DEFAULT_MENS_CATEGORIES,
  GENDER_LABELS,
  getCategoryLabel,
  mergeCategoriesWithDefaults,
} from '../lib/assets';
import {
  createStaffInvitation,
  type ResolvedAccount,
} from '../lib/authService';
import {
  assignOrderToStaff,
  createProductAdmin,
  createPromotionAdmin,
  deleteProductAdmin,
  deletePromotionAdmin,
  fetchAllInvitationsForAdmin,
  fetchAllPromotionsForAdmin,
  fetchAllReviewsForAdmin,
  fetchAuditLogs,
  fetchBrands,
  fetchCategories,
  fetchExpenses,
  fetchInventoryMovements,
  fetchOrderHistory,
  fetchStockBatches,
  fetchStockPurchases,
  fetchStoreSettings,
  fetchSuppliers,
  fetchWhatsAppLogs,
  fetchWhatsAppServerStatus,
  markAllNotificationsRead,
  markNotificationRead,
  moderateReviewAdmin,
  releaseCancelledOrderStock,
  revokeStaffInvitation,
  saveCustomerAdminNote,
  saveStoreSettingsAdmin,
  setAccountStatus,
  triggerWhatsAppNotification,
  updateOrderFull,
  updateProductAdmin,
  updateProductStatusAdmin,
  updateProductStock,
  updateStaffMetadataAdmin,
  updateStaffPermissions,
  uploadProductImage,
} from '../lib/storeService';
import {
  buildWhatsAppChatUrl,
  formatMoney,
  OFFICIAL_WHATSAPP_DISPLAY,
  OFFICIAL_WHATSAPP_NUMBER,
} from '../lib/validation';
import { RoyalThreadsLogo } from './RoyalThreadsLogo';
import { WorkplaceWatermark } from './WorkplaceWatermark';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  STAFF_PERMISSION_LABELS,
  type AccountAuditLog,
  type AdminTabId,
  type BrandRecord,
  type CategoryRecord,
  type CategorySlug,
  type ExpenseRecord,
  type InventoryMovementRecord,
  type OrderRecord,
  type OrderStatus,
  type OrderStatusHistoryRecord,
  type PageRoute,
  type PaymentMethod,
  type PaymentStatus,
  type PhysicalSaleRecord,
  type Product,
  type ProductGender,
  type ProductStatus,
  type Promotion,
  type Review,
  type StaffInvitation,
  type StaffNotificationRecord,
  type StaffPermission,
  type StaffProfile,
  type StockBatchRecord,
  type StockPurchaseRecord,
  type StockRequestRecord,
  type StockVariantRecord,
  type StoreSettings,
  type SupplierRecord,
  type UserAccount,
  type WhatsAppLogRecord,
} from '../types/store';

const ALL_PERMS: StaffPermission[] = [
  'orders_view',
  'orders_process',
  'inventory_view',
  'inventory_edit',
  'pos_sell',
  'sales_view_all',
  'stock_receive',
  'stock_requests_submit',
  'notifications_view',
  'finance_view',
  'customer_support',
];

const ALL_PAYMENTS: PaymentMethod[] = [
  'mpesa',
  'airtel_money',
  'bank_transfer',
  'cash_on_delivery',
];

export function AdminWorkspace({
  account,
  activeTab,
  onNavigate,
  onSignOut,
  onStoreDataChanged,
}: {
  account: ResolvedAccount;
  activeTab: AdminTabId;
  onNavigate: (route: PageRoute) => void;
  onSignOut: () => Promise<void>;
  onStoreDataChanged: () => Promise<void>;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitation[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [auditLogs, setAuditLogs] = useState<AccountAuditLog[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [variants, setVariants] = useState<StockVariantRecord[]>([]);
  const [batches, setBatches] = useState<StockBatchRecord[]>([]);
  const [purchases, setPurchases] = useState<StockPurchaseRecord[]>([]);
  const [physicalSales, setPhysicalSales] = useState<PhysicalSaleRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [brands, setBrands] = useState<BrandRecord[]>([]);
  const [stockRequests, setStockRequests] = useState<StockRequestRecord[]>([]);
  const [waLogs, setWaLogs] = useState<WhatsAppLogRecord[]>([]);
  const [waServerStatus, setWaServerStatus] = useState<{
    configured: boolean;
    webhookConfigured: boolean;
  } | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synchronizing');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncRetryKey, setSyncRetryKey] = useState(0);
  const [adminNotifications, setAdminNotifications] = useState<StaffNotificationRecord[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadNotificationsCount = adminNotifications.filter((n) => !n.isRead).length;

  // Add / Edit Product Form
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCode, setProdCode] = useState('');
  const [prodCat, setProdCat] = useState<CategorySlug>('formal-shirts');
  const [prodBrandId, setProdBrandId] = useState('');
  const [prodGender, setProdGender] = useState<ProductGender>('men');
  const [prodPrice, setProdPrice] = useState('');
  const [prodPrevPrice, setProdPrevPrice] = useState('');
  const [prodCurrency, setProdCurrency] = useState('KES');
  const [prodSizes, setProdSizes] = useState('S, M, L, XL');
  const [prodColours, setProdColours] = useState('Black, White');
  const [prodStock, setProdStock] = useState('10');
  const [prodReorder, setProdReorder] = useState('3');
  const [prodCollection, setProdCollection] = useState('royal-collection');
  const [prodMaterial, setProdMaterial] = useState('');
  const [prodCare, setProdCare] = useState('');
  const [prodImage, setProdImage] = useState<string>(DEFAULT_MENS_CATEGORIES[0].imageUrl || CAMPAIGN_IMAGES.hero);
  const [prodGallery, setProdGallery] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodStatus, setProdStatus] = useState<ProductStatus>('published');
  const [uploadingImg, setUploadingImg] = useState(false);

  // Orders Management
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [orderHistory, setOrderHistory] = useState<OrderStatusHistoryRecord[]>([]);
  const [ordStatusDraft, setOrdStatusDraft] = useState<OrderStatus>('received');
  const [ordPayDraft, setOrdPayDraft] = useState<PaymentStatus>('unpaid');
  const [ordRefDraft, setOrdRefDraft] = useState('');
  const [ordAgentDraft, setOrdAgentDraft] = useState('');
  const [ordNoteDraft, setOrdNoteDraft] = useState('');
  const [ordNotifyWa, setOrdNotifyWa] = useState(true);
  const [savingOrder, setSavingOrder] = useState(false);

  // Staff Invite Form
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invDept, setInvDept] = useState('Operations');
  const [invDays, setInvDays] = useState('7');
  const [invPerms, setInvPerms] = useState<StaffPermission[]>(['orders_view', 'inventory_view']);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [lastInviteMeta, setLastInviteMeta] = useState<{
    email: string;
    name: string;
    dept: string;
    url: string;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Promotion Form
  const [promoTitle, setPromoTitle] = useState('');
  const [promoSub, setPromoSub] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoDiscount, setPromoDiscount] = useState('15% Off');
  const [promoIsAnn, setPromoIsAnn] = useState(false);
  const [promoDays, setPromoDays] = useState('14');

  // Store Settings Form
  const [setBrand, setSetBrand] = useState('PREMIER COLLECTION');
  const [setEmail, setSetEmail] = useState('concierge@royalthreads.com');
  const [setPhone, setSetPhone] = useState('');
  const [setWhatsapp, setSetWhatsapp] = useState(OFFICIAL_WHATSAPP_NUMBER);
  const [setDeliveryFee, setSetDeliveryFee] = useState('0');
  const [setShip, setSetShip] = useState('');
  const [setReturn, setSetReturn] = useState('');
  const [setPayments, setSetPayments] = useState<PaymentMethod[]>(ALL_PAYMENTS);

  const loadAll = useCallback(async () => {
    const [inv, pr, rev, logs, st, movs, walogs, waStat, sups, bats, purs, exps, cats, brds] =
      await Promise.all([
        fetchAllInvitationsForAdmin().catch(() => []),
        fetchAllPromotionsForAdmin().catch(() => []),
        fetchAllReviewsForAdmin().catch(() => []),
        fetchAuditLogs().catch(() => []),
        fetchStoreSettings().catch(() => null),
        fetchInventoryMovements().catch(() => []),
        fetchWhatsAppLogs().catch(() => []),
        fetchWhatsAppServerStatus().catch(() => null),
        fetchSuppliers().catch(() => []),
        fetchStockBatches().catch(() => []),
        fetchStockPurchases().catch(() => []),
        fetchExpenses().catch(() => []),
        fetchCategories().catch(() => []),
        fetchBrands().catch(() => []),
      ]);
    setInvitations(inv);
    setPromotions(pr);
    setReviews(rev);
    setAuditLogs(logs);
    setSettings(st);
    setMovements(movs);
    setWaLogs(walogs);
    setWaServerStatus(waStat);
    setSuppliers(sups);
    setBatches(bats);
    setPurchases(purs);
    setExpenses(exps);
    setCategories(cats);
    setBrands(brds);
    if (st) {
      setSetBrand(st.brandName);
      setSetEmail(st.supportEmail);
      setSetPhone(st.supportPhone || '');
      setSetWhatsapp(st.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER);
      setSetDeliveryFee(String(st.defaultDeliveryFee ?? 0));
      setSetShip(st.shippingNote || '');
      setSetReturn(st.returnPolicyNote || '');
      if (st.enabledPayments && st.enabledPayments.length > 0) {
        setSetPayments(st.enabledPayments);
      }
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Real-time bounded Firestore listeners for live cross-device synchronization
  useEffect(() => {
    setSyncStatus('synchronizing');
    const pendingSources = new Set<string>();
    const markSnapshotMeta = (
      source: string,
      fromCache: boolean,
      hasPendingWrites: boolean
    ) => {
      if (hasPendingWrites) {
        pendingSources.add(source);
      } else {
        pendingSources.delete(source);
      }
      if (pendingSources.size > 0) {
        setSyncStatus('pending');
      } else if (!fromCache) {
        setSyncStatus('connected');
        setLastSyncedAt(new Date());
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
      }
    };
    const handleStreamError = (err: unknown) => {
      console.error('Admin live sync stream error:', err);
      setSyncStatus('error');
    };

    const unsubs = [
      onSnapshot(
        query(collection(db, 'users'), limit(200)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as UserAccount)
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setUsers(list);
          markSnapshotMeta('users', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        handleStreamError
      ),
      onSnapshot(
        query(collection(db, 'staff_profiles'), limit(100)),
        { includeMetadataChanges: true },
        (snap) => {
          setStaff(snap.docs.map((d) => d.data() as StaffProfile));
          markSnapshotMeta('staff', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        handleStreamError
      ),
      onSnapshot(
        query(collection(db, 'orders'), limit(150)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setOrders(list);
          markSnapshotMeta('orders', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        handleStreamError
      ),
      onSnapshot(
        query(collection(db, 'physical_sales'), limit(150)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PhysicalSaleRecord, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setPhysicalSales(list);
          markSnapshotMeta('sales', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        handleStreamError
      ),
      onSnapshot(
        query(collection(db, 'products'), limit(150)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setProducts(list);
          markSnapshotMeta('products', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        handleStreamError
      ),
      onSnapshot(
        query(collection(db, 'stock_variants'), limit(200)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StockVariantRecord, 'id'>),
          }));
          setVariants(list);
          markSnapshotMeta('variants', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        handleStreamError
      ),
      onSnapshot(
        query(collection(db, 'stock_requests'), limit(100)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StockRequestRecord, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setStockRequests(list);
          markSnapshotMeta('requests', snap.metadata.fromCache, snap.metadata.hasPendingWrites);
        },
        handleStreamError
      ),
      onSnapshot(
        query(collection(db, 'notifications'), limit(50)),
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffNotificationRecord, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setAdminNotifications(list);
        },
        (err) => console.error('Admin notifications listener error:', err)
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [syncRetryKey]);

  const showNotice = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(null), 4500);
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProdName('');
    setProdCode('');
    setProdCat('formal-shirts');
    setProdBrandId('');
    setProdGender('men');
    setProdPrice('');
    setProdPrevPrice('');
    setProdCurrency('KES');
    setProdSizes('S, M, L, XL');
    setProdColours('Black, White');
    setProdStock('10');
    setProdReorder('3');
    setProdCollection('royal-collection');
    setProdMaterial('');
    setProdCare('');
    setProdImage(DEFAULT_MENS_CATEGORIES[0].imageUrl || CAMPAIGN_IMAGES.hero);
    setProdGallery('');
    setProdDesc('');
    setProdStatus('published');
  };

  const startEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdCode(p.productCode || '');
    setProdCat(p.category);
    setProdBrandId(p.brandId || '');
    setProdGender(p.gender || 'men');
    setProdPrice(String(p.price));
    setProdPrevPrice(p.previousPrice ? String(p.previousPrice) : '');
    setProdCurrency(p.currency || 'KES');
    setProdSizes(p.sizes.join(', '));
    setProdColours((p.colours || []).join(', '));
    setProdStock(String(p.stockCount));
    setProdReorder(String(p.reorderThreshold ?? 3));
    setProdCollection(p.collection || '');
    setProdMaterial(p.material || '');
    setProdCare(p.careInstructions || '');
    setProdImage(p.imageUrl);
    setProdGallery((p.images || []).filter((u) => u !== p.imageUrl).join('\n'));
    setProdDesc(p.description);
    setProdStatus(p.status);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showNotice('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }
    setUploadingImg(true);
    try {
      const url = await uploadProductImage(file);
      if (!prodImage) {
        setProdImage(url);
      } else {
        setProdGallery((prev) => (prev.trim() ? `${prev.trim()}\n${url}` : url));
      }
      showNotice('Image uploaded to Firebase Storage.');
    } catch {
      showNotice('Image upload failed. Check Firebase Storage rules or paste an HTTPS URL.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (prodName.trim().length < 2 || !prodDesc.trim() || !prodImage.trim()) return;
    const extraImages = prodGallery
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);
    const chosenBrand = brands.find((b) => b.id === prodBrandId);
    const payload = {
      name: prodName,
      productCode: prodCode.trim() || undefined,
      category: prodCat,
      brandId: chosenBrand?.id || undefined,
      brandName: chosenBrand?.name || undefined,
      collection: prodCollection,
      gender: prodGender,
      price: Number(prodPrice) || 0,
      previousPrice: prodPrevPrice ? Number(prodPrevPrice) : undefined,
      currency: prodCurrency || 'KES',
      description: prodDesc,
      material: prodMaterial || undefined,
      careInstructions: prodCare || undefined,
      imageUrl: prodImage,
      images: extraImages.length ? [prodImage, ...extraImages].slice(0, 8) : undefined,
      sizes: prodSizes.split(',').map((s) => s.trim()).filter(Boolean),
      colours: prodColours.split(',').map((c) => c.trim()).filter(Boolean),
      stockCount: Number(prodStock) || 0,
      reorderThreshold: Math.max(0, Number(prodReorder) || 0),
      status: prodStatus,
      featured: prodCollection === 'royal-collection',
    };

    if (editingProductId) {
      await updateProductAdmin(editingProductId, payload);
      showNotice('Product updated.');
    } else {
      await createProductAdmin(payload);
      showNotice('Product saved to catalogue.');
    }
    resetProductForm();
    await loadAll();
    await onStoreDataChanged();
  };

  const openOrderDetail = async (order: OrderRecord) => {
    setSelectedOrder(order);
    setOrdStatusDraft(order.status);
    setOrdPayDraft(order.paymentStatus);
    setOrdRefDraft(order.deliveryReference || '');
    setOrdAgentDraft(order.deliveryAgent || '');
    setOrdNoteDraft(order.notes || '');
    const hist = await fetchOrderHistory(order.id).catch(() => []);
    setOrderHistory(hist);
  };

  const handleUpdateOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSavingOrder(true);
    try {
      const res = await updateOrderFull(
        selectedOrder,
        {
          status: ordStatusDraft,
          paymentStatus: ordPayDraft,
          deliveryReference: ordRefDraft,
          deliveryAgent: ordAgentDraft,
          notes: ordNoteDraft,
        },
        account.fullName,
        ordNotifyWa
      );
      await loadAll();
      const updated = {
        ...selectedOrder,
        status: ordStatusDraft,
        paymentStatus: ordPayDraft,
        deliveryReference: ordRefDraft,
        deliveryAgent: ordAgentDraft,
        notes: ordNoteDraft,
      };
      setSelectedOrder(updated);
      const hist = await fetchOrderHistory(selectedOrder.id).catch(() => []);
      setOrderHistory(hist);
      const waSuffix = res.whatsappStatus
        ? ` WhatsApp status: ${res.whatsappStatus.replace('_', ' ')}.`
        : '';
      showNotice(`Order ${selectedOrder.orderNumber} updated.${waSuffix}`);
    } finally {
      setSavingOrder(false);
    }
  };

  const handleInviteStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (!invName.trim() || !invEmail.trim() || !invDept.trim()) return;
    const result = await createStaffInvitation({
      actorUid: account.uid,
      fullName: invName,
      email: invEmail,
      phoneNumber: invPhone,
      department: invDept,
      permissions: invPerms,
      expiryDays: Number(invDays) || 7,
    });
    setCreatedInviteUrl(result.inviteUrl);
    setLastInviteMeta({
      email: invEmail.trim(),
      name: invName.trim(),
      dept: invDept.trim(),
      url: result.inviteUrl,
    });
    setInvName('');
    setInvEmail('');
    setInvPhone('');
    await loadAll();
    showNotice('Staff invitation created. Share the link below or send it via Gmail & Email.');
  };

  const handleCreatePromo = async (e: FormEvent) => {
    e.preventDefault();
    if (!promoTitle.trim() || !promoSub.trim()) return;
    const now = new Date();
    const ends = new Date(now.getTime() + Math.max(1, Number(promoDays) || 14) * 86400_000);
    await createPromotionAdmin({
      title: promoTitle,
      subtitle: promoSub,
      code: promoCode,
      discountLabel: promoDiscount,
      isAnnouncement: promoIsAnn,
      isApproved: true,
      isActive: true,
      startsAt: now,
      endsAt: ends,
    });
    setPromoTitle('');
    setPromoSub('');
    setPromoCode('');
    await loadAll();
    await onStoreDataChanged();
    showNotice('Approved promotion saved.');
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    await saveStoreSettingsAdmin({
      brandName: setBrand,
      supportEmail: setEmail,
      supportPhone: setPhone,
      whatsappNumber: setWhatsapp,
      defaultDeliveryFee: Math.max(0, Number(setDeliveryFee) || 0),
      shippingNote: setShip,
      returnPolicyNote: setReturn,
      enabledPayments: setPayments.length ? setPayments : ALL_PAYMENTS,
    });
    await loadAll();
    await onStoreDataChanged();
    showNotice('Storefront settings saved.');
  };

  const customers = users.filter((u) => u.role === 'customer');
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const paidOrders = activeOrders.filter((o) => o.paymentStatus === 'paid');
  const totalOrderVolume = activeOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const confirmedPaidRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const filteredOrders =
    orderStatusFilter === 'all'
      ? orders
      : orders.filter((o) => o.status === orderStatusFilter);
  const lowStockProducts = products.filter((p) => p.stockCount > 0 && p.stockCount <= 5);
  const outOfStockProducts = products.filter((p) => p.stockCount <= 0);

  const navGroups: {
    heading: string;
    items: { id: AdminTabId; label: string; icon: typeof LayoutDashboard }[];
  }[] = [
    {
      heading: 'Main Control Centre',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'orders', label: 'Online Orders', icon: Package },
        { id: 'products', label: 'Products & Catalogue', icon: Shirt },
        { id: 'categories', label: 'Categories (25+)', icon: Layers },
        { id: 'brands', label: 'Brands Directory', icon: Tag },
        { id: 'promotions', label: 'Offers & Reviews', icon: Tag },
        { id: 'campaigns', label: 'Promotions & Campaigns', icon: Sparkles },
      ],
    },
    {
      heading: 'Stock & Boutique Ops',
      items: [
        { id: 'stock', label: 'Stock Management', icon: Layers },
        { id: 'stock-requests', label: 'Stock Requests', icon: ClipboardList },
        { id: 'purchases', label: 'Stock Purchases', icon: PackagePlus },
        { id: 'suppliers', label: 'Suppliers', icon: Truck },
        { id: 'inventory', label: 'Inventory Overview', icon: Boxes },
      ],
    },
    {
      heading: 'Sales & Finances',
      items: [
        { id: 'walk-in-sales', label: 'M-Pesa Verification', icon: ShieldCheck },
        { id: 'pos', label: 'Walk-In Sales (POS)', icon: CreditCard },
        { id: 'profit', label: 'Profit & Loss', icon: TrendingUp },
        { id: 'expenses', label: 'Expenses', icon: Receipt },
        { id: 'valuation', label: 'Stock Valuation', icon: BarChart3 },
        { id: 'finance', label: 'Payment Summary', icon: CreditCard },
        { id: 'reports', label: 'Printable Reports', icon: FileText },
      ],
    },
    {
      heading: 'Customers & Comms',
      items: [
        { id: 'customers', label: 'Customers', icon: Users },
        { id: 'whatsapp', label: 'WhatsApp Logs', icon: MessageCircle },
        { id: 'email', label: 'Gmail & Email', icon: Mail },
      ],
    },
    {
      heading: 'Administration',
      items: [
        { id: 'staff', label: 'Staff & Invites', icon: UserCheck },
        { id: 'sharing', label: 'Website Sharing', icon: Share2 },
        { id: 'settings', label: 'Website Settings', icon: Settings },
        { id: 'security', label: 'Security & Audit', icon: Shield },
      ],
    },
  ];

  const pageTitleMap: Record<AdminTabId, string> = {
    dashboard: 'Dashboard',
    products: 'Products & Catalogue',
    categories: 'Categories Management',
    brands: 'Brands Directory',
    stock: 'Stock Management',
    'stock-requests': 'Staff Stock Requests',
    purchases: 'Stock Purchases',
    suppliers: 'Suppliers',
    pos: 'Walk-In Sales (POS)',
    'walk-in-sales': 'Walk-In Sales & M-Pesa Verification',
    orders: 'Online Orders',
    inventory: 'Inventory Overview',
    profit: 'Profit & Loss (FIFO)',
    expenses: 'Operating Expenses',
    valuation: 'Stock Valuation',
    reports: 'Printable Reports',
    customers: 'Customers',
    staff: 'Staff & Invitations',
    promotions: 'Offers & Reviews',
    campaigns: 'Promotions & Campaigns',
    christmas: 'Promotions & Campaigns',
    whatsapp: 'WhatsApp Notifications',
    finance: 'Payment Summary',
    email: 'Gmail & Email',
    sharing: 'Website Sharing Centre',
    settings: 'Website Settings',
    security: 'Security & Audit',
  };

  const pendingFifoCount =
    activeOrders.filter((o) => !o.fifoAllocated).length +
    physicalSales.filter((s) => !s.fifoAllocated).length;

  const lowStockVariantCount = variants.filter((v) => v.availableQty <= v.reorderThreshold).length;

  return (
    <div className="min-h-screen bg-[#F6F5F2] text-[#101010] flex flex-col lg:flex-row print:bg-white">
      <aside className="relative z-20 lg:w-72 bg-[#080808] text-white shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-white/10 print:hidden">
        <div className="px-6 py-6 border-b border-white/10">
          <RoyalThreadsLogo compact showSubtitle onClick={() => onNavigate({ page: 'home' })} />
          <p className="mt-4 text-[11px] tracking-[0.2em] uppercase text-[#D8B66D]">
            Administrator Control Centre
          </p>
          <p className="mt-1 font-editorial text-xl truncate">{account.fullName}</p>
        </div>

        <nav className="flex lg:flex-col overflow-x-auto lg:overflow-y-auto px-3 py-3 lg:py-4 gap-3 lg:gap-4">
          {navGroups.map((group) => (
            <div key={group.heading} className="flex lg:flex-col gap-0.5 shrink-0">
              <p className="hidden lg:block px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D8B66D]/70">
                {group.heading}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate({ page: 'admin', tab: item.id })}
                    className={`rounded-[15px] px-3.5 py-2 text-left text-xs font-medium tracking-[0.04em] flex items-center gap-2.5 whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#D8B66D] text-[#080808]'
                        : 'text-white/80 hover:bg-white/5 hover:text-[#D8B66D]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="mt-auto px-5 py-5 border-t border-white/10 hidden lg:flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="w-full rounded-full py-2.5 border border-white/20 text-xs uppercase tracking-[0.12em] hover:border-[#D8B66D] hover:text-[#D8B66D] transition-colors"
          >
            View Live Storefront
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full rounded-full py-2.5 text-xs uppercase tracking-[0.12em] text-[#A8A8A8] hover:text-white flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <main className="relative flex-1 p-6 sm:p-10 lg:p-12 overflow-x-hidden print:p-0">
        <WorkplaceWatermark tone="light" />
        <div className="relative z-10">
        <div className="pb-6 border-b border-[#101010]/10 mb-8 flex flex-wrap items-center justify-between gap-4 print:hidden">
          <h1 className="font-editorial text-[36px] font-medium">
            {pageTitleMap[activeTab]}
          </h1>
          <div className="flex items-center gap-3">
            <LiveSyncIndicator
              status={syncStatus}
              lastSyncedAt={lastSyncedAt}
              onRetry={() => setSyncRetryKey((k) => k + 1)}
            />
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                title="Live Notifications"
                className="relative rounded-full p-2 border border-[#101010]/15 bg-white hover:border-[#D8B66D] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#101010]" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D8B66D] text-[#080808] text-[10px] font-bold flex items-center justify-center">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[420px] overflow-y-auto rounded-[20px] bg-white border border-[#101010]/12 shadow-2xl z-40 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-[#101010]/10 pb-2.5">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em]">
                      Live Notifications
                    </p>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ids = adminNotifications
                            .filter((n) => !n.isRead)
                            .map((n) => n.id);
                          await markAllNotificationsRead(ids);
                        }}
                        className="text-[11px] text-[#9A7A35] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {adminNotifications.length === 0 ? (
                    <p className="text-xs text-[#666666] py-6 text-center">
                      No notifications yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {adminNotifications.slice(0, 15).map((n) => (
                        <li
                          key={n.id}
                          className={`rounded-[14px] border p-3 text-xs transition-colors ${
                            n.isRead
                              ? 'bg-[#F8F7F4] border-[#101010]/8 text-[#555555]'
                              : 'bg-[#FBF9F4] border-[#D8B66D]/50 text-[#101010]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold">{n.title}</p>
                            {!n.isRead && (
                              <button
                                type="button"
                                onClick={() => void markNotificationRead(n.id)}
                                className="text-[10px] uppercase tracking-[0.08em] text-[#9A7A35] hover:underline shrink-0 cursor-pointer"
                              >
                                Read
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed">{n.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigate({ page: 'admin', tab: 'security' });
                    }}
                    className="w-full rounded-full border border-[#101010]/15 py-2 text-[11px] font-medium hover:border-[#D8B66D] transition-colors cursor-pointer"
                  >
                    Open Security &amp; Audit Log
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="lg:hidden rounded-full px-4 py-2 border border-[#101010]/20 text-xs hover:border-[#D8B66D] transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>

        {notice && (
          <div className="mb-6 rounded-[18px] border border-[#D8B66D] bg-[#FBF9F4] px-4 py-3 text-xs text-[#4A412A] flex items-center gap-2 print:hidden">
            <Check className="w-4 h-4 text-[#9A7A35] shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { label: 'Registered Customers', value: customers.length },
                { label: 'Verified Customers', value: customers.filter((c) => c.emailVerified === true).length },
                { label: 'Unverified Customers', value: customers.filter((c) => c.emailVerified !== true).length },
                { label: 'Active Staff', value: staff.filter((s) => s.accountStatus === 'active').length },
                { label: 'Pending Online Orders', value: orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length },
                { label: 'Completed Orders', value: orders.filter((o) => o.status === 'delivered').length },
                { label: 'Walk-In Sales (POS)', value: physicalSales.length },
                { label: 'Low Stock Alerts', value: lowStockVariantCount || lowStockProducts.length + outOfStockProducts.length },
                { label: 'Published Products', value: products.filter((p) => p.status === 'published').length },
                { label: 'Pending Stock Requests', value: stockRequests.filter((r) => r.status === 'pending').length },
                { label: 'Pending FIFO Sales', value: pendingFifoCount },
                { label: 'Suspended Accounts', value: customers.filter((c) => c.accountStatus !== 'active').length },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
                  <p className="text-xs uppercase tracking-[0.1em] text-[#777777]">{kpi.label}</p>
                  <p className="mt-2 font-editorial text-4xl tabular-nums">{kpi.value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'admin', tab: 'pos' })}
                className="rounded-[20px] bg-[#0D0D0D] text-white p-6 text-left hover:border-[#D8B66D] border border-transparent transition-colors"
              >
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#D8B66D]">Boutique Counter</p>
                <p className="mt-1 font-editorial text-2xl">Record Walk-In Sale</p>
                <p className="mt-1 text-xs text-white/60">Deducts shared stock &amp; prints receipt.</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'admin', tab: 'purchases' })}
                className="rounded-[20px] bg-[#0D0D0D] text-white p-6 text-left hover:border-[#D8B66D] border border-transparent transition-colors"
              >
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#D8B66D]">Restock</p>
                <p className="mt-1 font-editorial text-2xl">Record Stock Purchase</p>
                <p className="mt-1 text-xs text-white/60">Creates a separate FIFO cost batch.</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'admin', tab: 'profit' })}
                className="rounded-[20px] bg-[#0D0D0D] text-white p-6 text-left hover:border-[#D8B66D] border border-transparent transition-colors"
              >
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#D8B66D]">Finances</p>
                <p className="mt-1 font-editorial text-2xl">Profit &amp; Loss (FIFO)</p>
                <p className="mt-1 text-xs text-white/60">
                  {pendingFifoCount > 0 ? `${pendingFifoCount} sale(s) awaiting FIFO cost allocation.` : 'All sales allocated.'}
                </p>
              </button>
            </div>

            {waServerStatus && !waServerStatus.configured && (
              <div className="rounded-[18px] border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold uppercase tracking-[0.12em]">
                    WhatsApp Cloud API Not Configured
                  </p>
                  <p className="mt-1">
                    Set <code>WHATSAPP_ACCESS_TOKEN</code> and <code>WHATSAPP_PHONE_NUMBER_ID</code> in
                    server Secrets to send automated WhatsApp order messages. Until then, orders still
                    save normally and logs record <em>not_configured</em> honestly.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'stock' && (
          <div className="rounded-[24px] bg-[#0D0D0D] p-5 text-white">
            <StockManagementPanel
              products={products}
              variants={variants}
              movements={movements}
              userLabel={account.fullName}
              onChanged={async () => {
                await loadAll();
                await onStoreDataChanged();
              }}
            />
          </div>
        )}

        {activeTab === 'purchases' && (
          <div className="rounded-[24px] bg-[#0D0D0D] p-5 text-white">
            <PurchasesAndSuppliersPanel
              mode="purchases"
              products={products}
              suppliers={suppliers}
              purchases={purchases}
              userUid={account.uid}
              userName={account.fullName}
              canManagePayments
              onChanged={async () => {
                await loadAll();
                await onStoreDataChanged();
              }}
            />
          </div>
        )}

        {activeTab === 'suppliers' && (
          <div className="rounded-[24px] bg-[#0D0D0D] p-5 text-white">
            <PurchasesAndSuppliersPanel
              mode="suppliers"
              products={products}
              suppliers={suppliers}
              purchases={purchases}
              userUid={account.uid}
              userName={account.fullName}
              canManagePayments
              onChanged={loadAll}
            />
          </div>
        )}

        {activeTab === 'pos' && (
          <div className="rounded-[24px] bg-[#0D0D0D] p-5 text-white print:bg-white print:p-0 print:text-black">
            <PosPanel
              products={products}
              variants={variants}
              recentSales={physicalSales}
              staffUid={account.uid}
              staffName={account.fullName}
              canViewProfit
              onSaleCompleted={async () => {
                await loadAll();
                await onStoreDataChanged();
              }}
            />
          </div>
        )}

        {activeTab === 'walk-in-sales' && (
          <div className="rounded-[24px] bg-[#0D0D0D] p-5 text-white">
            <AdminWalkInVerificationPanel
              sales={physicalSales}
              categories={categories}
              adminUid={account.uid}
              adminName={account.fullName}
              onRefresh={async () => {
                await loadAll();
                await onStoreDataChanged();
              }}
            />
          </div>
        )}

        {activeTab === 'stock-requests' && (
          <div className="rounded-[24px] bg-[#0D0D0D] p-5 text-white">
            <StockRequestsPanel
              mode="admin"
              requests={stockRequests}
              products={products}
              categories={categories}
              actorUid={account.uid}
              actorName={account.fullName}
              onRefresh={loadAll}
            />
          </div>
        )}

        {(activeTab === 'categories' || activeTab === 'brands') && (
          <div className="rounded-[24px] bg-[#0D0D0D] p-5 text-white">
            <CategoriesAndBrandsPanel
              key={activeTab}
              initialSection={activeTab}
              categories={categories}
              brands={brands}
              onRefresh={async () => {
                await loadAll();
                await onStoreDataChanged();
              }}
            />
          </div>
        )}

        {(activeTab === 'profit' ||
          activeTab === 'expenses' ||
          activeTab === 'valuation' ||
          activeTab === 'reports') && (
          <div className="rounded-[24px] bg-[#0D0D0D] p-5 text-white print:bg-white print:p-0 print:text-black">
            <FinanceAndReportsPanel
              view={activeTab}
              products={products}
              variants={variants}
              batches={batches}
              purchases={purchases}
              suppliers={suppliers}
              orders={orders}
              physicalSales={physicalSales}
              expenses={expenses}
              userUid={account.uid}
              userName={account.fullName}
              canDeleteExpenses
              onChanged={loadAll}
            />
          </div>
        )}

        {activeTab === 'products' && (
          <div className="space-y-8">
            <form
              onSubmit={handleSaveProduct}
              className="rounded-[24px] bg-white border border-[#101010]/10 p-6 lg:p-8 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-2xl">
                  {editingProductId ? 'Edit Product' : 'Add Product'}
                </h2>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    className="text-xs text-[#9A7A32] hover:underline"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <input
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Product name"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm md:col-span-2"
                />
                <input
                  value={prodCode}
                  onChange={(e) => setProdCode(e.target.value)}
                  placeholder="SKU / Product Code (opt)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <select
                  value={prodCat}
                  onChange={(e) => setProdCat(e.target.value as CategorySlug)}
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                >
                  {(categories.length ? mergeCategoriesWithDefaults(categories) : DEFAULT_MENS_CATEGORIES).map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <select
                  value={prodBrandId}
                  onChange={(e) => setProdBrandId(e.target.value)}
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                >
                  <option value="">No Brand Linked (Optional)</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <select
                  value={prodGender}
                  onChange={(e) => setProdGender(e.target.value as ProductGender)}
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                >
                  {(['men', 'women', 'unisex'] as ProductGender[]).map((g) => (
                    <option key={g} value={g}>
                      {GENDER_LABELS[g]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  value={prodReorder}
                  onChange={(e) => setProdReorder(e.target.value)}
                  placeholder="Low stock alert threshold"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0"
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="Price (KES)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={prodPrevPrice}
                  onChange={(e) => setProdPrevPrice(e.target.value)}
                  placeholder="Previous price (opt)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  value={prodCurrency}
                  maxLength={3}
                  onChange={(e) => setProdCurrency(e.target.value.toUpperCase())}
                  placeholder="KES"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  required
                  type="number"
                  min="0"
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  placeholder="Stock qty"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <select
                  value={prodStatus}
                  onChange={(e) => setProdStatus(e.target.value as ProductStatus)}
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  value={prodSizes}
                  onChange={(e) => setProdSizes(e.target.value)}
                  placeholder="Sizes (e.g. XS, S, M, L, XL)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  value={prodColours}
                  onChange={(e) => setProdColours(e.target.value)}
                  placeholder="Colours (e.g. Black, Gold, Ivory)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  value={prodCollection}
                  onChange={(e) => setProdCollection(e.target.value)}
                  placeholder="Collection (e.g. royal-collection)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  value={prodMaterial}
                  onChange={(e) => setProdMaterial(e.target.value)}
                  placeholder="Material / fabric (optional)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  value={prodCare}
                  onChange={(e) => setProdCare(e.target.value)}
                  placeholder="Care instructions (optional)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-2 rounded-[20px] border border-dashed border-[#D4D0C7] bg-[#FBF9F4] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4A412A]">
                    Product Photography
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#101010] px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D8B66D] hover:bg-[#191919] transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingImg ? 'Uploading...' : 'Upload From Device'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingImg}
                      onChange={(e) => void handleImageFileUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
                <input
                  required
                  value={prodImage}
                  onChange={(e) => setProdImage(e.target.value)}
                  placeholder="Main image HTTPS URL or /src/assets/..."
                  className="w-full rounded-[15px] border border-[#D4D0C7] bg-white px-3.5 py-2.5 text-sm"
                />
                <textarea
                  rows={2}
                  value={prodGallery}
                  onChange={(e) => setProdGallery(e.target.value)}
                  placeholder="Additional gallery image URLs (one per line, optional)"
                  className="w-full rounded-[15px] border border-[#D4D0C7] bg-white px-3.5 py-2 text-xs"
                />
              </div>

              <textarea
                required
                rows={3}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Product description"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-full px-7 py-3 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors"
              >
                {editingProductId ? 'Update Product' : 'Save Product'}
              </button>
            </form>

            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 overflow-x-auto shadow-sm">
              {products.length === 0 ? (
                <p className="text-sm text-[#666666] py-6 text-center">No products created yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#101010]/12 text-left text-xs uppercase text-[#777777]">
                      <th className="py-3 pr-4">Name</th>
                      <th className="py-3 pr-4">Category</th>
                      <th className="py-3 pr-4">Price</th>
                      <th className="py-3 pr-4">Stock</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#101010]/8">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 font-medium">{p.name}</td>
                        <td className="py-3 pr-4 text-[#666666]">
                          {getCategoryLabel(p.category, categories)}
                          {p.brandName ? ` · ${p.brandName}` : ''}
                        </td>
                        <td className="py-3 pr-4 tabular-nums">
                          {formatMoney(p.price, p.currency)}
                        </td>
                        <td className="py-3 pr-4 tabular-nums">{p.stockCount}</td>
                        <td className="py-3 pr-4">
                          <select
                            value={p.status}
                            onChange={async (e) => {
                              await updateProductStatusAdmin(p.id, e.target.value as ProductStatus);
                              await loadAll();
                              await onStoreDataChanged();
                            }}
                            className="rounded-full border border-[#D4D0C7] px-3 py-1 text-xs"
                          >
                            <option value="published">published</option>
                            <option value="draft">draft</option>
                            <option value="archived">archived</option>
                          </select>
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => startEditProduct(p)}
                              className="text-[#444444] hover:text-[#101010]"
                              aria-label={`Edit ${p.name}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteProductAdmin(p.id);
                                await loadAll();
                                await onStoreDataChanged();
                              }}
                              className="text-[#994444] hover:text-[#661111]"
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2">
              {(['all', ...(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[])] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] border transition-colors ${
                      orderStatusFilter === st
                        ? 'bg-[#101010] text-[#D8B66D] border-[#101010]'
                        : 'bg-white text-[#444444] border-[#101010]/15 hover:border-[#D8B66D]'
                    }`}
                  >
                    {st === 'all' ? 'All Orders' : ORDER_STATUS_LABELS[st]}
                  </button>
                )
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
                {filteredOrders.length === 0 ? (
                  <p className="text-sm text-[#666666] py-8 text-center">
                    No orders match this filter.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#101010]/10">
                    {filteredOrders.map((order) => (
                      <li
                        key={order.id}
                        className={`py-4 cursor-pointer px-3 -mx-3 transition ${
                          selectedOrder?.id === order.id ? 'bg-[#FBF7EE]' : 'hover:bg-[#F6F5F2]'
                        }`}
                        onClick={() => void openOrderDetail(order)}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-sm">
                              {order.orderNumber} · {order.customerName}
                            </p>
                            <p className="text-xs text-[#666666] mt-0.5">
                              {order.whatsappPhone} · {order.town}, {order.county}
                            </p>
                            <p className="text-xs text-[#777777] mt-0.5">
                              {PAYMENT_METHOD_LABELS[order.paymentMethod]} ·{' '}
                              {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold tabular-nums">
                              {formatMoney(order.totalAmount, order.currency)}
                            </p>
                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A7A35] mt-0.5">
                              {ORDER_STATUS_LABELS[order.status]}
                            </p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="lg:col-span-5 rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
                {!selectedOrder ? (
                  <p className="text-sm text-[#777777] py-12 text-center">
                    Select an order to view items, update fulfillment &amp; payment status, or
                    contact the customer on WhatsApp.
                  </p>
                ) : (
                  <form onSubmit={handleUpdateOrder} className="space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-black/10 pb-3">
                      <div>
                        <h3 className="font-serif text-2xl">{selectedOrder.orderNumber}</h3>
                        <p className="text-xs text-[#666666]">
                          {selectedOrder.customerName} · {selectedOrder.whatsappPhone}
                        </p>
                      </div>
                      <a
                        href={buildWhatsAppChatUrl(
                          selectedOrder.whatsappPhone,
                          `Hello ${selectedOrder.customerName}, regarding your Premier Collection order ${selectedOrder.orderNumber}:`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#101010] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D8B66D] hover:bg-[#191919] transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Chat
                      </a>
                    </div>

                    <div className="rounded-[15px] text-xs space-y-1 bg-[#F6F5F2] p-3.5">
                      <p>
                        <strong>Address:</strong> {selectedOrder.shippingAddress},{' '}
                        {selectedOrder.town}, {selectedOrder.county}, {selectedOrder.country}
                      </p>
                      {selectedOrder.deliveryInstructions && (
                        <p>
                          <strong>Instructions:</strong> {selectedOrder.deliveryInstructions}
                        </p>
                      )}
                      <p>
                        <strong>Payment:</strong>{' '}
                        {PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod]}
                      </p>
                    </div>

                    <ul className="divide-y divide-black/10 text-xs">
                      {selectedOrder.items.map((it, idx) => (
                        <li key={`${it.productId}_${idx}`} className="py-2 flex justify-between gap-2">
                          <span>
                            {it.name} ({it.size}, {it.colour}) x{it.quantity}
                          </span>
                          <span className="font-medium tabular-nums">
                            {formatMoney(it.unitPrice * it.quantity, it.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] mb-1">
                          Order Status
                        </label>
                        <select
                          value={ordStatusDraft}
                          onChange={(e) => setOrdStatusDraft(e.target.value as OrderStatus)}
                          className="w-full rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
                        >
                          {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {ORDER_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] mb-1">
                          Payment Status
                        </label>
                        <select
                          value={ordPayDraft}
                          onChange={(e) => setOrdPayDraft(e.target.value as PaymentStatus)}
                          className="w-full rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
                        >
                          {(Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[]).map((ps) => (
                            <option key={ps} value={ps}>
                              {PAYMENT_STATUS_LABELS[ps]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <input
                      value={ordRefDraft}
                      onChange={(e) => setOrdRefDraft(e.target.value)}
                      placeholder="Delivery / tracking reference (optional)"
                      className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-xs"
                    />
                    <input
                      value={ordAgentDraft}
                      onChange={(e) => setOrdAgentDraft(e.target.value)}
                      placeholder="Rider / courier name (optional)"
                      className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-xs"
                    />
                    {staff.length > 0 && (
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] mb-1">
                          Assign to Staff Member
                        </label>
                        <select
                          value={selectedOrder.assignedStaffUid || ''}
                          onChange={async (e) => {
                            const targetUid = e.target.value;
                            const targetStaff = staff.find((s) => s.uid === targetUid);
                            if (!targetStaff) return;
                            await assignOrderToStaff(
                              selectedOrder,
                              targetStaff.uid,
                              targetStaff.fullName,
                              account.uid
                            );
                            showNotice(`Assigned ${selectedOrder.orderNumber} to ${targetStaff.fullName} and sent notification.`);
                            await loadAll();
                          }}
                          className="w-full rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
                        >
                          <option value="">Unassigned</option>
                          {staff.filter((s) => s.accountStatus === 'active').map((s) => (
                            <option key={s.uid} value={s.uid}>
                              {s.fullName} ({s.department})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <textarea
                      rows={2}
                      value={ordNoteDraft}
                      onChange={(e) => setOrdNoteDraft(e.target.value)}
                      placeholder="Status note"
                      className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-xs"
                    />
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={ordNotifyWa}
                        onChange={(e) => setOrdNotifyWa(e.target.checked)}
                        className="accent-[#101010]"
                      />
                      Send automated WhatsApp status update (if customer consented)
                    </label>
                    <button
                      type="submit"
                      disabled={savingOrder}
                      className="w-full rounded-full py-2.5 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors"
                    >
                      {savingOrder ? 'Saving...' : 'Save Order Update'}
                    </button>

                    {selectedOrder.status === 'cancelled' && !selectedOrder.reservedReleased && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await releaseCancelledOrderStock(selectedOrder, account.fullName);
                            await loadAll();
                            await onStoreDataChanged();
                            setSelectedOrder({ ...selectedOrder, reservedReleased: true });
                            showNotice(`Stock released back to central inventory for ${selectedOrder.orderNumber}.`);
                          } catch (err) {
                            showNotice(err instanceof Error ? err.message : 'Unable to release stock.');
                          }
                        }}
                        className="w-full rounded-full py-2 border border-[#D8B66D] text-[#7A5E21] text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Release Stock Back to Inventory
                      </button>
                    )}

                    {orderHistory.length > 0 && (
                      <div className="pt-3 border-t border-black/10">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#777777] mb-2">
                          Status Timeline
                        </p>
                        <ul className="space-y-2 text-xs">
                          {orderHistory.map((h) => (
                            <li key={h.id} className="border-l-2 border-[#D8B66D] pl-3">
                              <p className="font-medium">
                                {ORDER_STATUS_LABELS[h.status]} · {h.actorLabel}
                              </p>
                              {h.note && <p className="text-[#666666]">{h.note}</p>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="space-y-8">
            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 overflow-x-auto shadow-sm">
              <h2 className="font-editorial text-2xl mb-4">Stock Levels</h2>
              {products.length === 0 ? (
                <p className="text-sm text-[#666666] py-8 text-center">
                  No products in inventory.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#101010]/12 text-left text-xs uppercase text-[#777777]">
                      <th className="py-3 pr-4">Product</th>
                      <th className="py-3 pr-4">Stock Quantity</th>
                      <th className="py-3 pr-4">Sold</th>
                      <th className="py-3">Availability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#101010]/8">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 font-medium">{p.name}</td>
                        <td className="py-3 pr-4">
                          <input
                            type="number"
                            min={0}
                            defaultValue={p.stockCount}
                            onBlur={async (e) => {
                              const val = Number(e.target.value);
                              if (!Number.isNaN(val) && val >= 0) {
                                await updateProductStock(p.id, val, {
                                  name: p.name,
                                  previousStock: p.stockCount,
                                  reason: `Admin update (${account.fullName})`,
                                });
                                await loadAll();
                                await onStoreDataChanged();
                              }
                            }}
                            className="w-24 rounded-[12px] border border-[#D4D0C7] px-2.5 py-1 text-xs tabular-nums"
                          />
                        </td>
                        <td className="py-3 pr-4 tabular-nums">{p.salesCount}</td>
                        <td className="py-3 text-xs">
                          {p.stockCount <= 0 ? (
                            <span className="text-red-700 font-medium">Out of Stock</span>
                          ) : p.stockCount <= 5 ? (
                            <span className="text-amber-700 font-medium">Low Stock</span>
                          ) : (
                            'In Stock'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
              <h2 className="font-editorial text-2xl mb-4">Inventory Movements ({movements.length})</h2>
              {movements.length === 0 ? (
                <p className="text-sm text-[#666666]">No stock movements logged yet.</p>
              ) : (
                <ul className="divide-y divide-[#101010]/10 text-xs">
                  {movements.map((m) => (
                    <li key={m.id} className="py-3 flex flex-wrap justify-between gap-2">
                      <div>
                        <p className="font-medium text-sm">
                          {m.productName} ({m.change > 0 ? `+${m.change}` : m.change})
                        </p>
                        <p className="text-[#666666]">
                          {m.reason}
                          {m.orderNumber ? ` · ${m.orderNumber}` : ''}
                        </p>
                      </div>
                      <span className="text-[#888888]">
                        {m.createdAt ? m.createdAt.toDate().toLocaleString() : '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeTab === 'whatsapp' && (
          <div className="space-y-6">
            <div
              className={`rounded-[18px] border p-5 text-xs ${
                waServerStatus?.configured
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <p className="font-semibold uppercase tracking-[0.14em]">
                Meta WhatsApp Cloud API Status:{' '}
                {waServerStatus?.configured ? 'Configured' : 'Not Configured'}
              </p>
              <p className="mt-1">
                {waServerStatus?.configured
                  ? `Server credentials are active. Webhook verification token: ${
                      waServerStatus.webhookConfigured ? 'set' : 'not set'
                    }.`
                  : 'Configure WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in server Secrets to enable automated outbound notifications. No fake "sent" statuses are ever logged.'}
              </p>
            </div>

            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 overflow-x-auto shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-editorial text-2xl">Notification Logs ({waLogs.length})</h2>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/15 px-4 py-1.5 text-xs hover:border-[#D8B66D] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>
              {waLogs.length === 0 ? (
                <p className="text-sm text-[#666666] py-6 text-center">
                  No WhatsApp notification attempts recorded yet.
                </p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-black/10 text-left uppercase text-[#777777]">
                      <th className="py-2 pr-4">Order</th>
                      <th className="py-2 pr-4">Event</th>
                      <th className="py-2 pr-4">Recipient</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">Details</th>
                      <th className="py-2">Retry</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/10">
                    {waLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 pr-4 font-medium">{log.orderNumber}</td>
                        <td className="py-3 pr-4">{ORDER_STATUS_LABELS[log.eventStatus]}</td>
                        <td className="py-3 pr-4">{log.recipientPhone}</td>
                        <td className="py-3 pr-4 uppercase font-semibold">{log.deliveryStatus}</td>
                        <td className="py-3 pr-4 text-[#666666] max-w-xs truncate">
                          {log.providerMessageId || log.errorMessage || '—'}
                        </td>
                        <td className="py-3">
                          {log.deliveryStatus !== 'sent' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await triggerWhatsAppNotification({
                                  orderId: log.orderId,
                                  orderNumber: log.orderNumber,
                                  customerPhone: log.recipientPhone,
                                  status: log.eventStatus,
                                });
                                await loadAll();
                                showNotice(`Retried WhatsApp alert for ${log.orderNumber}.`);
                              }}
                              className="rounded-full border border-black/20 px-3 py-1 hover:border-[#D8B66D] transition-colors"
                            >
                              Retry
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === 'customers' && (
          <AdminCustomersPanel
            adminUid={account.uid}
            customers={customers}
            orders={orders}
            onSetAccountStatus={(actorUid, targetUid, newStatus, reason) =>
              setAccountStatus(actorUid, targetUid, newStatus, false, reason)
            }
            onSaveAdminNote={saveCustomerAdminNote}
            showNotice={showNotice}
          />
        )}

        {activeTab === 'staff' && (
          <StaffManagementPanel
            adminUid={account.uid}
            adminName={account.fullName}
            staff={staff}
            invitations={invitations}
            auditLogs={auditLogs}
            onRefresh={loadAll}
            onNavigate={onNavigate}
            showNotice={(msg) => showNotice(msg)}
          />
        )}

        {activeTab === 'promotions' && (
          <div className="space-y-8">
            <form
              onSubmit={handleCreatePromo}
              className="rounded-[24px] bg-white border border-[#101010]/10 p-6 space-y-4 shadow-sm"
            >
              <h2 className="font-editorial text-2xl">Publish Approved Offer</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  required
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  placeholder="Offer title"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  required
                  value={promoDiscount}
                  onChange={(e) => setPromoDiscount(e.target.value)}
                  placeholder="Label (e.g. 15% Off)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Code (optional)"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  value={promoDays}
                  onChange={(e) => setPromoDays(e.target.value)}
                  placeholder="Duration days"
                  className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
                />
              </div>
              <input
                required
                value={promoSub}
                onChange={(e) => setPromoSub(e.target.value)}
                placeholder="Short offer description"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2.5 text-sm"
              />
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={promoIsAnn}
                  onChange={(e) => setPromoIsAnn(e.target.checked)}
                  className="accent-[#101010]"
                />
                <span>Show in top announcement bar</span>
              </label>
              <div>
                <button
                  type="submit"
                  className="rounded-full px-7 py-3 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors"
                >
                  Publish Offer
                </button>
              </div>
            </form>

            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
              <h2 className="font-editorial text-2xl mb-4">Active Offers ({promotions.length})</h2>
              <ul className="divide-y divide-[#101010]/10">
                {promotions.map((pr) => (
                  <li key={pr.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-medium">
                        {pr.title} · {pr.discountLabel}
                      </p>
                      <p className="text-xs text-[#666666]">{pr.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deletePromotionAdmin(pr.id);
                        await loadAll();
                        await onStoreDataChanged();
                      }}
                      className="text-[#994444]"
                      aria-label="Delete promotion"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
              <h2 className="font-editorial text-2xl mb-4">
                Customer Reviews Moderation ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <p className="text-sm text-[#666666]">No reviews submitted yet.</p>
              ) : (
                <ul className="divide-y divide-[#101010]/10">
                  {reviews.map((rev) => (
                    <li
                      key={rev.id}
                      className="py-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="max-w-lg">
                        <p className="text-sm font-medium">
                          {rev.title} ({rev.rating}/5)
                        </p>
                        <p className="text-xs text-[#666666]">
                          {rev.authorName} · {rev.status}
                        </p>
                        <p className="text-sm text-[#444444] mt-1">{rev.comment}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await moderateReviewAdmin(rev.id, 'approved');
                            await loadAll();
                            await onStoreDataChanged();
                          }}
                          className="rounded-full px-4 py-1.5 bg-[#101010] text-white text-xs"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await moderateReviewAdmin(rev.id, 'rejected');
                            await loadAll();
                            await onStoreDataChanged();
                          }}
                          className="rounded-full px-4 py-1.5 border border-[#A84444]/40 text-xs text-[#7F2C2C]"
                        >
                          Reject
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeTab === 'finance' && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-8 space-y-2 shadow-sm">
              <p className="text-xs uppercase tracking-[0.12em] text-[#777777]">
                Confirmed Paid Revenue (KES)
              </p>
              <p className="font-editorial text-4xl tabular-nums">
                {formatMoney(confirmedPaidRevenue, 'KES')}
              </p>
              <p className="text-xs text-[#666666]">
                From {paidOrders.length} order(s) marked as paid.
              </p>
            </div>
            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-8 space-y-2 shadow-sm">
              <p className="text-xs uppercase tracking-[0.12em] text-[#777777]">
                Non-Cancelled Order Volume (KES)
              </p>
              <p className="font-editorial text-4xl tabular-nums">
                {formatMoney(totalOrderVolume, 'KES')}
              </p>
              <p className="text-xs text-[#666666]">
                Includes unpaid/pending orders across {activeOrders.length} active order record(s).
              </p>
            </div>
          </div>
        )}

        {activeTab === 'email' && (
          <EmailManagementPanel
            account={account}
            prefillTo={lastInviteMeta?.email || ''}
            prefillSubject={
              lastInviteMeta ? 'Your Premier Collection Staff Invitation' : ''
            }
            prefillBody={
              lastInviteMeta
                ? `Hello ${lastInviteMeta.name},\n\nYou have been invited to join the Premier Collection ${lastInviteMeta.dept} team. Use the button below to activate your staff account and set your password. This invitation link is single-use and time-limited.`
                : ''
            }
            prefillCtaUrl={lastInviteMeta?.url || ''}
            showNotice={showNotice}
          />
        )}

        {activeTab === 'sharing' && (
          <AdminSharingCentrePanel
            products={products}
            categories={categories}
            showNotice={showNotice}
          />
        )}

        {(activeTab === 'campaigns' || activeTab === 'christmas') && (
          <PromotionsCampaignsPanel
            adminUid={account.uid}
            showNotice={showNotice}
          />
        )}

        {activeTab === 'settings' && (
          <div className="space-y-6">
            <form
              onSubmit={handleSaveSettings}
              className="rounded-[24px] bg-white border border-[#101010]/10 p-8 space-y-4 max-w-2xl shadow-sm"
            >
              <input
                required
                value={setBrand}
                onChange={(e) => setSetBrand(e.target.value)}
                placeholder="Brand name"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm"
              />
              <input
                required
                type="email"
                value={setEmail}
                onChange={(e) => setSetEmail(e.target.value)}
                placeholder="Support email"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm"
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <input
                  value={setPhone}
                  onChange={(e) => setSetPhone(e.target.value)}
                  placeholder="Support phone"
                  className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm"
                />
                <input
                  value={setWhatsapp}
                  onChange={(e) => setSetWhatsapp(e.target.value)}
                  placeholder={`Official WhatsApp Support (${OFFICIAL_WHATSAPP_DISPLAY})`}
                  className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] mb-1">
                  Default Delivery Fee (KES)
                </label>
                <input
                  type="number"
                  min={0}
                  value={setDeliveryFee}
                  onChange={(e) => setSetDeliveryFee(e.target.value)}
                  className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] mb-2">
                  Enabled Payment Methods
                </p>
                <div className="flex flex-wrap gap-4">
                  {ALL_PAYMENTS.map((pm) => (
                    <label key={pm} className="inline-flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={setPayments.includes(pm)}
                        onChange={(e) =>
                          setSetPayments((prev) =>
                            e.target.checked ? [...prev, pm] : prev.filter((x) => x !== pm)
                          )
                        }
                        className="accent-[#101010]"
                      />
                      {PAYMENT_METHOD_LABELS[pm]}
                    </label>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                value={setShip}
                onChange={(e) => setSetShip(e.target.value)}
                placeholder="Shipping / delivery note shown at checkout"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm"
              />
              <textarea
                rows={2}
                value={setReturn}
                onChange={(e) => setSetReturn(e.target.value)}
                placeholder="Return policy note"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-full px-7 py-3 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors"
              >
                Save Settings
              </button>
            </form>

            <AdminSeoPanel showNotice={showNotice} />
            <AdminSystemHealthPanel
              syncStatus={syncStatus}
              lastSyncedAt={lastSyncedAt}
              customers={customers}
              products={products}
              orders={orders}
              physicalSales={physicalSales}
              showNotice={showNotice}
            />
          </div>
        )}

        {activeTab === 'security' && (
          <AdminSecurityPanel
            account={account}
            auditLogs={auditLogs}
            onRefreshLogs={loadAll}
            showNotice={showNotice}
          />
        )}
        </div>
      </main>
    </div>
  );
}
