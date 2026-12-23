import {
  OFFICIAL_BRAND_NAME,
  OFFICIAL_BRAND_SUBTITLE,
  OFFICIAL_LOGO_URL,
} from '../lib/brand';

interface RoyalThreadsLogoProps {
  compact?: boolean;
  showSubtitle?: boolean;
  tone?: 'light' | 'dark';
  onClick?: () => void;
  className?: string;
}

export function RoyalThreadsLogo({
  compact = false,
  showSubtitle = false,
  tone = 'light',
  onClick,
  className = '',
}: RoyalThreadsLogoProps) {
  const textColor = tone === 'dark' ? 'text-[#080808]' : 'text-white';
  const subtitleColor = tone === 'dark' ? 'text-[#8C6D2F]' : 'text-[#D8B66D]';
  const dividerColor = tone === 'dark' ? 'bg-[#8C6D2F]/60' : 'bg-[#D8B66D]/70';

  const content = (
    <span className={`inline-flex items-center gap-3 select-none whitespace-nowrap shrink-0 ${className}`}>
      {OFFICIAL_LOGO_URL ? (
        <img
          src={OFFICIAL_LOGO_URL}
          alt={OFFICIAL_BRAND_NAME}
          className={`w-auto object-contain shrink-0 ${
            compact ? 'h-8 sm:h-9' : 'h-10 sm:h-11'
          }`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-sm border ${
            tone === 'dark'
              ? 'border-[#8C6D2F] text-[#8C6D2F]'
              : 'border-[#D8B66D]/80 text-[#D8B66D]'
          } font-editorial text-xs font-semibold tracking-wider shrink-0`}
        >
          PC
        </span>
      )}
      <span className="flex flex-col leading-none">
        <span
          className={`font-editorial font-semibold tracking-[0.15em] ${textColor} whitespace-nowrap ${
            compact ? 'text-[14px] sm:text-[15px]' : 'text-[16px] sm:text-[19px]'
          }`}
        >
          {OFFICIAL_BRAND_NAME}
        </span>
        {showSubtitle && (
          <span className="mt-1 flex items-center gap-2">
            <span className={`h-px w-3 ${dividerColor}`} aria-hidden="true" />
            <span
              className={`text-[8.5px] font-medium tracking-[0.22em] uppercase ${subtitleColor}`}
            >
              {OFFICIAL_BRAND_SUBTITLE}
            </span>
          </span>
        )}
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8B66D] whitespace-nowrap shrink-0 cursor-pointer"
        aria-label="Premier Collection Home"
      >
        {content}
      </button>
    );
  }

  return content;
}
