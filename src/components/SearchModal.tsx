import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PosterItem } from '../types/media';
import { PosterCard } from './PosterCard';

interface SearchModalProps {
  open: boolean;
  initialQuery?: string;
  items: PosterItem[];
  onClose: () => void;
  onOpenItem: (item: PosterItem) => void;
}

export function SearchModal({ open, initialQuery = '', items, onClose, onOpenItem }: SearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, initialQuery, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matches = q
    ? items.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.channelName.toLowerCase().includes(q) ||
          m.synopsis.toLowerCase().includes(q)
      )
    : items.slice(0, 6);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-3 pt-12 sm:pt-16"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search Tvboss24.com"
    >
      <div
        className="w-full max-w-2xl bg-white rounded-xl overflow-hidden shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#2E3E50] px-4 py-3 flex items-center gap-3">
          <Search className="w-5 h-5 text-white/80 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="সিরিয়াল, নাটক, মুভি বা চ্যানেলের নাম লিখুন..."
            className="w-full bg-transparent text-white placeholder:text-white/65 text-[15px] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded border border-white/40 text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-[70vh] overflow-y-auto">
          {matches.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-600">
              কোনো ফলাফল পাওয়া যায়নি। অন্য নাম দিয়ে চেষ্টা করুন।
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {matches.map((item) => (
                <PosterCard
                  key={item.id}
                  item={item}
                  onOpen={(selected) => {
                    onOpenItem(selected);
                    onClose();
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
