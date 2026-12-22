import type { Timestamp } from 'firebase/firestore';

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Guard against CSV formula injection in spreadsheet tools
  const guarded = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(input?: string | Timestamp | null): string {
  if (!input) return '—';
  if (typeof input === 'string') {
    const parsed = new Date(input.includes('T') ? input : `${input}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return input;
    return parsed.toLocaleDateString('en-KE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  try {
    return input.toDate().toLocaleDateString('en-KE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function formatDateTime(input?: Timestamp | null): string {
  if (!input) return '—';
  try {
    return input.toDate().toLocaleString('en-KE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function toMillis(input?: string | Timestamp | null): number {
  if (!input) return 0;
  if (typeof input === 'string') {
    const parsed = new Date(input.includes('T') ? input : `${input}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
  }
  try {
    return input.toMillis();
  } catch {
    return 0;
  }
}

export function isInDateRange(
  input: string | Timestamp | null | undefined,
  fromDate: string,
  toDate: string
): boolean {
  if (!fromDate && !toDate) return true;
  const ms = toMillis(input);
  if (!ms) return false;
  if (fromDate) {
    const fromMs = new Date(`${fromDate}T00:00:00`).getTime();
    if (!Number.isNaN(fromMs) && ms < fromMs) return false;
  }
  if (toDate) {
    const toMs = new Date(`${toDate}T23:59:59.999`).getTime();
    if (!Number.isNaN(toMs) && ms > toMs) return false;
  }
  return true;
}

export function periodKey(
  input: string | Timestamp | null | undefined,
  mode: 'daily' | 'weekly' | 'monthly'
): string {
  const ms = toMillis(input);
  if (!ms) return 'Unknown';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  if (mode === 'daily') return `${y}-${m}-${day}`;
  if (mode === 'monthly') return `${y}-${m}`;
  // Weekly: ISO Monday start
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - diff);
  const wy = copy.getFullYear();
  const wm = String(copy.getMonth() + 1).padStart(2, '0');
  const wd = String(copy.getDate()).padStart(2, '0');
  return `Wk of ${wy}-${wm}-${wd}`;
}
