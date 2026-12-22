interface RoyalThreadsLogoProps {
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

export function RoyalThreadsLogo({
  compact = false,
  onClick,
  className = '',
}: RoyalThreadsLogoProps) {
  const content = (
    <span className={`inline-flex items-center gap-3 select-none whitespace-nowrap shrink-0 ${className}`}>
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
      <span
        className={`font-editorial font-semibold tracking-[0.18em] text-white whitespace-nowrap ${
          compact ? 'text-[17px]' : 'text-[21px]'
        }`}
      >
        ROYAL THREADS
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8B66D] whitespace-nowrap shrink-0"
        aria-label="Royal Threads Home"
      >
        {content}
      </button>
    );
  }

  return content;
}
