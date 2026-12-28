import { FormEvent, useState } from 'react';
import { Menu, Search } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  onOpenDrawer: () => void;
  onOpenSearch: (initialQuery?: string) => void;
  onGoHome: () => void;
}

export function Header({ onOpenDrawer, onOpenSearch, onGoHome }: HeaderProps) {
  const [desktopQuery, setDesktopQuery] = useState('');

  const handleDesktopSubmit = (e: FormEvent) => {
    e.preventDefault();
    onOpenSearch(desktopQuery.trim());
  };

  return (
    <header className="sticky top-0 z-40 bg-[#2E3E50] border-b border-[#1E2B38] shadow-md">
      {/* Mobile Header: Hamburger (left) · Logo (center) · Search icon (right) */}
      <div className="md:hidden px-3 h-[58px] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Open menu"
          className="w-10 h-9 rounded-[3px] border border-white/85 flex items-center justify-center text-white hover:bg-white/10 active:bg-white/20 transition-colors cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5 stroke-[2.2]" />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded px-1"
          aria-label="Tvboss24.com Home"
        >
          <BrandLogo size="header" />
        </button>

        <button
          type="button"
          onClick={() => onOpenSearch('')}
          aria-label="Search"
          className="w-10 h-9 rounded-[3px] border border-white/85 flex items-center justify-center text-white hover:bg-white/10 active:bg-white/20 transition-colors cursor-pointer shrink-0"
        >
          <Search className="w-5 h-5 stroke-[2.2]" />
        </button>
      </div>

      {/* Desktop Header: Logo (left) · Inline Search bar + Menu button (right) */}
      <div className="hidden md:flex max-w-[1440px] mx-auto px-5 lg:px-7 h-[58px] items-center justify-between gap-4">
        <button
          type="button"
          onClick={onGoHome}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded px-1 shrink-0"
          aria-label="Tvboss24.com Home"
        >
          <BrandLogo size="header" />
        </button>

        <div className="flex items-center gap-2.5">
          <form onSubmit={handleDesktopSubmit} className="flex items-center">
            <input
              type="text"
              value={desktopQuery}
              onChange={(e) => setDesktopQuery(e.target.value)}
              placeholder="Search here.."
              aria-label="Search movies or serials"
              className="w-[240px] lg:w-[290px] h-9 px-3 rounded-l-[3px] bg-white text-slate-900 placeholder:text-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#1289D9]"
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-r-[3px] bg-[#1F2A36] hover:bg-[#161E27] border border-white/20 border-l-0 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              Search
            </button>
          </form>

          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Open menu"
            className="w-9 h-9 rounded-[3px] border border-white/60 flex items-center justify-center text-white hover:bg-white/10 active:bg-white/20 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-4 h-4 stroke-[2.2]" />
          </button>
        </div>
      </div>
    </header>
  );
}
