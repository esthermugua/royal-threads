import {
  OFFICIAL_BRAND_NAME,
  OFFICIAL_BRAND_SUBTITLE,
  OFFICIAL_BRAND_TAGLINE,
  OFFICIAL_LOGO_URL,
  OFFICIAL_WORKPLACE_WATERMARK_URL,
} from '../lib/brand';

interface WorkplaceWatermarkProps {
  /**
   * 'light' for white / ivory workspaces (Admin, Customer)
   * 'dark' for obsidian / charcoal workspaces (Staff)
   */
  tone?: 'light' | 'dark';
}

/**
 * Reusable shared background watermark component for all three private workplaces
 * (Administrator, Staff, and Customer).
 *
 * - Centered within the main workspace pane using a sticky full-viewport overlay.
 * - Strictly non-interactive (`pointer-events-none`, `select-none`, `aria-hidden`).
 * - Hidden in print output so receipts and PDF reports remain crisp.
 * - Uses the exact uploaded logo file once OFFICIAL_WORKPLACE_WATERMARK_URL or
 *   OFFICIAL_LOGO_URL is set, preserving original proportions (`object-contain`).
 */
export function WorkplaceWatermark({ tone = 'light' }: WorkplaceWatermarkProps) {
  const watermarkSrc = OFFICIAL_WORKPLACE_WATERMARK_URL || OFFICIAL_LOGO_URL;
  const isLight = tone === 'light';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none print:hidden absolute inset-0 z-0 overflow-x-clip"
    >
      <div className="sticky top-0 h-screen w-full flex items-center justify-center p-8 sm:p-14">
      {watermarkSrc ? (
        <img
          src={watermarkSrc}
          alt=""
          draggable={false}
          className={`w-[72vw] sm:w-[54vw] lg:w-[42vw] max-w-[540px] max-h-[60vh] h-auto object-contain bg-no-repeat ${
            isLight
              ? 'opacity-[0.08] mix-blend-multiply'
              : 'opacity-[0.07]'
          }`}
        />
      ) : (
        <div
          className={`flex flex-col items-center justify-center text-center max-w-[560px] w-full ${
            isLight ? 'opacity-[0.07] text-[#8C6D2F]' : 'opacity-[0.06] text-[#D8B66D]'
          }`}
        >
          <div
            className={`mb-5 flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center rounded-sm border-2 ${
              isLight ? 'border-[#8C6D2F]' : 'border-[#D8B66D]'
            }`}
          >
            <span className="font-editorial text-4xl sm:text-5xl font-semibold tracking-[0.14em]">
              PC
            </span>
          </div>
          <p className="font-editorial text-3xl sm:text-5xl lg:text-6xl font-semibold tracking-[0.18em] leading-tight uppercase">
            {OFFICIAL_BRAND_NAME}
          </p>
          <div className="mt-4 flex items-center gap-3 w-full max-w-xs justify-center">
            <span
              className={`h-px flex-1 ${
                isLight ? 'bg-[#8C6D2F]' : 'bg-[#D8B66D]'
              }`}
            />
            <span className="text-[10px] sm:text-xs font-semibold tracking-[0.28em] uppercase whitespace-nowrap">
              {OFFICIAL_BRAND_SUBTITLE}
            </span>
            <span
              className={`h-px flex-1 ${
                isLight ? 'bg-[#8C6D2F]' : 'bg-[#D8B66D]'
              }`}
            />
          </div>
          <p className="mt-3 font-editorial italic text-sm sm:text-base tracking-[0.08em]">
            {OFFICIAL_BRAND_TAGLINE}
          </p>
        </div>
      )}
      </div>
    </div>
  );
}
