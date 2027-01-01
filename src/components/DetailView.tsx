import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Camera,
  Check,
  Clapperboard,
  ExternalLink,
  Info,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Share2,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { AdSettings, EpisodeEntry, PosterItem, SiteSettings } from '../types/media';
import { DOWNLOAD_OPTIONS, SERVERS } from '../data/catalog';
import { compressImageFile, isSafeHttpUrl } from '../utils/storage';
import { NoticeSection } from './NoticeSection';
import { PosterCard } from './PosterCard';
import { AdSlot } from './AdSlot';

interface DetailViewProps {
  item: PosterItem;
  recentPosts: PosterItem[];
  related: PosterItem[];
  settings: SiteSettings;
  showAdultCategory: boolean;
  watchlistIds: string[];
  hasCustomThumbnail: boolean;
  canEditThumbnail?: boolean;
  ads?: AdSettings;
  onBack: () => void;
  onOpenItem: (item: PosterItem) => void;
  onToggleSave: (id: string) => void;
  onToggleAdult: () => void;
  onCopyPhone: (phone: string) => void;
  onJoinTelegram: () => void;
  onUploadThumbnail: (id: string, dataUrl: string) => void;
  onResetThumbnail: (id: string) => void;
}

const fmtSec = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

interface DownloadGroup {
  id: string;
  pillTitle: string;
  links: { label: string; url?: string; resolution: string; size: string }[];
}

export function DetailView({
  item,
  recentPosts,
  related,
  settings,
  showAdultCategory,
  watchlistIds,
  hasCustomThumbnail,
  canEditThumbnail = false,
  ads,
  onBack,
  onOpenItem,
  onToggleSave,
  onToggleAdult,
  onCopyPhone,
  onJoinTelegram,
  onUploadThumbnail,
  onResetThumbnail,
}: DetailViewProps) {
  const thumbInputRef = useRef<HTMLInputElement>(null);
  const serverList =
    item.customServers && item.customServers.length > 0 ? item.customServers : SERVERS;
  const downloadList =
    item.customDownloads && item.customDownloads.length > 0
      ? item.customDownloads
      : DOWNLOAD_OPTIONS;

  const [activeServerId, setActiveServerId] = useState(serverList[0].id);
  const [selectedEp, setSelectedEp] = useState<EpisodeEntry>(item.episodes[0]);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [copied, setCopied] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [posterError, setPosterError] = useState(false);
  const [screenshotError, setScreenshotError] = useState(false);

  // YouTube-style Pre-Roll Ad state
  const [adActive, setAdActive] = useState(false);
  const [adCountdown, setAdCountdown] = useState(5);
  const [adCompleted, setAdCompleted] = useState(false);
  const [adMuted, setAdMuted] = useState(true);
  const [pendingStreamUrl, setPendingStreamUrl] = useState<string | null>(null);

  // Auto-hide player overlays while video is actively playing
  const [showControls, setShowControls] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  const isSaved = watchlistIds.includes(item.id);
  const activeServer = serverList.find((s) => s.id === activeServerId) ?? serverList[0];

  const skipDelay = Math.min(30, Math.max(1, Number(ads?.preRollSkipSec) || 5));
  const repeatIntervalSec = Math.max(0, (Number(ads?.preRollRepeatMinutes) || 0) * 60);
  const lastMidRollSlotRef = useRef(0);

  const preRollSponsorUrl = isSafeHttpUrl(ads?.preRollClickUrl)
    ? ads!.preRollClickUrl!.trim()
    : isSafeHttpUrl(ads?.directLinkUrl)
      ? ads!.directLinkUrl!.trim()
      : '';
  const hasPreRollContent = Boolean(
    ads?.enabled &&
      ads?.preRollEnabled &&
      (ads.preRollAdCode?.trim() || isSafeHttpUrl(ads.preRollVideoUrl) || preRollSponsorUrl)
  );

  useEffect(() => {
    setSelectedEp(item.episodes[0]);
    setActiveServerId(serverList[0].id);
    setPlayerOpen(false);
    setIsPlaying(false);
    setHasEnded(false);
    setElapsed(0);
    setDownloadNote(null);
    setPosterError(false);
    setScreenshotError(false);
    setAdActive(false);
    setAdCompleted(false);
    setPendingStreamUrl(null);
    lastMidRollSlotRef.current = 0;
  }, [item]);

  const revealControlsBriefly = () => {
    setShowControls(true);
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (isPlaying && !hasEnded) {
      hideTimerRef.current = window.setTimeout(() => {
        setShowControls(false);
      }, 2200);
    }
  };

  useEffect(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (!isPlaying || hasEnded) {
      setShowControls(true);
      return;
    }
    setShowControls(false);
    return () => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [isPlaying, hasEnded]);

  // Pre-Roll Skip Ad countdown timer
  useEffect(() => {
    if (!adActive || adCountdown <= 0) return;
    const t = window.setTimeout(() => {
      setAdCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [adActive, adCountdown]);

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 1;
        if (next >= selectedEp.durationSec) {
          setIsPlaying(false);
          setHasEnded(true);
          return selectedEp.durationSec;
        }
        if (hasPreRollContent && repeatIntervalSec > 0) {
          const slot = Math.floor(next / repeatIntervalSec);
          if (slot > lastMidRollSlotRef.current && slot > 0) {
            lastMidRollSlotRef.current = slot;
            setIsPlaying(false);
            setPendingStreamUrl(null);
            setAdCountdown(skipDelay);
            setAdActive(true);
          }
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, selectedEp.durationSec, hasPreRollContent, repeatIntervalSec, skipDelay]);

  // Allow Escape key to close player modal or navigate back
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (playerOpen) {
          setIsPlaying(false);
          setAdActive(false);
          setPlayerOpen(false);
        } else {
          onBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playerOpen, onBack]);

  const finishPreRollAndProceed = () => {
    setAdActive(false);
    setAdCompleted(true);
    if (pendingStreamUrl) {
      const target = pendingStreamUrl;
      setPendingStreamUrl(null);
      window.open(target, '_blank', 'noopener,noreferrer');
    } else {
      setIsPlaying(true);
    }
  };

  const handleOpenStreamWithAd = (url: string) => {
    if (hasPreRollContent && !adCompleted) {
      setPlayerOpen(true);
      setIsPlaying(false);
      setPendingStreamUrl(url);
      setAdCountdown(skipDelay);
      setAdActive(true);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleLaunchPlayer = () => {
    if (isSafeHttpUrl(activeServer.url)) {
      handleOpenStreamWithAd(activeServer.url!);
      return;
    }
    setPlayerOpen(true);
    if (hasPreRollContent && !adCompleted) {
      setPendingStreamUrl(null);
      setAdCountdown(skipDelay);
      setAdActive(true);
      return;
    }
    setIsPlaying(true);
  };

  const handleTogglePlay = () => {
    if (hasEnded) {
      setElapsed(0);
      setHasEnded(false);
      setIsPlaying(true);
      return;
    }
    if (!isPlaying && hasPreRollContent && !adCompleted) {
      setPendingStreamUrl(null);
      setAdCountdown(skipDelay);
      setAdActive(true);
      return;
    }
    setIsPlaying((p) => !p);
  };

  const handleSkip = (delta: number) => {
    setHasEnded(false);
    setElapsed((prev) => Math.max(0, Math.min(selectedEp.durationSec, prev + delta)));
  };

  const handleClosePlayer = () => {
    setAdActive(false);
    setPendingStreamUrl(null);
    setIsPlaying(false);
    setPlayerOpen(false);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleCopy = () => {
    navigator.clipboard
      ?.writeText(`${window.location.origin}/watch/${encodeURIComponent(item.slug)}`)
      .catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleThumbChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await compressImageFile(file, 600, 0.82);
      onUploadThumbnail(item.id, dataUrl);
    } catch {
      // ignore invalid image
    }
  };

  const playerThumb = item.thumbnail || item.image || '';

  // Build glossy red Download Link groups (prefer admin-configured downloadGroups, else fallback)
  const downloadGroups = useMemo<DownloadGroup[]>(() => {
    if (item.downloadGroups && item.downloadGroups.length > 0) {
      return item.downloadGroups.map((grp) => {
        const sizeMatch = grp.title.match(/\(([^)]+)\)/);
        const resMatch = grp.title.match(/(\d{3,4}p|4K|HD)/i);
        return {
          id: grp.id,
          pillTitle: grp.title.trim() || 'Download Link',
          links: grp.links.map((lnk) => ({
            label: lnk.label.trim() || '1 Click Download Links (All Time Work)',
            url: lnk.url,
            resolution: resMatch?.[1] || item.quality,
            size: sizeMatch?.[1] || '',
          })),
        };
      });
    }

    const hasCustomUrls = downloadList.some((d) => isSafeHttpUrl(d.url));
    if (hasCustomUrls) {
      return downloadList.map((opt) => ({
        id: opt.id,
        pillTitle: `Download Link ${opt.resolution || opt.label} (${opt.size})`,
        links: [
          {
            label: opt.label || '1 Click Download Links (All Time Work)',
            url: opt.url,
            resolution: opt.resolution,
            size: opt.size,
          },
          {
            label: 'High Speed Download Links (Gdrive)',
            url: opt.url,
            resolution: opt.resolution,
            size: opt.size,
          },
          {
            label: 'Extra Multiple Download Link',
            url: opt.url,
            resolution: opt.resolution,
            size: opt.size,
          },
        ],
      }));
    }

    const opt720 = downloadList.find((d) => d.resolution.includes('720')) ?? downloadList[1] ?? downloadList[0];
    const opt480 = downloadList.find((d) => d.resolution.includes('480')) ?? downloadList[0];

    return [
      {
        id: 'grp-720',
        pillTitle: `Download Link 720p (${opt720?.size || '1.2GB'})`,
        links: [
          { label: '1 Click Download Links (All Time Work)', url: opt720?.url, resolution: '720p', size: opt720?.size || '1.2GB' },
          { label: 'High Speed Download Links (Gdrive)', url: opt720?.url, resolution: '720p', size: opt720?.size || '1.2GB' },
          { label: 'Extra Multiple Download Link', url: opt720?.url, resolution: '720p', size: opt720?.size || '1.2GB' },
        ],
      },
      {
        id: 'grp-480',
        pillTitle: `Download Link 480p (${opt480?.size || '600MB'})`,
        links: [
          { label: '1 Click Download Links (All Time Work)', url: opt480?.url, resolution: '480p', size: opt480?.size || '600MB' },
          { label: 'High Speed Download Links (Gdrive)', url: opt480?.url, resolution: '480p', size: opt480?.size || '600MB' },
          { label: 'Extra Multiple Download Link', url: opt480?.url, resolution: '480p', size: opt480?.size || '600MB' },
        ],
      },
    ];
  }, [downloadList]);

  // Contact sheet timestamps evenly spaced across duration
  const sheetFrames = useMemo(() => {
    const total = Math.max(600, item.durationSec || 7325);
    const positions = ['object-left-top', 'object-center', 'object-right-top', 'object-top', 'object-bottom', 'object-center'];
    const filters = [
      'brightness-95 contrast-105',
      'brightness-90 saturate-110 contrast-110',
      'brightness-100 contrast-105',
      'brightness-95 saturate-95 contrast-105',
      'brightness-85 contrast-115',
      'brightness-95 contrast-110',
    ];
    return [0.08, 0.21, 0.36, 0.51, 0.67, 0.83].map((ratio, idx) => ({
      time: fmtSec(total * ratio),
      pos: positions[idx],
      filter: filters[idx],
    }));
  }, [item.durationSec]);

  const fileNameText = item.mediaFileName?.trim() || `${item.slug}.mkv`;
  const fileSizeText =
    item.mediaFileSize?.trim() || downloadList[1]?.size || downloadList[0]?.size || '1.2 GB';
  const resolutionText =
    item.mediaResolution?.trim() ||
    (item.quality.includes('1080')
      ? '1920x1080'
      : item.quality.includes('720')
        ? '1280x720'
        : '854x480');

  const handleLinkClick = (label: string, resolution: string, size: string, url?: string) => {
    if (isSafeHttpUrl(url)) {
      handleOpenStreamWithAd(url!);
      return;
    }
    const sizePart = size ? ` (${size})` : '';
    setDownloadNote(
      `${item.shortTitle} — ${resolution}${sizePart} · ${label}। অ্যাডমিন প্যানেল থেকে এই পোস্টটি এডিট করে আসল ডাউনলোড লিংক যুক্ত করতে পারবেন।`
    );
  };

  return (
    <div className="bg-white min-h-[75vh] pb-8">
      {/* Top Telegram Join Banner (matching reference detail page) */}
      <div className="bg-[#2E3E50] py-2.5 px-4 flex justify-center">
        {isSafeHttpUrl(settings.telegramUrl) ? (
          <a
            href={settings.telegramUrl.trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 px-5 py-1.5 rounded-xl bg-gradient-to-b from-[#45C0FF] to-[#1289D9] hover:from-[#57C8FF] hover:to-[#0E79C2] text-white shadow-[0_3px_10px_rgba(18,137,217,0.42)] active:scale-[0.99] transition-all cursor-pointer"
          >
            <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M21.4 4.3L3.1 11.4c-.7.3-.7 1.3.1 1.5l4.6 1.4 1.8 5.4c.2.7 1.1.9 1.6.4l2.5-2.5 4.7 3.4c.6.4 1.4.1 1.6-.6l3-14.9c.2-.9-.7-1.9-1.6-1.6z"
                  fill="#1C93E3"
                />
              </svg>
            </span>
            <span className="text-left leading-tight">
              <span className="block text-[13px] font-bold">Join our Telegram Channel</span>
              <span className="block text-[11px] font-medium text-white/95">For Instant Alerts</span>
            </span>
          </a>
        ) : (
          <button
            type="button"
            onClick={onJoinTelegram}
            className="inline-flex items-center gap-2.5 px-5 py-1.5 rounded-xl bg-gradient-to-b from-[#45C0FF] to-[#1289D9] hover:from-[#57C8FF] hover:to-[#0E79C2] text-white shadow-[0_3px_10px_rgba(18,137,217,0.42)] active:scale-[0.99] transition-all cursor-pointer"
          >
            <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M21.4 4.3L3.1 11.4c-.7.3-.7 1.3.1 1.5l4.6 1.4 1.8 5.4c.2.7 1.1.9 1.6.4l2.5-2.5 4.7 3.4c.6.4 1.4.1 1.6-.6l3-14.9c.2-.9-.7-1.9-1.6-1.6z"
                  fill="#1C93E3"
                />
              </svg>
            </span>
            <span className="text-left leading-tight">
              <span className="block text-[13px] font-bold">Join our Telegram Channel</span>
              <span className="block text-[11px] font-medium text-white/95">For Instant Alerts</span>
            </span>
          </button>
        )}
      </div>

      {/* Bengali Notice Header + 18+ Toggle (compact, without category pills cloud) */}
      <NoticeSection
        settings={settings}
        showAdultCategory={showAdultCategory}
        activeCategory={null}
        showCategoryPills={false}
        onToggleAdult={onToggleAdult}
        onSelectCategory={() => onBack()}
        onCopyPhone={onCopyPhone}
      />

      {/* Detail layout: Desktop = 2-col (Main + Recent Posts sidebar) + Thank You below; Mobile = Main -> Thank You -> Recent Posts */}
      <div className="max-w-[1160px] mx-auto px-2.5 sm:px-5 pt-2">
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-4 items-start">
          <div className="order-1 lg:col-span-8 lg:col-start-1 lg:row-start-1 space-y-3 min-w-0">
            {/* Dark Slate Title Bar with Clapperboard Icon */}
            <div className="bg-gradient-to-r from-[#263646] via-[#2F4356] to-[#243444] text-white px-3.5 py-2.5 rounded-[3px] shadow-sm flex items-start gap-2.5">
              <Clapperboard className="w-5 h-5 mt-0.5 shrink-0 text-white" aria-hidden="true" />
              <h1 className="text-[15.5px] sm:text-[18px] font-bold leading-snug tracking-tight">
                {item.title}
              </h1>
            </div>

            {/* Date Bar + Compact Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 bg-[#2E3E50] text-white px-3 py-1.5 rounded-[3px] text-[12px] sm:text-[13px] font-semibold shadow-sm">
                <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">{item.date}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>হোম</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSave(item.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer transition-colors ${
                    isSaved
                      ? 'bg-[#E61E1E] border-[#E61E1E] text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                  <span>{isSaved ? 'Saved' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'Copied' : 'Share'}</span>
                </button>
              </div>
            </div>

            {/* Main Framed Content Box: Large Clean Poster + Camera Screenshot Section + Glossy Download Links */}
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-[4px] p-3 sm:p-5 space-y-5 shadow-[0_1px_4px_rgba(15,23,42,0.05)]">
              {/* Centered Large Clean Poster Image (matching Screenshot 3) */}
              <div className="flex flex-col items-center justify-center">
                <button
                  type="button"
                  onClick={handleLaunchPlayer}
                  title="ক্লিক করে অনলাইন প্রিভিউ / প্লেয়ার চালু করুন"
                  className="group relative w-full max-w-[430px] rounded-[6px] overflow-hidden bg-slate-900 shadow-md border border-slate-300/70 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E3E50]"
                >
                  {playerThumb && !posterError ? (
                    <img
                      src={playerThumb}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() => setPosterError(true)}
                      className="w-full h-auto max-h-[540px] object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="aspect-[4/3] w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#2C3E50] to-[#0F172A] text-white p-6 text-center">
                      <Clapperboard className="w-12 h-12 mb-2 text-white/70" />
                      <span className="font-bold text-lg">{item.shortTitle}</span>
                    </div>
                  )}
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/25 transition-colors">
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E61E1E] text-white text-sm font-bold shadow-xl">
                      <Play className="w-4 h-4 fill-current" />
                      <span>Play Preview</span>
                    </span>
                  </span>
                </button>

                {canEditThumbnail && (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      ref={thumbInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleThumbChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => thumbInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{hasCustomThumbnail ? 'থাম্বনেইল পরিবর্তন' : 'থাম্বনেইল আপলোড'}</span>
                    </button>
                    {hasCustomThumbnail && (
                      <button
                        type="button"
                        onClick={() => onResetThumbnail(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>রিসেট</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Stylized Camera "Screenshot" Badge Banner (matching Screenshot 4) */}
              <div className="pt-2 flex justify-center">
                <div className="relative inline-flex items-center gap-3 px-7 sm:px-9 py-2.5 rounded-xl bg-gradient-to-b from-[#334659] to-[#1F2D3B] text-white shadow-md border border-[#1E293B]">
                  <span
                    aria-hidden="true"
                    className="hidden sm:block absolute -top-2.5 left-12 w-12 h-3 rounded-t-md bg-[#2F4154] border-t border-x border-[#1E293B]"
                  />
                  <Camera className="w-6 h-6 sm:w-7 sm:h-7 text-white/90 shrink-0" aria-hidden="true" />
                  <span className="text-[22px] sm:text-[26px] font-bold tracking-wide leading-none">
                    Screenshot
                  </span>
                </div>
              </div>

              {/* MPC-HC Style Screenshot Contact Sheet Grid or Uploaded Screenshot Image */}
              <div className="bg-[#E5E7EB] border border-slate-300 rounded-[4px] p-2.5 sm:p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-3 px-1">
                  <div className="text-[10.5px] sm:text-[11.5px] font-mono text-slate-800 leading-snug space-y-0.5 min-w-0">
                    <p className="truncate">
                      <span className="font-semibold">File Name:</span> {fileNameText}
                    </p>
                    <p>
                      <span className="font-semibold">File Size:</span> {fileSizeText}
                    </p>
                    <p>
                      <span className="font-semibold">Resolution:</span> {resolutionText}
                    </p>
                    <p>
                      <span className="font-semibold">Duration:</span> {selectedEp.duration}
                    </p>
                  </div>
                  <span className="font-display font-black text-[18px] sm:text-[24px] tracking-tight text-slate-500/45 select-none shrink-0">
                    MPC-HC
                  </span>
                </div>

                {item.screenshotImage && !screenshotError ? (
                  <div className="w-full rounded-[3px] overflow-hidden border border-slate-400/50 bg-black">
                    <img
                      src={item.screenshotImage}
                      alt={`${item.shortTitle} screenshots`}
                      referrerPolicy="no-referrer"
                      onError={() => setScreenshotError(true)}
                      className="w-full h-auto object-contain"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                    {sheetFrames.map((frame, i) => (
                      <div
                        key={frame.time}
                        className="relative aspect-[16/9] bg-black rounded-[2px] overflow-hidden border border-slate-400/50"
                      >
                        {playerThumb && !posterError ? (
                          <img
                            src={playerThumb}
                            alt={`${item.shortTitle} screenshot ${i + 1}`}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover ${frame.pos} ${frame.filter}`}
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center text-white/40 text-xs font-mono">
                            Scene {i + 1}
                          </div>
                        )}
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-[2px] bg-black/75 text-white text-[9.5px] sm:text-[10.5px] font-mono leading-none tabular-nums">
                          {frame.time}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Adsterra Detail Banner (only when enabled) */}
              {ads?.enabled && (ads.detailBannerCode?.trim() || ads.topBannerCode?.trim()) && (
                <div className="space-y-3 pt-1">
                  <AdSlot
                    code={ads.detailBannerCode?.trim() || ads.topBannerCode}
                    height={105}
                    title="Detail Advertisement"
                  />
                </div>
              )}

              {/* Centered Glossy Red Download Link Groups (matching Screenshot 2) */}
              <div className="pt-2 pb-2 space-y-6 text-center">
                {downloadGroups.map((group) => (
                  <div key={group.id} className="space-y-2.5">
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          handleLinkClick(
                            group.links[0].label,
                            group.links[0].resolution,
                            group.links[0].size,
                            group.links[0].url
                          )
                        }
                        className="inline-flex items-center justify-center gap-2 px-5 sm:px-8 py-2 rounded-full bg-gradient-to-b from-[#FF3B5C] via-[#E11D48] to-[#9F1239] hover:from-[#FF4D6A] hover:to-[#881337] text-white text-[14px] sm:text-[16px] font-bold shadow-[0_3px_10px_rgba(225,29,72,0.45)] border border-[#FB7185]/60 active:scale-[0.99] transition-all cursor-pointer max-w-full"
                      >
                        <Zap className="w-4 h-4 text-[#FDE047] fill-[#FDE047] shrink-0" aria-hidden="true" />
                        <span className="truncate">{group.pillTitle}</span>
                        <Zap className="w-4 h-4 text-[#FDE047] fill-[#FDE047] shrink-0" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      {group.links.map((lnk, idx) => (
                        <button
                          key={`${group.id}-${idx}`}
                          type="button"
                          onClick={() =>
                            handleLinkClick(lnk.label, lnk.resolution, lnk.size, lnk.url)
                          }
                          className="text-[#1D4E89] hover:text-[#E11D48] hover:underline text-[13.5px] sm:text-[15px] font-bold leading-snug cursor-pointer transition-colors"
                        >
                          {lnk.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {downloadNote && (
                  <div className="mx-auto max-w-xl p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2 text-left">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{downloadNote}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Episodes List (when multiple episodes exist) */}
            {item.episodes.length > 1 && (
              <div className="border border-slate-200 rounded-[4px] overflow-hidden bg-white">
                <div className="bg-[#2E3E50] text-white px-3.5 py-2 font-semibold text-sm">
                  Episodes List
                </div>
                <div className="divide-y divide-slate-200">
                  {item.episodes.map((ep) => (
                    <div
                      key={ep.number}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                        ep.number === selectedEp.number
                          ? 'bg-[#E61E1E]/10 text-[#B91C1C] font-semibold'
                          : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEp(ep);
                          setElapsed(0);
                          if (isSafeHttpUrl(ep.url)) {
                            handleOpenStreamWithAd(ep.url!);
                          } else {
                            setPlayerOpen(true);
                            setIsPlaying(true);
                          }
                        }}
                        className="flex-1 text-left text-xs sm:text-sm line-clamp-1 cursor-pointer"
                      >
                        {ep.title}
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        {isSafeHttpUrl(ep.url) && (
                          <a
                            href={ep.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2E3E50] text-white text-[11px] font-semibold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </a>
                        )}
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          {ep.duration}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Mobile 2nd / Desktop directly under Download Box (EXACT same width, never extending outside): Telegram Link + "Thank You Visiting our Website Have A Good Day" */}
          <section className="order-2 lg:order-3 lg:col-span-8 lg:col-start-1 lg:row-start-2 min-w-0">
            <div className="mb-2.5 flex justify-center">
              {isSafeHttpUrl(settings.telegramUrl) ? (
                <a
                  href={settings.telegramUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 text-center text-[#1D4ED8] hover:text-[#E11D48] text-[13px] sm:text-[14.5px] font-semibold hover:underline cursor-pointer transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                  <span>Backup Serial Download Telegram Channel Click Now</span>
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onJoinTelegram}
                  className="inline-flex items-center justify-center gap-1.5 text-center text-[#1D4ED8] hover:text-[#E11D48] text-[13px] sm:text-[14.5px] font-semibold hover:underline cursor-pointer transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                  <span>Backup Serial Download Telegram Channel Click Now</span>
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="bg-gradient-to-b from-[#2F353C] via-[#1C2127] to-[#111519] text-white px-3.5 py-2 rounded-t-[3px] flex items-center gap-2 shadow-sm">
              <Monitor className="w-4 h-4 text-white/90 shrink-0" aria-hidden="true" />
              <h2 className="text-[13.5px] sm:text-[15px] font-semibold tracking-tight">
                Thank You Visiting our Website Have A Good Day
              </h2>
            </div>

            <div className="bg-white border border-t-0 border-slate-200 rounded-b-[4px] p-2.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
              {related.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {related.slice(0, 8).map((rel) => (
                    <PosterCard
                      key={rel.id}
                      item={rel}
                      onOpen={onOpenItem}
                      compact
                    />
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-500">
                  আরও পোস্ট যুক্ত করলে এখানে ৪×২ গ্রিডে ৮টি করে রিলেটেড পোস্ট দেখাবে।
                </p>
              )}
            </div>
          </section>

          {/* Mobile 3rd (below Thank You) / Desktop right sidebar (exactly like before): "Recent Posts" */}
          <aside className="order-3 lg:order-2 lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:row-span-2 space-y-2.5 min-w-0">
            <div className="bg-gradient-to-r from-[#263646] via-[#2F4356] to-[#243444] text-white px-3 py-2 rounded-[3px] shadow-sm flex items-center gap-2">
              <span className="px-1.5 py-0.5 rounded-[2px] bg-white text-[#263646] text-[10px] font-black tracking-wide leading-none">
                NEW
              </span>
              <h2 className="text-[15px] font-bold leading-none">Recent Posts</h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:gap-1.5">
              {recentPosts.slice(0, 12).map((rec) => (
                <PosterCard key={rec.id} item={rec} onOpen={onOpenItem} compact />
              ))}
            </div>
          </aside>
        </div>
      </div>

      {/* Inline On-Demand Preview Player Modal with Pre-Roll Skip Ad */}
      {playerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-2 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={item.title}
        >
          <div className="w-full max-w-[920px] rounded-xl overflow-hidden border-2 border-[#2E3E50] bg-black shadow-2xl">
            <div className="bg-[#1F2D3A] px-3 py-2 flex items-center justify-between gap-2 text-white">
              <span className="text-xs sm:text-sm font-semibold truncate">{selectedEp.title}</span>
              <button
                type="button"
                onClick={handleClosePlayer}
                aria-label="Close player"
                className="inline-flex items-center justify-center w-7 h-7 rounded bg-white/10 hover:bg-[#E61E1E] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              onMouseMove={() => {
                if (isPlaying && !adActive) revealControlsBriefly();
              }}
              onMouseLeave={() => {
                if (isPlaying && !adActive) setShowControls(false);
              }}
              onClick={() => {
                if (isPlaying && !adActive && !showControls) revealControlsBriefly();
              }}
              className="relative aspect-[16/9] flex flex-col justify-between p-3 sm:p-4 text-center"
            >
              {adActive ? (
                <>
                  {isSafeHttpUrl(ads?.preRollVideoUrl) ? (
                    <video
                      src={ads!.preRollVideoUrl!.trim()}
                      autoPlay
                      muted={adMuted}
                      playsInline
                      onEnded={finishPreRollAndProceed}
                      className="absolute inset-0 w-full h-full object-cover bg-black"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-[#0B0F14] flex items-center justify-center p-4 sm:p-6">
                      {ads?.preRollAdCode?.trim() ? (
                        <div className="w-full max-w-[680px]">
                          <AdSlot
                            code={ads.preRollAdCode}
                            height={210}
                            title="Pre-Roll Advertisement"
                          />
                        </div>
                      ) : (
                        <div className="space-y-2 text-center">
                          <span className="inline-block px-3 py-1 rounded-full bg-amber-400 text-slate-900 text-xs font-bold">
                            স্পনসরড বিজ্ঞাপন
                          </span>
                          <p className="text-white text-base sm:text-xl font-bold">
                            {ads?.preRollCtaLabel || 'Sponsored Offer'}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="relative z-20 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-black/75 text-white text-xs font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#FACC15]" />
                      <span>Ad · বিজ্ঞাপন</span>
                    </span>

                    {isSafeHttpUrl(ads?.preRollVideoUrl) && (
                      <button
                        type="button"
                        onClick={() => setAdMuted((m) => !m)}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-black/75 text-white border border-white/25 cursor-pointer"
                        aria-label={adMuted ? 'Unmute ad' : 'Mute ad'}
                      >
                        {adMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    )}
                  </div>

                  <div className="relative z-20 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        {preRollSponsorUrl && (
                          <a
                            href={preRollSponsorUrl}
                            target="_blank"
                            rel="noopener noreferrer sponsored"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1289D9] hover:bg-[#0E79C2] text-white text-xs sm:text-sm font-bold shadow-lg"
                          >
                            <span>{ads?.preRollCtaLabel || 'বিজ্ঞাপন দেখুন'}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>

                      {adCountdown > 0 ? (
                        <div className="px-4 py-2 rounded-md bg-black/85 border border-white/30 text-white text-xs sm:text-sm font-semibold tabular-nums">
                          Skip in {adCountdown}s
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={finishPreRollAndProceed}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white hover:bg-slate-100 text-slate-900 text-xs sm:text-sm font-bold shadow-lg cursor-pointer transition-transform active:scale-95"
                        >
                          <span>Skip Ad</span>
                          <SkipForward className="w-4 h-4 fill-current" />
                        </button>
                      )}
                    </div>

                    <div className="w-full h-1 bg-white/25 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#FACC15] transition-all duration-1000 linear"
                        style={{
                          width: `${Math.min(100, Math.round(((skipDelay - adCountdown) / skipDelay) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {playerThumb && (
                    <img
                      src={playerThumb}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                        isPlaying && !showControls ? 'opacity-100' : 'opacity-50'
                      } ${isPlaying ? 'animate-cinema-pan' : ''}`}
                    />
                  )}
                  <div
                    className={`absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/60 pointer-events-none transition-opacity duration-300 ${
                      !isPlaying || hasEnded || showControls ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  <div
                    className={`relative z-20 flex items-center justify-end transition-opacity duration-300 ${
                      !isPlaying || hasEnded || showControls
                        ? 'opacity-100'
                        : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <span className="px-2.5 py-1 rounded bg-black/65 text-white/90 text-xs font-mono shrink-0">
                      {activeServer.name} · {activeServer.quality}
                    </span>
                  </div>

                  <div
                    className={`relative z-10 flex flex-col items-center gap-3 my-auto py-2 transition-opacity duration-300 ${
                      !isPlaying || hasEnded || showControls
                        ? 'opacity-100'
                        : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    {hasEnded ? (
                      <div className="flex flex-col items-center gap-3 bg-black/70 border border-white/20 rounded-xl px-5 py-4">
                        <p className="text-white text-sm font-bold">ভিডিও শেষ হয়েছে</p>
                        <button
                          type="button"
                          onClick={handleTogglePlay}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E61E1E] hover:bg-[#C81818] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>আবার দেখুন</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        className="inline-flex items-center gap-3 px-7 py-3.5 rounded-full bg-gradient-to-b from-[#FF2A2A] to-[#C80E0E] hover:from-[#FF3D3D] hover:to-[#A80A0A] text-white shadow-[0_6px_28px_rgba(230,30,30,0.65)] ring-4 ring-white/20 cursor-pointer active:scale-95"
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="w-7 h-7 fill-current shrink-0" />
                            <span className="text-lg font-extrabold tracking-wide">বিরতি দিন</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-7 h-7 fill-current shrink-0" />
                            <span className="text-xl font-extrabold tracking-wide">PLAY</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div
                    className={`relative z-10 w-full space-y-1.5 transition-opacity duration-300 ${
                      !isPlaying || hasEnded || showControls
                        ? 'opacity-100'
                        : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 text-white text-xs font-mono tabular-nums">
                      <span>{fmtSec(elapsed)}</span>
                      <input
                        type="range"
                        min={0}
                        max={selectedEp.durationSec}
                        value={elapsed}
                        onChange={(e) => {
                          setHasEnded(false);
                          setElapsed(Number(e.target.value));
                        }}
                        className="w-full accent-[#E61E1E] cursor-pointer"
                        aria-label="Seek preview"
                      />
                      <span>{selectedEp.duration}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-white">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSkip(-10)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-mono cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>10s</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleTogglePlay}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
                        >
                          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          <span>{isPlaying ? 'Pause' : 'Play'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSkip(10)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-mono cursor-pointer"
                        >
                          <span>10s</span>
                          <RotateCw className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleClosePlayer}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#E61E1E]/90 hover:bg-[#E61E1E] text-white text-xs font-semibold cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>বন্ধ করুন</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
