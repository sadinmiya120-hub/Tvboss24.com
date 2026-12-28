import { useId } from 'react';

interface BrandLogoProps {
  size?: 'header' | 'drawer' | 'footer';
}

export function BrandLogo({ size = 'header' }: BrandLogoProps) {
  const iconW = size === 'header' ? 38 : size === 'footer' ? 42 : 32;
  const iconH = size === 'header' ? 36 : size === 'footer' ? 40 : 30;
  const reactId = useId().replace(/:/g, '');
  const uid = `tvboss-flame-${size}-${reactId}`;

  const textClass =
    size === 'header'
      ? 'text-[23px] sm:text-[27px]'
      : size === 'footer'
        ? 'text-[24px] sm:text-[28px]'
        : 'text-[20px]';

  return (
    <span className="inline-flex items-center gap-1.5 select-none whitespace-nowrap shrink-0">
      {/* Refined iconic crimson flame-wing emblem */}
      <svg
        width={iconW}
        height={iconH}
        viewBox="0 0 64 60"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
      >
        <defs>
          <linearGradient id={`${uid}-outer`} x1="10" y1="6" x2="54" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF3B30" />
            <stop offset="55%" stopColor="#E61414" />
            <stop offset="100%" stopColor="#990A0A" />
          </linearGradient>
          <linearGradient id={`${uid}-inner`} x1="20" y1="14" x2="44" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF6B52" />
            <stop offset="65%" stopColor="#FF2424" />
            <stop offset="100%" stopColor="#C81010" />
          </linearGradient>
        </defs>

        <path
          d="M32.5 56.5C24.2 46.2 9.5 36.8 5.5 19.5C13.8 22.8 21.8 28.8 26.8 37.8C24.6 25.5 23.8 13.5 28 2.5C34.2 10.8 36 22 35 34C39.2 23.8 46.2 15.8 56.5 11.8C52.2 24 46 33.2 37.8 41.2C44 38 51.2 36.8 58.5 38.8C49.2 46 40 50.2 32.5 56.5Z"
          fill={`url(#${uid}-outer)`}
        />
        <path
          d="M32 53.5C28 44.5 20.2 34.5 19.2 21.8C25.2 26.8 29.2 33.8 32 41.8C34.2 30.8 38.2 22.8 45 16.8C43 28.8 39 39.8 32 53.5Z"
          fill={`url(#${uid}-inner)`}
        />
      </svg>

      {/* Clean, punchy green & red Tvboss24.com wordmark */}
      <span
        className={`font-display font-extrabold tracking-tight leading-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.48)] ${textClass}`}
      >
        <span className="text-[#36EB00]">Tvboss</span>
        <span className="text-[#FF1E1E]">24.com</span>
      </span>
    </span>
  );
}
