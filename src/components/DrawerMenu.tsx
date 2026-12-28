import { useEffect } from 'react';
import { Bookmark, Home, X } from 'lucide-react';
import { CATEGORY_PILLS } from '../data/catalog';
import { InfoPageId } from '../types/media';
import { BrandLogo } from './BrandLogo';

interface DrawerMenuProps {
  open: boolean;
  showAdultCategory: boolean;
  activeCategory: string | null;
  watchlistCount: number;
  onClose: () => void;
  onGoHome: () => void;
  onSelectCategory: (id: string) => void;
  onOpenWatchlist: () => void;
  onOpenInfo: (page: InfoPageId) => void;
}

export function DrawerMenu({
  open,
  showAdultCategory,
  activeCategory,
  watchlistCount,
  onClose,
  onGoHome,
  onSelectCategory,
  onOpenWatchlist,
  onOpenInfo,
}: DrawerMenuProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const pills = CATEGORY_PILLS.filter((p) => (p.isAdult ? showAdultCategory : true));

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="fixed inset-0 bg-black/55" onClick={onClose} />

      <div className="relative z-10 w-[280px] max-w-[85vw] h-full bg-[#2E3E50] text-white shadow-2xl flex flex-col">
        <div className="h-[62px] px-4 flex items-center justify-between border-b border-white/15 shrink-0">
          <BrandLogo size="drawer" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="w-9 h-9 rounded border border-white/40 flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              onGoHome();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenWatchlist();
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/10 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Bookmark className="w-4 h-4" />
              <span>Saved List</span>
            </span>
            <span className="text-xs font-mono tabular-nums bg-white/15 px-2 py-0.5 rounded">
              {watchlistCount}
            </span>
          </button>

          <div className="pt-3 pb-1 px-3 text-[11px] font-semibold text-white/60 uppercase tracking-wider">
            Categories
          </div>

          {pills.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                onSelectCategory(pill.id);
                onClose();
              }}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                activeCategory === pill.id
                  ? 'bg-[#E61E1E] text-white font-semibold'
                  : 'text-white/90 hover:bg-white/10'
              }`}
            >
              {pill.label}
            </button>
          ))}

          <div className="pt-3 mt-3 border-t border-white/15 space-y-1">
            {(['about', 'dmca', 'privacy', 'contact'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onOpenInfo(id);
                  onClose();
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-sm text-white/80 hover:bg-white/10 capitalize cursor-pointer"
              >
                {id}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
