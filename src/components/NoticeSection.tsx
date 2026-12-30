import { Smartphone } from 'lucide-react';
import { CATEGORY_PILLS } from '../data/catalog';
import { SiteSettings } from '../types/media';
import { DEFAULT_NOTICE_HEADLINE } from '../utils/storage';

interface NoticeSectionProps {
  settings: SiteSettings;
  showAdultCategory: boolean;
  activeCategory: string | null;
  showCategoryPills?: boolean;
  onToggleAdult: () => void;
  onSelectCategory: (id: string | null) => void;
  onCopyPhone: (phone: string) => void;
}

export function NoticeSection({
  settings,
  showAdultCategory,
  activeCategory,
  showCategoryPills = true,
  onToggleAdult,
  onSelectCategory,
  onCopyPhone,
}: NoticeSectionProps) {
  const visiblePills = CATEGORY_PILLS.filter((pill) => (pill.isAdult ? showAdultCategory : true));
  const customHeadline = settings.noticeHeadline?.trim();
  const isDefaultHeadline = !customHeadline || customHeadline === DEFAULT_NOTICE_HEADLINE;

  return (
    <section className={`bg-white pt-3 ${showCategoryPills ? 'pb-4' : 'pb-2'} px-3 sm:px-6 lg:px-8`}>
      <div className="max-w-[1320px] mx-auto text-center">
        {/* Multi-colored Bengali headline — switches seamlessly to admin-edited headline */}
        {isDefaultHeadline ? (
          <h1 className="text-[17px] sm:text-[20px] lg:text-[21px] xl:text-[23px] font-bold leading-[1.48] tracking-tight">
            <span className="text-[#E60099]">স্টার জলসা</span>
            <span className="text-slate-900">, </span>
            <span className="text-[#E60000]">জি বাংলা</span>
            <span className="text-slate-900">, </span>
            <span className="text-[#6B4200]">কালার্স বাংলা</span>
            <span className="text-slate-900">, </span>
            <span className="text-[#9B26B6]">সান বাংলা</span>
            <span className="text-slate-900">, </span>
            <span className="text-[#F57C00]">এন্টার 10 বাংলার</span>{' '}
            <span className="text-[#0284C7]">নাটক</span>{' '}
            <span className="text-slate-900">পেতে</span>{' '}
            <span className="text-[#1B8A2F]">আমাদের সাথে</span>{' '}
            <span className="text-[#E60099]">যোগাযোগ করুন !</span>
          </h1>
        ) : (
          <h1 className="text-[17px] sm:text-[20px] lg:text-[21px] xl:text-[23px] font-bold leading-[1.48] tracking-tight text-[#2E3E50]">
            {customHeadline}
          </h1>
        )}

        {settings.customNoticeText.trim() && (
          <p className="mt-1 text-[14px] sm:text-[16px] font-semibold text-[#1E3A8A]">
            {settings.customNoticeText}
          </p>
        )}

        {/* Monthly charge + phone number + payment methods on one sleek line on desktop */}
        <p className="mt-1 text-[16px] sm:text-[18px] lg:text-[20px] font-bold leading-[1.42] tabular-nums">
          <span className="text-[#0055CC]">মাসিক চার্জ মাত্র</span>{' '}
          <span className="text-[#D90429]">{settings.monthlyPrice}</span>{' '}
          <span className="inline-block sm:inline">
            <button
              type="button"
              onClick={() => onCopyPhone(settings.primaryPhone)}
              className="text-[#A80000] hover:underline cursor-pointer"
            >
              ({settings.primaryPhone})
            </button>{' '}
            <span className="text-[#EA580C]">({settings.paymentMethods})</span>
          </span>
        </p>

        {/* Compact single-row horizontal red-bordered emergency contact pill */}
        <div className="mt-2.5 flex justify-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full border-[1.5px] border-[#E11D48] bg-white px-4 sm:px-5 py-1.5 shadow-[0_1px_8px_rgba(225,29,72,0.12)] max-w-full">
            <span className="text-[14px] sm:text-[16px] font-bold leading-snug whitespace-nowrap">
              <span className="mr-1" aria-hidden="true">🚨</span>
              <span className="text-[#E60000]">জরুরী</span>{' '}
              <span className="text-[#7C3AED]">প্রয়োজনে</span>{' '}
              <span className="text-[#16A34A]">যোগাযোগ</span>{' '}
              <span className="text-[#F97316]">করুন:</span>
            </span>
            <span className="text-[14px] sm:text-[16px] font-bold text-[#16A34A] whitespace-nowrap">
              (WhatsApp) (Imo)
            </span>
            <button
              type="button"
              onClick={() => onCopyPhone(settings.emergencyPhone || settings.primaryPhone)}
              className="inline-flex items-center gap-1 text-[14px] sm:text-[16px] font-bold tabular-nums text-[#0066CC] hover:underline cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
              <span>{settings.emergencyPhone || settings.primaryPhone}</span>
            </button>
          </div>
        </div>

        {/* Amber 18+ hide/show toggle button */}
        <div className="mt-4 mb-3.5 flex justify-center">
          <button
            type="button"
            onClick={onToggleAdult}
            className="px-6 py-2 rounded-md bg-[#E5AC4E] hover:bg-[#D49B3E] active:scale-[0.99] text-white text-[17px] sm:text-[19px] font-semibold shadow-sm transition-all cursor-pointer"
          >
            18+ ছবি লুকাও / দেখাও
          </button>
        </div>

        {/* Dark slate capsule category pills cloud — wider balanced rows on desktop */}
        {showCategoryPills && (
          <div className="max-w-[1160px] mx-auto flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
            {visiblePills.map((pill) => {
              const isActive = activeCategory === pill.id;
              return (
                <a
                  key={pill.id}
                  href={isActive ? '/' : `/category/${pill.id}`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      onSelectCategory(isActive ? null : pill.id);
                    }
                  }}
                  className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full text-[12.5px] sm:text-[13.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#E61E1E] text-white shadow-sm'
                      : 'bg-[#2C3E50] hover:bg-[#1E2B37] text-white'
                  }`}
                >
                  {pill.label}
                </a>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
