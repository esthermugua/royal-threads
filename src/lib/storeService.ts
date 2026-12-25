import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  computeTrackingKey,
  isPromotionCurrentlyActive,
  isValidEmailFormat,
  normalizeEmail,
  normalizeWhatsAppPhone,
  sha256Hex,
} from './validation';
import { generateAuditLogId } from './authService';
import { dispatchCentralEmail } from './emailService';
import {
  FIELD_LIMITS,
  type AccountAuditLog,
  type AccountStatus,
  type BagLineItem,
  type BrandRecord,
  type CategoryRecord,
  type CategorySlug,
  type ChristmasCampaignConfig,
  type ContactInquiryRecord,
  type ExpenseCategory,
  type ExpenseRecord,
  type InventoryMovementRecord,
  type MovementType,
  type OrderItem,
  type OrderRecord,
  type OrderStatus,
  type OrderStatusHistoryRecord,
  type OrderTrackingRecord,
  type PaymentMethod,
  type PaymentStatus,
  type PaymentVerificationEvent,
  type PhysicalSaleItem,
  type PhysicalSaleRecord,
  type PosPaymentMethod,
  type Product,
  type ProductGender,
  type ProductStatus,
  type Promotion,
  type PurchasePaymentStatus,
  type Review,
  type StaffInvitation,
  type StaffNotificationRecord,
  type StaffPermission,
  type StaffProfile,
  type StockBatchRecord,
  type StockPurchaseRecord,
  type StockRequestRecord,
  type StockRequestStatus,
  type StockVariantRecord,
  type StoreSettings,
  type SupplierRecord,
  type UserAccount,
  type WalkInPaymentStatus,
  type WhatsAppLogRecord,
} from '../types/store';

export function normalizeMpesaCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32);
}

export function buildVariantId(productId: string, size: string, colour: string): string {
  const slugify = (v: string) =>
    v
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'std';
  const raw = `${productId}_${slugify(size)}_${slugify(colour || 'Standard')}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

// ---- Public Storefront Reads ----
export async function fetchPublishedProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllProductsForAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductById(productId: string): Promise<Product | null> {
  const path = `products/${productId}`;
  try {
    const snap = await getDoc(doc(db, 'products', productId));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<Product, 'id'>;
    if (data.status !== 'published') return null;
    return { id: snap.id, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchActivePromotions(): Promise<Promotion[]> {
  const path = 'promotions';
  try {
    const q = query(
      collection(db, path),
      where('isApproved', '==', true),
      where('isActive', '==', true),
      limit(25)
    );
    const snap = await getDocs(q);
    const nowMs = Date.now();
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Promotion, 'id'>) }))
      .filter(
        (promo) =>
          promo.isApproved === true &&
          promo.isActive === true &&
          isPromotionCurrentlyActive(promo.startsAt, promo.endsAt, nowMs)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPromotionsForAdmin(): Promise<Promotion[]> {
  const path = 'promotions';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Promotion, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchVerifiedReviews(): Promise<Review[]> {
  const path = 'reviews';
  try {
    const q = query(
      collection(db, path),
      where('verified', '==', true),
      where('status', '==', 'approved'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllReviewsForAdmin(): Promise<Review[]> {
  const path = 'reviews';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStoreSettings(): Promise<StoreSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'store_settings', 'general'));
    if (!snap.exists()) return null;
    return snap.data() as StoreSettings;
  } catch {
    return null;
  }
}

// ---- Newsletter & Inquiries ----
export type NewsletterResult =
  | { status: 'subscribed' }
  | { status: 'duplicate' }
  | { status: 'invalid' };

export async function subscribeToNewsletter(
  rawEmail: string,
  source: string = 'homepage'
): Promise<NewsletterResult> {
  if (!isValidEmailFormat(rawEmail)) return { status: 'invalid' };
  const email = normalizeEmail(rawEmail);
  const subId = await sha256Hex(email);
  const indexPath = `newsletter_index/${subId}`;
  try {
    const existingIdx = await getDoc(doc(db, 'newsletter_index', subId));
    if (existingIdx.exists()) return { status: 'duplicate' };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, indexPath);
  }

  const batchPath = `newsletter_subscriptions/${subId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.set(doc(db, 'newsletter_subscriptions', subId), {
      email,
      source: source.slice(0, 40),
      createdAt: now,
    });
    batch.set(doc(db, 'newsletter_index', subId), {
      active: true,
      createdAt: now,
    });
    await batch.commit();
    return { status: 'subscribed' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, batchPath);
  }
}

export async function submitContactInquiry(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const inquiryId = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const path = `contact_inquiries/${inquiryId}`;
  try {
    await setDoc(doc(db, 'contact_inquiries', inquiryId), {
      name: payload.name.trim().slice(0, FIELD_LIMITS.nameMax),
      email: normalizeEmail(payload.email),
      subject: payload.subject.trim().slice(0, FIELD_LIMITS.subjectMax),
      message: payload.message.trim().slice(0, FIELD_LIMITS.messageMax),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---- Customer Profiles & Bag ----
export async function updateOwnUserAccount(
  uid: string,
  updates: { fullName: string; phoneNumber: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: updates.fullName.trim().slice(0, FIELD_LIMITS.nameMax),
      phoneNumber: updates.phoneNumber.trim().slice(0, FIELD_LIMITS.phoneMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCustomerAddresses(
  uid: string,
  defaultAddress: string,
  savedAddresses: string[]
): Promise<void> {
  const path = `customer_profiles/${uid}`;
  const cleanSaved = savedAddresses
    .map((a) => a.trim().slice(0, FIELD_LIMITS.addressMax))
    .filter(Boolean)
    .slice(0, 5);
  try {
    const ref = doc(db, 'customer_profiles', uid);
    const snap = await getDoc(ref);
    const payload: Record<string, unknown> = {
      uid,
      defaultAddress: defaultAddress.trim().slice(0, FIELD_LIMITS.addressMax),
      savedAddresses: cleanSaved,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        defaultAddress: payload.defaultAddress,
        savedAddresses: payload.savedAddresses,
        updatedAt: payload.updatedAt,
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOwnStaffProfile(
  uid: string,
  updates: { fullName: string; phoneNumber: string; photoUrl?: string }
): Promise<void> {
  const path = `staff_profiles/${uid}`;
  const data: Record<string, unknown> = {
    fullName: updates.fullName.trim().slice(0, FIELD_LIMITS.nameMax),
    phoneNumber: updates.phoneNumber.trim().slice(0, FIELD_LIMITS.phoneMax),
    updatedAt: serverTimestamp(),
  };
  if (updates.photoUrl && updates.photoUrl.trim()) {
    data.photoUrl = updates.photoUrl.trim().slice(0, 800);
  }
  try {
    await updateDoc(doc(db, 'staff_profiles', uid), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitCustomerReview(payload: {
  authorId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  productId?: string;
}): Promise<void> {
  const reviewId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const path = `reviews/${reviewId}`;
  const data: Record<string, unknown> = {
    authorId: payload.authorId,
    authorName: payload.authorName.trim().slice(0, 80),
    rating: Math.min(5, Math.max(1, Math.round(payload.rating))),
    title: payload.title.trim().slice(0, FIELD_LIMITS.reviewTitleMax),
    comment: payload.comment.trim().slice(0, FIELD_LIMITS.reviewCommentMax),
    verified: false,
    status: 'pending',
    createdAt: serverTimestamp(),
  };
  if (payload.productId) data.productId = payload.productId;
  try {
    await setDoc(doc(db, 'reviews', reviewId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserBag(uid: string): Promise<BagLineItem[]> {
  const path = `users/${uid}/bag`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data() as {
        productId: string;
        size: string;
        colour?: string;
        quantity: number;
      };
      return {
        id: d.id,
        productId: data.productId,
        size: data.size,
        colour: data.colour || undefined,
        quantity: data.quantity,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertUserBagItem(
  uid: string,
  itemId: string,
  productId: string,
  size: string,
  quantity: number,
  colour?: string
): Promise<void> {
  const path = `users/${uid}/bag/${itemId}`;
  const safeQty = Math.min(FIELD_LIMITS.bagQtyMax, Math.max(1, Math.round(quantity)));
  const cleanColour = colour?.trim().slice(0, 40);
  try {
    const ref = doc(db, 'users', uid, 'bag', itemId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const updatePayload: Record<string, unknown> = {
        size: size.slice(0, 24),
        quantity: safeQty,
        updatedAt: serverTimestamp(),
      };
      if (cleanColour) updatePayload.colour = cleanColour;
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        productId,
        size: size.slice(0, 24),
        quantity: safeQty,
        updatedAt: serverTimestamp(),
      };
      if (cleanColour) createPayload.colour = cleanColour;
      await setDoc(ref, createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeUserBagItem(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/bag/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bag', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearUserBag(uid: string, itemIds: string[]): Promise<void> {
  if (!itemIds.length) return;
  try {
    const batch = writeBatch(db);
    itemIds.forEach((itemId) => {
      batch.delete(doc(db, 'users', uid, 'bag', itemId));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/bag`);
  }
}

// ---- Storage Uploads ----
export async function uploadProductImage(file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const path = `products/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, file, {
    contentType: file.type || 'image/jpeg',
  });
  return getDownloadURL(ref);
}

// ---- Transactional Checkout & Order Management ----
export interface PlaceOrderInput {
  customerId: string; // Firebase UID or 'guest'
  customerName: string;
  customerEmail?: string;
  whatsappPhone: string;
  country: string;
  county: string;
  town: string;
  shippingAddress: string;
  deliveryInstructions?: string;
  paymentMethod: PaymentMethod;
  whatsappConsent: boolean;
  deliveryFee: number;
  items: {
    productId: string;
    size: string;
    colour: string;
    quantity: number;
  }[];
  idempotencyKey?: string;
}

export interface PlaceOrderResult {
  orderId: string;
  orderNumber: string;
  trackingKey: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  currency: string;
  itemCount: number;
  whatsappPhone: string;
  deliveryLocation: string;
  itemsSummary: string;
  whatsappResult: {
    status: 'sent' | 'not_configured' | 'failed' | 'skipped';
    providerMessageId?: string;
    error?: string;
  };
}

export async function placeOrderTransactional(
  input: PlaceOrderInput
): Promise<PlaceOrderResult> {
  if (!input.items.length) {
    throw new Error('Your shopping bag is empty.');
  }
  const normalizedPhone = normalizeWhatsAppPhone(input.whatsappPhone);
  if (!normalizedPhone || normalizedPhone.replace(/[^\d]/g, '').length < 9) {
    throw new Error('Please enter a valid WhatsApp phone number.');
  }

  const year = String(new Date().getFullYear());
  const orderId = input.idempotencyKey
    ? `ord_${input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`
    : `ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  // Deduplicate product IDs and variant IDs so we read each doc once
  const uniqueProductIds = Array.from(new Set(input.items.map((it) => it.productId)));
  const uniqueVariantIds = Array.from(
    new Set(
      input.items.map((it) =>
        buildVariantId(it.productId, it.size, it.colour || 'Standard')
      )
    )
  );

  const txResult = await runTransaction(db, async (transaction) => {
    // 1. ALL READS FIRST
    const counterRef = doc(db, 'order_counters', year);
    const counterSnap = await transaction.get(counterRef);

    const productSnaps = new Map<string, Product>();
    for (const pid of uniqueProductIds) {
      const pRef = doc(db, 'products', pid);
      const pSnap = await transaction.get(pRef);
      if (!pSnap.exists()) {
        throw new Error('One of the items in your bag is no longer available.');
      }
      const pData = { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) };
      if (pData.status !== 'published') {
        throw new Error(`${pData.name} is currently unavailable.`);
      }
      productSnaps.set(pid, pData);
    }

    const variantSnaps = new Map<string, StockVariantRecord>();
    for (const vid of uniqueVariantIds) {
      const vSnap = await transaction.get(doc(db, 'stock_variants', vid));
      if (vSnap.exists()) {
        variantSnaps.set(vid, {
          id: vSnap.id,
          ...(vSnap.data() as Omit<StockVariantRecord, 'id'>),
        });
      }
    }

    // 2. VALIDATE STOCK & RECALCULATE TOTALS FROM FIRESTORE TRUTH
    const qtyByProduct = new Map<string, number>();
    const qtyByVariant = new Map<string, number>();
    const orderItems: OrderItem[] = [];
    let subtotal = 0;
    let totalQty = 0;
    let currency = 'KES';

    for (const line of input.items) {
      const prod = productSnaps.get(line.productId)!;
      const qty = Math.max(1, Math.round(line.quantity));
      const cleanSize = line.size.slice(0, 24);
      const cleanColour = (line.colour || 'Standard').slice(0, 40);
      if (prod.sizes.length > 0 && !prod.sizes.includes(line.size)) {
        throw new Error(`Selected size "${line.size}" is not available for ${prod.name}.`);
      }
      if (
        prod.colours &&
        prod.colours.length > 0 &&
        line.colour &&
        line.colour !== 'Standard' &&
        !prod.colours.includes(line.colour)
      ) {
        throw new Error(`Selected colour "${line.colour}" is not available for ${prod.name}.`);
      }

      const prevAgg = qtyByProduct.get(prod.id) || 0;
      const nextAgg = prevAgg + qty;
      if (nextAgg > prod.stockCount) {
        throw new Error(
          prod.stockCount <= 0
            ? `${prod.name} is currently out of stock.`
            : `Only ${prod.stockCount} remaining in stock for ${prod.name}.`
        );
      }
      qtyByProduct.set(prod.id, nextAgg);

      const vid = buildVariantId(prod.id, cleanSize, cleanColour);
      const variantDoc = variantSnaps.get(vid);
      if (variantDoc) {
        const prevVAgg = qtyByVariant.get(vid) || 0;
        const nextVAgg = prevVAgg + qty;
        if (nextVAgg > variantDoc.availableQty) {
          throw new Error(
            variantDoc.availableQty <= 0
              ? `${prod.name} (${cleanSize}, ${cleanColour}) is currently out of stock.`
              : `Only ${variantDoc.availableQty} remaining in stock for ${prod.name} (${cleanSize}, ${cleanColour}).`
          );
        }
        qtyByVariant.set(vid, nextVAgg);
      }

      const unitPrice = Number(prod.price) || 0;
      currency = (prod.currency || 'KES').toUpperCase().slice(0, 3);
      subtotal += unitPrice * qty;
      totalQty += qty;

      orderItems.push({
        productId: prod.id,
        name: prod.name,
        imageUrl: prod.imageUrl,
        size: cleanSize,
        colour: cleanColour,
        quantity: qty,
        unitPrice,
        currency,
        variantId: vid,
        fifoAllocated: false,
      });
    }

    const currentSeq = counterSnap.exists()
      ? Math.max(1, Number((counterSnap.data() as { nextSeq?: number }).nextSeq) || 1)
      : 1;
    const orderNumber = `RT-${year}-${String(currentSeq).padStart(6, '0')}`;
    const trackingKey = await computeTrackingKey(orderNumber, normalizedPhone);

    const safeDeliveryFee = Math.max(0, Number(input.deliveryFee) || 0);
    const totalAmount = subtotal + safeDeliveryFee;
    const deliveryLocation = `${input.town.trim()}, ${input.county.trim()}, ${input.country.trim()}`.slice(0, 200);
    const now = serverTimestamp();

    // 3. ALL WRITES AFTER READS
    if (counterSnap.exists()) {
      transaction.update(counterRef, {
        nextSeq: currentSeq + 1,
        updatedAt: now,
      });
    } else {
      transaction.set(counterRef, {
        nextSeq: 2,
        updatedAt: now,
      });
    }

    for (const [pid, qty] of qtyByProduct.entries()) {
      const prod = productSnaps.get(pid)!;
      const newStock = prod.stockCount - qty;
      transaction.update(doc(db, 'products', pid), {
        stockCount: newStock,
        inStock: newStock > 0,
        salesCount: (prod.salesCount || 0) + qty,
        updatedAt: now,
      });
    }

    for (const [vid, qty] of qtyByVariant.entries()) {
      const variant = variantSnaps.get(vid)!;
      transaction.update(doc(db, 'stock_variants', vid), {
        availableQty: variant.availableQty - qty,
        soldQty: (variant.soldQty || 0) + qty,
        updatedAt: now,
      });
    }

    for (const item of orderItems) {
      const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      transaction.set(doc(db, 'inventory_movements', movId), {
        productId: item.productId,
        productName: item.name.slice(0, 140),
        variantId: item.variantId || buildVariantId(item.productId, item.size, item.colour),
        size: item.size,
        colour: item.colour,
        movementType: 'online_sale',
        change: -item.quantity,
        reason: 'Online boutique customer order',
        orderNumber,
        reference: orderNumber,
        userLabel: input.customerId === 'guest' ? 'Guest Customer' : input.customerName.trim().slice(0, 120),
        createdAt: now,
      });
    }

    const orderDoc: Record<string, unknown> = {
      orderNumber,
      customerId: input.customerId || 'guest',
      customerName: input.customerName.trim().slice(0, FIELD_LIMITS.nameMax),
      whatsappPhone: normalizedPhone.slice(0, 24),
      country: input.country.trim().slice(0, 80),
      county: input.county.trim().slice(0, 80),
      town: input.town.trim().slice(0, 80),
      shippingAddress: input.shippingAddress.trim().slice(0, 300),
      paymentMethod: input.paymentMethod,
      paymentStatus: 'unpaid',
      status: 'received',
      subtotal,
      deliveryFee: safeDeliveryFee,
      totalAmount,
      currency,
      itemCount: totalQty,
      items: orderItems,
      whatsappConsent: Boolean(input.whatsappConsent),
      trackingKey,
      fifoAllocated: false,
      reservedReleased: false,
      createdAt: now,
      updatedAt: now,
    };
    if (input.customerEmail?.trim()) {
      orderDoc.customerEmail = normalizeEmail(input.customerEmail).slice(0, 254);
    }
    if (input.deliveryInstructions?.trim()) {
      orderDoc.deliveryInstructions = input.deliveryInstructions.trim().slice(0, 400);
    }

    transaction.set(doc(db, 'orders', orderId), orderDoc);

    transaction.set(doc(db, 'order_tracking', trackingKey), {
      orderNumber,
      status: 'received',
      paymentStatus: 'unpaid',
      totalAmount,
      currency,
      itemCount: totalQty,
      deliveryLocation,
      updatedAt: now,
    });

    const histId = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    transaction.set(doc(db, 'order_status_history', histId), {
      orderId,
      orderNumber,
      status: 'received',
      note: 'Order placed via online boutique checkout.',
      actorLabel: input.customerId === 'guest' ? 'Guest Customer' : input.customerName.trim().slice(0, 80),
      createdAt: now,
    });

    return {
      orderId,
      orderNumber,
      trackingKey,
      subtotal,
      deliveryFee: safeDeliveryFee,
      totalAmount,
      currency,
      itemCount: totalQty,
      deliveryLocation,
      itemsSummary: orderItems
        .map((it) => `${it.name} (${it.size}${it.colour && it.colour !== 'Standard' ? `, ${it.colour}` : ''}) x${it.quantity}`)
        .join(', ')
        .slice(0, 480),
    };
  });

  // Trigger WhatsApp notification honestly (outside transaction so network issues never roll back a real order)
  let whatsappResult: PlaceOrderResult['whatsappResult'];
  if (!input.whatsappConsent) {
    whatsappResult = {
      status: 'skipped',
      error: 'Customer did not opt in to WhatsApp updates.',
    };
    await recordWhatsAppLog({
      orderId: txResult.orderId,
      orderNumber: txResult.orderNumber,
      eventStatus: 'received',
      recipientPhone: normalizedPhone,
      deliveryStatus: 'skipped',
      errorMessage: whatsappResult.error,
    });
  } else {
    whatsappResult = await triggerWhatsAppNotification({
      orderId: txResult.orderId,
      orderNumber: txResult.orderNumber,
      customerPhone: normalizedPhone,
      customerName: input.customerName.trim(),
      itemsSummary: txResult.itemsSummary,
      totalAmount: txResult.totalAmount,
      currency: txResult.currency,
      deliveryLocation: txResult.deliveryLocation,
      status: 'received',
    });
  }

  // Non-blocking centralized email notifications (Customer + Administrator)
  if (input.customerEmail && isValidEmailFormat(input.customerEmail.trim())) {
    void dispatchCentralEmail({
      templateKey: 'customer_order_placed',
      recipientEmail: input.customerEmail.trim(),
      recipientName: input.customerName.trim(),
      variables: {
        name: input.customerName.trim(),
        orderNumber: txResult.orderNumber,
        totalAmount: `${txResult.currency} ${txResult.totalAmount.toLocaleString('en-KE')}`,
        itemsSummary: txResult.itemsSummary,
        deliveryLocation: txResult.deliveryLocation,
        actionUrl: `${window.location.origin}/track-order?order=${encodeURIComponent(txResult.orderNumber)}`,
      },
      relatedRef: txResult.orderNumber,
    });
  }
  void dispatchCentralEmail({
    templateKey: 'admin_new_order_alert',
    recipientEmail: 'admin@royalthreads.com',
    recipientName: 'Administrator',
    variables: {
      name: input.customerName.trim(),
      orderNumber: txResult.orderNumber,
      totalAmount: `${txResult.currency} ${txResult.totalAmount.toLocaleString('en-KE')}`,
      itemsSummary: txResult.itemsSummary,
      deliveryLocation: txResult.deliveryLocation,
      actionUrl: `${window.location.origin}/admin/orders`,
    },
    relatedRef: `admin_${txResult.orderNumber}`,
  });

  return {
    ...txResult,
    whatsappPhone: normalizedPhone,
    whatsappResult,
  };
}

export async function recordWhatsAppLog(payload: {
  orderId: string;
  orderNumber: string;
  eventStatus: OrderStatus;
  recipientPhone: string;
  deliveryStatus: 'sent' | 'not_configured' | 'failed' | 'skipped';
  providerMessageId?: string;
  errorMessage?: string;
}): Promise<void> {
  const logId = `walog_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docData: Record<string, unknown> = {
    orderId: payload.orderId,
    orderNumber: payload.orderNumber.slice(0, 40),
    eventStatus: payload.eventStatus,
    recipientPhone: normalizeWhatsAppPhone(payload.recipientPhone).slice(0, 24),
    deliveryStatus: payload.deliveryStatus,
    createdAt: serverTimestamp(),
  };
  if (payload.providerMessageId) {
    docData.providerMessageId = payload.providerMessageId.slice(0, 160);
  }
  if (payload.errorMessage) {
    docData.errorMessage = payload.errorMessage.slice(0, 500);
  }
  try {
    await setDoc(doc(db, 'whatsapp_notification_logs', logId), docData);
  } catch {
    // Non-blocking audit write
  }
}

export async function triggerWhatsAppNotification(payload: {
  orderId: string;
  orderNumber: string;
  customerPhone: string;
  customerName?: string;
  itemsSummary?: string;
  totalAmount?: number;
  currency?: string;
  deliveryLocation?: string;
  status: OrderStatus;
}): Promise<{
  status: 'sent' | 'not_configured' | 'failed' | 'skipped';
  providerMessageId?: string;
  error?: string;
}> {
  const normalizedPhone = normalizeWhatsAppPhone(payload.customerPhone);
  try {
    const res = await fetch('/api/whatsapp/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderNumber: payload.orderNumber,
        customerPhone: normalizedPhone,
        customerName: payload.customerName,
        itemsSummary: payload.itemsSummary,
        totalAmount: payload.totalAmount,
        currency: payload.currency || 'KES',
        deliveryLocation: payload.deliveryLocation,
        status: payload.status,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      status?: 'sent' | 'not_configured' | 'failed';
      providerMessageId?: string;
      error?: string;
    };
    const deliveryStatus = data.status || (res.ok ? 'failed' : 'failed');
    await recordWhatsAppLog({
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      eventStatus: payload.status,
      recipientPhone: normalizedPhone,
      deliveryStatus,
      providerMessageId: data.providerMessageId,
      errorMessage: data.error,
    });
    return {
      status: deliveryStatus,
      providerMessageId: data.providerMessageId,
      error: data.error,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach WhatsApp notification service.';
    await recordWhatsAppLog({
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      eventStatus: payload.status,
      recipientPhone: normalizedPhone,
      deliveryStatus: 'failed',
      errorMessage: message,
    });
    return { status: 'failed', error: message };
  }
}

export async function fetchWhatsAppServerStatus(): Promise<{
  configured: boolean;
  webhookConfigured: boolean;
}> {
  try {
    const res = await fetch('/api/whatsapp/status');
    if (!res.ok) return { configured: false, webhookConfigured: false };
    return (await res.json()) as { configured: boolean; webhookConfigured: boolean };
  } catch {
    return { configured: false, webhookConfigured: false };
  }
}

// ---- Guest Order Tracking Lookup ----
export async function lookupOrderTracking(
  orderNumber: string,
  whatsappPhone: string
): Promise<OrderTrackingRecord | null> {
  const key = await computeTrackingKey(orderNumber, whatsappPhone);
  try {
    const snap = await getDoc(doc(db, 'order_tracking', key));
    if (!snap.exists()) return null;
    return snap.data() as OrderTrackingRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `order_tracking/${key}`);
  }
}

// ---- Orders ----
export async function fetchCustomerOrders(uid: string): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('customerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrders(): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrderHistory(orderId: string): Promise<OrderStatusHistoryRecord[]> {
  const path = 'order_status_history';
  try {
    const q = query(collection(db, path), where('orderId', '==', orderId), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<OrderStatusHistoryRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchWhatsAppLogs(): Promise<WhatsAppLogRecord[]> {
  const path = 'whatsapp_notification_logs';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WhatsAppLogRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchInventoryMovements(): Promise<InventoryMovementRecord[]> {
  const path = 'inventory_movements';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryMovementRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderFull(
  order: OrderRecord,
  updates: {
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    deliveryReference?: string;
    deliveryAgent?: string;
    notes?: string;
  },
  actorLabel: string,
  notifyWhatsApp: boolean
): Promise<{
  whatsappStatus?: 'sent' | 'not_configured' | 'failed' | 'skipped';
  whatsappError?: string;
}> {
  const path = `orders/${order.id}`;
  const statusChanged = updates.status !== order.status;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const orderPayload: Record<string, unknown> = {
      status: updates.status,
      paymentStatus: updates.paymentStatus,
      updatedAt: now,
    };
    if (typeof updates.deliveryReference === 'string') {
      orderPayload.deliveryReference = updates.deliveryReference.trim().slice(0, 100);
    }
    if (typeof updates.deliveryAgent === 'string') {
      orderPayload.deliveryAgent = updates.deliveryAgent.trim().slice(0, 120);
    }
    if (typeof updates.notes === 'string') {
      orderPayload.notes = updates.notes.trim().slice(0, 500);
    }
    batch.update(doc(db, 'orders', order.id), orderPayload);

    const trackingPayload: Record<string, unknown> = {
      orderNumber: order.orderNumber,
      status: updates.status,
      paymentStatus: updates.paymentStatus,
      totalAmount: order.totalAmount,
      currency: order.currency,
      itemCount: order.itemCount,
      deliveryLocation: `${order.town}, ${order.county}, ${order.country}`.slice(0, 200),
      updatedAt: now,
    };
    if (typeof updates.deliveryReference === 'string' && updates.deliveryReference.trim()) {
      trackingPayload.deliveryReference = updates.deliveryReference.trim().slice(0, 100);
    } else if (order.deliveryReference) {
      trackingPayload.deliveryReference = order.deliveryReference;
    }
    batch.update(doc(db, 'order_tracking', order.trackingKey), trackingPayload);

    if (statusChanged || updates.notes?.trim()) {
      const histId = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const histDoc: Record<string, unknown> = {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: updates.status,
        actorLabel: actorLabel.slice(0, 120),
        createdAt: now,
      };
      if (updates.notes?.trim()) {
        histDoc.note = updates.notes.trim().slice(0, 400);
      }
      batch.set(doc(db, 'order_status_history', histId), histDoc);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Non-blocking centralized email notifications on order & payment transitions
  if (order.customerEmail && isValidEmailFormat(order.customerEmail)) {
    const orderUrl = `${window.location.origin}/track-order?order=${encodeURIComponent(order.orderNumber)}`;
    const totalStr = `${order.currency} ${order.totalAmount.toLocaleString('en-KE')}`;
    const deliveryLoc = `${order.town}, ${order.county}, ${order.country}`;

    if (updates.paymentStatus && updates.paymentStatus !== order.paymentStatus) {
      if (updates.paymentStatus === 'paid') {
        void dispatchCentralEmail({
          templateKey: 'customer_payment_confirmed',
          recipientEmail: order.customerEmail,
          recipientName: order.customerName,
          variables: { name: order.customerName, orderNumber: order.orderNumber, totalAmount: totalStr, actionUrl: orderUrl },
          relatedRef: `${order.orderNumber}_paid`,
        });
        void dispatchCentralEmail({
          templateKey: 'admin_payment_notification',
          recipientEmail: 'admin@royalthreads.com',
          variables: { orderNumber: order.orderNumber, totalAmount: totalStr, details: `Payment confirmed for order ${order.orderNumber}.` },
          relatedRef: `admin_${order.orderNumber}_paid`,
        });
      } else if (updates.paymentStatus === 'refunded') {
        void dispatchCentralEmail({
          templateKey: 'customer_refund_status',
          recipientEmail: order.customerEmail,
          recipientName: order.customerName,
          variables: { name: order.customerName, orderNumber: order.orderNumber, totalAmount: totalStr, details: updates.notes || '', actionUrl: orderUrl },
          relatedRef: `${order.orderNumber}_refunded`,
        });
      }
    }

    if (statusChanged) {
      const statusTemplateMap: Partial<Record<OrderStatus, string>> = {
        processing: 'customer_order_processing',
        dispatched: 'customer_order_dispatched',
        delivered: 'customer_order_delivered',
        cancelled: 'customer_order_cancelled',
      };
      const tplKey = statusTemplateMap[updates.status];
      if (tplKey) {
        void dispatchCentralEmail({
          templateKey: tplKey,
          recipientEmail: order.customerEmail,
          recipientName: order.customerName,
          variables: {
            name: order.customerName,
            orderNumber: order.orderNumber,
            deliveryLocation: deliveryLoc,
            deliveryReference: updates.deliveryReference || order.deliveryReference || 'Pending courier ref',
            details: updates.notes || '',
            actionUrl: orderUrl,
          },
          relatedRef: `${order.orderNumber}_${updates.status}`,
        });
      }
    }
  }

  if (notifyWhatsApp && statusChanged && order.whatsappConsent) {
    const wa = await triggerWhatsAppNotification({
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerPhone: order.whatsappPhone,
      customerName: order.customerName,
      totalAmount: order.totalAmount,
      currency: order.currency,
      deliveryLocation: `${order.town}, ${order.county}, ${order.country}`,
      status: updates.status,
    });
    return { whatsappStatus: wa.status, whatsappError: wa.error };
  }
  return {};
}

// Backwards-compatible helper used in StaffWorkspace
export async function updateOrderStatus(
  order: OrderRecord,
  status: OrderStatus,
  actorLabel: string,
  notes?: string
): Promise<{
  whatsappStatus?: 'sent' | 'not_configured' | 'failed' | 'skipped';
  whatsappError?: string;
}> {
  return updateOrderFull(
    order,
    {
      status,
      paymentStatus: order.paymentStatus,
      notes,
    },
    actorLabel,
    true
  );
}

// ---- Admin & Staff Operations ----
export async function fetchAllUsersForAdmin(): Promise<UserAccount[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => d.data() as UserAccount)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllStaffForAdmin(): Promise<StaffProfile[]> {
  const path = 'staff_profiles';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as StaffProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllInvitationsForAdmin(): Promise<StaffInvitation[]> {
  const path = 'staff_invitations';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffInvitation, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function revokeStaffInvitation(actorUid: string, tokenHash: string): Promise<void> {
  const path = `staff_invitations/${tokenHash}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_invitations', tokenHash), { status: 'revoked' });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_invitation_revoked',
      actorUid,
      details: `Revoked pending staff invitation ${tokenHash.slice(0, 10)}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setAccountStatus(
  actorUid: string,
  targetUid: string,
  newStatus: AccountStatus,
  isStaff: boolean,
  reason?: string
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), {
      accountStatus: newStatus,
      updatedAt: serverTimestamp(),
    });
    if (isStaff) {
      batch.update(doc(db, 'staff_profiles', targetUid), {
        accountStatus: newStatus,
        updatedAt: serverTimestamp(),
      });
    }
    const cleanReason = reason ? reason.trim().slice(0, 200) : '';
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'account_status_changed',
      actorUid,
      targetUid,
      details: cleanReason
        ? `Set account status to ${newStatus}. Reason: ${cleanReason}`
        : `Set account status to ${newStatus}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCustomerAdminNote(
  actorUid: string,
  targetUid: string,
  adminNote: string
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const cleanNote = adminNote.trim().slice(0, 500);
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), {
      adminNote: cleanNote,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'customer_note_updated',
      actorUid,
      targetUid,
      details: cleanNote ? 'Updated internal administrative note on customer account.' : 'Cleared internal administrative note.',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStaffPermissions(
  actorUid: string,
  staffUid: string,
  permissions: StaffPermission[]
): Promise<void> {
  const path = `staff_profiles/${staffUid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_profiles', staffUid), {
      permissions,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_permissions_updated',
      actorUid,
      targetUid: staffUid,
      details: `Updated staff permissions (${permissions.join(', ') || 'none'}).`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAuditLogs(): Promise<AccountAuditLog[]> {
  const path = 'account_audit_logs';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AccountAuditLog, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchContactInquiries(): Promise<ContactInquiryRecord[]> {
  const path = 'contact_inquiries';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ContactInquiryRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function resolveContactInquiry(inquiryId: string): Promise<void> {
  const path = `contact_inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'contact_inquiries', inquiryId), { status: 'resolved' });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface ProductAdminPayload {
  name: string;
  productCode?: string;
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
  stockCount: number;
  reorderThreshold?: number;
  status: ProductStatus;
  featured: boolean;
}

export async function createProductAdmin(payload: ProductAdminPayload): Promise<string> {
  const productId = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const slug =
    payload.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 120) || productId;

  const cleanStock = Math.max(0, Math.round(Number(payload.stockCount) || 0));
  const cleanImages = (payload.images || [])
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 8);
  const cleanColours = (payload.colours || [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 12);

  const docData: Record<string, unknown> = {
    name: payload.name.trim().slice(0, 140),
    slug,
    category: payload.category,
    price: Math.max(0, Number(payload.price) || 0),
    currency: (payload.currency || 'KES').toUpperCase().slice(0, 3),
    description: payload.description.trim().slice(0, 3000),
    imageUrl: payload.imageUrl.trim().slice(0, 800),
    sizes: payload.sizes.slice(0, 12),
    inStock: cleanStock > 0,
    stockCount: cleanStock,
    salesCount: 0,
    status: payload.status,
    featured: payload.featured,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.productCode?.trim()) {
    docData.productCode = payload.productCode.trim().slice(0, 40);
  }
  if (payload.brandId?.trim()) {
    docData.brandId = payload.brandId.trim().slice(0, 128);
  }
  if (payload.brandName?.trim()) {
    docData.brandName = payload.brandName.trim().slice(0, 120);
  }
  if (typeof payload.reorderThreshold === 'number' && payload.reorderThreshold >= 0) {
    docData.reorderThreshold = Math.round(payload.reorderThreshold);
  }
  if (payload.collection?.trim()) docData.collection = payload.collection.trim().slice(0, 80);
  if (payload.gender) docData.gender = payload.gender;
  if (typeof payload.previousPrice === 'number' && payload.previousPrice > 0) {
    docData.previousPrice = payload.previousPrice;
  }
  if (payload.material?.trim()) docData.material = payload.material.trim().slice(0, 300);
  if (payload.careInstructions?.trim()) {
    docData.careInstructions = payload.careInstructions.trim().slice(0, 500);
  }
  if (cleanImages.length) docData.images = cleanImages;
  if (cleanColours.length) docData.colours = cleanColours;

  try {
    await setDoc(doc(db, 'products', productId), docData);
    return productId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${productId}`);
  }
}

export async function updateProductAdmin(
  productId: string,
  payload: ProductAdminPayload
): Promise<void> {
  const path = `products/${productId}`;
  const slug =
    payload.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 120) || productId;

  const cleanStock = Math.max(0, Math.round(Number(payload.stockCount) || 0));
  const cleanImages = (payload.images || [])
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 8);
  const cleanColours = (payload.colours || [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 12);

  const updateData: Record<string, unknown> = {
    name: payload.name.trim().slice(0, 140),
    slug,
    category: payload.category,
    price: Math.max(0, Number(payload.price) || 0),
    currency: (payload.currency || 'KES').toUpperCase().slice(0, 3),
    description: payload.description.trim().slice(0, 3000),
    imageUrl: payload.imageUrl.trim().slice(0, 800),
    sizes: payload.sizes.slice(0, 12),
    inStock: cleanStock > 0,
    stockCount: cleanStock,
    status: payload.status,
    featured: payload.featured,
    updatedAt: serverTimestamp(),
  };
  if (payload.productCode?.trim()) {
    updateData.productCode = payload.productCode.trim().slice(0, 40);
  }
  if (payload.brandId?.trim()) {
    updateData.brandId = payload.brandId.trim().slice(0, 128);
  }
  if (payload.brandName?.trim()) {
    updateData.brandName = payload.brandName.trim().slice(0, 120);
  }
  if (typeof payload.reorderThreshold === 'number' && payload.reorderThreshold >= 0) {
    updateData.reorderThreshold = Math.round(payload.reorderThreshold);
  }
  if (payload.collection?.trim()) updateData.collection = payload.collection.trim().slice(0, 80);
  if (payload.gender) updateData.gender = payload.gender;
  if (typeof payload.previousPrice === 'number' && payload.previousPrice > 0) {
    updateData.previousPrice = payload.previousPrice;
  }
  if (payload.material?.trim()) updateData.material = payload.material.trim().slice(0, 300);
  if (payload.careInstructions?.trim()) {
    updateData.careInstructions = payload.careInstructions.trim().slice(0, 500);
  }
  if (cleanImages.length) updateData.images = cleanImages;
  if (cleanColours.length) updateData.colours = cleanColours;

  try {
    await updateDoc(doc(db, 'products', productId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductStock(
  productId: string,
  stockCount: number,
  productMeta?: { name: string; previousStock: number; reason?: string }
): Promise<void> {
  const cleanCount = Math.max(0, Math.round(stockCount));
  const path = `products/${productId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.update(doc(db, 'products', productId), {
      stockCount: cleanCount,
      inStock: cleanCount > 0,
      updatedAt: now,
    });
    if (productMeta && cleanCount !== productMeta.previousStock) {
      const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      batch.set(doc(db, 'inventory_movements', movId), {
        productId,
        productName: productMeta.name.slice(0, 140),
        change: cleanCount - productMeta.previousStock,
        reason: (productMeta.reason || 'Manual stock adjustment').slice(0, 120),
        createdAt: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductStatusAdmin(
  productId: string,
  status: ProductStatus
): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createPromotionAdmin(payload: {
  title: string;
  subtitle: string;
  code?: string;
  discountLabel: string;
  isAnnouncement: boolean;
  isApproved: boolean;
  isActive: boolean;
  startsAt: Date;
  endsAt: Date;
}): Promise<void> {
  const promoId = `promo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const data: Record<string, unknown> = {
    title: payload.title.trim().slice(0, 120),
    subtitle: payload.subtitle.trim().slice(0, 320),
    discountLabel: payload.discountLabel.trim().slice(0, 60),
    isAnnouncement: payload.isAnnouncement,
    isApproved: payload.isApproved,
    isActive: payload.isActive,
    startsAt: Timestamp.fromDate(payload.startsAt),
    endsAt: Timestamp.fromDate(payload.endsAt),
    createdAt: serverTimestamp(),
  };
  if (payload.code?.trim()) data.code = payload.code.trim().toUpperCase().slice(0, 40);
  try {
    await setDoc(doc(db, 'promotions', promoId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `promotions/${promoId}`);
  }
}

export async function deletePromotionAdmin(promoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'promotions', promoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promotions/${promoId}`);
  }
}

export async function moderateReviewAdmin(
  reviewId: string,
  decision: 'approved' | 'rejected'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      status: decision,
      verified: decision === 'approved',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function saveStoreSettingsAdmin(payload: {
  brandName: string;
  supportEmail: string;
  supportPhone?: string;
  whatsappNumber?: string;
  defaultDeliveryFee?: number;
  shippingNote?: string;
  returnPolicyNote?: string;
  enabledPayments?: PaymentMethod[];
}): Promise<void> {
  const path = 'store_settings/general';
  const data: Record<string, unknown> = {
    brandName: payload.brandName.trim().slice(0, 80),
    supportEmail: normalizeEmail(payload.supportEmail),
    updatedAt: serverTimestamp(),
  };
  if (payload.supportPhone?.trim()) data.supportPhone = payload.supportPhone.trim().slice(0, 40);
  if (payload.whatsappNumber?.trim()) {
    data.whatsappNumber = normalizeWhatsAppPhone(payload.whatsappNumber).slice(0, 30);
  }
  if (typeof payload.defaultDeliveryFee === 'number' && payload.defaultDeliveryFee >= 0) {
    data.defaultDeliveryFee = payload.defaultDeliveryFee;
  }
  if (payload.shippingNote?.trim()) data.shippingNote = payload.shippingNote.trim().slice(0, 500);
  if (payload.returnPolicyNote?.trim()) {
    data.returnPolicyNote = payload.returnPolicyNote.trim().slice(0, 500);
  }
  if (payload.enabledPayments && payload.enabledPayments.length > 0) {
    data.enabledPayments = payload.enabledPayments.slice(0, 6);
  }
  try {
    await setDoc(doc(db, 'store_settings', 'general'), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// =========================================================================
// SEASONAL CAMPAIGN DISPLAY — CHRISTMAS ANNOUNCEMENT
// =========================================================================

export const CHRISTMAS_CAMPAIGN_DOC_ID = 'christmas';

export const DEFAULT_CHRISTMAS_CAMPAIGN: ChristmasCampaignConfig = {
  enabled: true,
  heading: 'Merry Christmas from Premier Collection!',
  message:
    'Thank you for choosing Premier Collection. We appreciate your continued support. Wishing you joy, happiness and prosperity this festive season!',
  ctaLabel: 'Explore Our Collection',
  snowfallEnabled: true,
};

export function getLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isChristmasCampaignVisible(
  config: ChristmasCampaignConfig | null | undefined,
  now = new Date()
): boolean {
  if (!config || !config.enabled) return false;
  const today = getLocalIsoDate(now);
  if (config.startsAt && today < config.startsAt) return false;
  if (config.endsAt && today > config.endsAt) return false;
  return true;
}

export async function fetchChristmasCampaign(): Promise<ChristmasCampaignConfig> {
  const path = `seasonal_campaigns/${CHRISTMAS_CAMPAIGN_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'seasonal_campaigns', CHRISTMAS_CAMPAIGN_DOC_ID));
    if (!snap.exists()) {
      return { ...DEFAULT_CHRISTMAS_CAMPAIGN };
    }
    const data = snap.data() as Partial<ChristmasCampaignConfig>;
    return {
      enabled: typeof data.enabled === 'boolean' ? data.enabled : DEFAULT_CHRISTMAS_CAMPAIGN.enabled,
      heading:
        typeof data.heading === 'string' && data.heading.trim()
          ? data.heading
          : DEFAULT_CHRISTMAS_CAMPAIGN.heading,
      message:
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : DEFAULT_CHRISTMAS_CAMPAIGN.message,
      ctaLabel:
        typeof data.ctaLabel === 'string' && data.ctaLabel.trim()
          ? data.ctaLabel
          : DEFAULT_CHRISTMAS_CAMPAIGN.ctaLabel,
      posterUrl: typeof data.posterUrl === 'string' && data.posterUrl.trim() ? data.posterUrl.trim() : undefined,
      startsAt: typeof data.startsAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.startsAt) ? data.startsAt : undefined,
      endsAt: typeof data.endsAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.endsAt) ? data.endsAt : undefined,
      snowfallEnabled:
        typeof data.snowfallEnabled === 'boolean'
          ? data.snowfallEnabled
          : DEFAULT_CHRISTMAS_CAMPAIGN.snowfallEnabled,
      updatedAt: data.updatedAt ?? null,
    };
  } catch (error) {
    console.warn(`Unable to load seasonal Christmas campaign (${path}):`, error);
    return { ...DEFAULT_CHRISTMAS_CAMPAIGN };
  }
}

export async function uploadChristmasPoster(file: File): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image file.');
  }
  const maxBytes = 8 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('Poster image must be 8 MB or smaller.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const path = `promotions/christmas/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, file, {
    contentType: file.type,
    cacheControl: 'public,max-age=31536000,immutable',
  });
  return getDownloadURL(ref);
}

export async function saveChristmasCampaignAdmin(payload: {
  enabled: boolean;
  heading: string;
  message: string;
  ctaLabel: string;
  posterUrl?: string;
  startsAt?: string;
  endsAt?: string;
  snowfallEnabled: boolean;
}): Promise<void> {
  const path = `seasonal_campaigns/${CHRISTMAS_CAMPAIGN_DOC_ID}`;
  const heading = payload.heading.trim().slice(0, 140);
  const message = payload.message.trim().slice(0, 600);
  const ctaLabel = payload.ctaLabel.trim().slice(0, 60);

  if (heading.length < 2) throw new Error('Heading must be at least 2 characters.');
  if (message.length < 2) throw new Error('Greeting message must be at least 2 characters.');
  if (ctaLabel.length < 2) throw new Error('Button label must be at least 2 characters.');

  const data: Record<string, unknown> = {
    enabled: Boolean(payload.enabled),
    heading,
    message,
    ctaLabel,
    snowfallEnabled: Boolean(payload.snowfallEnabled),
    updatedAt: serverTimestamp(),
  };

  const cleanPoster = payload.posterUrl?.trim();
  if (cleanPoster) {
    const validPrefix =
      cleanPoster.startsWith('https://') ||
      cleanPoster.startsWith('/images/') ||
      cleanPoster.startsWith('/src/assets/') ||
      cleanPoster.startsWith('/brand/');
    if (!validPrefix || cleanPoster.length > 800) {
      throw new Error('Poster URL must start with https://, /images/, or /brand/ (max 800 characters).');
    }
    data.posterUrl = cleanPoster;
  }

  const cleanStart = payload.startsAt?.trim();
  const cleanEnd = payload.endsAt?.trim();
  if (cleanStart) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanStart)) {
      throw new Error('Start date must use YYYY-MM-DD format.');
    }
    data.startsAt = cleanStart;
  }
  if (cleanEnd) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanEnd)) {
      throw new Error('End date must use YYYY-MM-DD format.');
    }
    data.endsAt = cleanEnd;
  }
  if (cleanStart && cleanEnd && cleanEnd < cleanStart) {
    throw new Error('End date cannot be earlier than start date.');
  }

  try {
    await setDoc(doc(db, 'seasonal_campaigns', CHRISTMAS_CAMPAIGN_DOC_ID), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// =========================================================================
// UNIFIED BOUTIQUE STOCK, SUPPLIERS, PURCHASES, FIFO, POS & EXPENSES
// =========================================================================

export async function uploadBusinessReceipt(
  folder: 'purchases' | 'expenses',
  file: File
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const path = `receipts/${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, file, {
    contentType: file.type || 'application/octet-stream',
  });
  return getDownloadURL(ref);
}

// ---- Suppliers ----
export async function fetchSuppliers(): Promise<SupplierRecord[]> {
  const path = 'suppliers';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SupplierRecord, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSupplier(
  payload: {
    name: string;
    contactPerson?: string;
    phone: string;
    email?: string;
    address?: string;
    notes?: string;
    balanceOwed?: number;
  },
  existingId?: string
): Promise<string> {
  const supplierId = existingId || `sup_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `suppliers/${supplierId}`;
  const now = serverTimestamp();
  const data: Record<string, unknown> = {
    name: payload.name.trim().slice(0, 140),
    phone: payload.phone.trim().slice(0, 30),
    updatedAt: now,
  };
  if (payload.contactPerson?.trim()) {
    data.contactPerson = payload.contactPerson.trim().slice(0, 120);
  }
  if (payload.email?.trim()) data.email = normalizeEmail(payload.email).slice(0, 254);
  if (payload.address?.trim()) data.address = payload.address.trim().slice(0, 250);
  if (payload.notes?.trim()) data.notes = payload.notes.trim().slice(0, 500);

  try {
    if (existingId) {
      await updateDoc(doc(db, 'suppliers', supplierId), data);
    } else {
      data.balanceOwed = Math.max(0, Number(payload.balanceOwed) || 0);
      data.createdAt = now;
      await setDoc(doc(db, 'suppliers', supplierId), data);
    }
    return supplierId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSupplier(supplierId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'suppliers', supplierId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suppliers/${supplierId}`);
  }
}

// ---- Stock Variants (Unified Online + Physical Boutique SKU Table) ----
export async function fetchStockVariants(): Promise<StockVariantRecord[]> {
  const path = 'stock_variants';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StockVariantRecord, 'id'>) }))
      .sort((a, b) => a.productName.localeCompare(b.productName) || a.size.localeCompare(b.size));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertStockVariant(input: {
  product: Product;
  size: string;
  colour: string;
  availableQty: number;
  reorderThreshold: number;
  userLabel: string;
}): Promise<string> {
  const cleanSize = input.size.trim().slice(0, 24);
  const cleanColour = (input.colour.trim() || 'Standard').slice(0, 40);
  const variantId = buildVariantId(input.product.id, cleanSize, cleanColour);
  const cleanQty = Math.max(0, Math.round(Number(input.availableQty) || 0));
  const cleanThreshold = Math.max(0, Math.round(Number(input.reorderThreshold) || 0));

  try {
    await runTransaction(db, async (transaction) => {
      const vRef = doc(db, 'stock_variants', variantId);
      const pRef = doc(db, 'products', input.product.id);
      const vSnap = await transaction.get(vRef);
      const pSnap = await transaction.get(pRef);
      if (!pSnap.exists()) {
        throw new Error('Product does not exist.');
      }
      const pData = pSnap.data() as Omit<Product, 'id'>;
      const prevQty = vSnap.exists()
        ? Number((vSnap.data() as { availableQty?: number }).availableQty) || 0
        : 0;
      const delta = cleanQty - prevQty;
      const now = serverTimestamp();

      const variantDoc: Record<string, unknown> = {
        productId: input.product.id,
        productName: pData.name.slice(0, 140),
        category: pData.category,
        size: cleanSize,
        colour: cleanColour,
        availableQty: cleanQty,
        reservedQty: vSnap.exists()
          ? Number((vSnap.data() as { reservedQty?: number }).reservedQty) || 0
          : 0,
        soldQty: vSnap.exists()
          ? Number((vSnap.data() as { soldQty?: number }).soldQty) || 0
          : 0,
        reorderThreshold: cleanThreshold,
        sellingPrice: Number(pData.price) || 0,
        currency: (pData.currency || 'KES').toUpperCase().slice(0, 3),
        updatedAt: now,
      };
      if (pData.productCode) variantDoc.productCode = pData.productCode.slice(0, 40);

      if (vSnap.exists()) {
        transaction.update(vRef, variantDoc);
      } else {
        transaction.set(vRef, variantDoc);
      }

      if (delta !== 0) {
        const nextProductStock = Math.max(0, (Number(pData.stockCount) || 0) + delta);
        transaction.update(pRef, {
          stockCount: nextProductStock,
          inStock: nextProductStock > 0,
          updatedAt: now,
        });
        const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        transaction.set(doc(db, 'inventory_movements', movId), {
          productId: input.product.id,
          productName: pData.name.slice(0, 140),
          variantId,
          size: cleanSize,
          colour: cleanColour,
          movementType: 'adjustment',
          change: delta,
          reason: vSnap.exists() ? 'Variant stock initialized/updated' : 'Initial variant created',
          userLabel: input.userLabel.slice(0, 120),
          createdAt: now,
        });
      }
    });
    return variantId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stock_variants/${variantId}`);
  }
}

export async function adjustVariantStock(input: {
  variant: StockVariantRecord;
  change: number;
  movementType: MovementType;
  reason: string;
  reference?: string;
  userLabel: string;
}): Promise<void> {
  const delta = Math.round(input.change);
  if (delta === 0) return;

  try {
    await runTransaction(db, async (transaction) => {
      const vRef = doc(db, 'stock_variants', input.variant.id);
      const pRef = doc(db, 'products', input.variant.productId);
      const vSnap = await transaction.get(vRef);
      const pSnap = await transaction.get(pRef);
      if (!vSnap.exists()) throw new Error('Stock variant not found.');
      if (!pSnap.exists()) throw new Error('Product not found.');

      const vData = vSnap.data() as Omit<StockVariantRecord, 'id'>;
      const pData = pSnap.data() as Omit<Product, 'id'>;
      const nextVarQty = vData.availableQty + delta;
      if (nextVarQty < 0) {
        throw new Error(`Cannot reduce below 0. Only ${vData.availableQty} available.`);
      }
      const nextProdQty = Math.max(0, (Number(pData.stockCount) || 0) + delta);
      const now = serverTimestamp();

      transaction.update(vRef, {
        availableQty: nextVarQty,
        updatedAt: now,
      });
      transaction.update(pRef, {
        stockCount: nextProdQty,
        inStock: nextProdQty > 0,
        updatedAt: now,
      });

      const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const movDoc: Record<string, unknown> = {
        productId: input.variant.productId,
        productName: input.variant.productName.slice(0, 140),
        variantId: input.variant.id,
        size: input.variant.size,
        colour: input.variant.colour,
        movementType: input.movementType,
        change: delta,
        reason: input.reason.trim().slice(0, 200) || input.movementType,
        userLabel: input.userLabel.slice(0, 120),
        createdAt: now,
      };
      if (input.reference?.trim()) {
        movDoc.reference = input.reference.trim().slice(0, 80);
      }
      transaction.set(doc(db, 'inventory_movements', movId), movDoc);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stock_variants/${input.variant.id}`);
  }
}

// ---- Stock Batches & Stock Purchases (Immutable Historical Buying Cost) ----
export async function fetchStockBatches(): Promise<StockBatchRecord[]> {
  const path = 'stock_batches';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StockBatchRecord, 'id'>) }))
      .sort((a, b) => {
        const dateCmp = (a.receivedAt || '').localeCompare(b.receivedAt || '');
        if (dateCmp !== 0) return dateCmp;
        return (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStockPurchases(): Promise<StockPurchaseRecord[]> {
  const path = 'stock_purchases';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StockPurchaseRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordStockPurchase(input: {
  purchaseRef: string;
  supplierId: string;
  productId: string;
  size: string;
  colour: string;
  quantity: number;
  buyingPrice: number;
  purchaseDate: string;
  receivingDate: string;
  paymentStatus: PurchasePaymentStatus;
  amountPaid: number;
  receiptUrl?: string;
  notes?: string;
  createdByUid: string;
  createdByName: string;
}): Promise<{ purchaseId: string; batchId: string; variantId: string }> {
  const quantity = Math.max(1, Math.round(Number(input.quantity) || 0));
  const buyingPrice = Math.max(0, Number(input.buyingPrice) || 0);
  const totalCost = Math.round(quantity * buyingPrice * 100) / 100;
  const cleanAmountPaid =
    input.paymentStatus === 'paid'
      ? totalCost
      : input.paymentStatus === 'unpaid'
        ? 0
        : Math.min(totalCost, Math.max(0, Number(input.amountPaid) || 0));
  const owedDelta = Math.max(0, totalCost - cleanAmountPaid);

  const cleanSize = input.size.trim().slice(0, 24);
  const cleanColour = (input.colour.trim() || 'Standard').slice(0, 40);
  const variantId = buildVariantId(input.productId, cleanSize, cleanColour);
  const purchaseId = `pur_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const batchId = `bat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    await runTransaction(db, async (transaction) => {
      const pRef = doc(db, 'products', input.productId);
      const sRef = doc(db, 'suppliers', input.supplierId);
      const vRef = doc(db, 'stock_variants', variantId);

      const pSnap = await transaction.get(pRef);
      const sSnap = await transaction.get(sRef);
      const vSnap = await transaction.get(vRef);

      if (!pSnap.exists()) throw new Error('Selected product not found.');
      if (!sSnap.exists()) throw new Error('Selected supplier not found.');

      const pData = pSnap.data() as Omit<Product, 'id'>;
      const sData = sSnap.data() as Omit<SupplierRecord, 'id'>;
      const currency = (pData.currency || 'KES').toUpperCase().slice(0, 3);
      const now = serverTimestamp();

      // 1. Immutable-cost FIFO Batch
      transaction.set(doc(db, 'stock_batches', batchId), {
        purchaseId,
        purchaseRef: input.purchaseRef.trim().slice(0, 80),
        supplierId: input.supplierId,
        supplierName: sData.name.slice(0, 140),
        productId: input.productId,
        productName: pData.name.slice(0, 140),
        variantId,
        size: cleanSize,
        colour: cleanColour,
        initialQty: quantity,
        remainingQty: quantity,
        buyingPrice,
        currency,
        receivedAt: input.receivingDate,
        createdAt: now,
      });

      // 2. Historical Stock Purchase record
      const purDoc: Record<string, unknown> = {
        purchaseRef: input.purchaseRef.trim().slice(0, 80),
        supplierId: input.supplierId,
        supplierName: sData.name.slice(0, 140),
        productId: input.productId,
        productName: pData.name.slice(0, 140),
        variantId,
        size: cleanSize,
        colour: cleanColour,
        quantity,
        buyingPrice,
        totalCost,
        currency,
        purchaseDate: input.purchaseDate,
        receivingDate: input.receivingDate,
        paymentStatus: input.paymentStatus,
        amountPaid: cleanAmountPaid,
        batchId,
        createdByUid: input.createdByUid,
        createdByName: input.createdByName.slice(0, 120),
        createdAt: now,
        updatedAt: now,
      };
      if (input.receiptUrl?.trim()) purDoc.receiptUrl = input.receiptUrl.trim().slice(0, 800);
      if (input.notes?.trim()) purDoc.notes = input.notes.trim().slice(0, 500);
      transaction.set(doc(db, 'stock_purchases', purchaseId), purDoc);

      // 3. Upsert Stock Variant (shared by online + physical boutique)
      if (vSnap.exists()) {
        const vData = vSnap.data() as Omit<StockVariantRecord, 'id'>;
        transaction.update(vRef, {
          availableQty: (Number(vData.availableQty) || 0) + quantity,
          sellingPrice: Number(pData.price) || 0,
          updatedAt: now,
        });
      } else {
        const newVariant: Record<string, unknown> = {
          productId: input.productId,
          productName: pData.name.slice(0, 140),
          category: pData.category,
          size: cleanSize,
          colour: cleanColour,
          availableQty: quantity,
          reservedQty: 0,
          soldQty: 0,
          reorderThreshold: Math.max(0, Number(pData.reorderThreshold) || 3),
          sellingPrice: Number(pData.price) || 0,
          currency,
          updatedAt: now,
        };
        if (pData.productCode) newVariant.productCode = pData.productCode.slice(0, 40);
        transaction.set(vRef, newVariant);
      }

      // 4. Sync Central Product stockCount
      const nextProdStock = (Number(pData.stockCount) || 0) + quantity;
      transaction.update(pRef, {
        stockCount: nextProdStock,
        inStock: nextProdStock > 0,
        updatedAt: now,
      });

      // 5. Update Supplier balanceOwed
      if (owedDelta > 0) {
        transaction.update(sRef, {
          balanceOwed: Math.round(((Number(sData.balanceOwed) || 0) + owedDelta) * 100) / 100,
          updatedAt: now,
        });
      }

      // 6. Permanent Inventory Movement Ledger
      const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      transaction.set(doc(db, 'inventory_movements', movId), {
        productId: input.productId,
        productName: pData.name.slice(0, 140),
        variantId,
        size: cleanSize,
        colour: cleanColour,
        movementType: 'purchase',
        change: quantity,
        reason: `Stock purchase from ${sData.name}`.slice(0, 200),
        reference: input.purchaseRef.trim().slice(0, 80),
        userLabel: input.createdByName.slice(0, 120),
        createdAt: now,
      });
    });

    return { purchaseId, batchId, variantId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stock_purchases/${purchaseId}`);
  }
}

export async function updatePurchasePayment(
  purchase: StockPurchaseRecord,
  paymentStatus: PurchasePaymentStatus,
  amountPaid: number,
  receiptUrl?: string,
  notes?: string
): Promise<void> {
  const nextPaid =
    paymentStatus === 'paid'
      ? purchase.totalCost
      : paymentStatus === 'unpaid'
        ? 0
        : Math.min(purchase.totalCost, Math.max(0, Number(amountPaid) || 0));

  try {
    await runTransaction(db, async (transaction) => {
      const purRef = doc(db, 'stock_purchases', purchase.id);
      const supRef = doc(db, 'suppliers', purchase.supplierId);
      const purSnap = await transaction.get(purRef);
      const supSnap = await transaction.get(supRef);
      if (!purSnap.exists()) throw new Error('Purchase record not found.');

      const existingPur = purSnap.data() as Omit<StockPurchaseRecord, 'id'>;
      const deltaPaid = nextPaid - (Number(existingPur.amountPaid) || 0);
      const now = serverTimestamp();

      const updates: Record<string, unknown> = {
        paymentStatus,
        amountPaid: nextPaid,
        updatedAt: now,
      };
      if (receiptUrl?.trim()) updates.receiptUrl = receiptUrl.trim().slice(0, 800);
      if (typeof notes === 'string') updates.notes = notes.trim().slice(0, 500);
      transaction.update(purRef, updates);

      if (supSnap.exists() && deltaPaid !== 0) {
        const supData = supSnap.data() as Omit<SupplierRecord, 'id'>;
        const nextBalance = Math.max(0, Math.round(((Number(supData.balanceOwed) || 0) - deltaPaid) * 100) / 100);
        transaction.update(supRef, {
          balanceOwed: nextBalance,
          updatedAt: now,
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stock_purchases/${purchase.id}`);
  }
}

// ---- Physical Boutique Sales (POS) ----
export async function fetchPhysicalSales(): Promise<PhysicalSaleRecord[]> {
  const path = 'physical_sales';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PhysicalSaleRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOwnPhysicalSales(staffUid: string): Promise<PhysicalSaleRecord[]> {
  const path = 'physical_sales';
  try {
    const q = query(collection(db, path), where('staffUid', '==', staffUid), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PhysicalSaleRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface RecordPhysicalSaleInput {
  items: {
    productId: string;
    size: string;
    colour: string;
    quantity: number;
    discountAmount: number; // total line discount
  }[];
  paymentMethod: PosPaymentMethod;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  staffUid: string;
  staffName: string;
}

export async function recordPhysicalSaleTransactional(
  input: RecordPhysicalSaleInput
): Promise<PhysicalSaleRecord> {
  if (!input.items.length) throw new Error('Add at least one item to complete the sale.');

  const year = String(new Date().getFullYear());
  const saleId = `pos_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const uniqueProductIds = Array.from(new Set(input.items.map((it) => it.productId)));
  const uniqueVariantIds = Array.from(
    new Set(
      input.items.map((it) => buildVariantId(it.productId, it.size, it.colour || 'Standard'))
    )
  );

  try {
    const created = await runTransaction(db, async (transaction) => {
      // 1. ALL READS FIRST
      const counterRef = doc(db, 'pos_counters', year);
      const counterSnap = await transaction.get(counterRef);

      const productSnaps = new Map<string, Product>();
      for (const pid of uniqueProductIds) {
        const pSnap = await transaction.get(doc(db, 'products', pid));
        if (!pSnap.exists()) throw new Error('A selected product no longer exists.');
        productSnaps.set(pid, { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) });
      }

      const variantSnaps = new Map<string, StockVariantRecord>();
      for (const vid of uniqueVariantIds) {
        const vSnap = await transaction.get(doc(db, 'stock_variants', vid));
        if (vSnap.exists()) {
          variantSnaps.set(vid, {
            id: vSnap.id,
            ...(vSnap.data() as Omit<StockVariantRecord, 'id'>),
          });
        }
      }

      // 2. VALIDATE & CALCULATE
      const qtyByProduct = new Map<string, number>();
      const qtyByVariant = new Map<string, number>();
      const saleItems: PhysicalSaleItem[] = [];
      let subtotal = 0;
      let discountTotal = 0;
      let itemCount = 0;
      let currency = 'KES';

      for (const line of input.items) {
        const prod = productSnaps.get(line.productId)!;
        const qty = Math.max(1, Math.round(line.quantity));
        const cleanSize = line.size.trim().slice(0, 24);
        const cleanColour = (line.colour.trim() || 'Standard').slice(0, 40);
        const vid = buildVariantId(prod.id, cleanSize, cleanColour);

        const nextProdAgg = (qtyByProduct.get(prod.id) || 0) + qty;
        if (nextProdAgg > prod.stockCount) {
          throw new Error(
            prod.stockCount <= 0
              ? `${prod.name} is out of stock.`
              : `Only ${prod.stockCount} remaining in stock for ${prod.name}.`
          );
        }
        qtyByProduct.set(prod.id, nextProdAgg);

        const variant = variantSnaps.get(vid);
        if (variant) {
          const nextVarAgg = (qtyByVariant.get(vid) || 0) + qty;
          if (nextVarAgg > variant.availableQty) {
            throw new Error(
              variant.availableQty <= 0
                ? `${prod.name} (${cleanSize}, ${cleanColour}) is out of stock.`
                : `Only ${variant.availableQty} left for ${prod.name} (${cleanSize}, ${cleanColour}).`
            );
          }
          qtyByVariant.set(vid, nextVarAgg);
        }

        const listPrice = Number(prod.price) || 0;
        const grossLine = listPrice * qty;
        const discount = Math.min(grossLine, Math.max(0, Number(line.discountAmount) || 0));
        const lineTotal = Math.round((grossLine - discount) * 100) / 100;
        const unitPrice = qty > 0 ? Math.round((lineTotal / qty) * 100) / 100 : listPrice;
        currency = (prod.currency || 'KES').toUpperCase().slice(0, 3);

        subtotal += grossLine;
        discountTotal += discount;
        itemCount += qty;

        saleItems.push({
          productId: prod.id,
          productName: prod.name,
          variantId: vid,
          size: cleanSize,
          colour: cleanColour,
          quantity: qty,
          listPrice,
          unitPrice,
          discountAmount: discount,
          lineTotal,
          fifoAllocated: false,
        });
      }

      const currentSeq = counterSnap.exists()
        ? Math.max(1, Number((counterSnap.data() as { nextSeq?: number }).nextSeq) || 1)
        : 1;
      const receiptNumber = `POS-${year}-${String(currentSeq).padStart(6, '0')}`;
      const totalAmount = Math.round((subtotal - discountTotal) * 100) / 100;
      const now = serverTimestamp();

      // 3. ALL WRITES
      if (counterSnap.exists()) {
        transaction.update(counterRef, { nextSeq: currentSeq + 1, updatedAt: now });
      } else {
        transaction.set(counterRef, { nextSeq: 2, updatedAt: now });
      }

      for (const [pid, qty] of qtyByProduct.entries()) {
        const prod = productSnaps.get(pid)!;
        const nextStock = prod.stockCount - qty;
        transaction.update(doc(db, 'products', pid), {
          stockCount: nextStock,
          inStock: nextStock > 0,
          salesCount: (prod.salesCount || 0) + qty,
          updatedAt: now,
        });
      }

      for (const [vid, qty] of qtyByVariant.entries()) {
        const variant = variantSnaps.get(vid)!;
        transaction.update(doc(db, 'stock_variants', vid), {
          availableQty: variant.availableQty - qty,
          soldQty: (variant.soldQty || 0) + qty,
          updatedAt: now,
        });
      }

      for (const item of saleItems) {
        const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        transaction.set(doc(db, 'inventory_movements', movId), {
          productId: item.productId,
          productName: item.productName.slice(0, 140),
          variantId: item.variantId,
          size: item.size,
          colour: item.colour,
          movementType: 'physical_sale',
          change: -item.quantity,
          reason: 'Walk-in physical boutique sale',
          reference: receiptNumber,
          userLabel: input.staffName.slice(0, 120),
          createdAt: now,
        });
      }

      const saleDoc: Record<string, unknown> = {
        receiptNumber,
        items: saleItems,
        itemCount,
        subtotal,
        discountTotal,
        totalAmount,
        fifoAllocated: false,
        currency,
        paymentMethod: input.paymentMethod,
        staffUid: input.staffUid,
        staffName: input.staffName.slice(0, 120),
        createdAt: now,
      };
      if (input.customerName?.trim()) saleDoc.customerName = input.customerName.trim().slice(0, 120);
      if (input.customerPhone?.trim()) saleDoc.customerPhone = input.customerPhone.trim().slice(0, 30);
      if (input.notes?.trim()) saleDoc.notes = input.notes.trim().slice(0, 400);
      transaction.set(doc(db, 'physical_sales', saleId), saleDoc);

      return {
        id: saleId,
        receiptNumber,
        items: saleItems,
        itemCount,
        subtotal,
        discountTotal,
        totalAmount,
        fifoAllocated: false,
        currency,
        paymentMethod: input.paymentMethod,
        customerName: input.customerName?.trim() || undefined,
        customerPhone: input.customerPhone?.trim() || undefined,
        staffUid: input.staffUid,
        staffName: input.staffName,
        notes: input.notes?.trim() || undefined,
        createdAt: Timestamp.now(),
      } as PhysicalSaleRecord;
    });

    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `physical_sales/${saleId}`);
  }
}

// ---- Release Cancelled Online Order Stock Back to Central Inventory ----
export async function releaseCancelledOrderStock(
  order: OrderRecord,
  userLabel: string
): Promise<void> {
  if (order.reservedReleased) {
    throw new Error('Stock for this cancelled order has already been released.');
  }
  const uniqueProductIds = Array.from(new Set(order.items.map((it) => it.productId)));
  const uniqueVariantIds = Array.from(
    new Set(
      order.items.map((it) => it.variantId || buildVariantId(it.productId, it.size, it.colour))
    )
  );

  try {
    await runTransaction(db, async (transaction) => {
      const orderRef = doc(db, 'orders', order.id);
      const orderSnap = await transaction.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const existingOrder = orderSnap.data() as Omit<OrderRecord, 'id'>;
      if (existingOrder.status !== 'cancelled') {
        throw new Error('Only cancelled orders can release stock back to inventory.');
      }
      if (existingOrder.reservedReleased) {
        throw new Error('Stock for this order was already released.');
      }

      const productSnaps = new Map<string, Product>();
      for (const pid of uniqueProductIds) {
        const pSnap = await transaction.get(doc(db, 'products', pid));
        if (pSnap.exists()) {
          productSnaps.set(pid, { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) });
        }
      }

      const variantSnaps = new Map<string, StockVariantRecord>();
      for (const vid of uniqueVariantIds) {
        const vSnap = await transaction.get(doc(db, 'stock_variants', vid));
        if (vSnap.exists()) {
          variantSnaps.set(vid, {
            id: vSnap.id,
            ...(vSnap.data() as Omit<StockVariantRecord, 'id'>),
          });
        }
      }

      const qtyByProduct = new Map<string, number>();
      const qtyByVariant = new Map<string, number>();
      for (const item of existingOrder.items) {
        qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
        const vid = item.variantId || buildVariantId(item.productId, item.size, item.colour);
        qtyByVariant.set(vid, (qtyByVariant.get(vid) || 0) + item.quantity);
      }

      const now = serverTimestamp();
      for (const [pid, qty] of qtyByProduct.entries()) {
        const prod = productSnaps.get(pid);
        if (!prod) continue;
        const nextStock = (Number(prod.stockCount) || 0) + qty;
        transaction.update(doc(db, 'products', pid), {
          stockCount: nextStock,
          inStock: nextStock > 0,
          salesCount: Math.max(0, (Number(prod.salesCount) || 0) - qty),
          updatedAt: now,
        });
      }

      for (const [vid, qty] of qtyByVariant.entries()) {
        const variant = variantSnaps.get(vid);
        if (!variant) continue;
        transaction.update(doc(db, 'stock_variants', vid), {
          availableQty: (Number(variant.availableQty) || 0) + qty,
          soldQty: Math.max(0, (Number(variant.soldQty) || 0) - qty),
          updatedAt: now,
        });
      }

      for (const item of existingOrder.items) {
        const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        transaction.set(doc(db, 'inventory_movements', movId), {
          productId: item.productId,
          productName: item.name.slice(0, 140),
          variantId: item.variantId || buildVariantId(item.productId, item.size, item.colour),
          size: item.size,
          colour: item.colour,
          movementType: 'release',
          change: item.quantity,
          reason: 'Released stock from cancelled online order',
          orderNumber: existingOrder.orderNumber,
          reference: existingOrder.orderNumber,
          userLabel: userLabel.slice(0, 120),
          createdAt: now,
        });
      }

      transaction.update(orderRef, {
        reservedReleased: true,
        updatedAt: now,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// ---- FIFO Cost Allocation Engine (Admin / Finance View Only) ----
export interface FifoReconciliationResult {
  allocatedSales: number;
  allocatedOrders: number;
  shortageItems: {
    reference: string;
    productName: string;
    size: string;
    colour: string;
    neededQty: number;
    availableBatchQty: number;
  }[];
}

export async function reconcileFifoAllocations(): Promise<FifoReconciliationResult> {
  const [batches, sales, orders] = await Promise.all([
    fetchStockBatches(),
    fetchPhysicalSales(),
    fetchAllOrders(),
  ]);

  // Clone mutable remainingQty map sorted oldest-first (FIFO)
  const workingBatches = batches
    .filter((b) => b.remainingQty > 0)
    .map((b) => ({ ...b, initialRemaining: b.remainingQty }));

  type SaleEvent =
    | { kind: 'physical'; ts: number; data: PhysicalSaleRecord }
    | { kind: 'online'; ts: number; data: OrderRecord };

  const events: SaleEvent[] = [
    ...sales
      .filter(
        (s) =>
          !s.fifoAllocated &&
          !s.isManualItem &&
          s.paymentStatus !== 'pending_verification' &&
          s.paymentStatus !== 'rejected'
      )
      .map((s) => ({ kind: 'physical' as const, ts: s.createdAt?.toMillis() ?? 0, data: s })),
    ...orders
      .filter((o) => !o.fifoAllocated && o.status !== 'cancelled')
      .map((o) => ({ kind: 'online' as const, ts: o.createdAt?.toMillis() ?? 0, data: o })),
  ].sort((a, b) => a.ts - b.ts);

  const modifiedBatches = new Set<string>();
  const shortageItems: FifoReconciliationResult['shortageItems'] = [];
  let allocatedSales = 0;
  let allocatedOrders = 0;

  const tryAllocateItem = (
    productId: string,
    variantId: string,
    qtyNeeded: number
  ): { ok: boolean; cogs: number; available: number; plan: { batchId: string; take: number }[] } => {
    // Prefer exact variant FIFO batches first, then fall back to oldest same-product batch
    const exactCandidates = workingBatches.filter(
      (b) => b.variantId === variantId && b.remainingQty > 0
    );
    const fallbackCandidates = workingBatches.filter(
      (b) => b.productId === productId && b.variantId !== variantId && b.remainingQty > 0
    );
    const ordered = [...exactCandidates, ...fallbackCandidates];
    const totalAvailable = ordered.reduce((acc, b) => acc + b.remainingQty, 0);
    if (totalAvailable < qtyNeeded) {
      return { ok: false, cogs: 0, available: totalAvailable, plan: [] };
    }
    let remain = qtyNeeded;
    let cogs = 0;
    const plan: { batchId: string; take: number }[] = [];
    for (const b of ordered) {
      if (remain <= 0) break;
      const take = Math.min(remain, b.remainingQty);
      cogs += take * b.buyingPrice;
      plan.push({ batchId: b.id, take });
      remain -= take;
    }
    return { ok: true, cogs: Math.round(cogs * 100) / 100, available: totalAvailable, plan };
  };

  const pendingWrites: { type: 'batch' | 'sale' | 'order'; id: string; data: Record<string, unknown> }[] = [];

  for (const ev of events) {
    if (ev.kind === 'physical') {
      const sale = ev.data;
      const localPlans: { batchId: string; take: number }[] = [];
      const updatedItems: PhysicalSaleItem[] = [];
      let allCovered = true;
      let totalCogs = 0;

      // Simulate on a temporary snapshot so partial sales don't corrupt remainingQty
      for (const item of sale.items) {
        const res = tryAllocateItem(item.productId, item.variantId, item.quantity);
        if (!res.ok) {
          allCovered = false;
          shortageItems.push({
            reference: sale.receiptNumber,
            productName: item.productName,
            size: item.size,
            colour: item.colour,
            neededQty: item.quantity,
            availableBatchQty: res.available,
          });
          break;
        }
        // Temporarily apply to workingBatches for subsequent line items in same sale
        for (const step of res.plan) {
          const b = workingBatches.find((wb) => wb.id === step.batchId)!;
          b.remainingQty -= step.take;
          localPlans.push(step);
        }
        totalCogs += res.cogs;
        updatedItems.push({ ...item, costOfGoodsSold: res.cogs, fifoAllocated: true });
      }

      if (!allCovered) {
        // Roll back temporary deductions for this sale
        for (const step of localPlans) {
          const b = workingBatches.find((wb) => wb.id === step.batchId)!;
          b.remainingQty += step.take;
        }
        continue;
      }

      for (const step of localPlans) modifiedBatches.add(step.batchId);
      const roundedCogs = Math.round(totalCogs * 100) / 100;
      const grossProfit = Math.round((sale.totalAmount - roundedCogs) * 100) / 100;
      pendingWrites.push({
        type: 'sale',
        id: sale.id,
        data: {
          items: updatedItems,
          costOfGoodsSold: roundedCogs,
          grossProfit,
          fifoAllocated: true,
        },
      });
      allocatedSales += 1;
    } else {
      const order = ev.data;
      const localPlans: { batchId: string; take: number }[] = [];
      const updatedItems: OrderItem[] = [];
      let allCovered = true;
      let totalCogs = 0;

      for (const item of order.items) {
        const vid = item.variantId || buildVariantId(item.productId, item.size, item.colour);
        const res = tryAllocateItem(item.productId, vid, item.quantity);
        if (!res.ok) {
          allCovered = false;
          shortageItems.push({
            reference: order.orderNumber,
            productName: item.name,
            size: item.size,
            colour: item.colour,
            neededQty: item.quantity,
            availableBatchQty: res.available,
          });
          break;
        }
        for (const step of res.plan) {
          const b = workingBatches.find((wb) => wb.id === step.batchId)!;
          b.remainingQty -= step.take;
          localPlans.push(step);
        }
        totalCogs += res.cogs;
        updatedItems.push({ ...item, variantId: vid, costOfGoodsSold: res.cogs, fifoAllocated: true });
      }

      if (!allCovered) {
        for (const step of localPlans) {
          const b = workingBatches.find((wb) => wb.id === step.batchId)!;
          b.remainingQty += step.take;
        }
        continue;
      }

      for (const step of localPlans) modifiedBatches.add(step.batchId);
      const roundedCogs = Math.round(totalCogs * 100) / 100;
      const grossProfit = Math.round((order.subtotal - roundedCogs) * 100) / 100;
      pendingWrites.push({
        type: 'order',
        id: order.id,
        data: {
          items: updatedItems,
          costOfGoodsSold: roundedCogs,
          grossProfit,
          fifoAllocated: true,
          updatedAt: serverTimestamp(),
        },
      });
      allocatedOrders += 1;
    }
  }

  for (const batchId of modifiedBatches) {
    const wb = workingBatches.find((b) => b.id === batchId);
    if (wb && wb.remainingQty !== wb.initialRemaining) {
      pendingWrites.push({
        type: 'batch',
        id: wb.id,
        data: { remainingQty: wb.remainingQty },
      });
    }
  }

  // Commit in chunks safely below Firestore 500-write batch limit
  const CHUNK = 400;
  for (let i = 0; i < pendingWrites.length; i += CHUNK) {
    const slice = pendingWrites.slice(i, i + CHUNK);
    const batch = writeBatch(db);
    for (const w of slice) {
      const col =
        w.type === 'batch' ? 'stock_batches' : w.type === 'sale' ? 'physical_sales' : 'orders';
      batch.update(doc(db, col, w.id), w.data);
    }
    await batch.commit();
  }

  return { allocatedSales, allocatedOrders, shortageItems };
}

// ---- Operating Expenses ----
export async function fetchExpenses(): Promise<ExpenseRecord[]> {
  const path = 'expenses';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) }))
      .sort((a, b) => (b.expenseDate || '').localeCompare(a.expenseDate || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createExpense(payload: {
  category: ExpenseCategory;
  amount: number;
  currency?: string;
  expenseDate: string;
  description: string;
  paymentMethod: PosPaymentMethod;
  receiptUrl?: string;
  recordedByUid: string;
  recordedByName: string;
}): Promise<string> {
  const expenseId = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const data: Record<string, unknown> = {
    category: payload.category,
    amount: Math.max(0.01, Number(payload.amount) || 0),
    currency: (payload.currency || 'KES').toUpperCase().slice(0, 3),
    expenseDate: payload.expenseDate,
    description: payload.description.trim().slice(0, 400),
    paymentMethod: payload.paymentMethod,
    recordedByUid: payload.recordedByUid,
    recordedByName: payload.recordedByName.slice(0, 120),
    createdAt: serverTimestamp(),
  };
  if (payload.receiptUrl?.trim()) {
    data.receiptUrl = payload.receiptUrl.trim().slice(0, 800);
  }
  try {
    await setDoc(doc(db, 'expenses', expenseId), data);
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${expenseId}`);
  }
}

export async function deleteExpense(expenseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${expenseId}`);
  }
}

// =========================================================================
// STAFF WORKPLACE: AVATARS, WALK-IN SALES + M-PESA VERIFICATION,
// STOCK REQUESTS, NOTIFICATIONS, DYNAMIC CATEGORIES & BRANDS
// =========================================================================

export async function uploadStaffAvatar(uid: string, file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const path = `avatars/${uid}/${Date.now()}_${safeName}`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, file, {
    contentType: file.type || 'image/jpeg',
  });
  return getDownloadURL(ref);
}

export async function uploadCatalogAsset(
  folder: 'categories' | 'brands',
  file: File
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, file, {
    contentType: file.type || 'image/jpeg',
  });
  return getDownloadURL(ref);
}

export async function updateStaffMetadataAdmin(
  actorUid: string,
  staffUid: string,
  updates: { staffId?: string; jobTitle?: string; department?: string }
): Promise<void> {
  const path = `staff_profiles/${staffUid}`;
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof updates.staffId === 'string') {
    data.staffId = updates.staffId.trim().slice(0, 40);
  }
  if (typeof updates.jobTitle === 'string') {
    data.jobTitle = updates.jobTitle.trim().slice(0, 80);
  }
  if (typeof updates.department === 'string' && updates.department.trim().length >= 2) {
    data.department = updates.department.trim().slice(0, 80);
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_profiles', staffUid), data);
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'staff_metadata_updated',
      actorUid,
      targetUid: staffUid,
      details: `Updated staff details (${updates.staffId || ''} ${updates.jobTitle || ''}).`.trim().slice(0, 400),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function assignOrderToStaff(
  order: OrderRecord,
  staffUid: string,
  staffName: string,
  adminUid: string
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      assignedStaffUid: staffUid,
      assignedStaffName: staffName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`), {
      recipientUid: staffUid,
      type: 'order_assigned',
      title: 'Online Order Assigned',
      message: `You have been assigned order ${order.orderNumber} for fulfilment.`,
      relatedRef: order.orderNumber.slice(0, 80),
      isRead: false,
      createdByUid: adminUid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'order_assigned',
      actorUid: adminUid,
      targetUid: staffUid,
      details: `Assigned online order ${order.orderNumber} to ${staffName}.`.slice(0, 400),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---- Clean Staff Walk-In Sale (Cash / M-Pesa with Duplicate Code Guard) ----
export interface RecordWalkInSaleInput {
  mode: 'registered' | 'manual';
  productId?: string;
  itemName: string;
  category: CategorySlug;
  size: string;
  colour: string;
  quantity: number;
  sellingPrice: number; // actual unit selling price in KES
  currency?: string;
  paymentMethod: 'cash' | 'mpesa';
  customerName?: string;
  mpesaCode?: string;
  notes?: string;
  staffUid: string;
  staffName: string;
}

export async function recordWalkInSaleTransactional(
  input: RecordWalkInSaleInput
): Promise<PhysicalSaleRecord> {
  const qty = Math.max(1, Math.round(Number(input.quantity) || 1));
  const unitPrice = Math.max(0, Number(input.sellingPrice) || 0);
  if (unitPrice <= 0) {
    throw new Error('Please enter a valid selling price greater than 0.');
  }

  const isMpesa = input.paymentMethod === 'mpesa';
  const cleanCustomerName = (input.customerName || '').trim().slice(0, 120);
  const normMpesa = isMpesa ? normalizeMpesaCode(input.mpesaCode || '') : '';

  if (isMpesa) {
    if (cleanCustomerName.length < 2) {
      throw new Error("Customer's full name is required for M-Pesa payments.");
    }
    if (normMpesa.length < 6) {
      throw new Error('Please enter a valid M-Pesa transaction code (at least 6 letters/digits).');
    }
  }

  const cleanSize = input.size.trim().slice(0, 24) || 'Standard';
  const cleanColour = input.colour.trim().slice(0, 40) || 'Standard';
  const cleanCategory = input.category.trim().toLowerCase().slice(0, 60) || 'other';
  const year = String(new Date().getFullYear());
  const saleId = `pos_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    return await runTransaction(db, async (transaction) => {
      // 1. ALL READS FIRST
      const counterRef = doc(db, 'pos_counters', year);
      const counterSnap = await transaction.get(counterRef);

      let mpesaIdxRef = null;
      if (isMpesa) {
        mpesaIdxRef = doc(db, 'mpesa_code_index', normMpesa);
        const mpesaSnap = await transaction.get(mpesaIdxRef);
        if (mpesaSnap.exists()) {
          throw new Error(
            `This M-Pesa transaction code (${normMpesa}) has already been recorded. Please double-check the confirmation message.`
          );
        }
      }

      let productDoc: Product | null = null;
      let variantDoc: StockVariantRecord | null = null;
      let variantId = 'manual_item';

      if (input.mode === 'registered' && input.productId) {
        const pSnap = await transaction.get(doc(db, 'products', input.productId));
        if (!pSnap.exists()) {
          throw new Error('Selected product was not found.');
        }
        productDoc = { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) };
        if (productDoc.stockCount < qty) {
          throw new Error(
            productDoc.stockCount <= 0
              ? `${productDoc.name} is currently out of stock.`
              : `Only ${productDoc.stockCount} unit(s) left in stock for ${productDoc.name}.`
          );
        }
        variantId = buildVariantId(productDoc.id, cleanSize, cleanColour);
        const vSnap = await transaction.get(doc(db, 'stock_variants', variantId));
        if (vSnap.exists()) {
          variantDoc = { id: vSnap.id, ...(vSnap.data() as Omit<StockVariantRecord, 'id'>) };
          if (variantDoc.availableQty < qty) {
            throw new Error(
              variantDoc.availableQty <= 0
                ? `${productDoc.name} (${cleanSize}, ${cleanColour}) is currently out of stock.`
                : `Only ${variantDoc.availableQty} unit(s) available for ${productDoc.name} (${cleanSize}, ${cleanColour}).`
            );
          }
        }
      }

      const currentSeq = counterSnap.exists()
        ? Math.max(1, Number((counterSnap.data() as { nextSeq?: number }).nextSeq) || 1)
        : 1;
      const receiptNumber = `POS-${year}-${String(currentSeq).padStart(6, '0')}`;
      const lineTotal = Math.round(unitPrice * qty * 100) / 100;
      const listPrice = productDoc ? Number(productDoc.price) || unitPrice : unitPrice;
      const currency = (productDoc?.currency || input.currency || 'KES').toUpperCase().slice(0, 3);
      const paymentStatus: WalkInPaymentStatus = isMpesa ? 'pending_verification' : 'cash_received';
      const isManualItem = !productDoc;
      const now = serverTimestamp();

      const itemEntry: PhysicalSaleItem = {
        productId: productDoc ? productDoc.id : 'manual',
        productName: (productDoc ? productDoc.name : input.itemName).trim().slice(0, 140) || 'Walk-In Item',
        variantId,
        category: cleanCategory,
        itemType: cleanCategory,
        isManualItem,
        size: cleanSize,
        colour: cleanColour,
        quantity: qty,
        listPrice,
        unitPrice,
        discountAmount: 0,
        lineTotal,
        fifoAllocated: false,
      };

      // 2. ALL WRITES AFTER READS
      if (counterSnap.exists()) {
        transaction.update(counterRef, { nextSeq: currentSeq + 1, updatedAt: now });
      } else {
        transaction.set(counterRef, { nextSeq: 2, updatedAt: now });
      }

      if (mpesaIdxRef) {
        transaction.set(mpesaIdxRef, {
          saleId,
          receiptNumber,
          createdAt: now,
        });
      }

      // Atomic stock deduction ONLY for matched registered products
      if (productDoc) {
        const nextStock = productDoc.stockCount - qty;
        transaction.update(doc(db, 'products', productDoc.id), {
          stockCount: nextStock,
          inStock: nextStock > 0,
          salesCount: (productDoc.salesCount || 0) + qty,
          updatedAt: now,
        });

        if (variantDoc) {
          transaction.update(doc(db, 'stock_variants', variantDoc.id), {
            availableQty: variantDoc.availableQty - qty,
            soldQty: (variantDoc.soldQty || 0) + qty,
            updatedAt: now,
          });
        }

        const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        transaction.set(doc(db, 'inventory_movements', movId), {
          productId: productDoc.id,
          productName: productDoc.name.slice(0, 140),
          variantId,
          size: cleanSize,
          colour: cleanColour,
          movementType: 'physical_sale',
          change: -qty,
          reason: isMpesa
            ? 'Walk-in boutique sale (M-Pesa pending verification)'
            : 'Walk-in boutique cash sale',
          reference: receiptNumber,
          userLabel: input.staffName.slice(0, 120),
          createdAt: now,
        });
      }

      const saleDoc: Record<string, unknown> = {
        receiptNumber,
        items: [itemEntry],
        itemCount: qty,
        subtotal: lineTotal,
        discountTotal: 0,
        totalAmount: lineTotal,
        fifoAllocated: false,
        currency,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        itemType: cleanCategory,
        isManualItem,
        reconciliationRequired: isManualItem,
        staffUid: input.staffUid,
        staffName: input.staffName.slice(0, 120),
        createdAt: now,
      };
      if (isMpesa) {
        saleDoc.mpesaCode = normMpesa;
        saleDoc.customerName = cleanCustomerName;
      } else if (cleanCustomerName) {
        saleDoc.customerName = cleanCustomerName;
      }
      if (input.notes?.trim()) {
        saleDoc.notes = input.notes.trim().slice(0, 400);
      }

      transaction.set(doc(db, 'physical_sales', saleId), saleDoc);

      transaction.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
        action: isMpesa ? 'walk_in_mpesa_recorded' : 'walk_in_cash_recorded',
        actorUid: input.staffUid,
        details: `${receiptNumber} · ${itemEntry.productName} (${cleanSize}, ${cleanColour}) · ${currency} ${lineTotal}${isMpesa ? ` · M-Pesa ${normMpesa} pending verification` : ''}${isManualItem ? ' · Manual item (reconciliation needed)' : ''}`.slice(0, 490),
        createdAt: now,
      });

      return {
        id: saleId,
        receiptNumber,
        items: [itemEntry],
        itemCount: qty,
        subtotal: lineTotal,
        discountTotal: 0,
        totalAmount: lineTotal,
        fifoAllocated: false,
        currency,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        mpesaCode: isMpesa ? normMpesa : undefined,
        itemType: cleanCategory,
        isManualItem,
        reconciliationRequired: isManualItem,
        customerName: cleanCustomerName || undefined,
        staffUid: input.staffUid,
        staffName: input.staffName,
        notes: input.notes?.trim() || undefined,
        createdAt: Timestamp.now(),
      } as PhysicalSaleRecord;
    });
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('M-Pesa') ||
      error.message.includes('stock') ||
      error.message.includes('selling price') ||
      error.message.includes('full name')
    )) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `physical_sales/${saleId}`);
  }
}

export async function verifyOrRejectMpesaSale(
  sale: PhysicalSaleRecord,
  decision: 'verified' | 'rejected',
  note: string,
  adminUid: string,
  adminName: string
): Promise<void> {
  const path = `physical_sales/${sale.id}`;
  const cleanNote = note.trim().slice(0, 400);
  const event: PaymentVerificationEvent = {
    decision,
    note: cleanNote || undefined,
    actorUid: adminUid,
    actorName: adminName.slice(0, 120),
    at: new Date().toISOString(),
  };

  try {
    await runTransaction(db, async (transaction) => {
      const saleRef = doc(db, 'physical_sales', sale.id);
      const snap = await transaction.get(saleRef);
      if (!snap.exists()) throw new Error('Sale transaction not found.');
      const current = snap.data() as Omit<PhysicalSaleRecord, 'id'>;
      const history = Array.isArray(current.verificationHistory)
        ? [...current.verificationHistory.slice(-19), event]
        : [event];
      const now = serverTimestamp();

      const updates: Record<string, unknown> = {
        paymentStatus: decision,
        verifiedByUid: adminUid,
        verifiedByName: adminName.slice(0, 120),
        verifiedAt: now,
        verificationHistory: history,
      };
      if (cleanNote) updates.verificationNote = cleanNote;
      transaction.update(saleRef, updates);

      // Notify the staff member who recorded this transaction
      if (current.staffUid && current.staffUid !== adminUid) {
        transaction.set(
          doc(db, 'notifications', `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
          {
            recipientUid: current.staffUid,
            type: 'payment_verification',
            title: decision === 'verified' ? 'M-Pesa Payment Verified' : 'M-Pesa Payment Rejected',
            message: `${current.receiptNumber} (${current.mpesaCode || 'M-Pesa'}) was ${decision} by ${adminName}.${cleanNote ? ` Note: ${cleanNote}` : ''}`.slice(0, 480),
            relatedRef: current.receiptNumber.slice(0, 80),
            isRead: false,
            createdByUid: adminUid,
            createdAt: now,
          }
        );
      }

      transaction.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
        action: decision === 'verified' ? 'mpesa_payment_verified' : 'mpesa_payment_rejected',
        actorUid: adminUid,
        targetUid: current.staffUid,
        details: `${current.receiptNumber} (${current.mpesaCode || 'N/A'}) marked ${decision}.${cleanNote ? ` Note: ${cleanNote}` : ''}`.slice(0, 490),
        createdAt: now,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markSaleReconciled(
  saleId: string,
  adminUid: string,
  receiptNumber: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'physical_sales', saleId), {
      reconciliationRequired: false,
    });
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'manual_sale_reconciled',
      actorUid: adminUid,
      details: `Marked manual walk-in item ${receiptNumber} as reconciled.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `physical_sales/${saleId}`);
  }
}

// ---- Stock Requests (Approving NEVER Increases Inventory) ----
export async function fetchStockRequests(staffUid?: string): Promise<StockRequestRecord[]> {
  const path = 'stock_requests';
  try {
    const q = staffUid
      ? query(collection(db, path), where('staffUid', '==', staffUid), limit(200))
      : query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StockRequestRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitStockRequest(input: {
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
}): Promise<string> {
  const reqId = `sreq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = serverTimestamp();
  const data: Record<string, unknown> = {
    staffUid: input.staffUid,
    staffName: input.staffName.trim().slice(0, 120),
    itemName: input.itemName.trim().slice(0, 140),
    size: input.size.trim().slice(0, 24) || 'Standard',
    colour: input.colour.trim().slice(0, 40) || 'Standard',
    quantityRequested: Math.max(1, Math.round(Number(input.quantityRequested) || 1)),
    reason: input.reason.trim().slice(0, 200),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  if (input.productId?.trim()) data.productId = input.productId.trim().slice(0, 128);
  if (input.category?.trim()) data.category = input.category.trim().toLowerCase().slice(0, 60);
  if (input.notes?.trim()) data.notes = input.notes.trim().slice(0, 500);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'stock_requests', reqId), data);
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: 'stock_request_submitted',
      actorUid: input.staffUid,
      details: `Requested ${data.quantityRequested}x ${data.itemName} (${data.size}, ${data.colour}).`.slice(0, 490),
      createdAt: now,
    });
    await batch.commit();
    return reqId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stock_requests/${reqId}`);
  }
}

export async function updateStockRequestStatus(
  req: StockRequestRecord,
  status: StockRequestStatus,
  adminNote: string,
  adminUid: string,
  adminName: string
): Promise<void> {
  const path = `stock_requests/${req.id}`;
  const cleanNote = adminNote.trim().slice(0, 400);
  const now = serverTimestamp();

  const updateData: Record<string, unknown> = {
    status,
    reviewedByUid: adminUid,
    reviewedByName: adminName.slice(0, 120),
    reviewedAt: now,
    updatedAt: now,
  };
  if (cleanNote) updateData.adminNote = cleanNote;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'stock_requests', req.id), updateData);
    if (req.staffUid !== adminUid) {
      batch.set(
        doc(db, 'notifications', `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
        {
          recipientUid: req.staffUid,
          type: 'stock_request',
          title: `Stock Request ${status.charAt(0).toUpperCase() + status.slice(1)}`,
          message: `Your request for ${req.quantityRequested}x ${req.itemName} (${req.size}, ${req.colour}) is now ${status}.${cleanNote ? ` Note: ${cleanNote}` : ''}`.slice(0, 480),
          relatedRef: req.id.slice(0, 80),
          isRead: false,
          createdByUid: adminUid,
          createdAt: now,
        }
      );
    }
    batch.set(doc(db, 'account_audit_logs', generateAuditLogId()), {
      action: `stock_request_${status}`,
      actorUid: adminUid,
      targetUid: req.staffUid,
      details: `Marked stock request ${req.itemName} (${req.quantityRequested} pcs) as ${status}.`.slice(0, 490),
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---- Real Firestore Staff Notifications ----
export async function fetchStaffNotifications(uid: string): Promise<StaffNotificationRecord[]> {
  const path = 'notifications';
  try {
    const q = query(collection(db, path), where('recipientUid', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffNotificationRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(notifIds: string[]): Promise<void> {
  if (!notifIds.length) return;
  try {
    const batch = writeBatch(db);
    notifIds.forEach((id) => batch.update(doc(db, 'notifications', id), { isRead: true }));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function createStaffNotification(payload: {
  recipientUid: string;
  type: StaffNotificationRecord['type'];
  title: string;
  message: string;
  relatedRef?: string;
  createdByUid?: string;
}): Promise<void> {
  const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const data: Record<string, unknown> = {
    recipientUid: payload.recipientUid,
    type: payload.type,
    title: payload.title.trim().slice(0, 120),
    message: payload.message.trim().slice(0, 500),
    isRead: false,
    createdAt: serverTimestamp(),
  };
  if (payload.relatedRef?.trim()) data.relatedRef = payload.relatedRef.trim().slice(0, 80);
  if (payload.createdByUid?.trim()) data.createdByUid = payload.createdByUid.trim().slice(0, 128);
  try {
    await setDoc(doc(db, 'notifications', notifId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
  }
}

// ---- Dynamic Categories (Public Storefront + Admin CRUD) ----
export async function fetchCategories(): Promise<CategoryRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryRecord, 'id'>) }))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function saveCategory(
  payload: {
    name: string;
    slug: string;
    subtitle?: string;
    imageUrl?: string;
    sortOrder: number;
    isActive: boolean;
    variationType?: 'clothing' | 'footwear' | 'accessory';
  },
  existingId?: string
): Promise<string> {
  const cleanSlug = payload.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  if (cleanSlug.length < 2) throw new Error('Category slug must be at least 2 characters.');
  const catId = existingId || cleanSlug.replace(/[^a-zA-Z0-9_-]/g, '_');
  const path = `categories/${catId}`;
  const now = serverTimestamp();
  const data: Record<string, unknown> = {
    slug: cleanSlug,
    name: payload.name.trim().slice(0, 80),
    sortOrder: Math.max(0, Math.min(1000, Math.round(Number(payload.sortOrder) || 0))),
    isActive: Boolean(payload.isActive),
    updatedAt: now,
  };
  if (payload.subtitle?.trim()) data.subtitle = payload.subtitle.trim().slice(0, 180);
  if (payload.imageUrl?.trim()) data.imageUrl = payload.imageUrl.trim().slice(0, 800);
  if (payload.variationType) data.variationType = payload.variationType;

  try {
    if (existingId) {
      await updateDoc(doc(db, 'categories', catId), data);
    } else {
      const existing = await getDoc(doc(db, 'categories', catId));
      if (existing.exists()) {
        await updateDoc(doc(db, 'categories', catId), data);
      } else {
        data.createdAt = now;
        await setDoc(doc(db, 'categories', catId), data);
      }
    }
    return catId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategory(catId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', catId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${catId}`);
  }
}

// ---- Dynamic Brands (Public Storefront + Admin CRUD) ----
export async function fetchBrands(): Promise<BrandRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'brands'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<BrandRecord, 'id'>) }))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function saveBrand(
  payload: {
    name: string;
    slug: string;
    description?: string;
    logoUrl?: string;
    sortOrder: number;
    isActive: boolean;
  },
  existingId?: string
): Promise<string> {
  const cleanSlug = payload.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  if (cleanSlug.length < 2) throw new Error('Brand slug must be at least 2 characters.');
  const brandId = existingId || `brd_${cleanSlug.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const path = `brands/${brandId}`;
  const now = serverTimestamp();
  const data: Record<string, unknown> = {
    slug: cleanSlug,
    name: payload.name.trim().slice(0, 80),
    sortOrder: Math.max(0, Math.min(1000, Math.round(Number(payload.sortOrder) || 0))),
    isActive: Boolean(payload.isActive),
    updatedAt: now,
  };
  if (payload.description?.trim()) data.description = payload.description.trim().slice(0, 240);
  if (payload.logoUrl?.trim()) data.logoUrl = payload.logoUrl.trim().slice(0, 800);

  try {
    if (existingId) {
      await updateDoc(doc(db, 'brands', brandId), data);
    } else {
      data.createdAt = now;
      await setDoc(doc(db, 'brands', brandId), data);
    }
    return brandId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBrand(brandId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${brandId}`);
  }
}
