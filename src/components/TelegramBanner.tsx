import { Flame, RotateCcw } from 'lucide-react';
import { isSafeHttpUrl } from '../utils/storage';

interface TelegramBannerProps {
  sectionTitle: string;
  isFiltered: boolean;
  telegramUrl?: string;
  onJoinTelegram: () => void;
  onClearFilter: () => void;
}

export function TelegramBanner({
  sectionTitle,
  isFiltered,
  telegramUrl,
  onJoinTelegram,
  onClearFilter,
}: TelegramBannerProps) {
  const safeTelegramUrl = isSafeHttpUrl(telegramUrl) ? telegramUrl!.trim() : '';
  const buttonClass =
    'inline-flex items-center gap-3 px-5 py-2 rounded-xl bg-gradient-to-b from-[#45C0FF] to-[#1289D9] hover:from-[#57C8FF] hover:to-[#0E79C2] text-white shadow-[0_3px_10px_rgba(18,137,217,0.45)] active:scale-[0.99] transition-all cursor-pointer';
  const buttonInner = (
    <>
      <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M21.4 4.3L3.1 11.4c-.7.3-.7 1.3.1 1.5l4.6 1.4 1.8 5.4c.2.7 1.1.9 1.6.4l2.5-2.5 4.7 3.4c.6.4 1.4.1 1.6-.6l3-14.9c.2-.9-.7-1.9-1.6-1.6z"
            fill="#1C93E3"
          />
        </svg>
      </span>
      <span className="text-left leading-tight">
        <span className="block text-[13.5px] sm:text-[14.5px] font-bold">
          Join our Telegram Channel
        </span>
        <span className="block text-[12px] font-medium text-white/95">
          For Instant Alerts
        </span>
      </span>
    </>
  );

  return (
    <div className="space-y-2.5 mt-1 sm:px-5 lg:px-7">
      {/* Dark slate bar with sky-blue Telegram button */}
      <div className="bg-[#2E3E50] py-3 px-4 flex justify-center sm:rounded-[2px]">
        {safeTelegramUrl ? (
          <a
            href={safeTelegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass}
          >
            {buttonInner}
          </a>
        ) : (
          <button type="button" onClick={onJoinTelegram} className={buttonClass}>
            {buttonInner}
          </button>
        )}
      </div>

      {/* Latest Movies section heading bar */}
      <div className="bg-[#2E3E50] px-4 py-2 flex items-center justify-between gap-3 sm:rounded-[2px]">
        <h2 className="text-white text-[18px] sm:text-[19px] font-semibold flex items-center gap-2 min-w-0 truncate">
          <Flame className="w-5 h-5 fill-white text-white shrink-0" aria-hidden="true" />
          <span className="truncate">{sectionTitle}</span>
        </h2>

        {isFiltered && (
          <button
            type="button"
            onClick={onClearFilter}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Show All</span>
          </button>
        )}
      </div>
    </div>
  );
}
