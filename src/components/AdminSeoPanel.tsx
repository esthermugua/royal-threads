import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, RefreshCw, SearchCheck } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { SeoStatusSummary } from '../lib/seo';

export function AdminSeoPanel({
  showNotice,
}: {
  showNotice: (type: 'ok' | 'err', text: string) => void;
}) {
  const [status, setStatus] = useState<SeoStatusSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/seo/status');
      if (res.ok) {
        const data = (await res.json()) as SeoStatusSummary;
        setStatus(data);
      }
    } catch {
      // Keep silent fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleRefreshSitemap = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setRefreshing(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/seo/refresh-sitemap', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        showNotice('err', 'Unable to refresh sitemap cache right now.');
        return;
      }
      await loadStatus();
      showNotice('ok', 'Sitemap cache refreshed from live published catalogue.');
    } catch {
      showNotice('err', 'Unable to refresh sitemap cache right now.');
    } finally {
      setRefreshing(false);
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey(null), 1600);
      },
      () => undefined
    );
  };

  return (
    <div className="rounded-[24px] bg-white border border-[#101010]/10 p-8 space-y-6 max-w-2xl shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#080808] text-[#D8B66D]">
            <SearchCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-editorial text-2xl font-medium text-[#101010]">
              SEO &amp; Search Visibility
            </h3>
            <p className="text-xs text-[#666666] mt-0.5">
              Live sitemap, crawler directives, canonical origin, and webmaster readiness.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleRefreshSitemap()}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-full border border-[#101010]/15 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#101010] hover:border-[#D8B66D] disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Sitemap
        </button>
      </div>

      {loading || !status ? (
        <p className="text-xs text-[#666666]">Loading search visibility status...</p>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[16px] bg-[#F6F5F2] border border-[#101010]/8 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#777777]">
                Published Products
              </p>
              <p className="mt-1 text-2xl font-semibold text-[#101010] tabular-nums">
                {status.publishedProductsCount}
              </p>
            </div>
            <div className="rounded-[16px] bg-[#F6F5F2] border border-[#101010]/8 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#777777]">
                Indexed Categories
              </p>
              <p className="mt-1 text-2xl font-semibold text-[#101010] tabular-nums">
                {status.activeCategoriesCount}
              </p>
            </div>
            <div className="rounded-[16px] bg-[#F6F5F2] border border-[#101010]/8 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#777777]">
                Active Brands
              </p>
              <p className="mt-1 text-2xl font-semibold text-[#101010] tabular-nums">
                {status.activeBrandsCount}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            {[
              { key: 'canonical', label: 'Active Canonical Origin', value: status.canonicalDomain },
              { key: 'sitemap', label: 'Dynamic Sitemap URL', value: status.sitemapUrl, link: '/sitemap.xml' },
              { key: 'robots', label: 'Robots.txt URL', value: status.robotsUrl, link: '/robots.txt' },
            ].map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3 rounded-[16px] border border-[#101010]/10 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#777777]">
                    {row.label}
                  </p>
                  <p className="mt-0.5 truncate text-[#101010] font-medium">{row.value}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText(row.key, row.value)}
                    aria-label={`Copy ${row.label}`}
                    className="rounded-full border border-[#101010]/12 p-2 text-[#555555] hover:border-[#D8B66D] hover:text-[#101010]"
                  >
                    {copiedKey === row.key ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {row.link && (
                    <a
                      href={row.link}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${row.label}`}
                      className="rounded-full border border-[#101010]/12 p-2 text-[#555555] hover:border-[#D8B66D] hover:text-[#101010]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-[18px] bg-[#F6F5F2] border border-[#101010]/10 p-4 space-y-2 text-xs">
            <p className="flex items-center gap-2 font-semibold text-[#101010]">
              <Globe className="h-4 w-4 text-[#9A7A35]" />
              External Verification Checklist (Manual Setup)
            </p>
            <ul className="space-y-1.5 text-[#555555]">
              <li>
                Custom production domain:{' '}
                <strong className={status.isCustomDomainConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                  {status.isCustomDomainConfigured ? 'Configured' : 'Pending (CANONICAL_DOMAIN)'}
                </strong>
              </li>
              <li>
                Google Search Console meta tag:{' '}
                <strong className={status.googleVerificationConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                  {status.googleVerificationConfigured ? 'Configured' : 'Not yet set (GOOGLE_SITE_VERIFICATION)'}
                </strong>
              </li>
              <li>
                Bing Webmaster Tools meta tag:{' '}
                <strong className={status.bingVerificationConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                  {status.bingVerificationConfigured ? 'Configured' : 'Not yet set (BING_SITE_VERIFICATION)'}
                </strong>
              </li>
              <li>
                Google Analytics 4 (consent-gated):{' '}
                <strong className={status.gaMeasurementIdConfigured ? 'text-emerald-700' : 'text-[#666666]'}>
                  {status.gaMeasurementIdConfigured ? `Active (${status.gaMeasurementId})` : 'Optional (GA_MEASUREMENT_ID)'}
                </strong>
              </li>
            </ul>
            <p className="text-[11px] text-[#777777] pt-1">
              Note: Setting verification tags enables ownership confirmation, but does not by
              itself verify or index the site. Submit <code className="text-[#101010]">/sitemap.xml</code>{' '}
              in Google Search Console and Bing Webmaster Tools once your official domain is live.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
