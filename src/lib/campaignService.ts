import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import { pathToRoute } from './router';
import type {
  CampaignCategoryRecord,
  CampaignEffectiveState,
  CampaignPlacement,
  CampaignStatus,
  PageRoute,
  PromotionalCampaign,
} from '../types/store';

export const PROMOTIONAL_CAMPAIGNS_COLLECTION = 'promotional_campaigns';
export const CAMPAIGN_CATEGORIES_COLLECTION = 'campaign_categories';

export const DEFAULT_CAMPAIGN_CATEGORIES: string[] = [
  'Christmas Promotions',
  'New Year Promotions',
  "Valentine's Day",
  'Easter Promotions',
  'Black Friday',
  'Product Launches',
  'New Arrivals',
  'Special Offers',
  'Clearance Sales',
  'General Announcements',
];

export const OFFICIAL_CHRISTMAS_CAMPAIGN_TEMPLATE = {
  title: 'Merry Christmas from Premier Collection.',
  description:
    'Thank you for choosing Premier Collection. We appreciate your continued support. May this festive season bring you joy, happiness and prosperity.',
  category: 'Christmas Promotions',
  placement: 'section' as CampaignPlacement,
  status: 'published' as CampaignStatus,
  priority: 100,
  buttonText: 'EXPLORE OUR COLLECTION',
  buttonLink: '/shop',
  snowfallEnabled: true,
};

export const CAMPAIGN_QUICK_LINKS: { label: string; path: string }[] = [
  { label: 'All Products (Shop)', path: '/shop' },
  { label: 'New Arrivals', path: '/shop?filter=new' },
  { label: 'Special Offers', path: '/shop?filter=offers' },
  { label: 'Best Sellers', path: '/shop?filter=bestsellers' },
  { label: 'Signature Collection', path: '/shop?collection=royal-collection' },
  { label: 'All Categories', path: '/categories' },
  { label: 'About Premier Collection', path: '/about' },
  { label: 'Contact Us', path: '/contact' },
];

export const CAMPAIGN_PLACEMENT_LABELS: Record<CampaignPlacement, string> = {
  section: 'Homepage Promotional Section',
  banner: 'Homepage Banner',
  popup: 'Promotional Popup',
};

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  published: 'Published',
  scheduled: 'Scheduled',
  draft: 'Draft',
  disabled: 'Disabled',
};

export function getTodayIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function slugifyCategory(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function getCampaignEffectiveState(
  campaign: Pick<PromotionalCampaign, 'status' | 'startDate' | 'expiryDate'>,
  now = new Date()
): CampaignEffectiveState {
  if (campaign.status === 'draft') return 'draft';
  if (campaign.status === 'disabled') return 'disabled';
  const today = getTodayIsoDate(now);
  if (campaign.expiryDate && today > campaign.expiryDate) return 'expired';
  if (campaign.startDate && today < campaign.startDate) return 'scheduled';
  if (campaign.status === 'scheduled' && !campaign.startDate) return 'scheduled';
  return 'active';
}

export function isCampaignCurrentlyActive(
  campaign: Pick<PromotionalCampaign, 'status' | 'startDate' | 'expiryDate'>,
  now = new Date()
): boolean {
  return getCampaignEffectiveState(campaign, now) === 'active';
}

export function sortCampaignsByPriority(
  campaigns: PromotionalCampaign[]
): PromotionalCampaign[] {
  return [...campaigns].sort((a, b) => {
    const pDiff = (b.priority ?? 0) - (a.priority ?? 0);
    if (pDiff !== 0) return pDiff;
    const tDiff = (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0);
    return tDiff;
  });
}

export function getCampaignImages(campaign: Pick<PromotionalCampaign, 'imageUrl' | 'imageUrls'>): string[] {
  const list: string[] = [];
  if (campaign.imageUrl?.trim()) {
    list.push(campaign.imageUrl.trim());
  }
  if (Array.isArray(campaign.imageUrls)) {
    for (const url of campaign.imageUrls) {
      const clean = url?.trim();
      if (clean && !list.includes(clean)) {
        list.push(clean);
      }
    }
  }
  return list;
}

export function isSafeCampaignImageUrl(url: string): boolean {
  const clean = url.trim();
  if (!clean || clean.length > 800) return false;
  return (
    clean.startsWith('https://') ||
    clean.startsWith('/images/') ||
    clean.startsWith('/src/assets/') ||
    clean.startsWith('/brand/')
  );
}

export function isSafeCampaignLink(link: string): boolean {
  const clean = link.trim();
  if (!clean || clean.length > 300) return false;
  return clean.startsWith('/') || clean.startsWith('https://');
}

export function navigateByCampaignLink(
  rawLink: string,
  onNavigate: (route: PageRoute) => void
): void {
  const clean = rawLink.trim() || '/shop';
  if (clean.startsWith('/')) {
    const [pathname, searchPart] = clean.split('?');
    onNavigate(pathToRoute(pathname || '/', searchPart ? `?${searchPart}` : ''));
    return;
  }
  if (clean.startsWith('https://')) {
    window.location.assign(clean);
  }
}

// Client-side aspect-ratio-preserving image optimization (never crops or stretches!)
async function optimizeCampaignImage(file: File): Promise<Blob | File> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return file;
  }
  // Skip tiny images already well optimized
  if (file.size <= 350 * 1024) {
    return file;
  }
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const outputType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outputType, 0.86)
    );
    if (!blob || blob.size >= file.size) {
      return file;
    }
    return blob;
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

export async function uploadCampaignImage(file: File): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only JPG, PNG, and WebP images are supported.');
  }
  const maxBytes = 8 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('Each promotional image must be 8 MB or smaller.');
  }

  const optimized = await optimizeCampaignImage(file);
  const contentType = optimized.type || file.type || 'image/jpeg';
  const ext =
    contentType === 'image/webp'
      ? 'webp'
      : contentType === 'image/png'
      ? 'png'
      : 'jpg';
  const baseName = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  const storagePath = `promotions/campaigns/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}_${baseName || 'poster'}.${ext}`;

  const ref = storageRef(storage, storagePath);
  await uploadBytes(ref, optimized, {
    contentType,
    cacheControl: 'public,max-age=31536000,immutable',
  });
  return getDownloadURL(ref);
}

export interface CampaignWriteInput {
  title: string;
  description: string;
  imageUrl?: string;
  imageUrls?: string[];
  category: string;
  status: CampaignStatus;
  placement: CampaignPlacement;
  priority: number;
  startDate?: string;
  expiryDate?: string;
  buttonText: string;
  buttonLink: string;
  snowfallEnabled?: boolean;
}

function normalizeCampaignInput(input: CampaignWriteInput) {
  const title = input.title.trim().slice(0, 140);
  const description = input.description.trim().slice(0, 800);
  const category = input.category.trim().slice(0, 80);
  const buttonText = input.buttonText.trim().slice(0, 60);
  const buttonLink = input.buttonLink.trim().slice(0, 300);
  const priority = Math.min(1000, Math.max(1, Math.round(Number(input.priority) || 50)));

  if (title.length < 2) throw new Error('Campaign title must be at least 2 characters.');
  if (description.length < 2) throw new Error('Campaign description must be at least 2 characters.');
  if (category.length < 2) throw new Error('Please choose a campaign category.');
  if (buttonText.length < 2) throw new Error('Button text must be at least 2 characters.');
  if (!isSafeCampaignLink(buttonLink)) {
    throw new Error('Button link must start with "/" (e.g. /shop) or "https://".');
  }

  const startDate = input.startDate?.trim() || undefined;
  const expiryDate = input.expiryDate?.trim() || undefined;
  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new Error('Start date must use YYYY-MM-DD format.');
  }
  if (expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
    throw new Error('Expiry date must use YYYY-MM-DD format.');
  }
  if (startDate && expiryDate && expiryDate < startDate) {
    throw new Error('Expiry date cannot be earlier than start date.');
  }

  const imageUrl = input.imageUrl?.trim() || undefined;
  if (imageUrl && !isSafeCampaignImageUrl(imageUrl)) {
    throw new Error('Primary image URL must start with https://, /images/, or /brand/.');
  }

  const imageUrls = Array.isArray(input.imageUrls)
    ? input.imageUrls
        .map((u) => u.trim())
        .filter((u) => u.length > 0 && isSafeCampaignImageUrl(u))
        .slice(0, 10)
    : [];

  return {
    title,
    description,
    imageUrl,
    imageUrls,
    category,
    status: input.status,
    placement: input.placement,
    priority,
    startDate,
    expiryDate,
    buttonText,
    buttonLink,
    snowfallEnabled: Boolean(input.snowfallEnabled),
  };
}

function makeCampaignId(title: string): string {
  const prefix = slugifyCategory(title).slice(0, 28) || 'campaign';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function subscribeActivePublicCampaigns(
  onNext: (campaigns: PromotionalCampaign[]) => void,
  onError?: () => void
): Unsubscribe {
  const q = query(
    collection(db, PROMOTIONAL_CAMPAIGNS_COLLECTION),
    where('status', 'in', ['published', 'scheduled']),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as Omit<PromotionalCampaign, 'campaignId'> & {
          campaignId?: string;
        };
        return {
          ...data,
          campaignId: data.campaignId || d.id,
        } as PromotionalCampaign;
      });
      onNext(sortCampaignsByPriority(list));
    },
    (err) => {
      console.warn('Promotional campaigns sync notice:', err);
      onError?.();
    }
  );
}

export async function fetchAllCampaignsAdmin(): Promise<PromotionalCampaign[]> {
  try {
    const snap = await getDocs(
      query(collection(db, PROMOTIONAL_CAMPAIGNS_COLLECTION), limit(100))
    );
    const list = snap.docs.map((d) => {
      const data = d.data() as Omit<PromotionalCampaign, 'campaignId'> & {
        campaignId?: string;
      };
      return {
        ...data,
        campaignId: data.campaignId || d.id,
      } as PromotionalCampaign;
    });
    return sortCampaignsByPriority(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PROMOTIONAL_CAMPAIGNS_COLLECTION);
  }
}

export async function createCampaignAdmin(
  input: CampaignWriteInput,
  actorUid: string
): Promise<string> {
  const clean = normalizeCampaignInput(input);
  const campaignId = makeCampaignId(clean.title);
  const path = `${PROMOTIONAL_CAMPAIGNS_COLLECTION}/${campaignId}`;

  const docData: Record<string, unknown> = {
    campaignId,
    title: clean.title,
    description: clean.description,
    category: clean.category,
    status: clean.status,
    placement: clean.placement,
    priority: clean.priority,
    buttonText: clean.buttonText,
    buttonLink: clean.buttonLink,
    snowfallEnabled: clean.snowfallEnabled,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actorUid,
  };
  if (clean.imageUrl) docData.imageUrl = clean.imageUrl;
  if (clean.imageUrls.length > 0) docData.imageUrls = clean.imageUrls;
  if (clean.startDate) docData.startDate = clean.startDate;
  if (clean.expiryDate) docData.expiryDate = clean.expiryDate;

  try {
    await setDoc(doc(db, PROMOTIONAL_CAMPAIGNS_COLLECTION, campaignId), docData);
    return campaignId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCampaignAdmin(
  campaignId: string,
  input: CampaignWriteInput
): Promise<void> {
  const clean = normalizeCampaignInput(input);
  const path = `${PROMOTIONAL_CAMPAIGNS_COLLECTION}/${campaignId}`;

  const patch: Record<string, unknown> = {
    title: clean.title,
    description: clean.description,
    category: clean.category,
    status: clean.status,
    placement: clean.placement,
    priority: clean.priority,
    buttonText: clean.buttonText,
    buttonLink: clean.buttonLink,
    snowfallEnabled: clean.snowfallEnabled,
    imageUrl: clean.imageUrl ? clean.imageUrl : deleteField(),
    imageUrls: clean.imageUrls.length > 0 ? clean.imageUrls : deleteField(),
    startDate: clean.startDate ? clean.startDate : deleteField(),
    expiryDate: clean.expiryDate ? clean.expiryDate : deleteField(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, PROMOTIONAL_CAMPAIGNS_COLLECTION, campaignId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setCampaignStatusAdmin(
  campaignId: string,
  status: CampaignStatus
): Promise<void> {
  const path = `${PROMOTIONAL_CAMPAIGNS_COLLECTION}/${campaignId}`;
  try {
    await updateDoc(doc(db, PROMOTIONAL_CAMPAIGNS_COLLECTION, campaignId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCampaignAdmin(campaignId: string): Promise<void> {
  const path = `${PROMOTIONAL_CAMPAIGNS_COLLECTION}/${campaignId}`;
  try {
    await deleteDoc(doc(db, PROMOTIONAL_CAMPAIGNS_COLLECTION, campaignId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Promotion Categories ----
export async function fetchCampaignCategories(): Promise<CampaignCategoryRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, CAMPAIGN_CATEGORIES_COLLECTION), limit(50))
    );
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CampaignCategoryRecord, 'id'>),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function createCampaignCategoryAdmin(
  rawName: string,
  actorUid: string
): Promise<CampaignCategoryRecord> {
  const name = rawName.trim().slice(0, 60);
  if (name.length < 2) throw new Error('Category name must be at least 2 characters.');
  const slug = slugifyCategory(name);
  if (slug.length < 2) throw new Error('Category name must include letters or numbers.');

  const path = `${CAMPAIGN_CATEGORIES_COLLECTION}/${slug}`;
  try {
    await setDoc(doc(db, CAMPAIGN_CATEGORIES_COLLECTION, slug), {
      name,
      slug,
      createdAt: serverTimestamp(),
      createdBy: actorUid,
    });
    return { id: slug, name, slug, createdBy: actorUid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCampaignCategoryAdmin(categoryId: string): Promise<void> {
  const path = `${CAMPAIGN_CATEGORIES_COLLECTION}/${categoryId}`;
  try {
    await deleteDoc(doc(db, CAMPAIGN_CATEGORIES_COLLECTION, categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Popup Cooldown (Prevents Repeating on Every Refresh) ----
const POPUP_DISMISS_PREFIX = 'pc_campaign_popup_seen_';
const POPUP_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

export function hasPopupBeenSeenRecently(campaignId: string): boolean {
  try {
    const raw = window.localStorage.getItem(`${POPUP_DISMISS_PREFIX}${campaignId}`);
    if (!raw) return false;
    const seenAt = Number(raw);
    if (!Number.isFinite(seenAt)) return false;
    return Date.now() - seenAt < POPUP_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function markPopupSeen(campaignId: string): void {
  try {
    window.localStorage.setItem(
      `${POPUP_DISMISS_PREFIX}${campaignId}`,
      String(Date.now())
    );
  } catch {
    // Ignore storage quota errors
  }
}
