interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandLogoProps) {
  const iconClass =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-8 h-8';
  const textClass =
    size === 'sm'
      ? 'text-base font-bold'
      : size === 'lg'
      ? 'text-2xl font-bold'
      : 'text-lg font-bold';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconClass} shrink-0`}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="11" fill="#0F766E" />
        {/* Stylized location pin / compass loop representing "Temu" */}
        <path
          d="M20 9.5C14.7533 9.5 10.5 13.7533 10.5 19C10.5 23.213 13.5 27.087 18.08 30.08C19.247 30.842 20.753 30.842 21.92 30.08C26.5 27.087 29.5 23.213 29.5 19C29.5 13.7533 25.2467 9.5 20 9.5Z"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Crisp return arrow arc inside representing "Balik" */}
        <path
          d="M24.2 18.2C23.75 15.9 21.72 14.3 19.35 14.5C16.75 14.72 14.85 16.96 15.05 19.55C15.22 21.78 16.95 23.52 19.12 23.78"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M22.2 17.9L24.4 18.6L25.4 16.5"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="19.2" r="2" fill="#99F6E4" />
      </svg>

      {showWordmark && (
        <span className={`${textClass} tracking-tight text-slate-900`}>
          Temu<span className="text-teal-700">Balik</span>
        </span>
      )}
    </span>
  );
}
