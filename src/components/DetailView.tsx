import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Check,
  Download,
  ExternalLink,
  Info,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Server,
  Share2,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AdSettings, EpisodeEntry, PosterItem } from '../types/media';
import { DOWNLOAD_OPTIONS, SERVERS } from '../data/catalog';
import { compressImageFile, isSafeHttpUrl } from '../utils/storage';
import { PosterCard } from './PosterCard';
import { AdSlot, DirectLinkBanner } from './AdSlot';

interface DetailViewProps {
  item: PosterItem;
  related: PosterItem[];
  watchlistIds: string[];
  hasCustomThumbnail: boolean;
  canEditThumbnail?: boolean;
  ads?: AdSettings;
  onBack: () => void;
  onOpenItem: (item: PosterItem) => void;
  onToggleSave: (id: string) => void;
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

export function DetailView({
  item,
  related,
  watchlistIds,
  hasCustomThumbnail,
  canEditThumbnail = false,
  ads,
  onBack,
  onOpenItem,
  onToggleSave,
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
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [copied, setCopied] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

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
    setIsPlaying(false);
    setHasEnded(false);
    setElapsed(0);
    setDownloadNote(null);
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
    if (!adActive) return;
    if (adCountdown <= 0) return;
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
        // Mid-Roll repeat ad trigger every N minutes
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

  // Allow Escape key to stop playback or return back cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPlaying) {
          setIsPlaying(false);
        } else {
          onBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPlaying, onBack]);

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
      setIsPlaying(false);
      setPendingStreamUrl(url);
      setAdCountdown(skipDelay);
      setAdActive(true);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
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

  const handleStopAndBack = () => {
    setAdActive(false);
    setPendingStreamUrl(null);
    setIsPlaying(false);
    setElapsed(0);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    onBack();
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(`${window.location.origin}/#${item.slug}`).catch(() => {});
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

  const playerThumb = item.thumbnail || item.image;

  return (
    <div className="bg-white min-h-[70vh] pb-10">
      <div className="bg-[#2E3E50] px-4 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-white text-sm font-semibold hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>
        <span className="text-white/80 text-xs font-mono">{item.date}</span>
      </div>

      <div className="max-w-[1160px] mx-auto px-3 sm:px-6 pt-5 space-y-6">
        {/* Title & poster header */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
          <div className="sm:col-span-4 max-w-[240px] mx-auto sm:mx-0 w-full space-y-2.5">
            <PosterCard item={item} onOpen={() => setIsPlaying(true)} />

            {canEditThumbnail && (
              <>
                <input
                  ref={thumbInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleThumbChange}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => thumbInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>{hasCustomThumbnail ? 'থাম্বনেইল পরিবর্তন' : 'থাম্বনেইল আপলোড'}</span>
                  </button>
                  {hasCustomThumbnail && (
                    <button
                      type="button"
                      onClick={() => onResetThumbnail(item.id)}
                      title="ডিফল্ট থাম্বনেইলে ফিরুন"
                      aria-label="Reset thumbnail"
                      className="inline-flex items-center justify-center w-9 h-8 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="sm:col-span-8 space-y-4">
            <h1 className="text-[20px] sm:text-[24px] font-bold text-[#1E293B] leading-snug">
              {item.title}
            </h1>

            <p className="text-sm text-slate-600 leading-relaxed">{item.synopsis}</p>

            <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div>
                <span className="text-slate-500 block">Channel</span>
                <span className="font-semibold text-slate-900">{item.channelName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Quality</span>
                <span className="font-semibold text-slate-900">{item.quality}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Date</span>
                <span className="font-semibold text-slate-900 tabular-nums">{item.date}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Duration</span>
                <span className="font-semibold text-slate-900 font-mono tabular-nums">
                  {selectedEp.duration}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onToggleSave(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border cursor-pointer transition-colors ${
                  isSaved
                    ? 'bg-[#E61E1E] border-[#E61E1E] text-white'
                    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                <span>{isSaved ? 'Saved in List' : 'Save to List'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                <span>{copied ? 'Link Copied' : 'Share Link'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Simulated Player Box with YouTube-style Pre-Roll Skip Ad & Auto-Hiding Controls */}
        <div className="rounded-xl overflow-hidden border-2 border-[#2E3E50] bg-black">
          <div
            onMouseMove={() => {
              if (isPlaying && !adActive) revealControlsBriefly();
            }}
            onMouseLeave={() => {
              if (isPlaying && !adActive) setShowControls(false);
            }}
            onClick={() => {
              if (isPlaying && !adActive && !showControls) {
                revealControlsBriefly();
              }
            }}
            className="relative aspect-[16/9] flex flex-col justify-between p-3 sm:p-4 text-center"
          >
            {adActive ? (
              <>
                {/* Background Ad Media: MP4 Video or Adsterra Banner Sandbox */}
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

                {/* Top Bar during Pre-Roll Ad */}
                <div className="relative z-20 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleStopAndBack}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-black/75 hover:bg-[#E61E1E] border border-white/25 text-white text-xs font-semibold cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>ফিরে যান</span>
                    </button>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-black/75 text-white text-xs font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#FACC15]" />
                      <span>Ad · বিজ্ঞাপন</span>
                    </span>
                  </div>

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

                {/* Bottom YouTube-Style CTA & Skip Ad Button */}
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

                  {/* Yellow YouTube-style Ad Progress Bar */}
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

            {/* Top Player Bar: Auto-hides while playing, returns on tap/hover */}
            <div
              className={`relative z-20 flex items-center justify-between gap-2 transition-opacity duration-300 ${
                !isPlaying || hasEnded || showControls
                  ? 'opacity-100'
                  : 'opacity-0 pointer-events-none'
              }`}
            >
              <button
                type="button"
                onClick={handleStopAndBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/70 hover:bg-[#E61E1E] border border-white/25 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>ফিরে যান</span>
              </button>

              <span className="px-2.5 py-1 rounded bg-black/65 text-white/90 text-xs font-mono shrink-0">
                {activeServer.name} · {activeServer.quality}
              </span>
            </div>

            {/* Center Play / Pause / Ended Overlay — hides cleanly while playing */}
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
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E61E1E] hover:bg-[#C81818] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>আবার দেখুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStopAndBack}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#2E3E50] hover:bg-slate-100 text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>হোমে ফিরে যান</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (isSafeHttpUrl(activeServer.url) && !isPlaying) {
                        handleOpenStreamWithAd(activeServer.url!);
                      } else {
                        handleTogglePlay();
                      }
                    }}
                    className="group inline-flex items-center gap-3 px-7 sm:px-9 py-3.5 sm:py-4 rounded-full bg-gradient-to-b from-[#FF2A2A] to-[#C80E0E] hover:from-[#FF3D3D] hover:to-[#A80A0A] text-white shadow-[0_6px_28px_rgba(230,30,30,0.65)] ring-4 ring-white/20 hover:ring-white/35 cursor-pointer transition-all active:scale-95"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-7 h-7 sm:w-8 sm:h-8 fill-current shrink-0" />
                        <span className="text-lg sm:text-xl font-extrabold tracking-wide">
                          বিরতি দিন
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-current shrink-0" />
                        <span className="text-xl sm:text-2xl font-extrabold tracking-wide">
                          PLAY
                        </span>
                      </>
                    )}
                  </button>
                  <p className="text-white text-sm sm:text-base font-semibold max-w-md drop-shadow line-clamp-1">
                    {selectedEp.title}
                  </p>
                  <span className="text-white/80 text-xs bg-black/55 px-3 py-1 rounded-full">
                    {isPlaying
                      ? 'চলছে · ফিরে যেতে উপরে "ফিরে যান" বাটনে ক্লিক করুন'
                      : `${activeServer.label} · ${activeServer.quality}`}
                  </span>
                </>
              )}
            </div>

            {/* Bottom Player Scrubber & Quick Controls — auto-hides while playing */}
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
                    aria-label="Back 10 seconds"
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
                    aria-label="Forward 10 seconds"
                  >
                    <span>10s</span>
                    <RotateCw className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleStopAndBack}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#E61E1E]/90 hover:bg-[#E61E1E] text-white text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>বন্ধ করে ফিরে যান</span>
                </button>
              </div>
            </div>
              </>
            )}
          </div>
        </div>

        {/* 5 Server Buttons */}
        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50">
          <h2 className="text-sm font-bold text-[#2E3E50] mb-3 flex items-center gap-2">
            <Server className="w-4 h-4" />
            <span>Select Server</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {serverList.map((srv) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => setActiveServerId(srv.id)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                  activeServerId === srv.id
                    ? 'bg-[#E61E1E] text-white'
                    : 'bg-[#2E3E50] hover:bg-[#1E2B37] text-white'
                }`}
              >
                {srv.label}
              </button>
            ))}
          </div>
        </div>

        {/* Adsterra Detail Page Banner & Direct Link (only when enabled) */}
        {ads?.enabled && (
          <div className="space-y-3">
            <AdSlot code={ads.detailBannerCode} height={110} title="Detail Advertisement" />
            <DirectLinkBanner url={ads.directLinkUrl} label={ads.directLinkLabel} />
          </div>
        )}

        {/* Download Links Section */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-[#2E3E50] text-white px-4 py-2.5 font-semibold text-sm flex items-center gap-2">
            <Download className="w-4 h-4" />
            <span>Download Links</span>
          </div>
          <div className="p-4 space-y-2.5">
            {downloadList.map((opt) =>
              isSafeHttpUrl(opt.url) ? (
                <a
                  key={opt.id}
                  href={opt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-lg bg-gradient-to-b from-[#34A853] to-[#1E7E34] hover:from-[#2F9E4C] hover:to-[#186A2B] text-white font-semibold text-sm flex items-center justify-between gap-3 shadow-sm"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs bg-black/20 px-2 py-0.5 rounded tabular-nums">
                    <span>{opt.size}</span>
                    <ExternalLink className="w-3 h-3" />
                  </span>
                </a>
              ) : (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setDownloadNote(
                      `${item.shortTitle} — ${opt.resolution} (${opt.size}). অ্যাডমিন প্যানেল থেকে এই পোস্ট এডিট করে আসল ডাউনলোড লিংক যুক্ত করতে পারবেন।`
                    )
                  }
                  className="w-full py-2.5 px-4 rounded-lg bg-gradient-to-b from-[#34A853] to-[#1E7E34] hover:from-[#2F9E4C] hover:to-[#186A2B] text-white font-semibold text-sm flex items-center justify-between gap-3 cursor-pointer shadow-sm"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </span>
                  <span className="font-mono text-xs bg-black/20 px-2 py-0.5 rounded tabular-nums">
                    {opt.size}
                  </span>
                </button>
              )
            )}

            {downloadNote && (
              <div className="mt-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{downloadNote}</span>
              </div>
            )}
          </div>
        </div>

        {/* Episode List */}
        {item.episodes.length > 1 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#2E3E50] text-white px-4 py-2.5 font-semibold text-sm">
              Episodes List
            </div>
            <div className="divide-y divide-slate-200">
              {item.episodes.map((ep) => (
                <div
                  key={ep.number}
                  className={`px-4 py-3 flex items-center justify-between gap-3 ${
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
                      setIsPlaying(true);
                    }}
                    className="flex-1 text-left text-sm line-clamp-1 cursor-pointer"
                  >
                    {ep.title}
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    {isSafeHttpUrl(ep.url) && (
                      <a
                        href={ep.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2E3E50] text-white text-xs font-semibold"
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

        {/* Related Posts */}
        <div>
          <div className="bg-[#2E3E50] text-white px-4 py-2.5 font-semibold text-sm mb-3 rounded-t-lg">
            Related Posts
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {related.slice(0, 4).map((rel) => (
              <PosterCard key={rel.id} item={rel} onOpen={onOpenItem} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
