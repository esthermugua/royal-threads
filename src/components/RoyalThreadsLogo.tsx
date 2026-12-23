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
        <svg
          width={compact ? 26 : 32}
          height={compact ? 26 : 32}
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M6 25L9 12L14.5 18L18 9L21.5 18L27 12L30 25H6Z"
            stroke="#D8B66D"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <line x1="6" y1="28.5" x2="30" y2="28.5" stroke="#D8B66D" strokeWidth="1.4" />
          <circle cx="18" cy="7" r="1.4" fill="#D8B66D" />
          <circle cx="8.5" cy="10.2" r="1.1" fill="#D8B66D" />
          <circle cx="27.5" cy="10.2" r="1.1" fill="#D8B66D" />
        </svg>
      )}
      <span className="flex flex-col leading-none">
        <span
          className={`font-editorial font-semibold tracking-[0.18em] ${textColor} whitespace-nowrap ${
            compact ? 'text-[16px] sm:text-[17px]' : 'text-[18px] sm:text-[21px]'
          }`}
        >
          {OFFICIAL_BRAND_NAME}
        </span>
        {showSubtitle && (
          <span
            className={`mt-1 text-[9px] font-medium tracking-[0.26em] uppercase ${subtitleColor}`}
          >
            {OFFICIAL_BRAND_SUBTITLE}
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
        aria-label="Royal Threads Home"
      >
        {content}
      </button>
    );
  }

  return content;
}
