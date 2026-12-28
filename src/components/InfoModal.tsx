import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { InfoPageId, SiteSettings } from '../types/media';
import { isSafeHttpUrl } from '../utils/storage';

interface InfoModalProps {
  pageId: InfoPageId;
  settings: SiteSettings;
  onClose: () => void;
}

export function InfoModal({ pageId, settings, onClose }: InfoModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!pageId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pageId, onClose]);

  if (!pageId) return null;

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const titles: Record<Exclude<InfoPageId, null>, string> = {
    telegram: 'Join our Telegram Channel',
    about: 'About Tvboss24.com',
    dmca: 'DMCA Policy',
    privacy: 'Privacy Policy',
    contact: 'Contact Us',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md bg-white rounded-xl overflow-hidden shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#2E3E50] text-white px-4 py-3 flex items-center justify-between">
          <h2 className="text-base font-bold">{titles[pageId]}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded border border-white/40 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm text-slate-700 leading-relaxed">
          {pageId === 'telegram' && (
            <>
              <p>
                প্রতিদিনের স্টার জলসা, জি বাংলা, কালার্স বাংলা ও নতুন মুভির আপডেট সবার আগে পেতে আমাদের টেলিগ্রাম চ্যানেলে যুক্ত হন।
              </p>
              <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-slate-100 border border-slate-200 font-mono text-sm">
                <span className="truncate">{settings.telegramHandle}</span>
                <button
                  type="button"
                  onClick={() => copyText(settings.telegramHandle)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#1289D9] text-white text-xs font-sans font-semibold cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              {isSafeHttpUrl(settings.telegramUrl) && (
                <a
                  href={settings.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#1289D9] hover:bg-[#0E79C2] text-white font-semibold"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open Telegram Channel</span>
                </a>
              )}
            </>
          )}

          {pageId === 'about' && (
            <p>
              Tvboss24.com একটি মোবাইল-বান্ধব বাংলা টিভি সিরিয়াল, নাটক, কার্টুন ও মুভি ক্যাটালগ পোর্টাল ইন্টারফেস।
            </p>
          )}

          {pageId === 'dmca' && (
            <p>
              এই ডেমো সাইটে কোনো কপিরাইটযুক্ত ভিডিও বা জিপ ফাইল হোস্ট করা হয়নি। অ্যাডমিন প্যানেল থেকে যুক্ত করা লিংকসমূহ শুধুমাত্র আপনার ব্রাউজারে সংরক্ষিত থাকে।
            </p>
          )}

          {pageId === 'privacy' && (
            <p>
              আপনার সংরক্ষিত তালিকা, কাস্টম পোস্ট ও সেটিংস শুধুমাত্র আপনার ব্রাউজারের localStorage-এ সংরক্ষিত থাকে।
            </p>
          )}

          {pageId === 'contact' && (
            <div className="space-y-2 tabular-nums">
              <p>WhatsApp / Imo: <strong>{settings.emergencyPhone || settings.primaryPhone}</strong></p>
              <p>Bkash / Nagad: <strong>{settings.primaryPhone}</strong> ({settings.paymentMethods})</p>
              <p>Monthly Charge: <strong>{settings.monthlyPrice}</strong></p>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#2E3E50] text-white text-sm font-semibold hover:bg-[#1E2B37] cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
