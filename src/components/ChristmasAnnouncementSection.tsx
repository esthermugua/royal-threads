import { useEffect, useState } from 'react';
import { ArrowRight, ImagePlus, Sparkles } from 'lucide-react';
import { isChristmasCampaignVisible } from '../lib/storeService';
import type { ChristmasCampaignConfig } from '../types/store';

interface ChristmasAnnouncementSectionProps {
  config: ChristmasCampaignConfig;
  onExplore: () => void;
  previewMode?: boolean;
}

const SNOWFLAKES: {
  left: string;
  size: string;
  duration: string;
  delay: string;
  alt: boolean;
  gold: boolean;
}[] = [
  { left: '4%', size: 'w-1 h-1', duration: '11s', delay: '0s', alt: false, gold: false },
  { left: '11%', size: 'w-1.5 h-1.5', duration: '14s', delay: '-3s', alt: true, gold: true },
  { left: '18%', size: 'w-1 h-1', duration: '12.5s', delay: '-6s', alt: false, gold: false },
  { left: '26%', size: 'w-1.5 h-1.5', duration: '15.5s', delay: '-1.5s', alt: true, gold: false },
  { left: '34%', size: 'w-1 h-1', duration: '10.8s', delay: '-8s', alt: false, gold: true },
  { left: '42%', size: 'w-1 h-1', duration: '13.4s', delay: '-4s', alt: true, gold: false },
  { left: '51%', size: 'w-1.5 h-1.5', duration: '16s', delay: '-2.2s', alt: false, gold: false },
  { left: '59%', size: 'w-1 h-1', duration: '11.6s', delay: '-7.5s', alt: true, gold: true },
  { left: '67%', size: 'w-1 h-1', duration: '14.2s', delay: '-5s', alt: false, gold: false },
  { left: '74%', size: 'w-1.5 h-1.5', duration: '12.2s', delay: '-9s', alt: true, gold: false },
  { left: '82%', size: 'w-1 h-1', duration: '15s', delay: '-3.6s', alt: false, gold: true },
  { left: '89%', size: 'w-1.5 h-1.5', duration: '13s', delay: '-1s', alt: true, gold: false },
  { left: '95%', size: 'w-1 h-1', duration: '11.9s', delay: '-6.5s', alt: false, gold: false },
  { left: '22%', size: 'w-1 h-1', duration: '16.8s', delay: '-10s', alt: false, gold: false },
  { left: '48%', size: 'w-1 h-1', duration: '13.8s', delay: '-11s', alt: true, gold: false },
  { left: '78%', size: 'w-1 h-1', duration: '14.8s', delay: '-12s', alt: false, gold: true },
];

export function ChristmasAnnouncementSection({
  config,
  onExplore,
  previewMode = false,
}: ChristmasAnnouncementSectionProps) {
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [config.posterUrl]);

  if (!previewMode && !isChristmasCampaignVisible(config)) {
    return null;
  }

  const hasValidPoster = Boolean(config.posterUrl && !posterFailed);
  const showPosterColumn = hasValidPoster || previewMode;

  return (
    <section
      aria-label="Premier Collection Christmas Greeting"
      className="relative overflow-hidden bg-[#080808] border-t border-b border-[#D8B66D]/20 py-14 sm:py-20 lg:py-24"
    >
      {/* Subtle festive warm-gold ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_25%,rgba(216,182,109,0.16),transparent_48%),radial-gradient(circle_at_82%_75%,rgba(216,182,109,0.12),transparent_52%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D8B66D]/60 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#D8B66D]/45 to-transparent"
      />

      {/* Gentle CSS-only snowfall (automatically hidden on prefers-reduced-motion) */}
      {config.snowfallEnabled && (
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

      {/* Subtle twinkling star accents in upper corners */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-7 left-7 hidden sm:block text-[#D8B66D]/65 pc-twinkle motion-reduce:animate-none"
      >
        <Sparkles className="w-4 h-4" strokeWidth={1.5} />
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-7 right-7 hidden sm:block text-[#D8B66D]/55 pc-twinkle motion-reduce:animate-none"
        style={{ animationDelay: '-2.1s' }}
      >
        <Sparkles className="w-4 h-4" strokeWidth={1.5} />
      </span>

      <div className="relative z-10 max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12">
        <div
          className={`pc-festive-rise rounded-[26px] border border-[#D8B66D]/25 bg-gradient-to-br from-[#12100C]/95 via-[#0B0B0B]/95 to-[#14110B]/95 shadow-[0_24px_70px_rgba(0,0,0,0.65)] p-6 sm:p-10 lg:p-12 ${
            showPosterColumn
              ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,410px)_minmax(0,1fr)] gap-8 lg:gap-12 items-center'
              : 'max-w-3xl mx-auto text-center'
          }`}
        >
          {/* Poster Frame (preserves natural portrait aspect ratio with zero cropping or distortion) */}
          {showPosterColumn && (
            <div className="flex justify-center">
              {hasValidPoster ? (
                <div className="relative w-full max-w-[340px] sm:max-w-[390px] lg:max-w-[410px] rounded-[22px] p-2 bg-gradient-to-b from-[#D8B66D]/35 via-[#D8B66D]/12 to-[#D8B66D]/30 shadow-[0_20px_50px_rgba(0,0,0,0.55),0_0_40px_rgba(216,182,109,0.12)]">
                  <div className="rounded-[18px] overflow-hidden bg-[#080808]">
                    <img
                      src={config.posterUrl}
                      alt="Premier Collection official Christmas promotional poster"
                      onError={() => setPosterFailed(true)}
                      className="w-full h-auto block object-contain rounded-[18px]"
                    />
                  </div>
                </div>
              ) : (
                <div className="w-full max-w-[320px] sm:max-w-[360px] aspect-[3/4] rounded-[22px] border border-dashed border-[#D8B66D]/45 bg-[#0F0D09] flex flex-col items-center justify-center text-center px-6 py-8">
                  <div className="w-12 h-12 rounded-full bg-[#D8B66D]/12 border border-[#D8B66D]/30 flex items-center justify-center text-[#D8B66D] mb-4">
                    <ImagePlus className="w-5 h-5" strokeWidth={1.6} />
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D8B66D]">
                    {posterFailed ? 'Poster URL could not load' : 'Christmas Poster Slot'}
                  </p>
                  <p className="mt-2 text-xs text-[#C6C1B5] leading-relaxed">
                    {posterFailed
                      ? 'Please check the image link or upload a replacement JPG, PNG, or WebP poster.'
                      : 'Upload your official portrait Christmas poster above. It will display here in its exact original aspect ratio without cropping.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Editorial Festive Greeting Copy */}
          <div className={showPosterColumn ? 'text-center lg:text-left' : 'flex flex-col items-center'}>
            <div
              className={`inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.26em] uppercase text-[#D8B66D] mb-4 ${
                showPosterColumn ? 'justify-center lg:justify-start' : 'justify-center'
              }`}
            >
              <span aria-hidden="true" className="h-px w-6 bg-[#D8B66D]/60" />
              <span>Season&apos;s Greetings</span>
              <span aria-hidden="true" className="h-px w-6 bg-[#D8B66D]/60" />
            </div>

            <h2 className="font-editorial text-[30px] sm:text-[40px] lg:text-[46px] font-medium leading-[1.12] text-white">
              {config.heading}
            </h2>

            <div
              aria-hidden="true"
              className={`mt-5 h-px w-20 bg-gradient-to-r from-[#D8B66D] to-[#D8B66D]/10 ${
                showPosterColumn ? 'mx-auto lg:mx-0' : 'mx-auto'
              }`}
            />

            <p className="mt-5 text-[15px] sm:text-[16px] lg:text-[17px] text-[#E2DDD2] leading-relaxed max-w-xl mx-auto lg:mx-0">
              {config.message}
            </p>

            <div
              className={`mt-8 flex flex-col sm:flex-row items-center gap-4 ${
                showPosterColumn ? 'justify-center lg:justify-start' : 'justify-center'
              }`}
            >
              <button
                type="button"
                onClick={onExplore}
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] transition-all duration-200 flex items-center justify-center gap-2.5 whitespace-nowrap shadow-[0_10px_28px_rgba(216,182,109,0.24)] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8D39C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080808]"
              >
                <span>{config.ctaLabel}</span>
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
