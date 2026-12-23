import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

interface VersionPayload {
  version: string;
  buildId: string;
}

const POLL_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

export function AppUpdateBanner() {
  const initialBuildRef = useRef<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);

  const checkVersion = useCallback(async () => {
    try {
      const res = await fetch('/api/app/version', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as VersionPayload;
      if (!data.buildId) return;
      if (initialBuildRef.current === null) {
        initialBuildRef.current = data.buildId;
        return;
      }
      if (data.buildId !== initialBuildRef.current) {
        setLatestVersion(data.version || null);
        setUpdateAvailable(true);
      }
    } catch {
      // Quietly ignore transient offline or network checks
    }
  }, []);

  useEffect(() => {
    void checkVersion();
    const timer = window.setInterval(() => {
      void checkVersion();
    }, POLL_INTERVAL_MS);
    const onFocus = () => {
      void checkVersion();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkVersion]);

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      role="status"
      className="fixed bottom-24 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 rounded-[18px] bg-[#0B0B0B] text-white border border-[#D8B66D]/50 shadow-2xl px-4 py-3.5 flex items-start gap-3"
    >
      <div className="flex-1 min-w-0">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#D8B66D] font-semibold">
          New Update Available
        </p>
        <p className="mt-1 text-xs text-white/80 leading-relaxed">
          A newer version of PREMIER COLLECTION{latestVersion ? ` (${latestVersion})` : ''} is ready.
          Save any open form before refreshing.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#D8B66D] text-[#080808] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] hover:bg-[#E8D39C] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Refresh Safely
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="rounded-full border border-white/20 px-3 py-1.5 text-[11px] text-white/70 hover:text-white hover:border-white/40 transition-colors cursor-pointer"
          >
            Later
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss update notice"
        className="text-white/50 hover:text-white p-1 cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
