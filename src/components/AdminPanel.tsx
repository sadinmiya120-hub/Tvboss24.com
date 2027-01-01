import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Camera,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Pin,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import {
  AdSettings,
  DownloadGroup,
  DownloadOption,
  EpisodeEntry,
  GlowColor,
  MediaServer,
  PosterItem,
  SiteSettings,
  VisitorStats,
} from '../types/media';
import { CATEGORY_PILLS, DOWNLOAD_OPTIONS, SERVERS } from '../data/catalog';
import { PosterCard } from './PosterCard';
import {
  compressImageFile,
  DEFAULT_AD_SETTINGS,
  DEFAULT_NOTICE_HEADLINE,
  DEFAULT_SITE_SETTINGS,
  extractSafeScriptUrl,
  getTodayDateKey,
  loadLocalAnalytics,
  saveLocalAnalytics,
} from '../utils/storage';
import {
  isQuotaExceededError,
  resetCloudAnalytics,
  subscribeAdminAnalytics,
} from '../firebase';

type AdminTab = 'upload' | 'manage' | 'visitors' | 'ads' | 'settings' | 'backup';

interface AdminPanelProps {
  allItems: PosterItem[];
  customPosts: PosterItem[];
  hiddenIds: string[];
  pinnedIds: string[];
  customThumbnails: Record<string, string>;
  settings: SiteSettings;
  adminUrl: string;
  cloudError: string | null;
  isQuotaPaused: boolean;
  hasUnsyncedLocalPosts: boolean;
  isSyncingCloud: boolean;
  isIndexingAll?: boolean;
  onPushLocalToCloud: () => void;
  onInstantIndexAll?: () => void;
  onRetryCloud: () => void;
  onPauseCloud: () => void;
  onCloudError: (err: unknown) => void;
  onBack: () => void;
  onSavePost: (post: PosterItem) => void;
  onDeletePost: (id: string) => void;
  onTogglePin: (id: string) => void;
  onOpenPost: (item: PosterItem) => void;
  onSaveSettings: (next: SiteSettings) => void;
  onImportBackup: (data: {
    customPosts: PosterItem[];
    hiddenIds: string[];
    pinnedIds: string[];
    customThumbnails: Record<string, string>;
    settings: SiteSettings;
  }) => void;
  onResetDefaults: () => void;
  onLogout?: () => void;
  onToast: (msg: string) => void;
}

const CHANNEL_OPTIONS = [
  'Star Jalsha',
  'Zee Bangla',
  'Colors Bangla',
  'Sun Bangla',
  'Sony Aath',
  'Enterr10 Bangla',
  'Bengali Movies',
  'Bangla Dubbed',
  'Hindi Movies',
  'Hindi Dubbed',
  'Bangla Natok',
  'TV Cartoon',
  'Bengali TV Show',
  'Sports Special',
  'Mixed Pack',
];

const parseDurationSec = (value: string): number => {
  const parts = value
    .trim()
    .split(':')
    .map((p) => Number(p) || 0);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 1800;
};

const todayLabel = () => {
  const d = new Date();
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

const createEmptyServers = (): MediaServer[] =>
  SERVERS.map((s) => ({ ...s, url: '' }));

const createEmptyDownloads = (): DownloadOption[] =>
  DOWNLOAD_OPTIONS.map((d) => ({ ...d, url: '' }));

const createDefaultDownloadGroups = (): DownloadGroup[] => [
  {
    id: `grp-720-${Date.now()}`,
    title: 'Download Link 720p (1.2GB)',
    links: [
      { id: 'lnk-720-1', label: '1 Click Download Links (All Time Work)', url: '' },
      { id: 'lnk-720-2', label: 'High Speed Download Links (Gdrive)', url: '' },
      { id: 'lnk-720-3', label: 'Extra Multiple Download Link', url: '' },
    ],
  },
  {
    id: `grp-480-${Date.now() + 1}`,
    title: 'Download Link 480p (600MB)',
    links: [
      { id: 'lnk-480-1', label: '1 Click Download Links (All Time Work)', url: '' },
      { id: 'lnk-480-2', label: 'High Speed Download Links (Gdrive)', url: '' },
      { id: 'lnk-480-3', label: 'Extra Multiple Download Link', url: '' },
    ],
  },
];

const createEmptyEpisodes = (dateStr: string): EpisodeEntry[] => [
  {
    number: 1,
    title: '',
    date: dateStr,
    duration: '01:55:00',
    durationSec: 6900,
    url: '',
  },
];

export function AdminPanel({
  allItems,
  customPosts,
  hiddenIds,
  pinnedIds,
  customThumbnails,
  settings,
  adminUrl,
  cloudError,
  isQuotaPaused,
  hasUnsyncedLocalPosts,
  isSyncingCloud,
  isIndexingAll = false,
  onPushLocalToCloud,
  onInstantIndexAll,
  onRetryCloud,
  onPauseCloud,
  onCloudError,
  onBack,
  onSavePost,
  onDeletePost,
  onTogglePin,
  onOpenPost,
  onSaveSettings,
  onImportBackup,
  onResetDefaults,
  onLogout,
  onToast,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('upload');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [lastPublishedUrl, setLastPublishedUrl] = useState<string | null>(null);
  const [manageQuery, setManageQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmResetStats, setConfirmResetStats] = useState(false);

  const todayKey = getTodayDateKey();
  const [visitorStats, setVisitorStats] = useState<VisitorStats>(() => {
    const local = loadLocalAnalytics();
    return {
      onlineNow: 1,
      todayVisits: local.daily[todayKey] ?? 0,
      totalVisits: local.totalVisits,
      daily: local.daily,
      source: 'local',
    };
  });

  const onCloudErrorRef = useRef(onCloudError);
  onCloudErrorRef.current = onCloudError;

  // Subscribe to live presence & analytics ONLY while Admin Panel is open
  useEffect(() => {
    if (isQuotaPaused) {
      const local = loadLocalAnalytics();
      setVisitorStats({
        onlineNow: 0,
        todayVisits: local.daily[todayKey] ?? 0,
        totalVisits: local.totalVisits,
        daily: local.daily,
        source: 'local',
      });
      return;
    }

    const unsubscribe = subscribeAdminAnalytics({
      onOnlineCount: (onlineNow) => {
        setVisitorStats((prev) => ({
          ...prev,
          onlineNow,
          source: 'firebase',
        }));
      },
      onAnalytics: (totalVisits, daily) => {
        saveLocalAnalytics({ totalVisits, daily });
        setVisitorStats((prev) => ({
          ...prev,
          totalVisits,
          todayVisits: daily[todayKey] ?? 0,
          daily,
          source: 'firebase',
        }));
      },
      onError: (err) => {
        if (isQuotaExceededError(err)) {
          onCloudErrorRef.current(err);
        }
      },
    });
    return unsubscribe;
  }, [isQuotaPaused, todayKey]);

  const last7Days = useMemo(() => {
    const result: { key: string; label: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const label = i === 0 ? 'আজ' : `${d.getDate()}/${d.getMonth() + 1}`;
      result.push({ key, label, count: visitorStats.daily[key] ?? 0 });
    }
    return result;
  }, [visitorStats.daily]);

  const maxDayVisits = Math.max(1, ...last7Days.map((d) => d.count));

  // Upload/Edit Form state
  const [title, setTitle] = useState('');
  const [shortTitle, setShortTitle] = useState('');
  const [channelName, setChannelName] = useState('Bengali Movies');
  const [categoryIds, setCategoryIds] = useState<string[]>(['bengali-movies']);
  const [date, setDate] = useState(() => todayLabel());
  const [quality, setQuality] = useState('720p WEB-DL');
  const [fileType, setFileType] = useState<'Zip' | '1Click' | 'HD'>('1Click');
  const [duration, setDuration] = useState('02:05:00');
  const [glow, setGlow] = useState<GlowColor>('blue');
  const [isNew, setIsNew] = useState(true);
  const [isAdult, setIsAdult] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [image, setImage] = useState('');
  const [thumbnail, setThumbnail] = useState('');
  const [screenshotImage, setScreenshotImage] = useState('');
  const [mediaFileName, setMediaFileName] = useState('');
  const [mediaFileSize, setMediaFileSize] = useState('1.2 GB');
  const [mediaResolution, setMediaResolution] = useState('1280x720');
  const [synopsis, setSynopsis] = useState('');
  const [servers, setServers] = useState<MediaServer[]>(() => createEmptyServers());
  const [downloadGroups, setDownloadGroups] = useState<DownloadGroup[]>(() =>
    createDefaultDownloadGroups()
  );
  const [downloads, setDownloads] = useState<DownloadOption[]>(() => createEmptyDownloads());
  const [episodes, setEpisodes] = useState<EpisodeEntry[]>(() => createEmptyEpisodes(todayLabel()));

  // Settings form state (stays synced when live Firebase settings arrive)
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(settings);
  const [draftAds, setDraftAds] = useState<AdSettings>(() => ({
    ...DEFAULT_AD_SETTINGS,
    ...(settings.ads ?? {}),
  }));

  useEffect(() => {
    setDraftSettings(settings);
    setDraftAds({
      ...DEFAULT_AD_SETTINGS,
      ...(settings.ads ?? {}),
    });
  }, [settings]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const screenshotInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    const t = todayLabel();
    setEditingId(null);
    setEditingSlug(null);
    setTitle('');
    setShortTitle('');
    setChannelName('Bengali Movies');
    setCategoryIds(['bengali-movies']);
    setDate(t);
    setQuality('720p WEB-DL');
    setFileType('1Click');
    setDuration('02:05:00');
    setGlow('blue');
    setIsNew(true);
    setIsAdult(false);
    setIsPinned(false);
    setImage('');
    setThumbnail('');
    setScreenshotImage('');
    setMediaFileName('');
    setMediaFileSize('1.2 GB');
    setMediaResolution('1280x720');
    setSynopsis('');
    setServers(createEmptyServers());
    setDownloadGroups(createDefaultDownloadGroups());
    setDownloads(createEmptyDownloads());
    setEpisodes(createEmptyEpisodes(t));
  };

  const loadPostIntoForm = (post: PosterItem) => {
    setEditingId(post.isCustom ? post.id : null);
    setEditingSlug(post.isCustom ? post.slug : null);
    setTitle(post.title);
    setShortTitle(post.shortTitle);
    setChannelName(post.channelName);
    setCategoryIds(post.categoryIds.length ? post.categoryIds : ['bengali-movies']);
    setDate(post.date);
    setQuality(post.quality);
    setFileType(post.fileType);
    setDuration(post.duration);
    setGlow(post.glow);
    setIsNew(Boolean(post.isNew));
    setIsAdult(Boolean(post.isAdult));
    setIsPinned(Boolean(post.isPinned || pinnedIds.includes(post.id)));
    setImage(post.image ?? '');
    setThumbnail(post.thumbnail ?? '');
    setScreenshotImage(post.screenshotImage ?? '');
    setMediaFileName(post.mediaFileName ?? '');
    setMediaFileSize(post.mediaFileSize ?? '1.2 GB');
    setMediaResolution(
      post.mediaResolution ??
        (post.quality.includes('1080') ? '1920x1080' : post.quality.includes('720') ? '1280x720' : '854x480')
    );
    setSynopsis(post.synopsis);
    setServers(
      post.customServers && post.customServers.length > 0
        ? post.customServers
        : createEmptyServers()
    );
    if (post.downloadGroups && post.downloadGroups.length > 0) {
      setDownloadGroups(
        post.downloadGroups.map((g) => ({
          ...g,
          links: g.links.map((l) => ({ ...l })),
        }))
      );
    } else if (post.customDownloads && post.customDownloads.length > 0) {
      setDownloadGroups(
        post.customDownloads.map((opt, idx) => ({
          id: opt.id || `grp-${idx}-${Date.now()}`,
          title: `Download Link ${opt.resolution || opt.label} (${opt.size})`,
          links: [
            { id: `${opt.id}-1`, label: opt.label || '1 Click Download Links (All Time Work)', url: opt.url ?? '' },
            { id: `${opt.id}-2`, label: 'High Speed Download Links (Gdrive)', url: opt.url ?? '' },
            { id: `${opt.id}-3`, label: 'Extra Multiple Download Link', url: opt.url ?? '' },
          ],
        }))
      );
    } else {
      setDownloadGroups(createDefaultDownloadGroups());
    }
    setDownloads(
      post.customDownloads && post.customDownloads.length > 0
        ? post.customDownloads
        : createEmptyDownloads()
    );
    setEpisodes(
      post.episodes && post.episodes.length > 0
        ? post.episodes.map((e) => ({ ...e }))
        : createEmptyEpisodes(post.date)
    );
    setTab('upload');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!post.isCustom) {
      onToast('ডিফল্ট পোস্টটি ফর্মে কপি হয়েছে — সেভ করলে নতুন কাস্টম পোস্ট হিসেবে যুক্ত হবে');
    }
  };

  const handleToggleCategory = (catId: string) => {
    setCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handlePosterFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) {
      if (file) onToast('অনুগ্রহ করে একটি সঠিক ইমেজ ফাইল নির্বাচন করুন');
      return;
    }
    try {
      const dataUrl = await compressImageFile(file, 520, 0.8);
      setImage(dataUrl);
      onToast('পোস্টার থাম্বনেইল আপলোড হয়েছে!');
    } catch {
      onToast('ছবিটি প্রসেস করতে সমস্যা হয়েছে');
    }
  };

  const handleScreenshotFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) {
      if (file) onToast('অনুগ্রহ করে একটি সঠিক ইমেজ ফাইল নির্বাচন করুন');
      return;
    }
    try {
      const dataUrl = await compressImageFile(file, 900, 0.78);
      setScreenshotImage(dataUrl);
      onToast('Screenshot শিট আপলোড হয়েছে!');
    } catch {
      onToast('Screenshot ছবি প্রসেস করতে সমস্যা হয়েছে');
    }
  };

  const handlePublish = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      onToast('অনুগ্রহ করে মুভি বা সিরিয়ালের টাইটেল লিখুন');
      return;
    }

    const cleanDuration = duration.trim() || '01:55:00';
    const durSec = parseDurationSec(cleanDuration);
    const id = editingId ?? `custom-${Date.now()}`;
    const cleanSlugBase = cleanTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/g, '');
    const slug =
      editingId && editingSlug
        ? editingSlug
        : `${cleanSlugBase || 'post'}-${Date.now()}`;

    const finalEpisodes: EpisodeEntry[] = episodes
      .filter((ep) => ep.title.trim() || ep.url?.trim() || episodes.length === 1)
      .map((ep, idx) => ({
        number: Number(ep.number) || idx + 1,
        title: ep.title.trim() || `${shortTitle.trim() || cleanTitle}`,
        date: ep.date.trim() || date,
        duration: ep.duration.trim() || cleanDuration,
        durationSec: parseDurationSec(ep.duration.trim() || cleanDuration),
        url: ep.url?.trim() || '',
      }));

    const post: PosterItem = {
      id,
      slug,
      title: cleanTitle,
      shortTitle: shortTitle.trim() || cleanTitle.slice(0, 30),
      categoryIds: categoryIds.length > 0 ? categoryIds : ['mixed-serial'],
      channelName,
      date: date.trim() || todayLabel(),
      quality: quality.trim() || '720p HD',
      fileType,
      glow,
      isNew,
      isAdult,
      isCustom: true,
      isPinned,
      image: image.trim() || undefined,
      thumbnail: thumbnail.trim() || undefined,
      screenshotImage: screenshotImage.trim() || undefined,
      mediaFileName: mediaFileName.trim() || undefined,
      mediaFileSize: mediaFileSize.trim() || undefined,
      mediaResolution: mediaResolution.trim() || undefined,
      graphic: image.trim()
        ? undefined
        : {
            variant: 'plain',
            bgFrom: glow === 'red' ? '#7F1D1D' : '#1E3A8A',
            bgTo: '#0F172A',
            accent: glow === 'red' ? '#EF4444' : '#38BDF8',
          },
      duration: cleanDuration,
      durationSec: durSec,
      views: 1,
      synopsis:
        synopsis.trim() ||
        `${cleanTitle} — Updated on ${date.trim() || todayLabel()} (${quality}).`,
      episodes:
        finalEpisodes.length > 0
          ? finalEpisodes
          : [
              {
                number: 1,
                title: shortTitle.trim() || cleanTitle,
                date: date.trim() || todayLabel(),
                duration: cleanDuration,
                durationSec: durSec,
              },
            ],
      downloadGroups: downloadGroups
        .filter((g) => g.title.trim() || g.links.some((l) => l.label.trim() || l.url?.trim()))
        .map((g) => ({
          id: g.id,
          title: g.title.trim() || 'Download Link',
          links: g.links
            .filter((l) => l.label.trim() || l.url?.trim())
            .map((l) => ({
              id: l.id,
              label: l.label.trim() || '1 Click Download Links (All Time Work)',
              url: l.url?.trim() || '',
            })),
        })),
      customServers: servers.map((s) => ({ ...s, url: s.url?.trim() || '' })),
      customDownloads: downloadGroups.length > 0
        ? downloadGroups.map((g, idx) => {
            const sizeMatch = g.title.match(/\(([^)]+)\)/);
            const resMatch = g.title.match(/(\d{3,4}p|4K|HD)/i);
            const firstUrl = g.links.find((l) => l.url?.trim())?.url?.trim() || '';
            return {
              id: `dl-sync-${idx}-${g.id}`,
              label: g.title.trim() || `Download Group ${idx + 1}`,
              resolution: resMatch?.[1] || quality,
              format: fileType === 'Zip' ? 'ZIP' : 'MKV / MP4',
              size: sizeMatch?.[1] || mediaFileSize.trim() || '1.2GB',
              url: firstUrl,
            };
          })
        : downloads
            .filter((d) => d.label.trim() || d.url?.trim())
            .map((d) => ({ ...d, url: d.url?.trim() || '' })),
      updatedAt: Date.now(),
    };

    onSavePost(post);
    const livePostUrl = `https://tvboss24.com/watch/${encodeURIComponent(post.slug)}`;
    setLastPublishedUrl(livePostUrl);
    onToast(editingId ? 'পোস্ট আপডেট করা হয়েছে এবং সার্চ ইঞ্জিনে পিং পাঠানো হয়েছে!' : 'পোস্ট পাবলিশ হয়েছে এবং সার্চ ইঞ্জিনে পিং পাঠানো হয়েছে!');
    resetForm();
  };

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      customPosts,
      hiddenIds,
      pinnedIds,
      customThumbnails,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tvboss24-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('ব্যাকআপ JSON ফাইল ডাউনলোড হয়েছে');
  };

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed.customPosts)) {
          throw new Error('Invalid backup format');
        }
        onImportBackup({
          customPosts: parsed.customPosts,
          hiddenIds: Array.isArray(parsed.hiddenIds) ? parsed.hiddenIds : [],
          pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : [],
          customThumbnails:
            parsed.customThumbnails && typeof parsed.customThumbnails === 'object'
              ? (parsed.customThumbnails as Record<string, string>)
              : {},
          settings: { ...DEFAULT_SITE_SETTINGS, ...(parsed.settings ?? {}) },
        });
        setDraftSettings({ ...DEFAULT_SITE_SETTINGS, ...(parsed.settings ?? {}) });
        onToast('ব্যাকআপ সফলভাবে রিস্টোর হয়েছে!');
      } catch {
        onToast('ব্যাকআপ ফাইলটি সঠিক নয়');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const previewPost: PosterItem = {
    id: 'preview',
    slug: 'preview',
    title: title.trim() || 'আপনার মুভি বা সিরিয়ালের টাইটেল এখানে দেখাবে',
    shortTitle: shortTitle.trim() || 'Preview',
    categoryIds,
    channelName,
    date,
    quality,
    fileType,
    glow,
    isNew,
    isAdult,
    isPinned,
    image: image.trim() || undefined,
    graphic: image.trim()
      ? undefined
      : {
          variant: 'plain',
          bgFrom: glow === 'red' ? '#7F1D1D' : '#1E3A8A',
          bgTo: '#0F172A',
          accent: glow === 'red' ? '#EF4444' : '#38BDF8',
        },
    duration,
    durationSec: parseDurationSec(duration),
    views: 0,
    synopsis,
    episodes,
  };

  const filteredManageItems = useMemo(() => {
    const q = manageQuery.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.channelName.toLowerCase().includes(q) ||
        item.date.toLowerCase().includes(q)
    );
  }, [allItems, manageQuery]);

  const tabButtonClass = (id: AdminTab) =>
    `inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
      tab === id
        ? 'bg-[#E61E1E] text-white shadow-sm'
        : 'bg-white/10 text-white/90 hover:bg-white/20'
    }`;

  return (
    <div className="bg-[#F4F6F9] min-h-[75vh] pb-12">
      {/* Admin Top Sub-Bar */}
      <div className="bg-[#2E3E50] text-white border-t border-white/10">
        <div className="px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-white/40 text-xs font-semibold hover:bg-white/10 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ইউজার প্যানেল</span>
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-bold leading-tight">
                অ্যাডমিন প্যানেল — Tvboss24.com
              </h1>
              <p className="text-xs text-white/75 tabular-nums">
                মোট পোস্ট: {allItems.length} · কাস্টম আপলোড: {customPosts.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <button type="button" onClick={() => setTab('upload')} className={tabButtonClass('upload')}>
              <Upload className="w-4 h-4" />
              <span>{editingId ? 'পোস্ট এডিট' : 'নতুন আপলোড'}</span>
            </button>
            <button type="button" onClick={() => setTab('manage')} className={tabButtonClass('manage')}>
              <Layers className="w-4 h-4" />
              <span>সব পোস্ট ({allItems.length})</span>
            </button>
            <button type="button" onClick={() => setTab('visitors')} className={tabButtonClass('visitors')}>
              <Users className="w-4 h-4" />
              <span>ভিজিটর ও কোটা</span>
            </button>
            <button type="button" onClick={() => setTab('ads')} className={tabButtonClass('ads')}>
              <Megaphone className="w-4 h-4" />
              <span>বিজ্ঞাপন</span>
            </button>
            <button type="button" onClick={() => setTab('settings')} className={tabButtonClass('settings')}>
              <Settings className="w-4 h-4" />
              <span>নোটিশ ও নম্বর</span>
            </button>
            <button type="button" onClick={() => setTab('backup')} className={tabButtonClass('backup')}>
              <Download className="w-4 h-4" />
              <span>ব্যাকআপ</span>
            </button>
          </div>
        </div>
      </div>

      <div className="px-3 sm:px-6 pt-5 max-w-[1280px] mx-auto">
        {/* Private Admin Link Copy Strip */}
        <div className="mb-4 bg-slate-900 text-white rounded-xl p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-300">
                প্রাইভেট এডমিন লিংক (ভিজিটরদের কাছ থেকে লুকানো)
              </p>
              <p className="text-xs sm:text-[13px] font-mono text-white/95 truncate select-all">
                {adminUrl}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(adminUrl).catch(() => {});
                onToast('প্রাইভেট এডমিন লিংক কপি হয়েছে — বুকমার্ক করে রাখুন');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer transition-colors shrink-0"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>লিংক কপি করুন</span>
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/25 hover:bg-white/10 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>লক করুন</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Live Visitor KPI Strip (Admin Panel only) */}
        <div className="mb-5 grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] sm:text-xs font-semibold text-slate-500">এখন লাইভে</p>
              <p className="text-xl sm:text-2xl font-bold text-[#2E3E50] tabular-nums mt-0.5">
                {isQuotaPaused ? 'ক্যাশ' : visitorStats.onlineNow}
              </p>
            </div>
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <span className="relative flex h-3 w-3">
                {!isQuotaPaused && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-3 w-3 ${
                    isQuotaPaused ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                />
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] sm:text-xs font-semibold text-slate-500">আজকের ভিজিট</p>
              <p className="text-xl sm:text-2xl font-bold text-[#2E3E50] tabular-nums mt-0.5">
                {visitorStats.todayVisits}
              </p>
            </div>
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] sm:text-xs font-semibold text-slate-500">মোট ভিজিট</p>
              <p className="text-xl sm:text-2xl font-bold text-[#2E3E50] tabular-nums mt-0.5">
                {visitorStats.totalVisits}
              </p>
            </div>
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-red-50 text-[#E61E1E] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
        </div>

        {/* Live Firebase sync banner */}
        {cloudError ? (
          <div className="mb-5 px-4 py-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="font-semibold">{cloudError}</p>
              <p className="text-xs text-amber-800">
                আগের সব পোস্ট ও সেটিংস ক্যাশ থেকে নিরাপদে চলছে — ভিজিটররা কোনো এরর দেখবে না।
              </p>
            </div>
            <button
              type="button"
              onClick={onRetryCloud}
              className="px-4 py-2 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              আবার চালু করুন
            </button>
          </div>
        ) : hasUnsyncedLocalPosts ? (
          <div className="mb-5 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              আপনার এই ডিভাইসে <strong>{customPosts.length}টি</strong> আগের পোস্ট আছে যেগুলো এখনো Firebase ক্লাউডে পাঠানো হয়নি।
            </span>
            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={onPushLocalToCloud}
              className="px-4 py-2 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isSyncingCloud ? 'পাঠানো হচ্ছে...' : 'সব পোস্ট লাইভে পাঠান'}
            </button>
          </div>
        ) : (
          <div className="mb-5 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm">
            <strong>Firebase লাইভ সিঙ্ক চালু:</strong> এখান থেকে যেকোনো পোস্ট, থাম্বনেইল বা সেটিংস আপডেট করলেই কম্পিউটার, মোবাইল ও সব ভিজিটরের কাছে সাথে সাথে লাইভে দেখা যাবে।
          </div>
        )}

        {/* TAB 1: UPLOAD / EDIT POST */}
        {tab === 'upload' && (
          <form onSubmit={handlePublish} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-5">
              {/* Basic Info Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-[#2E3E50]">
                    {editingId ? 'পোস্ট আপডেট করুন' : 'মুভি / সিরিয়ালের তথ্য দিন'}
                  </h2>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs font-semibold text-[#E61E1E] hover:underline cursor-pointer"
                    >
                      নতুন পোস্ট তৈরি করুন
                    </button>
                  )}
                </div>

                {lastPublishedUrl && (
                  <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-300 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>পোস্ট পাবলিশ হয়েছে! গুগলে সাথে সাথে ইনডেক্স করতে নিচের বাটনে ক্লিক করুন:</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setLastPublishedUrl(null)}
                        className="text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer shrink-0"
                      >
                        লুকান
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="px-2 py-1 rounded bg-white border border-emerald-200 text-[11px] font-mono text-slate-800 truncate max-w-full">
                        {lastPublishedUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(lastPublishedUrl).catch(() => {});
                          onToast('পোস্ট লিংক কপি হয়েছে — Search Console-এ পেস্ট করে Request Indexing চাপুন!');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>লিংক কপি</span>
                      </button>
                      <a
                        href={`https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent('https://tvboss24.com/')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          navigator.clipboard?.writeText(lastPublishedUrl).catch(() => {});
                          onToast('পোস্ট লিংক কপি হয়েছে — Search Console-এ পেস্ট করে Request Indexing দিন');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#1289D9] hover:bg-[#0E79C2] text-white text-xs font-bold"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Google Search Console-এ ইনডেক্স করুন</span>
                      </a>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      টাইটেল (Movie / Serial Title) *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="যেমন: Star Jalsha All Serial Download 28 December 2026 Zip"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        সংক্ষিপ্ত নাম (Short Title)
                      </label>
                      <input
                        type="text"
                        value={shortTitle}
                        onChange={(e) => setShortTitle(e.target.value)}
                        placeholder="যেমন: Star Jalsha Pack"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        চ্যানেল / ধরন (Channel)
                      </label>
                      <select
                        value={channelName}
                        onChange={(e) => setChannelName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                      >
                        {CHANNEL_OPTIONS.map((ch) => (
                          <option key={ch} value={ch}>
                            {ch}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">তারিখ</label>
                      <input
                        type="text"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">কোয়ালিটি</label>
                      <input
                        type="text"
                        value={quality}
                        onChange={(e) => setQuality(e.target.value)}
                        placeholder="720p WEB-DL"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ফাইল ধরন</label>
                      <select
                        value={fileType}
                        onChange={(e) => setFileType(e.target.value as 'Zip' | '1Click' | 'HD')}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                      >
                        <option value="1Click">1Click</option>
                        <option value="Zip">Zip</option>
                        <option value="HD">HD</option>
                      </select>
                    </div>
                  </div>

                  {/* Poster Thumbnail Photo (upload or URL) */}
                  <div className="p-3.5 rounded-lg border border-dashed border-[#2E3E50]/35 bg-slate-50 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <label className="block text-xs font-bold text-[#2E3E50]">
                          পোস্টার থাম্বনেইল (Poster Thumbnail Photo)
                        </label>
                        <p className="text-[11px] text-slate-500">
                          ডিভাইস থেকে সরাসরি থাম্বনেইল ছবি আপলোড করুন অথবা ছবির লিংক দিন
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={image}
                        onChange={(e) => setImage(e.target.value)}
                        placeholder="https://example.com/poster-thumbnail.jpg"
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                      />
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePosterFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#E61E1E] hover:bg-[#B81414] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>থাম্বনেইল আপলোড</span>
                      </button>
                      {image && (
                        <button
                          type="button"
                          onClick={() => setImage('')}
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          মুছুন
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Categories Multi-Select */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      ক্যাটাগরি নির্বাচন করুন
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORY_PILLS.map((pill) => {
                        const selected = categoryIds.includes(pill.id);
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => handleToggleCategory(pill.id)}
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[#E61E1E] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {pill.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Card Style toggles */}
                  <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <span>বর্ডার গ্লো:</span>
                      <button
                        type="button"
                        onClick={() => setGlow('blue')}
                        className={`px-3 py-1 rounded border cursor-pointer ${
                          glow === 'blue'
                            ? 'bg-[#0022FF] text-white border-[#0022FF]'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        Blue
                      </button>
                      <button
                        type="button"
                        onClick={() => setGlow('red')}
                        className={`px-3 py-1 rounded border cursor-pointer ${
                          glow === 'red'
                            ? 'bg-[#FF0000] text-white border-[#FF0000]'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        Red
                      </button>
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isNew}
                        onChange={(e) => setIsNew(e.target.checked)}
                        className="accent-[#E61E1E]"
                      />
                      <span>NEW ব্যাজ দেখান</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isAdult}
                        onChange={(e) => setIsAdult(e.target.checked)}
                        className="accent-[#E61E1E]"
                      />
                      <span>18+ চিহ্নিত করুন</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 border border-amber-300 text-xs font-bold text-amber-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPinned}
                        onChange={(e) => setIsPinned(e.target.checked)}
                        className="accent-amber-600"
                      />
                      <Pin className="w-3.5 h-3.5" />
                      <span>সবার উপরে পিন করুন</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Screenshot Contact Sheet & MPC-HC File Info Card (matches Detail Page Screenshot section) */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#2E3E50] text-white">
                      <Camera className="w-4 h-4" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-[#2E3E50] leading-tight">
                        Screenshot ও ফাইল তথ্য (MPC-HC সেকশন)
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        খালি রাখলে দ্বিতীয় পেজে পোস্টার থেকেই অটোমেটিক Screenshot প্রিভিউ শিট তৈরি হবে
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      File Name (ফাইলের নাম)
                    </label>
                    <input
                      type="text"
                      value={mediaFileName}
                      onChange={(e) => setMediaFileName(e.target.value)}
                      placeholder="Bhramastra.S01.mkv"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      File Size (সাইজ)
                    </label>
                    <input
                      type="text"
                      value={mediaFileSize}
                      onChange={(e) => setMediaFileSize(e.target.value)}
                      placeholder="1.2 GB"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Resolution (রেজোলিউশন)
                    </label>
                    <input
                      type="text"
                      value={mediaResolution}
                      onChange={(e) => setMediaResolution(e.target.value)}
                      placeholder="1920x1080"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#2E3E50]">
                    Screenshot কোলাজ/ছবি (ঐচ্ছিক — URL দিন অথবা ছবি আপলোড করুন)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={screenshotImage}
                      onChange={(e) => setScreenshotImage(e.target.value)}
                      placeholder="https://example.com/screenshot-sheet.jpg"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                    />
                    <input
                      ref={screenshotInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleScreenshotFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => screenshotInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Screenshot আপলোড</span>
                    </button>
                    {screenshotImage && (
                      <button
                        type="button"
                        onClick={() => setScreenshotImage('')}
                        className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        মুছুন
                      </button>
                    )}
                  </div>
                  {screenshotImage && (
                    <div className="mt-2 w-full max-w-[420px] rounded-lg overflow-hidden border border-slate-300 bg-black">
                      <img
                        src={screenshotImage}
                        alt="Screenshot contact sheet preview"
                        className="w-full h-auto object-contain"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Glossy Red Download Link Groups Card (matches Detail Page Download Section) */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <h2 className="text-base font-bold text-[#2E3E50]">
                      লাল বাটন ডাউনলোড লিংক গ্রুপ (Download Link Groups)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      দ্বিতীয় পেজে যেভাবে লাল ⚡ বাটন ও তার নিচে নীল লিংক দেখাবে, ঠিক সেভাবেই এখানে সাজান
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDownloadGroups((prev) => [
                        ...prev,
                        {
                          id: `grp-${Date.now()}`,
                          title: 'Download Link 1080p (2.4GB)',
                          links: [
                            { id: `lnk-${Date.now()}-1`, label: '1 Click Download Links (All Time Work)', url: '' },
                            { id: `lnk-${Date.now()}-2`, label: 'High Speed Download Links (Gdrive)', url: '' },
                            { id: `lnk-${Date.now()}-3`, label: 'Extra Multiple Download Link', url: '' },
                          ],
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>নতুন কোয়ালিটি গ্রুপ</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {downloadGroups.map((group, gIdx) => (
                    <div
                      key={group.id}
                      className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 sm:p-4 space-y-3"
                    >
                      {/* Group Pill Title Editor + Live Red Pill Preview */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between">
                        <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-full bg-gradient-to-b from-[#FF3B5C] via-[#E11D48] to-[#9F1239] text-white text-[11px] font-bold shadow-sm whitespace-nowrap shrink-0">
                            <Zap className="w-3 h-3 text-[#FDE047] fill-[#FDE047]" />
                            <span>গ্রুপ {gIdx + 1}</span>
                            <Zap className="w-3 h-3 text-[#FDE047] fill-[#FDE047]" />
                          </span>
                          <input
                            type="text"
                            value={group.title}
                            onChange={(e) =>
                              setDownloadGroups((prev) =>
                                prev.map((g, i) => (i === gIdx ? { ...g, title: e.target.value } : g))
                              )
                            }
                            placeholder="যেমন: Download Link 720p (1.2GB)"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#E11D48]"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setDownloadGroups((prev) =>
                                prev.map((g, i) =>
                                  i === gIdx
                                    ? {
                                        ...g,
                                        links: [
                                          ...g.links,
                                          {
                                            id: `lnk-${Date.now()}`,
                                            label: 'Extra Mirror Download Link',
                                            url: '',
                                          },
                                        ],
                                      }
                                    : g
                                )
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>লিংক যোগ</span>
                          </button>
                          {downloadGroups.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDownloadGroups((prev) => prev.filter((_, i) => i !== gIdx))
                              }
                              aria-label="Remove download group"
                              className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Mirror Links Inside This Group */}
                      <div className="space-y-2">
                        {group.links.map((lnk, lIdx) => (
                          <div
                            key={lnk.id}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200"
                          >
                            <input
                              type="text"
                              value={lnk.label}
                              onChange={(e) =>
                                setDownloadGroups((prev) =>
                                  prev.map((g, i) =>
                                    i === gIdx
                                      ? {
                                          ...g,
                                          links: g.links.map((item, j) =>
                                            j === lIdx ? { ...item, label: e.target.value } : item
                                          ),
                                        }
                                      : g
                                  )
                                )
                              }
                              placeholder="লিংকের নাম (যেমন: 1 Click Download Links)"
                              className="sm:col-span-5 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold text-[#1D4E89] focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                            />
                            <input
                              type="url"
                              value={lnk.url ?? ''}
                              onChange={(e) =>
                                setDownloadGroups((prev) =>
                                  prev.map((g, i) =>
                                    i === gIdx
                                      ? {
                                          ...g,
                                          links: g.links.map((item, j) =>
                                            j === lIdx ? { ...item, url: e.target.value } : item
                                          ),
                                        }
                                      : g
                                  )
                                )
                              }
                              placeholder="https://download-link..."
                              className="sm:col-span-6 px-2.5 py-1.5 rounded border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDownloadGroups((prev) =>
                                  prev.map((g, i) =>
                                    i === gIdx
                                      ? { ...g, links: g.links.filter((_, j) => j !== lIdx) }
                                      : g
                                  )
                                )
                              }
                              aria-label="Remove mirror link"
                              className="sm:col-span-1 p-1.5 rounded text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* Right Column: Live Poster Card Preview & Publish CTA */}
            <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-[76px]">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#2E3E50] text-center">
                  লাইভ পোস্টার প্রিভিউ
                </h2>

                <div className="max-w-[230px] mx-auto w-full">
                  <PosterCard item={previewPost} onOpen={() => {}} />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-lg bg-gradient-to-b from-[#34A853] to-[#1E7E34] hover:from-[#2F9E4C] hover:to-[#186A2B] text-white font-bold text-sm flex items-center justify-center gap-2 shadow cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingId ? 'পরিবর্তন সেভ করুন' : 'পোস্ট পাবলিশ করুন'}</span>
                </button>

                <button
                  type="button"
                  onClick={resetForm}
                  className="w-full py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                >
                  ফর্ম খালি করুন
                </button>
              </div>
            </div>
          </form>
        )}

        {/* TAB 2: MANAGE ALL POSTS */}
        {tab === 'manage' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#2E3E50] tabular-nums">
                সব পোস্ট পরিচালনা ({filteredManageItems.length})
              </h2>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={manageQuery}
                  onChange={(e) => setManageQuery(e.target.value)}
                  placeholder="টাইটেল বা চ্যানেল খুঁজুন..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[68vh] overflow-y-auto">
              {filteredManageItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 aspect-[3/4] rounded overflow-hidden bg-slate-900 shrink-0">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#2E3E50] flex items-center justify-center text-[9px] text-white text-center px-0.5 font-bold">
                          {item.channelName.slice(0, 6)}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {item.channelName} · {item.date} · {item.quality}
                        {item.isCustom ? ' · আপনার আপলোড' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onTogglePin(item.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer transition-colors ${
                        item.isPinned || pinnedIds.includes(item.id)
                          ? 'bg-[#FACC15] text-slate-900 hover:bg-[#EAB308]'
                          : 'bg-slate-100 hover:bg-amber-100 text-slate-700'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                      <span>{item.isPinned || pinnedIds.includes(item.id) ? 'পিন করা' : 'উপরে রাখুন'}</span>
                    </button>
                    <a
                      href={`https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent('https://tvboss24.com/')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        const url = `https://tvboss24.com/watch/${encodeURIComponent(item.slug)}`;
                        navigator.clipboard?.writeText(url).catch(() => {});
                        onToast('পোস্ট লিংক কপি হয়েছে — Search Console-এ পেস্ট করে Request Indexing দিন');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>গুগল ইনডেক্স</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => onOpenPost(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>দেখুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => loadPostIntoForm(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>এডিট</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeletePost(item.id);
                        onToast('পোস্টটি তালিকা থেকে মুছে ফেলা হয়েছে');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#E61E1E] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ডিলিট</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: VISITORS & QUOTA PROTECTION */}
        {tab === 'visitors' && (
          <div className="space-y-5 max-w-4xl">
            {/* 7-day Visit Chart */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#2E3E50]">গত ৭ দিনের ভিজিটর রিপোর্ট</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ডাটা সোর্স:{' '}
                    <strong className={visitorStats.source === 'firebase' ? 'text-emerald-700' : 'text-amber-700'}>
                      {visitorStats.source === 'firebase' ? 'Firebase লাইভ' : 'লোকাল ক্যাশ (Fallback)'}
                    </strong>
                  </p>
                </div>

                {!confirmResetStats ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetStats(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>হিসাব রিসেট</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-red-700 font-semibold">নিশ্চিত?</span>
                    <button
                      type="button"
                      onClick={async () => {
                        saveLocalAnalytics({ totalVisits: 0, daily: {} });
                        setVisitorStats({
                          onlineNow: visitorStats.onlineNow,
                          todayVisits: 0,
                          totalVisits: 0,
                          daily: {},
                          source: visitorStats.source,
                        });
                        setConfirmResetStats(false);
                        if (!isQuotaPaused) {
                          try {
                            await resetCloudAnalytics();
                          } catch (err) {
                            onCloudError(err);
                          }
                        }
                        onToast('ভিজিটর হিসাব রিসেট হয়েছে');
                      }}
                      className="px-2.5 py-1 rounded bg-[#E61E1E] text-white text-xs font-semibold cursor-pointer"
                    >
                      হ্যাঁ
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetStats(false)}
                      className="px-2.5 py-1 rounded bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      বাতিল
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-44 pt-4">
                {last7Days.map((day) => {
                  const pct = Math.max(6, Math.round((day.count / maxDayVisits) * 100));
                  return (
                    <div key={day.key} className="flex flex-col items-center justify-end h-full gap-1.5">
                      <span className="text-[11px] font-mono font-bold text-[#2E3E50] tabular-nums">
                        {day.count}
                      </span>
                      <div className="w-full max-w-[44px] flex-1 flex items-end bg-slate-100 rounded-md overflow-hidden">
                        <div
                          className={`w-full rounded-md transition-all ${
                            day.label === 'আজ' ? 'bg-[#E61E1E]' : 'bg-[#2E3E50]'
                          }`}
                          style={{ height: `${day.count === 0 ? 4 : pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600">{day.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quota Protection Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#2E3E50]">
                    Firebase কোটা সুরক্ষা (Auto-Fallback চালু)
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    প্রতিটি ভিজিটর সেশনে মাত্র একবার কাউন্ট আপডেট হয় এবং লাইভ অনলাইন হিসাব শুধু অ্যাডমিন প্যানেলেই লোড হয়—তাই আপনার Firebase কোটা খুব কম খরচ হয়। কোনো কারণে কোটা শেষ হয়ে গেলে সাইটটি স্বয়ংক্রিয়ভাবে <strong>ক্যাশ/অফলাইন মোডে</strong> চলে যায় এবং আগের সব পোস্ট, থাম্বনেইল ও সেটিংস ভিজিটরদের কাছে স্বাভাবিকভাবেই দেখাতে থাকে।
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                {isQuotaPaused ? (
                  <button
                    type="button"
                    onClick={onRetryCloud}
                    className="px-4 py-2 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Firebase লাইভ সিঙ্ক আবার চালু করুন
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onPauseCloud}
                    className="px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    কোটা বাঁচাতে সাময়িকভাবে ক্লাউড সিঙ্ক বিরতি দিন
                  </button>
                )}
                <span className="text-xs text-slate-500">
                  বর্তমান অবস্থা:{' '}
                  <strong className={isQuotaPaused ? 'text-amber-700' : 'text-emerald-700'}>
                    {isQuotaPaused ? 'ক্যাশ মোড (ক্লাউড বিরতিতে)' : 'লাইভ Firebase সংযুক্ত'}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB: ADSTERRA ADS CONFIGURATION */}
        {tab === 'ads' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanBanner = draftAds.topBannerCode.trim();
              const normalizedAds: AdSettings = {
                ...DEFAULT_AD_SETTINGS,
                enabled: draftAds.enabled,
                topBannerCode: cleanBanner,
                socialBarScriptUrl: extractSafeScriptUrl(draftAds.socialBarScriptUrl),
                popunderScriptUrl: extractSafeScriptUrl(draftAds.popunderScriptUrl),
              };
              setDraftAds(normalizedAds);
              onSaveSettings({ ...settings, ads: normalizedAds });
              onToast('বিজ্ঞাপন (Adsterra) সেটিংস লাইভে সেভ হয়েছে!');
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 max-w-3xl space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-[#2E3E50]">
                  Adsterra বিজ্ঞাপন সেটিংস
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  এখান থেকে যেকোনো ব্যানার বা স্ক্রিপ্ট সেট করলে সাথে সাথে সব ডিভাইসে লাইভে আপডেট হবে। অ্যাডমিন প্যানেলে বিজ্ঞাপন দেখাবে না।
                </p>
              </div>

              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer text-sm font-semibold text-[#2E3E50] shrink-0">
                <input
                  type="checkbox"
                  checked={draftAds.enabled}
                  onChange={(e) =>
                    setDraftAds((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#E61E1E]"
                />
                <span>{draftAds.enabled ? 'বিজ্ঞাপন চালু আছে' : 'বিজ্ঞাপন বন্ধ আছে'}</span>
              </label>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Social Bar Script URL (https://...)
                </label>
                <input
                  type="text"
                  value={draftAds.socialBarScriptUrl}
                  onChange={(e) =>
                    setDraftAds((prev) => ({ ...prev, socialBarScriptUrl: e.target.value }))
                  }
                  placeholder="https://... বা পুরো <script src='...'>"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Popunder Script URL (https://...)
                </label>
                <input
                  type="text"
                  value={draftAds.popunderScriptUrl}
                  onChange={(e) =>
                    setDraftAds((prev) => ({ ...prev, popunderScriptUrl: e.target.value }))
                  }
                  placeholder="https://... বা পুরো <script src='...'>"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Banner Ad Code (যেমন 728x90 / 320x50)
                </label>
                <textarea
                  rows={4}
                  value={draftAds.topBannerCode}
                  onChange={(e) =>
                    setDraftAds((prev) => ({ ...prev, topBannerCode: e.target.value }))
                  }
                  placeholder='<script type="text/javascript">atOptions = {...};</script><script src="https://..."></script>'
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                />
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              নিরাপত্তার জন্য ব্যানার কোডটি আলাদা স্যান্ডবক্স ফ্রেমে চলে—তাই Adsterra অ্যাড সঠিকভাবে লোড হয় কিন্তু সাইটের ডাটা বা অ্যাডমিন প্যানেলে কোনো প্রভাব ফেলে না। Social Bar ও Popunder-এর ক্ষেত্রে শুধু নিরাপদ <code>https://</code> স্ক্রিপ্ট লিংক লোড হয়।
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-sm font-semibold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>বিজ্ঞাপন সেটিংস সেভ করুন</span>
              </button>
              <button
                type="button"
                onClick={() => setDraftAds(DEFAULT_AD_SETTINGS)}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
              >
                সব কোড মুছুন
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: SITE NOTICE & CONTACT SETTINGS */}
        {tab === 'settings' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveSettings(draftSettings);
              onToast('সাইটের নোটিশ ও যোগাযোগের তথ্য আপডেট হয়েছে!');
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 max-w-2xl space-y-4"
          >
            <h2 className="text-base font-bold text-[#2E3E50] border-b border-slate-100 pb-3">
              উপরের নোটিশ, ফোন নম্বর ও টেলিগ্রাম সেটিংস
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  প্রধান নম্বর (Bkash / Nagad পেমেন্ট)
                </label>
                <input
                  type="text"
                  value={draftSettings.primaryPhone}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, primaryPhone: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  জরুরী যোগাযোগ নম্বর (WhatsApp / Imo)
                </label>
                <input
                  type="text"
                  value={draftSettings.emergencyPhone}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, emergencyPhone: e.target.value }))
                  }
                  placeholder="যেমন: 01704056688"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  মাসিক চার্জ
                </label>
                <input
                  type="text"
                  value={draftSettings.monthlyPrice}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, monthlyPrice: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  পেমেন্ট মেথড
                </label>
                <input
                  type="text"
                  value={draftSettings.paymentMethods}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, paymentMethods: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  টেলিগ্রাম হ্যান্ডেল
                </label>
                <input
                  type="text"
                  value={draftSettings.telegramHandle}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, telegramHandle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  টেলিগ্রাম চ্যানেল লিংক (ঐচ্ছিক)
                </label>
                <input
                  type="url"
                  value={draftSettings.telegramUrl}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, telegramUrl: e.target.value }))
                  }
                  placeholder="https://t.me/tvboss120"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    মূল নোটিশ লেখা (সাইটের একদম উপরে দেখাবে)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        noticeHeadline: DEFAULT_NOTICE_HEADLINE,
                      }))
                    }
                    className="text-[11px] font-semibold text-[#1289D9] hover:underline cursor-pointer"
                  >
                    ডিফল্ট রঙিন লেখা বসান
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={draftSettings.noticeHeadline ?? DEFAULT_NOTICE_HEADLINE}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, noticeHeadline: e.target.value }))
                  }
                  placeholder={DEFAULT_NOTICE_HEADLINE}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  অতিরিক্ত নোটিশ বার্তা (ঐচ্ছিক — মূল নোটিশের নিচে দেখাবে)
                </label>
                <textarea
                  rows={2}
                  value={draftSettings.customNoticeText}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, customNoticeText: e.target.value }))
                  }
                  placeholder="যেমন: আজকের নতুন সব পর্ব আপলোড করা হয়েছে।"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-sky-900 font-bold text-xs sm:text-sm">
                <Globe className="w-4 h-4 text-[#1289D9]" />
                <span>SEO ও দ্রুত গুগল / সার্চ ইঞ্জিন ইনডেক্সিং</span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-700 leading-relaxed">
                প্রতিটি নতুন পোস্ট পাবলিশ করার সাথে সাথে Sitemap, RSS Feed ও সার্চ ইঞ্জিনে (IndexNow + WebSub) অটোমেটিক সাবমিট হয়। নিচের Sitemap ও RSS লিংক একবার Google Search Console-এ যোগ করুন এবং চাইলে সব পুরনো/নতুন পোস্ট এক ক্লিকে রিসাবমিট করুন:
              </p>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="px-2.5 py-1.5 rounded bg-white border border-sky-200 text-xs font-mono text-slate-800 select-all">
                    https://tvboss24.com/sitemap.xml
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText('https://tvboss24.com/sitemap.xml').catch(() => {});
                      onToast('Sitemap লিংক কপি হয়েছে!');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-sky-300 hover:bg-sky-100 text-sky-900 text-xs font-semibold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Sitemap কপি</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <code className="px-2.5 py-1.5 rounded bg-white border border-sky-200 text-xs font-mono text-slate-800 select-all">
                    https://tvboss24.com/rss.xml
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText('https://tvboss24.com/rss.xml').catch(() => {});
                      onToast('RSS Feed লিংক কপি হয়েছে!');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-sky-300 hover:bg-sky-100 text-sky-900 text-xs font-semibold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>RSS কপি</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onInstantIndexAll && (
                  <button
                    type="button"
                    disabled={isIndexingAll}
                    onClick={onInstantIndexAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {isIndexingAll
                        ? 'সব পোস্ট সাবমিট হচ্ছে...'
                        : 'সব পোস্ট এখনই ইনডেক্স পিং করুন'}
                    </span>
                  </button>
                )}
                <a
                  href="https://search.google.com/search-console"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#1289D9] hover:bg-[#0E79C2] text-white text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Google Search Console খুলুন</span>
                </a>
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-sm font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>সেটিংস সেভ করুন</span>
            </button>
          </form>
        )}

        {/* TAB 4: BACKUP & RESTORE */}
        {tab === 'backup' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 max-w-2xl space-y-5">
            <h2 className="text-base font-bold text-[#2E3E50] border-b border-slate-100 pb-3">
              ব্যাকআপ ও রিস্টোর (JSON)
            </h2>

            <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
              সব পোস্ট, থাম্বনেইল ও সেটিংস এখন সরাসরি <strong>Firebase Realtime Database</strong>-এ লাইভ সেভ হচ্ছে। বাড়তি নিরাপত্তার জন্য চাইলে এখান থেকে JSON ফাইল ডাউনলোড করে ব্যাকআপ রাখতে পারেন।
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleExport}
                className="py-3 px-4 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>JSON ব্যাকআপ ডাউনলোড</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept="application/json"
                onChange={handleImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="py-3 px-4 rounded-lg bg-[#1289D9] hover:bg-[#0E79C2] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>JSON ব্যাকআপ আপলোড</span>
              </button>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <p className="text-xs text-slate-600">
                কাস্টম পোস্ট: <strong className="tabular-nums">{customPosts.length}</strong> · কাস্টম থাম্বনেইল: <strong className="tabular-nums">{Object.keys(customThumbnails).length}</strong> · লুকানো/ডিলিট করা ডিফল্ট পোস্ট: <strong className="tabular-nums">{hiddenIds.length}</strong>
              </p>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>সব কিছু ডিফল্ট অবস্থায় ফিরিয়ে আনুন</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-red-700 font-semibold">নিশ্চিত? সব কাস্টম পোস্ট মুছে যাবে।</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDefaults();
                      setDraftSettings(DEFAULT_SITE_SETTINGS);
                      setConfirmReset(false);
                      onToast('সাইট ডিফল্ট অবস্থায় ফিরে এসেছে');
                    }}
                    className="px-3 py-1.5 rounded bg-[#E61E1E] text-white text-xs font-semibold cursor-pointer"
                  >
                    হ্যাঁ, রিসেট করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    বাতিল
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
