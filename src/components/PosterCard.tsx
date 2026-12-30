import { useState } from 'react';
import { Pin } from 'lucide-react';
import { PosterItem } from '../types/media';

interface PosterCardProps {
  item: PosterItem;
  onOpen: (item: PosterItem) => void;
  compact?: boolean;
  variant?: 'default' | 'compact' | 'related';
  showHoverDownload?: boolean;
}

function BroadcastArt({ item }: { item: PosterItem }) {
  const variant = item.graphic?.variant ?? 'plain';
  const bgFrom = item.graphic?.bgFrom ?? '#1E293B';
  const bgTo = item.graphic?.bgTo ?? '#0F172A';

  if (variant === 'sony-aath') {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-start pt-5 px-4 relative overflow-hidden"
        style={{ background: 'radial-gradient(circle at center, #DC2626 0%, #680707 58%, #1C0303 100%)' }}
      >
        <div className="w-full max-w-[140px] border-2 border-[#FDE047] rounded-lg overflow-hidden shadow-xl bg-black">
          <div className="bg-black py-1.5 text-center">
            <span className="text-white font-display font-black text-xl tracking-wider">SONY</span>
          </div>
          <div
            className="py-5 flex items-center justify-center relative"
            style={{ background: 'linear-gradient(135deg, #FF2A2A 0%, #990000 100%)' }}
          >
            <span className="text-white font-display font-black text-5xl italic drop-shadow-lg">S</span>
          </div>
          <div className="bg-black py-1.5 text-center">
            <span className="text-[#FACC15] font-bold text-xl">আট</span>
          </div>
        </div>
        <p className="mt-2 text-white/95 text-xs font-semibold tracking-wide">মন ভরানো বিনোদন</p>
      </div>
    );
  }

  if (variant === 'enterr10') {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-start pt-6 px-3 relative overflow-hidden"
        style={{ background: 'radial-gradient(circle at 50% 32%, #DC2626 0%, #520E0E 55%, #160606 100%)' }}
      >
        <div className="w-[140px] h-[140px] rounded-full border-4 border-white/25 bg-[#B91C1C]/70 flex flex-col items-center justify-center shadow-2xl">
          <span className="text-white/90 font-display font-black text-2xl italic tracking-tight">
            Enter10
          </span>
          <span className="text-white font-bold text-2xl -mt-1">বাংলা</span>
        </div>
        <div className="mt-3 w-full py-1.5 bg-[#1E6091]/85 text-center">
          <span className="text-white text-xs font-semibold tracking-wide">
            Download Now
          </span>
        </div>
      </div>
    );
  }

  if (variant === 'cartoon-pack') {
    return (
      <div className="w-full h-full grid grid-cols-2 grid-rows-2 relative overflow-hidden">
        <div className="bg-gradient-to-br from-[#FDE047] to-[#EA580C] flex items-center justify-center p-2">
          <span className="text-slate-900 font-black text-sm text-center leading-tight">গোপাল ভাঁড়</span>
        </div>
        <div className="bg-gradient-to-br from-[#38BDF8] to-[#1D4ED8] flex items-center justify-center p-2">
          <span className="text-white font-black text-sm text-center leading-tight">বাঁটুল দি গ্রেট</span>
        </div>
        <div className="bg-gradient-to-br from-[#4ADE80] to-[#166534] flex items-center justify-center p-2">
          <span className="text-white font-black text-sm text-center leading-tight">ঠাকুরমার ঝুলি</span>
        </div>
        <div className="bg-gradient-to-br from-[#F43F5E] to-[#881337] flex items-center justify-center p-2">
          <span className="text-white font-black text-sm text-center leading-tight">নন্টে ফন্টে</span>
        </div>
        <div className="absolute inset-x-0 top-[38%] flex justify-center">
          <span className="px-2.5 py-0.5 bg-white/95 rounded text-xs font-black shadow">
            <span className="text-[#16A34A]">Tvboss</span>
            <span className="text-[#DC2626]">24.com</span>
          </span>
        </div>
      </div>
    );
  }

  if (variant === 'cartoon-monthly') {
    return (
      <div className="w-full h-full bg-[#E5E7EB] p-2 grid grid-cols-2 grid-rows-3 gap-1.5 relative">
        <div className="rounded bg-[#F59E0B] flex items-center justify-center text-white font-bold text-[11px]">Toon Pack</div>
        <div className="rounded bg-white border border-slate-300 flex items-center justify-center text-[#DC2626] font-black text-[11px]">বাংলা কার্টুন</div>
        <div className="rounded bg-[#2563EB] flex items-center justify-center text-white font-bold text-[11px]">Kids HD</div>
        <div className="rounded bg-[#DC2626] flex items-center justify-center text-white font-black text-[11px] text-center px-1">এক ক্লিকে ডাউনলোড</div>
        <div className="rounded bg-[#10B981] flex items-center justify-center text-white font-bold text-[11px]">Stories</div>
        <div className="rounded bg-[#7C3AED] flex items-center justify-center text-white font-bold text-[11px]">Bonus Ep</div>
      </div>
    );
  }

  if (variant === 'weekly-pack') {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-start pt-6 px-3 text-center relative overflow-hidden"
        style={{ background: 'linear-gradient(180deg, #38BDF8 0%, #E0F2FE 55%, #1E3A8A 100%)' }}
      >
        <p className="text-[#0C4A6E] font-extrabold text-[15px] leading-snug">
          সাপ্তাহিক সকল বাংলা, হিন্দি, ইংলিশ ও চায়না কালেকশন
        </p>
        <span className="mt-2 px-2.5 py-0.5 rounded bg-[#0284C7] text-white text-[11px] font-bold">
          MP4 Mobile Pack
        </span>
      </div>
    );
  }

  return (
    <div
      className="w-full h-full flex items-center justify-center p-4"
      style={{ background: `linear-gradient(160deg, ${bgFrom} 0%, ${bgTo} 100%)` }}
    >
      <span className="text-white/90 font-display font-bold text-lg text-center">
        {item.channelName}
      </span>
    </div>
  );
}

export function PosterCard({
  item,
  onOpen,
  compact = false,
  variant: cardVariant,
  showHoverDownload = false,
}: PosterCardProps) {
  const [imgError, setImgError] = useState(false);
  const isRelated = cardVariant === 'related';
  const isCompact = compact || cardVariant === 'compact';

  const glowClass =
    item.glow === 'red'
      ? 'border-b-[3px] border-[#FF0000] shadow-[0_5px_12px_-2px_rgba(255,0,0,0.62)]'
      : 'border-b-[3px] border-[#0022FF] shadow-[0_5px_12px_-2px_rgba(0,40,255,0.62)]';

  const frameClass = isRelated
    ? 'aspect-[6/5] rounded-[8px]'
    : 'aspect-[3/4] rounded-[12px]';

  const variant = item.graphic?.variant;

  return (
    <a
      href={`/watch/${item.slug}`}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          onOpen(item);
        }
      }}
      className={`group relative block w-full ${frameClass} overflow-hidden bg-black text-left cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E3E50] ${glowClass}`}
    >
      {item.image && !imgError ? (
        <img
          src={item.image}
          alt={item.title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <BroadcastArt item={item} />
      )}

      {/* Channel branded overlay for Zee Bangla & Star Jalsha matching Screenshot 3 */}
      {variant === 'zee-bangla' && (
        <div className="absolute inset-x-0 top-[24%] flex items-center justify-center pointer-events-none">
          <span
            className="text-white font-display font-black text-3xl sm:text-4xl tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
          >
            ZEE<span className="font-bold text-2xl sm:text-3xl ml-0.5">বাংলা</span>
          </span>
        </div>
      )}

      {variant === 'star-jalsha' && (
        <div className="absolute inset-x-0 top-[44%] flex items-center justify-center pointer-events-none">
          <span
            className="text-white font-black text-xl sm:text-2xl tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
          >
            Star জলসা
          </span>
        </div>
      )}

      {variant === 'khelo-badge' && (
        <div className="absolute top-3 right-2.5 px-2 py-0.5 rounded bg-[#4C1D95]/90 border border-[#FACC15] pointer-events-none">
          <span className="text-[#FDE047] font-bold text-[12px]">খেলো বাংলা</span>
        </div>
      )}

      {variant === 'sultan-badge' && (
        <div className="absolute inset-x-0 top-2.5 flex justify-center pointer-events-none">
          <span className="px-2.5 py-0.5 rounded bg-black/75 border border-[#F59E0B] text-[#FDE047] font-bold text-[11px]">
            সুলতান সালাহউদ্দিন আইয়ুবি
          </span>
        </div>
      )}

      {/* Pinned-to-top badge */}
      {item.isPinned && (
        <span className="absolute top-2 left-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FACC15] text-slate-900 text-[10px] font-black tracking-wide shadow pointer-events-none">
          <Pin className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
          <span>PIN</span>
        </span>
      )}

      {/* Crisp NEW label matching Dadagiri screenshot */}
      {item.isNew && (
        <span className="absolute top-2 right-2 text-[11px] font-black tracking-wide text-[#FACC15] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] pointer-events-none">
          NEW
        </span>
      )}

      {/* Optional Download Now hover ribbon matching reference related posts grid */}
      {showHoverDownload && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center bg-gradient-to-r from-[#0B3C63]/85 via-[#0284C7]/90 to-[#0B3C63]/85 py-1.5 shadow-md">
          <span className="text-white text-[11px] sm:text-xs font-extrabold tracking-wide drop-shadow">
            Download Now
          </span>
        </div>
      )}

      {/* Deep black bottom scrim + bold centered white title overlay inside poster */}
      <div
        className={`absolute inset-x-0 bottom-0 ${isCompact ? 'h-[62%]' : isRelated ? 'h-[60%]' : 'h-[56%]'} bg-gradient-to-t from-black via-black/82 to-transparent pointer-events-none`}
      />

      <div className={`absolute inset-x-0 bottom-0 ${isCompact || isRelated ? 'p-1.5 sm:p-2' : 'p-2 sm:p-2.5'} text-center`}>
        <p
          className={`text-white font-semibold leading-[1.24] ${
            isCompact
              ? 'text-[10px] sm:text-[10.5px] line-clamp-4'
              : isRelated
                ? 'text-[10.5px] sm:text-[11px] line-clamp-3'
                : 'text-[12.5px] sm:text-[13px] lg:text-[12.5px] line-clamp-4'
          }`}
          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
        >
          {item.title}
        </p>
      </div>
    </a>
  );
}
