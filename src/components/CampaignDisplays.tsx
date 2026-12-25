import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getCampaignImages,
  hasPopupBeenSeenRecently,
  isCampaignCurrentlyActive,
  markPopupSeen,
  navigateByCampaignLink,
} from '../lib/campaignService';
import type { PageRoute, PromotionalCampaign } from '../types/store';

const SNOWFLAKES: {
  left: string;
  size: string;
  duration: string;
  delay: string;
  alt: boolean;
  gold: boolean;
}[] = [
  { left: '5%', size: 'w-1 h-1', duration: '11s', delay: '0s', alt: false, gold: false },
  { left: '12%', size: 'w-1.5 h-1.5', duration: '14s', delay: '-3s', alt: true, gold: true },
  { left: '20%', size: 'w-1 h-1', duration: '12.5s', delay: '-6s', alt: false, gold: false },
  { left: '29%', size: 'w-1.5 h-1.5', duration: '15.5s', delay: '-1.5s', alt: true, gold: false },
  { left: '38%', size: 'w-1 h-1', duration: '10.8s', delay: '-8s', alt: false, gold: true },
  { left: '47%', size: 'w-1 h-1', duration: '13.4s', delay: '-4s', alt: true, gold: false },
  { left: '56%', size: 'w-1.5 h-1.5', duration: '16s', delay: '-2.2s', alt: false, gold: false },
  { left: '64%', size: 'w-1 h-1', duration: '11.6s', delay: '-7.5s', alt: true, gold: true },
  { left: '72%', size: 'w-1 h-1', duration: '14.2s', delay: '-5s', alt: false, gold: false },
  { left: '81%', size: 'w-1.5 h-1.5', duration: '12.2s', delay: '-9s', alt: true, gold: false },
  { left: '88%', size: 'w-1 h-1', duration: '15s', delay: '-3.6s', alt: false, gold: true },
  { left: '94%', size: 'w-1.5 h-1.5', duration: '13s', delay: '-1s', alt: true, gold: false },
];

// =========================================================================
// 1. HOMEPAGE BANNER PLACEMENT
// =========================================================================
interface CampaignBannerDisplayProps {
  campaign: PromotionalCampaign;
  onNavigate: (route: PageRoute) => void;
  onDismiss?: () => void;
  previewMode?: boolean;
}

export function CampaignBannerDisplay({
  campaign,
  onNavigate,
  onDismiss,
  previewMode = false,
}: CampaignBannerDisplayProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const images = getCampaignImages(campaign);
  const leadImage = images[0];

  useEffect(() => {
    setImgFailed(false);
  }, [leadImage]);

  if (!previewMode && !isCampaignCurrentlyActive(campaign)) return null;

  return (
    <div
      role="region"
      aria-label={`Promotion: ${campaign.title}`}
      className="relative overflow-hidden bg-gradient-to-r from-[#080808] via-[#17120A] to-[#080808] border-b border-[#D8B66D]/35 text-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D8B66D]/70 to-transparent"
      />
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-12">
        <div className="flex items-center gap-3.5 min-w-0">
          {leadImage && !imgFailed && (
            <div className="h-12 w-12 shrink-0 rounded-[10px] border border-[#D8B66D]/35 bg-[#0A0A0A] p-0.5 flex items-center justify-center overflow-hidden">
              <img
                src={leadImage}
                alt={campaign.title}
                loading="lazy"
                onError={() => setImgFailed(true)}
                className="max-h-full max-w-full w-auto h-auto object-contain rounded-[8px]"
              />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D8B66D]">
              {campaign.category}
            </p>
            <p className="text-sm font-semibold text-white truncate sm:whitespace-normal leading-snug">
              {campaign.title}
            </p>
            <p className="text-xs text-[#D6D1C6] line-clamp-1">
              {campaign.description}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            previewMode ? undefined : navigateByCampaignLink(campaign.buttonLink, onNavigate)
          }
          className="self-start sm:self-center shrink-0 px-5 py-2.5 rounded-full bg-[#D8B66D] text-[#080808] text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
        >
          <span>{campaign.buttonText}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close promotional banner"
          className="absolute right-3 top-3 sm:top-1/2 sm:-translate-y-1/2 p-1.5 rounded-full text-white/70 hover:text-[#D8B66D] hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

// =========================================================================
// 2. HOMEPAGE PROMOTIONAL SECTION PLACEMENT (Original Aspect Ratio + Gallery)
// =========================================================================
interface CampaignSectionDisplayProps {
  campaign: PromotionalCampaign;
  onNavigate: (route: PageRoute) => void;
  previewMode?: boolean;
  onPreviewCta?: () => void;
}

export function CampaignSectionDisplay({
  campaign,
  onNavigate,
  previewMode = false,
  onPreviewCta,
}: CampaignSectionDisplayProps) {
  const images = getCampaignImages(campaign);
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveIndex(0);
    setFailedMap({});
  }, [campaign.campaignId, images.length]);

  if (!previewMode && !isCampaignCurrentlyActive(campaign)) return null;

  const validImages = images.filter((u) => !failedMap[u]);
  const safeIndex = validImages.length > 0 ? activeIndex % validImages.length : 0;
  const activeUrl = validImages[safeIndex];
  const hasImage = Boolean(activeUrl);
  const showMediaColumn = hasImage || previewMode;
  const showSnow = Boolean(campaign.snowfallEnabled);

  const handleCta = () => {
    if (previewMode) {
      onPreviewCta?.();
      return;
    }
    navigateByCampaignLink(campaign.buttonLink, onNavigate);
  };

  return (
    <section
      aria-label={`Premier Collection Campaign: ${campaign.title}`}
      className="relative overflow-hidden bg-[#080808] border-t border-b border-[#D8B66D]/20 py-14 sm:py-20 lg:py-24"
    >
      {/* Subtle warm-gold ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_25%,rgba(216,182,109,0.16),transparent_48%),radial-gradient(circle_at_82%_75%,rgba(216,182,109,0.11),transparent_52%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D8B66D]/60 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#D8B66D]/45 to-transparent"
      />

      {/* Lightweight CSS snowfall when enabled (respects reduced-motion) */}
      {showSnow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden"
        >
          {SNOWFLAKES.map((flake, idx) => (
            <span
              key={idx}
              className={`absolute -top-2 rounded-full ${flake.size} ${
                flake.gold ? 'bg-[#E8D39C]/70' : 'bg-white/65'
              } ${flake.alt ? 'pc-snowflake-alt' : 'pc-snowflake'}`}
              style={{
                left: flake.left,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
              }}
            />
          ))}
        </div>
      )}

      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-7 left-7 hidden sm:block text-[#D8B66D]/60 pc-twinkle motion-reduce:animate-none"
      >
        <Sparkles className="w-4 h-4" strokeWidth={1.5} />
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-7 right-7 hidden sm:block text-[#D8B66D]/50 pc-twinkle motion-reduce:animate-none"
        style={{ animationDelay: '-2.1s' }}
      >
        <Sparkles className="w-4 h-4" strokeWidth={1.5} />
      </span>

      <div className="relative z-10 max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12">
        <div
          className={`pc-festive-rise rounded-[26px] border border-[#D8B66D]/25 bg-gradient-to-br from-[#12100C]/95 via-[#0B0B0B]/95 to-[#14110B]/95 shadow-[0_24px_70px_rgba(0,0,0,0.65)] p-6 sm:p-10 lg:p-12 ${
            showMediaColumn
              ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-8 lg:gap-12 items-center'
              : 'max-w-3xl mx-auto text-center'
          }`}
        >
          {showMediaColumn && (
            <div className="flex flex-col items-center">
              {hasImage ? (
                <div className="relative w-full max-w-[360px] sm:max-w-[400px] lg:max-w-[420px] rounded-[22px] p-2 bg-gradient-to-b from-[#D8B66D]/35 via-[#D8B66D]/12 to-[#D8B66D]/30 shadow-[0_20px_50px_rgba(0,0,0,0.55),0_0_40px_rgba(216,182,109,0.12)]">
                  <div className="rounded-[18px] overflow-hidden bg-[#080808] relative">
                    <img
                      src={activeUrl}
                      alt={campaign.title}
                      loading="lazy"
                      onError={() =>
                        setFailedMap((prev) => ({ ...prev, [activeUrl]: true }))
                      }
                      className="w-full h-auto block object-contain rounded-[18px]"
                    />
                    {validImages.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveIndex(
                              (safeIndex - 1 + validImages.length) % validImages.length
                            )
                          }
                          aria-label="Previous campaign image"
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#080808]/80 border border-[#D8B66D]/45 text-white hover:text-[#D8B66D] flex items-center justify-center backdrop-blur-xs transition-colors"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveIndex((safeIndex + 1) % validImages.length)
                          }
                          aria-label="Next campaign image"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#080808]/80 border border-[#D8B66D]/45 text-white hover:text-[#D8B66D] flex items-center justify-center backdrop-blur-xs transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="w-full max-w-[320px] sm:max-w-[360px] aspect-[3/4] rounded-[22px] border border-dashed border-[#D8B66D]/45 bg-[#0F0D09] flex flex-col items-center justify-center text-center px-6 py-8">
                  <div className="w-12 h-12 rounded-full bg-[#D8B66D]/12 border border-[#D8B66D]/30 flex items-center justify-center text-[#D8B66D] mb-4">
                    <ImagePlus className="w-5 h-5" strokeWidth={1.6} />
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D8B66D]">
                    Promotional Poster Slot
                  </p>
                  <p className="mt-2 text-xs text-[#C6C1B5] leading-relaxed">
                    Upload your poster from computer or mobile. It renders here in its exact original aspect ratio without cropping.
                  </p>
                </div>
              )}

              {validImages.length > 1 && (
                <div className="mt-4 flex items-center gap-2">
                  {validImages.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`View image ${idx + 1} of ${validImages.length}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === safeIndex
                          ? 'w-6 bg-[#D8B66D]'
                          : 'w-2 bg-white/30 hover:bg-white/60'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            className={
              showMediaColumn ? 'text-center lg:text-left' : 'flex flex-col items-center'
            }
          >
            <div
              className={`inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.26em] uppercase text-[#D8B66D] mb-4 ${
                showMediaColumn ? 'justify-center lg:justify-start' : 'justify-center'
              }`}
            >
              <span aria-hidden="true" className="h-px w-6 bg-[#D8B66D]/60" />
              <span>{campaign.category}</span>
              <span aria-hidden="true" className="h-px w-6 bg-[#D8B66D]/60" />
            </div>

            <h2 className="font-editorial text-[30px] sm:text-[40px] lg:text-[46px] font-medium leading-[1.12] text-white">
              {campaign.title}
            </h2>

            <div
              aria-hidden="true"
              className={`mt-5 h-px w-20 bg-gradient-to-r from-[#D8B66D] to-[#D8B66D]/10 ${
                showMediaColumn ? 'mx-auto lg:mx-0' : 'mx-auto'
              }`}
            />

            <p className="mt-5 text-[15px] sm:text-[16px] lg:text-[17px] text-[#E2DDD2] leading-relaxed max-w-xl mx-auto lg:mx-0">
              {campaign.description}
            </p>

            <div
              className={`mt-8 flex flex-col sm:flex-row items-center gap-4 ${
                showMediaColumn ? 'justify-center lg:justify-start' : 'justify-center'
              }`}
            >
              <button
                type="button"
                onClick={handleCta}
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] transition-all duration-200 flex items-center justify-center gap-2.5 whitespace-nowrap shadow-[0_10px_28px_rgba(216,182,109,0.24)] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8D39C]"
              >
                <span>{campaign.buttonText}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.8} />
              </button>
            </div>

            <p className="mt-6 text-[11px] tracking-[0.22em] uppercase text-[#9F9888]">
              Premier Collection · Style. Quality. Confidence.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// =========================================================================
// 3. PROMOTIONAL POPUP PLACEMENT (Cooldown-gated, Dismissible, Non-Blocking)
// =========================================================================
interface CampaignPopupModalProps {
  campaign: PromotionalCampaign;
  onNavigate: (route: PageRoute) => void;
  previewMode?: boolean;
  onPreviewClose?: () => void;
}

export function CampaignPopupModal({
  campaign,
  onNavigate,
  previewMode = false,
  onPreviewClose,
}: CampaignPopupModalProps) {
  const [open, setOpen] = useState(previewMode);
  const [imgIndex, setImgIndex] = useState(0);
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({});
  const images = getCampaignImages(campaign).filter((u) => !failedMap[u]);
  const activeUrl = images.length > 0 ? images[imgIndex % images.length] : undefined;

  useEffect(() => {
    if (previewMode) {
      setOpen(true);
      return;
    }
    if (!isCampaignCurrentlyActive(campaign)) {
      setOpen(false);
      return;
    }
    if (hasPopupBeenSeenRecently(campaign.campaignId)) {
      setOpen(false);
      return;
    }
    // Gentle non-jarring delay after initial render
    const timer = window.setTimeout(() => {
      setOpen(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [campaign, previewMode]);

  const handleClose = () => {
    if (previewMode) {
      onPreviewClose?.();
      return;
    }
    markPopupSeen(campaign.campaignId);
    setOpen(false);
  };

  useEffect(() => {
    if (!open || previewMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const content = (
    <div
      className="relative w-full max-w-[480px] rounded-[26px] border border-[#D8B66D]/35 bg-gradient-to-b from-[#14110C] via-[#0B0B0B] to-[#080808] shadow-[0_30px_90px_rgba(0,0,0,0.85)] overflow-hidden text-white pc-festive-rise"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={handleClose}
        aria-label="Close promotion popup"
        className="absolute right-3.5 top-3.5 z-20 w-9 h-9 rounded-full bg-[#080808]/85 border border-white/20 text-white hover:border-[#D8B66D] hover:text-[#D8B66D] flex items-center justify-center transition-colors"
      >
        <X className="w-4 h-4" />
      </button>

      {activeUrl && (
        <div className="relative bg-[#080808] flex items-center justify-center p-4 pb-0">
          <img
            src={activeUrl}
            alt={campaign.title}
            loading="lazy"
            onError={() =>
              setFailedMap((prev) => ({ ...prev, [activeUrl]: true }))
            }
            className="max-h-[48vh] w-auto max-w-full object-contain rounded-[16px]"
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setImgIndex((imgIndex - 1 + images.length) % images.length)}
                aria-label="Previous image"
                className="absolute left-6 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#080808]/80 border border-[#D8B66D]/40 text-white flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setImgIndex((imgIndex + 1) % images.length)}
                aria-label="Next image"
                className="absolute right-6 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#080808]/80 border border-[#D8B66D]/40 text-white flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      )}

      <div className="p-6 sm:p-7 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#D8B66D]">
          {campaign.category}
        </p>
        <h3 className="mt-2 font-editorial text-2xl sm:text-[28px] leading-snug text-white">
          {campaign.title}
        </h3>
        <p className="mt-3 text-sm text-[#DED8CB] leading-relaxed">
          {campaign.description}
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (!previewMode) {
                markPopupSeen(campaign.campaignId);
                setOpen(false);
                navigateByCampaignLink(campaign.buttonLink, onNavigate);
              }
            }}
            className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors inline-flex items-center justify-center gap-2"
          >
            <span>{campaign.buttonText}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="w-full sm:w-auto px-5 py-3 rounded-full border border-white/20 text-xs font-medium text-white/80 hover:border-[#D8B66D]/60 hover:text-white transition-colors"
          >
            Continue Browsing
          </button>
        </div>
      </div>
    </div>
  );

  if (previewMode) {
    return (
      <div className="flex items-center justify-center py-6 px-4 bg-[#050505]/90 rounded-[20px]">
        {content}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Promotion: ${campaign.title}`}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleClose}
    >
      {content}
    </div>
  );
}
