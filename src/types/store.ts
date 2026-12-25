import type { Timestamp } from 'firebase/firestore';

export type CategorySlug = string;

export type ProductStatus = 'draft' | 'published' | 'archived';
export type ProductGender = 'women' | 'men' | 'unisex';

export type AccountRole = 'customer' | 'staff' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'disabled';

export type PaymentMethod = 'mpesa' | 'airtel_money' | 'bank_transfer' | 'cash_on_delivery';
export type PosPaymentMethod = 'cash' | 'mpesa' | 'airtel_money' | 'card' | 'bank_transfer';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
export type WalkInPaymentStatus = 'cash_received' | 'pending_verification' | 'verified' | 'rejected';
export type PurchasePaymentStatus = 'unpaid' | 'partial' | 'paid';
export type StockRequestStatus = 'pending' | 'approved' | 'rejected' | 'fulfilled';

export const WALK_IN_PAYMENT_STATUS_LABELS: Record<WalkInPaymentStatus, string> = {
  cash_received: 'Cash Received',
  pending_verification: 'Pending Verification',
  verified: 'Verified',
  rejected: 'Rejected',
};

export const STOCK_REQUEST_STATUS_LABELS: Record<StockRequestStatus, string> = {
  pending: 'Pending Review',
  approved: 'Approved',
  rejected: 'Rejected',
  fulfilled: 'Fulfilled',
};

export type StaffInvitationStatus =
  | 'created'
  | 'sent'
  | 'application_submitted'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'revoked'
  | 'pending'
  | 'accepted';

export const STAFF_INVITATION_STATUS_LABELS: Record<StaffInvitationStatus, string> = {
  created: 'Created',
  sent: 'Sent',
  application_submitted: 'Application Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
  expired: 'Expired',
  revoked: 'Revoked',
  pending: 'Pending',
  accepted: 'Activated',
};

export type StaffApplicationStatus =
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'activated';

export const STAFF_APPLICATION_STATUS_LABELS: Record<StaffApplicationStatus, string> = {
  pending_review: 'Pending Review',
  approved: 'Approved',
  rejected: 'Rejected',
  activated: 'Account Activated',
};

export type OrderStatus =
  | 'received'
  | 'confirmed'
  | 'processing'
  | 'ready_for_delivery'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  received: 'Received',
  confirmed: 'Confirmed',
  processing: 'Processing',
  ready_for_delivery: 'Ready for Delivery',
  dispatched: 'Dispatched',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const ORDER_PROGRESS_STEPS: OrderStatus[] = [
  'received',
  'confirmed',
  'processing',
  'ready_for_delivery',
  'dispatched',
  'delivered',
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  mpesa: 'M-Pesa',
  airtel_money: 'Airtel Money',
  bank_transfer: 'Bank Transfer',
  cash_on_delivery: 'Cash on Delivery',
};

export const POS_PAYMENT_METHOD_LABELS: Record<PosPaymentMethod, string> = {
  cash: 'Cash',
  mpesa: 'M-Pesa',
  airtel_money: 'Airtel Money',
  card: 'Card',
  bank_transfer: 'Bank Transfer',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid',
  pending: 'Pending',
  paid: 'Paid',
  failed: 'Failed',
  refunded: 'Refunded',
};

export type StaffPermission =
  | 'orders_view'
  | 'orders_process'
  | 'inventory_view'
  | 'inventory_edit'
  | 'customer_support'
  | 'pos_sell'
  | 'sales_view_all'
  | 'stock_receive'
  | 'stock_requests_submit'
  | 'notifications_view'
  | 'finance_view';

export const STAFF_PERMISSION_LABELS: Record<StaffPermission, string> = {
  orders_view: 'View Orders',
  orders_process: 'Process Orders',
  inventory_view: 'View Inventory',
  inventory_edit: 'Update Stock',
  customer_support: 'Customer Support',
  pos_sell: 'Record Walk-In Sales',
  sales_view_all: 'View All Staff Sales',
  stock_receive: 'Receive Stock Purchases',
  stock_requests_submit: 'Submit Stock Requests',
  notifications_view: 'View Notifications',
  finance_view: 'View Costs & Profit Reports',
};

export type MovementType =
  | 'purchase'
  | 'online_sale'
  | 'physical_sale'
  | 'return'
  | 'damage'
  | 'loss'
  | 'adjustment'
  | 'release';

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  purchase: 'Stock Purchase',
  online_sale: 'Online Sale',
  physical_sale: 'Physical Boutique Sale',
  return: 'Customer Return',
  damage: 'Damaged Product',
  loss: 'Lost / Missing',
  adjustment: 'Manual Adjustment',
  release: 'Order Cancelled Release',
};

export type ExpenseCategory =
  | 'rent'
  | 'salaries'
  | 'utilities'
  | 'transport'
  | 'marketing'
  | 'packaging'
  | 'repairs'
  | 'other';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'Shop Rent',
  salaries: 'Staff Salaries & Wages',
  utilities: 'Electricity, Water & Internet',
  transport: 'Transport & Delivery',
  marketing: 'Marketing & Promotion',
  packaging: 'Bags & Packaging',
  repairs: 'Repairs & Maintenance',
  other: 'Other Operating Expense',
};

export interface Product {
  id: string;
  name: string;
  productCode?: string;
  slug: string;
  category: CategorySlug;
  brandId?: string;
  brandName?: string;
  collection?: string;
  gender?: ProductGender;
  price: number;
  previousPrice?: number;
  currency: string;
  description: string;
  material?: string;
  careInstructions?: string;
  imageUrl: string;
  images?: string[];
  sizes: string[];
  colours?: string[];
  inStock: boolean;
  stockCount: number;
  salesCount: number;
  reorderThreshold?: number;
  status: ProductStatus;
  featured: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CategoryRecord {
  id: string;
  slug: string;
  name: string;
  subtitle?: string;
  imageUrl?: string;
  sortOrder: number;
  isActive: boolean;
  variationType?: 'clothing' | 'footwear' | 'accessory';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BrandRecord {
  id: string;
  slug: string;
  name: string;
  description?: string;
  logoUrl?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SupplierRecord {
  id: string;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  balanceOwed: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StockVariantRecord {
  id: string;
  productId: string;
  productName: string;
  productCode?: string;
  category: CategorySlug;
  size: string;
  colour: string;
  availableQty: number;
  reservedQty: number;
  soldQty: number;
  reorderThreshold: number;
  sellingPrice: number;
  currency: string;
  updatedAt?: Timestamp | null;
}

export interface StockBatchRecord {
  id: string;
  purchaseId: string;
  purchaseRef: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  productName: string;
  variantId: string;
  size: string;
  colour: string;
  initialQty: number;
  remainingQty: number;
  buyingPrice: number;
  currency: string;
  receivedAt: string;
  createdAt?: Timestamp | null;
}

export interface StockPurchaseRecord {
  id: string;
  purchaseRef: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  productName: string;
  variantId: string;
  size: string;
  colour: string;
  quantity: number;
  buyingPrice: number;
  totalCost: number;
  currency: string;
  purchaseDate: string;
  receivingDate: string;
  paymentStatus: PurchasePaymentStatus;
  amountPaid: number;
  receiptUrl?: string;
  notes?: string;
  batchId: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PhysicalSaleItem {
  productId: string;
  productName: string;
  variantId: string;
  category?: CategorySlug;
  itemType?: string;
  isManualItem?: boolean;
  size: string;
  colour: string;
  quantity: number;
  listPrice: number;
  unitPrice: number;
  discountAmount: number;
  lineTotal: number;
  costOfGoodsSold?: number;
  fifoAllocated?: boolean;
}

export interface PaymentVerificationEvent {
  decision: 'verified' | 'rejected';
  note?: string;
  actorUid: string;
  actorName: string;
  at: string;
}

export interface PhysicalSaleRecord {
  id: string;
  receiptNumber: string;
  items: PhysicalSaleItem[];
  itemCount: number;
  subtotal: number;
  discountTotal: number;
  totalAmount: number;
  costOfGoodsSold?: number;
  grossProfit?: number;
  fifoAllocated: boolean;
  currency: string;
  paymentMethod: PosPaymentMethod;
  paymentStatus?: WalkInPaymentStatus;
  mpesaCode?: string;
  itemType?: string;
  isManualItem?: boolean;
  reconciliationRequired?: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: Timestamp | null;
  verificationNote?: string;
  verificationHistory?: PaymentVerificationEvent[];
  customerName?: string;
  customerPhone?: string;
  staffUid: string;
  staffName: string;
  notes?: string;
  createdAt?: Timestamp | null;
}

export interface StockRequestRecord {
  id: string;
  staffUid: string;
  staffName: string;
  productId?: string;
  itemName: string;
  category?: CategorySlug;
  size: string;
  colour: string;
  quantityRequested: number;
  reason: string;
  notes?: string;
  status: StockRequestStatus;
  adminNote?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffNotificationRecord {
  id: string;
  recipientUid: string;
  type:
    | 'order_assigned'
    | 'stock_request'
    | 'payment_verification'
    | 'low_stock'
    | 'admin_notice'
    | 'account_notice'
    | 'staff_application';
  title: string;
  message: string;
  relatedRef?: string;
  isRead: boolean;
  createdByUid?: string;
  createdAt?: Timestamp | null;
}

export interface ExpenseRecord {
  id: string;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  expenseDate: string;
  description: string;
  paymentMethod: PosPaymentMethod;
  receiptUrl?: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: Timestamp | null;
}

export interface Promotion {
  id: string;
  title: string;
  subtitle: string;
  code?: string;
  discountLabel: string;
  ctaLabel?: string;
  ctaRoute?: string;
  isAnnouncement: boolean;
  isApproved: boolean;
  isActive: boolean;
  startsAt?: Timestamp | null;
  endsAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface Review {
  id: string;
  productId?: string;
  authorId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verified: boolean;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: Timestamp | null;
}

export interface UserAccount {
  uid: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: AccountRole;
  accountStatus: AccountStatus;
  emailVerified?: boolean;
  emailVerifiedAt?: Timestamp | null;
  adminNote?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  lastLoginAt?: Timestamp | null;
}

export interface CustomerProfile {
  uid: string;
  defaultAddress?: string;
  savedAddresses?: string[];
  updatedAt?: Timestamp | null;
}

export interface StaffProfile {
  uid: string;
  staffId?: string;
  jobTitle?: string;
  photoUrl?: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  department: string;
  permissions: StaffPermission[];
  accountStatus: AccountStatus;
  invitationId?: string;
  activationTokenHash?: string;
  applicationId?: string;
  deactivatedByUid?: string;
  deactivatedByName?: string;
  deactivatedAt?: Timestamp | null;
  deactivationReason?: string;
  sessionRevokedAt?: Timestamp | null;
  replacedByUid?: string;
  replacedByName?: string;
  replacesStaffUid?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffInvitation {
  id: string;
  referenceCode?: string;
  email?: string;
  targetEmail?: string;
  fullName?: string;
  intendedName?: string;
  phoneNumber?: string;
  intendedPhone?: string;
  department: string;
  jobTitle?: string;
  permissions: StaffPermission[];
  status: StaffInvitationStatus;
  maxUses?: number;
  usesCount?: number;
  requiredNotes?: string;
  replacesStaffUid?: string;
  replacesStaffName?: string;
  expiresAt?: Timestamp | null;
  createdBy: string;
  createdByName?: string;
  sentAt?: Timestamp | null;
  sentVia?: 'whatsapp' | 'email' | 'link';
  lastApplicationId?: string;
  revokedAt?: Timestamp | null;
  revokedBy?: string;
  revokeReason?: string;
  usedBy?: string;
  usedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffApplicationRecord {
  id: string;
  referenceCode: string;
  invitationId: string;
  invitationRef?: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  residentialLocation: string;
  nationalIdRef?: string;
  employmentHistory: string;
  availability: string;
  emergencyContact?: string;
  additionalDetails?: string;
  department: string;
  jobTitle?: string;
  assignedPermissions: StaffPermission[];
  replacesStaffUid?: string;
  replacesStaffName?: string;
  status: StaffApplicationStatus;
  reviewNotes?: string;
  decisionMessage?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: Timestamp | null;
  activationTokenHash?: string;
  activationExpiresAt?: Timestamp | null;
  activatedUid?: string;
  activatedAt?: Timestamp | null;
  notificationStatus?: 'in_app_logged' | 'email_sent' | 'whatsapp_sent' | 'not_configured';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffActivationTokenRecord {
  id: string;
  applicationId: string;
  applicationRef: string;
  email: string;
  fullName: string;
  phoneNumber?: string;
  department: string;
  jobTitle?: string;
  permissions: StaffPermission[];
  replacesStaffUid?: string;
  status: 'pending' | 'used' | 'revoked';
  expiresAt?: Timestamp | null;
  createdBy: string;
  createdByName?: string;
  usedBy?: string;
  usedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface AdminProfile {
  uid: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  accountStatus: AccountStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AccountAuditLog {
  id: string;
  action: string;
  actorUid: string;
  targetUid?: string;
  details: string;
  createdAt?: Timestamp | null;
}

export interface OrderItem {
  productId: string;
  name: string;
  imageUrl: string;
  size: string;
  colour: string;
  quantity: number;
  unitPrice: number;
  currency: string;
  variantId?: string;
  costOfGoodsSold?: number;
  fifoAllocated?: boolean;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  whatsappPhone: string;
  country: string;
  county: string;
  town: string;
  shippingAddress: string;
  deliveryInstructions?: string;
  deliveryReference?: string;
  deliveryAgent?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  currency: string;
  itemCount: number;
  items: OrderItem[];
  whatsappConsent: boolean;
  trackingKey: string;
  notes?: string;
  reservedReleased?: boolean;
  fifoAllocated?: boolean;
  costOfGoodsSold?: number;
  grossProfit?: number;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderTrackingRecord {
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalAmount: number;
  currency: string;
  itemCount: number;
  deliveryLocation: string;
  deliveryReference?: string;
  updatedAt?: Timestamp | null;
}

export interface OrderStatusHistoryRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  note?: string;
  actorLabel: string;
  createdAt?: Timestamp | null;
}

export interface WhatsAppLogRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  eventStatus: OrderStatus;
  recipientPhone: string;
  deliveryStatus: 'sent' | 'not_configured' | 'failed' | 'skipped';
  providerMessageId?: string;
  errorMessage?: string;
  createdAt?: Timestamp | null;
}

export interface InventoryMovementRecord {
  id: string;
  productId: string;
  productName: string;
  variantId?: string;
  size?: string;
  colour?: string;
  movementType?: MovementType;
  change: number;
  reason: string;
  orderNumber?: string;
  reference?: string;
  userLabel?: string;
  createdAt?: Timestamp | null;
}

export interface ContactInquiryRecord {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt?: Timestamp | null;
}

export interface StoreSettings {
  brandName: string;
  supportEmail: string;
  supportPhone?: string;
  whatsappNumber?: string;
  defaultDeliveryFee?: number;
  shippingNote?: string;
  returnPolicyNote?: string;
  enabledPayments?: PaymentMethod[];
  updatedAt?: Timestamp | null;
}

export interface ChristmasCampaignConfig {
  enabled: boolean;
  heading: string;
  message: string;
  ctaLabel: string;
  posterUrl?: string;
  startsAt?: string;
  endsAt?: string;
  snowfallEnabled: boolean;
  updatedAt?: Timestamp | null;
}

export type CampaignStatus = 'draft' | 'published' | 'scheduled' | 'disabled';
export type CampaignPlacement = 'banner' | 'section' | 'popup';
export type CampaignEffectiveState =
  | 'active'
  | 'scheduled'
  | 'expired'
  | 'draft'
  | 'disabled';

export interface PromotionalCampaign {
  campaignId: string;
  title: string;
  description: string;
  imageUrl?: string;
  imageUrls?: string[];
  category: string;
  status: CampaignStatus;
  placement: CampaignPlacement;
  priority: number;
  startDate?: string; // YYYY-MM-DD
  expiryDate?: string; // YYYY-MM-DD
  buttonText: string;
  buttonLink: string;
  snowfallEnabled?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  createdBy: string;
}

export interface CampaignCategoryRecord {
  id: string;
  name: string;
  slug: string;
  isDefault?: boolean;
  createdAt?: Timestamp | null;
  createdBy?: string;
}

export interface BagLineItem {
  id: string;
  productId: string;
  size: string;
  colour?: string;
  quantity: number;
  product?: Product;
}

export type StaffTabId =
  | 'dashboard'
  | 'pos'
  | 'products'
  | 'stock'
  | 'orders'
  | 'customers'
  | 'sales-history'
  | 'requests'
  | 'notifications'
  | 'profile'
  | 'inventory'
  | 'purchases'
  | 'support'
  | 'settings';

export type AdminTabId =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'brands'
  | 'stock'
  | 'purchases'
  | 'suppliers'
  | 'pos'
  | 'walk-in-sales'
  | 'stock-requests'
  | 'orders'
  | 'inventory'
  | 'profit'
  | 'expenses'
  | 'valuation'
  | 'reports'
  | 'customers'
  | 'staff'
  | 'promotions'
  | 'campaigns'
  | 'christmas'
  | 'whatsapp'
  | 'finance'
  | 'email'
  | 'sharing'
  | 'settings'
  | 'security';

export type PageRoute =
  | { page: 'home' }
  | { page: 'shop'; category?: CategorySlug; brand?: string; filter?: 'all' | 'new' | 'offers' | 'bestsellers'; collection?: string }
  | { page: 'categories' }
  | { page: 'product'; productId: string }
  | { page: 'cart' }
  | { page: 'checkout' }
  | { page: 'track-order'; orderNumber?: string }
  | { page: 'about' }
  | { page: 'contact' }
  | { page: 'privacy' }
  | { page: 'terms' }
  | { page: 'returns' }
  | { page: 'login' }
  | { page: 'register' }
  | { page: 'verify-email' }
  | { page: 'forgot-password' }
  | { page: 'reset-password'; oobCode?: string }
  | { page: 'apply'; token?: string }
  | { page: 'invite'; token?: string }
  | { page: 'account' }
  | { page: 'customer'; tab?: 'dashboard' | 'orders' | 'cart' | 'profile' | 'addresses' | 'settings' }
  | { page: 'staff'; tab?: StaffTabId }
  | { page: 'admin'; tab?: AdminTabId };

export const FIELD_LIMITS = {
  emailMin: 5,
  emailMax: 254,
  nameMin: 2,
  nameMax: 120,
  subjectMin: 2,
  subjectMax: 140,
  messageMin: 10,
  messageMax: 2000,
  reviewTitleMin: 2,
  reviewTitleMax: 120,
  reviewCommentMin: 10,
  reviewCommentMax: 1000,
  phoneMax: 30,
  addressMax: 300,
  bagQtyMax: 20,
} as const;

export const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ---------------------------------------------------------------------------
// Centralized PREMIER COLLECTION Email System Types
// ---------------------------------------------------------------------------
export type EmailAccountType = 'customer' | 'staff' | 'admin';

export type EmailCategory =
  | 'verification'
  | 'onboarding'
  | 'recovery'
  | 'security'
  | 'orders'
  | 'payments'
  | 'recruitment'
  | 'operations'
  | 'inventory'
  | 'system';

export type EmailDeliveryStatus =
  | 'queued'
  | 'accepted'
  | 'delivered'
  | 'bounced'
  | 'failed'
  | 'not_configured'
  | 'skipped';

export interface EmailTemplateOverride {
  templateKey: string;
  enabled: boolean;
  subject: string;
  heading: string;
  body: string;
  ctaLabel: string;
  footerNote?: string;
  updatedByUid?: string;
  updatedAt?: Timestamp | null;
}

export interface EmailBrandingSettings {
  brandName: string;
  slogan: string;
  accentColor: string;
  fromDisplayName: string;
  replyToEmail: string;
  supportEmail: string;
  footerNote: string;
  dailyQuotaLimit: number;
  updatedAt?: Timestamp | null;
}

export interface EmailLogRecord {
  id: string;
  templateKey: string;
  accountType: EmailAccountType;
  category: EmailCategory;
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  status: EmailDeliveryStatus;
  provider?: 'resend' | 'sendgrid' | 'none';
  providerMessageId?: string;
  idempotencyKey?: string;
  relatedRef?: string;
  attemptCount: number;
  errorMessage?: string;
  actorUid?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  deliveredAt?: Timestamp | null;
}

export interface EmailProviderStatus {
  providerConfigured: boolean;
  providerName: 'resend' | 'sendgrid' | 'none';
  fromAddress: string;
  webhookConfigured: boolean;
  firebaseAdminConfigured: boolean;
  missingRequirements: string[];
  dailyQuotaLimit: number;
  sentLast24h: number;
  adminEmailConfigured: string;
}

