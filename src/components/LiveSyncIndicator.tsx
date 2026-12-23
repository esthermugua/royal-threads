import { useEffect, useState } from 'react';
import { Cloud, CloudOff, Loader2, RefreshCw, AlertCircle, Clock } from 'lucide-react';

export type SyncStatus =
  | 'connected'
  | 'synchronizing'
  | 'pending'
  | 'offline'
  | 'error';

function formatSyncTime(date: Date | null): string {
  if (!date) return 'Waiting for server…';
  try {
    return date.toLocaleTimeString('en-KE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return date.toTimeString().slice(0, 8);
  }
}

export function LiveSyncIndicator({
  status,
  lastSyncedAt,
  dark = false,
  onRetry,
  className = '',
}: {
  status: SyncStatus;
  lastSyncedAt: Date | null;
  dark?: boolean;
  onRetry?: () => void;
  className?: string;
}) {
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Never display "Connected" when the browser reports offline or before a server-confirmed snapshot.
  const effectiveStatus: SyncStatus = !browserOnline
    ? 'offline'
    : status === 'connected' && !lastSyncedAt
      ? 'synchronizing'
      : status;

  const config: Record<
    SyncStatus,
    {
      label: string;
      dot: string;
      pillLight: string;
      pillDark: string;
      icon: 'cloud' | 'spin' | 'pending' | 'offline' | 'error';
    }
  > = {
    connected: {
      label: 'Live · Connected',
      dot: 'bg-emerald-500',
      pillLight: 'bg-emerald-50 border-emerald-200 text-emerald-800',
      pillDark: 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300',
      icon: 'cloud',
    },
    synchronizing: {
      label: 'Synchronizing…',
      dot: 'bg-[#D8B66D]',
      pillLight: 'bg-[#FBF9F4] border-[#D8B66D]/50 text-[#6F5722]',
      pillDark: 'bg-[#D8B66D]/10 border-[#D8B66D]/35 text-[#E8D097]',
      icon: 'spin',
    },
    pending: {
      label: 'Changes Pending',
      dot: 'bg-amber-500',
      pillLight: 'bg-amber-50 border-amber-200 text-amber-800',
      pillDark: 'bg-amber-500/10 border-amber-400/35 text-amber-300',
      icon: 'pending',
    },
    offline: {
      label: 'Offline',
      dot: 'bg-neutral-400',
      pillLight: 'bg-neutral-100 border-neutral-300 text-neutral-700',
      pillDark: 'bg-white/5 border-white/20 text-white/65',
      icon: 'offline',
    },
    error: {
      label: 'Connection Error',
      dot: 'bg-red-500',
      pillLight: 'bg-red-50 border-red-200 text-red-700',
      pillDark: 'bg-red-500/10 border-red-400/35 text-red-300',
      icon: 'error',
    },
  };

  const c = config[effectiveStatus];
  const tooltip =
    effectiveStatus === 'connected' && lastSyncedAt
      ? `Server-confirmed sync at ${formatSyncTime(lastSyncedAt)}`
      : effectiveStatus === 'offline'
        ? 'No internet connection. Showing cached records until reconnected.'
        : effectiveStatus === 'pending'
          ? 'Local edits are waiting to be confirmed by the central server.'
          : effectiveStatus === 'error'
            ? 'Unable to reach live database stream. Click retry to reconnect.'
            : 'Syncing with central Firebase database…';

  return (
    <div className={`inline-flex items-center gap-2 ${className}`} title={tooltip}>
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium tracking-[0.06em] whitespace-nowrap transition-colors ${
          dark ? c.pillDark : c.pillLight
        }`}
      >
        {c.icon === 'spin' ? (
          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
        ) : c.icon === 'cloud' ? (
          <Cloud className="w-3 h-3 shrink-0" />
        ) : c.icon === 'pending' ? (
          <Clock className="w-3 h-3 shrink-0" />
        ) : c.icon === 'offline' ? (
          <CloudOff className="w-3 h-3 shrink-0" />
        ) : (
          <AlertCircle className="w-3 h-3 shrink-0" />
        )}
        <span>{c.label}</span>
      </span>

      {lastSyncedAt && effectiveStatus === 'connected' && (
        <span
          className={`hidden xl:inline text-[11px] tabular-nums whitespace-nowrap ${
            dark ? 'text-white/45' : 'text-[#777777]'
          }`}
        >
          Synced {formatSyncTime(lastSyncedAt)}
        </span>
      )}

      {effectiveStatus === 'error' && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer ${
            dark
              ? 'border-white/20 text-white/80 hover:border-[#D8B66D] hover:text-[#D8B66D]'
              : 'border-[#101010]/20 text-[#101010] hover:border-[#D8B66D]'
          }`}
        >
          <RefreshCw className="w-3 h-3" />
          Retry
        </button>
      )}
    </div>
  );
}
