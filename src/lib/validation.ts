import { EMAIL_REGEX, FIELD_LIMITS } from '../types/store';

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailFormat(raw: string): boolean {
  const email = normalizeEmail(raw);
  return (
    email.length >= FIELD_LIMITS.emailMin &&
    email.length <= FIELD_LIMITS.emailMax &&
    EMAIL_REGEX.test(email)
  );
}

export async function sha256Hex(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeWhatsAppPhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return '';
  // Kenyan local numbers: 07XXXXXXXX / 01XXXXXXXX -> +2547XXXXXXXX / +2541XXXXXXXX
  if (digits.startsWith('0') && digits.length === 10) {
    return `+254${digits.slice(1)}`;
  }
  if (digits.startsWith('254') && digits.length === 12) {
    return `+${digits}`;
  }
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `+254${digits}`;
  }
  return `+${digits}`;
}

export function isValidWhatsAppPhone(raw: string): boolean {
  const normalized = normalizeWhatsAppPhone(raw);
  const digits = normalized.replace(/[^\d]/g, '');
  return digits.length >= 9 && digits.length <= 15;
}

export async function computeTrackingKey(
  orderNumber: string,
  rawPhone: string
): Promise<string> {
  const cleanOrder = orderNumber.trim().toUpperCase();
  const cleanPhone = normalizeWhatsAppPhone(rawPhone);
  return sha256Hex(`${cleanOrder}|${cleanPhone}`);
}

export function formatMoney(amount: number, currency = 'KES'): string {
  const code = (currency || 'KES').toUpperCase();
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (code === 'KES') {
    const formatted = new Intl.NumberFormat('en-KE', {
      minimumFractionDigits: Number.isInteger(safeAmount) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
    return `KES ${formatted}`;
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${code} ${safeAmount.toFixed(2)}`;
  }
}

export const formatPrice = formatMoney;

export function isPromotionCurrentlyActive(
  startsAt?: { toMillis: () => number } | null,
  endsAt?: { toMillis: () => number } | null,
  nowMs: number = Date.now()
): boolean {
  if (!startsAt || !endsAt) return false;
  return startsAt.toMillis() <= nowMs && endsAt.toMillis() >= nowMs;
}

export function buildWhatsAppChatUrl(
  rawPhone: string,
  prefillMessage?: string
): string {
  const normalized = normalizeWhatsAppPhone(rawPhone).replace(/[^\d]/g, '');
  if (!normalized) return '#';
  const base = `https://wa.me/${normalized}`;
  if (!prefillMessage) return base;
  return `${base}?text=${encodeURIComponent(prefillMessage)}`;
}

export const OFFICIAL_WHATSAPP_NUMBER = '+254729445172';
export const OFFICIAL_WHATSAPP_DISPLAY = '+254 729 445 172';
export const DEFAULT_WHATSAPP_SUPPORT_MESSAGE =
  'Hello PREMIER COLLECTION Customer Support. I need assistance.';

export function resolveSupportWhatsAppNumber(configured?: string | null): string {
  const cleaned = (configured || '').trim();
  if (cleaned && isValidWhatsAppPhone(cleaned)) {
    return normalizeWhatsAppPhone(cleaned);
  }
  return OFFICIAL_WHATSAPP_NUMBER;
}

export function formatWhatsAppDisplay(raw?: string | null): string {
  const normalized = resolveSupportWhatsAppNumber(raw);
  const digits = normalized.replace(/[^\d]/g, '');
  if (digits.startsWith('254') && digits.length === 12) {
    return `+254 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9, 12)}`;
  }
  return normalized || OFFICIAL_WHATSAPP_DISPLAY;
}

