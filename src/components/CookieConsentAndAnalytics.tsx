import { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { applyVerificationMetaTags, type SeoStatusSummary } from '../lib/seo';

const CONSENT_KEY = 'rt_analytics_consent_v1';

type ConsentValue = 'granted' | 'denied';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __rtGaLoadedId?: string;
  }
}

function readStoredConsent(): ConsentValue | null {
  try {
    const val = window.localStorage.getItem(CONSENT_KEY);
    return val === 'granted' || val === 'denied' ? val : null;
  } catch {
    return null;
  }
}

function storeConsent(value: ConsentValue): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // Ignore quota errors
  }
}

function isValidGaId(id: string | undefined): id is string {
  return Boolean(id && /^G-[A-Z0-9]{6,14}$/i.test(id.trim()));
}

function loadGa4Script(measurementId: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!isValidGaId(measurementId)) return;
  if (window.__rtGaLoadedId === measurementId) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };
  window.gtag('js', new Date());
  window.gtag('config', measurementId, {
    anonymize_ip: true,
    send_page_view: true,
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  script.dataset.rtGa = measurementId;
  document.head.appendChild(script);
  window.__rtGaLoadedId = measurementId;
}

export function trackEcommerceEvent(
  eventName: 'view_item' | 'add_to_cart' | 'begin_checkout' | 'purchase',
  params: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  if (readStoredConsent() !== 'granted') return;
  if (!window.__rtGaLoadedId || typeof window.gtag !== 'function') return;
  window.gtag('event', eventName, params);
}

export function CookieConsentAndAnalytics({
  isPublicRoute,
}: {
  isPublicRoute: boolean;
}) {
  const [consent, setConsent] = useState<ConsentValue | null>(() =>
    typeof window !== 'undefined' ? readStoredConsent() : null
  );
  const [measurementId, setMeasurementId] = useState<string>(() => {
    const envId = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim() || '';
    return isValidGaId(envId) ? envId : '';
  });
  const [dismissed, setDismissed] = useState(false);

  // Sync optional server-configured verification tokens & GA4 Measurement ID safely
  useEffect(() => {
    let active = true;
    fetch('/api/seo/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SeoStatusSummary | null) => {
        if (!active || !data) return;
        applyVerificationMetaTags({
          google: data.googleVerificationToken,
          bing: data.bingVerificationToken,
        });
        if (isValidGaId(data.gaMeasurementId)) {
          setMeasurementId(data.gaMeasurementId);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Only load Google Analytics when user explicitly granted consent AND a valid Measurement ID exists
  useEffect(() => {
    if (consent === 'granted' && isValidGaId(measurementId) && isPublicRoute) {
      loadGa4Script(measurementId);
    }
  }, [consent, measurementId, isPublicRoute]);

  const handleChoice = (choice: ConsentValue) => {
    storeConsent(choice);
    setConsent(choice);
    setDismissed(true);
    if (choice === 'granted' && isValidGaId(measurementId) && isPublicRoute) {
      loadGa4Script(measurementId);
    }
  };

  // Show privacy consent bar only on public pages when GA4 is configured and user hasn't decided yet
  if (!isPublicRoute || !measurementId || consent !== null || dismissed) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Cookie and analytics preferences"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-2xl rounded-[24px] border border-[#D8B66D]/30 bg-[#0D0D0D]/95 p-5 text-white shadow-[0_20px_50px_rgba(0,0,0,0.45)] backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D8B66D]/15 text-[#D8B66D]">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-editorial text-lg leading-snug text-white">
            Privacy &amp; Analytics Preferences
          </p>
          <p className="mt-1 text-xs leading-relaxed text-white/70">
            Essential storage keeps your shopping bag working. With your permission, we also
            use Google Analytics to understand popular collections and improve the boutique
            experience.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleChoice('granted')}
              className="rounded-full bg-[#D8B66D] px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#080808] transition hover:bg-[#E8D39C]"
            >
              Accept Analytics
            </button>
            <button
              type="button"
              onClick={() => handleChoice('denied')}
              className="rounded-full border border-white/20 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/85 transition hover:border-[#D8B66D] hover:text-[#D8B66D]"
            >
              Essential Only
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => handleChoice('denied')}
          aria-label="Decline analytics and close notice"
          className="rounded-full p-1.5 text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
