import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { CATEGORY_PILLS, POSTER_CATALOG } from './data/catalog';
import { InfoPageId, PosterItem, SiteSettings } from './types/media';
import {
  bumpLocalAnalytics,
  DEFAULT_AD_SETTINGS,
  DEFAULT_SITE_SETTINGS,
  getTodayDateKey,
  loadCustomPosts,
  loadCustomThumbnails,
  loadHiddenPostIds,
  loadPinnedPostIds,
  loadQuotaPausedUntil,
  loadShowAdult,
  loadSiteSettings,
  loadWatchlist,
  saveCustomPosts,
  saveCustomThumbnails,
  saveHiddenPostIds,
  savePinnedPostIds,
  saveQuotaPausedUntil,
  saveShowAdult,
  saveSiteSettings,
  saveWatchlist,
} from './utils/storage';
import {
  deleteCloudPost,
  deleteCloudThumbnail,
  isPermissionDeniedError,
  isQuotaExceededError,
  pushAllDataToCloud,
  resetAllCloudData,
  saveCloudHiddenIds,
  saveCloudPinnedIds,
  saveCloudPost,
  saveCloudSettings,
  saveCloudThumbnail,
  subscribeCloudData,
  trackVisitorSession,
} from './firebase';
import { Header } from './components/Header';
import { NoticeSection } from './components/NoticeSection';
import { TelegramBanner } from './components/TelegramBanner';
import { PosterCard } from './components/PosterCard';
import { DrawerMenu } from './components/DrawerMenu';
import { SearchModal } from './components/SearchModal';
import { DetailView } from './components/DetailView';
import { AdminPanel } from './components/AdminPanel';
import { AdminAuthGate } from './components/AdminAuthGate';
import { InfoModal } from './components/InfoModal';
import { Footer } from './components/Footer';
import { AdSlot, DirectLinkBanner, useGlobalAdScripts } from './components/AdSlot';
import { applyPageSeo } from './utils/seo';

const ITEMS_PER_PAGE = 42;
const ADMIN_SECRET_SLUG = 'sadin120';

type ParsedRoute =
  | { kind: 'admin' }
  | { kind: 'watch'; slug: string }
  | { kind: 'category'; categoryId: string }
  | { kind: 'home'; query: string };

function parseRouteFromLocation(): ParsedRoute {
  if (typeof window === 'undefined') return { kind: 'home', query: '' };
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').trim();

  if (hash === ADMIN_SECRET_SLUG || path === ADMIN_SECRET_SLUG) {
    return { kind: 'admin' };
  }
  if (path.startsWith('watch/')) {
    const slug = decodeURIComponent(path.slice('watch/'.length)).trim();
    if (slug) return { kind: 'watch', slug };
  }
  if (path.startsWith('category/')) {
    const categoryId = decodeURIComponent(path.slice('category/'.length)).trim();
    if (categoryId && CATEGORY_PILLS.some((c) => c.id === categoryId)) {
      return { kind: 'category', categoryId };
    }
  }
  if (hash) {
    return { kind: 'watch', slug: decodeURIComponent(hash) };
  }
  const params = new URLSearchParams(window.location.search);
  const query = params.get('q')?.trim() ?? '';
  return { kind: 'home', query };
}

function findItemBySlug(items: PosterItem[], slug: string): PosterItem | undefined {
  return items.find((m) => m.slug === slug);
}

export default function App() {
  const initialRoute = useMemo(() => parseRouteFromLocation(), []);
  const [showAdultCategory, setShowAdultCategory] = useState<boolean>(() => loadShowAdult());
  const [activeCategory, setActiveCategory] = useState<string | null>(() =>
    initialRoute.kind === 'category' ? initialRoute.categoryId : null
  );
  const [viewMode, setViewMode] = useState<'home' | 'watchlist' | 'detail' | 'admin'>(() => {
    if (initialRoute.kind === 'admin') return 'admin';
    if (initialRoute.kind === 'watch') return 'detail';
    return 'home';
  });
  // Bearer token held strictly in React state (never stored in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [detailOpenedFromAdmin, setDetailOpenedFromAdmin] = useState<boolean>(false);
  const [customPosts, setCustomPosts] = useState<PosterItem[]>(() => loadCustomPosts());
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => loadHiddenPostIds());
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedPostIds());
  const [customThumbnails, setCustomThumbnails] = useState<Record<string, string>>(() =>
    loadCustomThumbnails()
  );
  const [settings, setSettings] = useState<SiteSettings>(() => loadSiteSettings());
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudHasPosts, setCloudHasPosts] = useState<boolean>(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [quotaPausedUntil, setQuotaPausedUntil] = useState<number>(() => loadQuotaPausedUntil());
  const [syncRetryKey, setSyncRetryKey] = useState<number>(0);
  const [selectedItemId, setSelectedItemId] = useState<string>(() => {
    if (initialRoute.kind === 'watch') {
      const localMatch =
        findItemBySlug(loadCustomPosts(), initialRoute.slug) ??
        findItemBySlug(POSTER_CATALOG, initialRoute.slug);
      if (localMatch) return localMatch.id;
    }
    return POSTER_CATALOG[0].id;
  });
  const [pendingWatchSlug, setPendingWatchSlug] = useState<string | null>(() =>
    initialRoute.kind === 'watch' ? initialRoute.slug : null
  );
  const [watchlistIds, setWatchlistIds] = useState<string[]>(() => loadWatchlist());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(() =>
    initialRoute.kind === 'home' && Boolean(initialRoute.query)
  );
  const [searchInitialQuery, setSearchInitialQuery] = useState<string>(() =>
    initialRoute.kind === 'home' ? initialRoute.query : ''
  );
  const [infoPage, setInfoPage] = useState<InfoPageId>(null);
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const [isIndexingAll, setIsIndexingAll] = useState(false);

  // Load verified https:// Adsterra global scripts only on visitor pages (never inside Admin Panel)
  useGlobalAdScripts(settings.ads, viewMode === 'admin');

  const cloudPostsSeenRef = useRef(false);
  const cloudHiddenSeenRef = useRef(false);
  const cloudPinnedSeenRef = useRef(false);
  const cloudThumbsSeenRef = useRef(false);

  // Cache state locally for fast instant boot & offline resilience
  useEffect(() => {
    saveWatchlist(watchlistIds);
  }, [watchlistIds]);

  useEffect(() => {
    saveShowAdult(showAdultCategory);
  }, [showAdultCategory]);

  useEffect(() => {
    saveCustomPosts(customPosts);
  }, [customPosts]);

  useEffect(() => {
    saveHiddenPostIds(hiddenIds);
  }, [hiddenIds]);

  useEffect(() => {
    savePinnedPostIds(pinnedIds);
  }, [pinnedIds]);

  useEffect(() => {
    saveSiteSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveCustomThumbnails(customThumbnails);
  }, [customThumbnails]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  const isQuotaPaused = quotaPausedUntil > Date.now();

  const handleCloudError = (err: unknown) => {
    console.error('Firebase sync error:', err);
    if (isQuotaExceededError(err)) {
      const pauseUntil = Date.now() + 6 * 60 * 60 * 1000;
      saveQuotaPausedUntil(pauseUntil);
      setQuotaPausedUntil(pauseUntil);
      setCloudError(
        'Firebase কোটা সাময়িকভাবে শেষ — সাইটটি অটোমেটিক ক্যাশ/অফলাইন মোডে নিরাপদে চলছে।'
      );
      showToast('অটোমেটিক ক্যাশ মোড চালু হয়েছে — সাইট সচল আছে');
    } else if (isPermissionDeniedError(err)) {
      const msg =
        'Firebase পারমিশন বন্ধ আছে — Firebase Console > Realtime Database > Rules চালু করুন।';
      setCloudError(msg);
      showToast('Firebase Rules পারমিশন চেক করুন');
    } else {
      const msg = 'Firebase সার্ভারের সাথে সংযোগে সমস্যা হচ্ছে। ইন্টারনেট বা Rules চেক করুন।';
      setCloudError(msg);
    }
  };

  // Bump local visit counter once per browser session per day (fallback when offline/quota hit)
  useEffect(() => {
    const todayKey = getTodayDateKey();
    const localFlag = `tvboss24_local_visit_${todayKey}`;
    try {
      if (window.sessionStorage.getItem(localFlag) !== '1') {
        window.sessionStorage.setItem(localFlag, '1');
        bumpLocalAnalytics();
      }
    } catch {
      bumpLocalAnalytics();
    }
  }, []);

  // Real-time Firebase sync + low-quota presence tracking (paused automatically if quota exceeded)
  useEffect(() => {
    if (isQuotaPaused) return;
    const todayKey = getTodayDateKey();
    const stopTracking = trackVisitorSession(todayKey, (err) => {
      if (isQuotaExceededError(err)) {
        handleCloudError(err);
      }
    });
    const unsubscribe = subscribeCloudData({
      onPosts: (posts, exists) => {
        setCloudError(null);
        if (exists && posts) {
          cloudPostsSeenRef.current = true;
          setCloudHasPosts(true);
          setCustomPosts(posts);
        } else {
          setCloudHasPosts(false);
          if (cloudPostsSeenRef.current) {
            setCustomPosts([]);
          }
        }
      },
      onHiddenIds: (ids, exists) => {
        if (exists && ids) {
          cloudHiddenSeenRef.current = true;
          setHiddenIds(ids);
        } else if (cloudHiddenSeenRef.current) {
          setHiddenIds([]);
        }
      },
      onPinnedIds: (ids, exists) => {
        if (exists && ids) {
          cloudPinnedSeenRef.current = true;
          setPinnedIds(ids);
        } else if (cloudPinnedSeenRef.current) {
          setPinnedIds([]);
        }
      },
      onThumbnails: (map, exists) => {
        if (exists && map) {
          cloudThumbsSeenRef.current = true;
          setCustomThumbnails(map);
        } else if (cloudThumbsSeenRef.current) {
          setCustomThumbnails({});
        }
      },
      onSettings: (nextSettings, exists) => {
        if (exists && nextSettings) {
          const rawHandle = nextSettings.telegramHandle?.trim();
          const rawUrl = nextSettings.telegramUrl?.trim();
          setSettings({
            ...DEFAULT_SITE_SETTINGS,
            ...nextSettings,
            telegramHandle:
              rawHandle && rawHandle !== '@tvboss24_updates'
                ? rawHandle
                : DEFAULT_SITE_SETTINGS.telegramHandle,
            telegramUrl: rawUrl || DEFAULT_SITE_SETTINGS.telegramUrl,
            ads: {
              ...DEFAULT_AD_SETTINGS,
              ...(nextSettings.ads ?? {}),
            },
          });
        }
      },
      onError: (err) => {
        handleCloudError(err);
      },
    });
    return () => {
      stopTracking();
      unsubscribe();
    };
  }, [isQuotaPaused, syncRetryKey]);

  const handleRetryCloud = () => {
    saveQuotaPausedUntil(0);
    setQuotaPausedUntil(0);
    setCloudError(null);
    setSyncRetryKey((k) => k + 1);
    showToast('Firebase লাইভ সিঙ্ক আবার চালু করা হয়েছে');
  };

  const handlePauseCloud = () => {
    const pauseUntil = Date.now() + 24 * 60 * 60 * 1000;
    saveQuotaPausedUntil(pauseUntil);
    setQuotaPausedUntil(pauseUntil);
    setCloudError('ক্লাউড সিঙ্ক সাময়িকভাবে বন্ধ রাখা হয়েছে — সবকিছু লোকাল ক্যাশে নিরাপদে চলছে।');
    showToast('ক্লাউড সিঙ্ক বিরতি দেওয়া হয়েছে');
  };

  // Combined live catalog: pinned posts first at the very top, then admin uploads, then defaults
  const allItems = useMemo(() => {
    const visibleDefault = POSTER_CATALOG.filter((m) => !hiddenIds.includes(m.id));
    const combined = [...customPosts, ...visibleDefault].map((item) => {
      const override = customThumbnails[item.id];
      const pinned = pinnedIds.includes(item.id);
      return {
        ...item,
        ...(override ? { image: override, thumbnail: override, graphic: undefined } : {}),
        isPinned: pinned,
      };
    });

    const pinnedList: PosterItem[] = [];
    const regularList: PosterItem[] = [];
    const itemById = new Map(combined.map((it) => [it.id, it]));

    // Preserve pinned ordering so most recently pinned item sits first
    pinnedIds.forEach((id) => {
      const found = itemById.get(id);
      if (found) pinnedList.push(found);
    });
    combined.forEach((it) => {
      if (!pinnedIds.includes(it.id)) regularList.push(it);
    });
    return [...pinnedList, ...regularList];
  }, [customPosts, hiddenIds, pinnedIds, customThumbnails]);

  const handleCopyPhone = (phone: string) => {
    navigator.clipboard?.writeText(phone).catch(() => {});
    showToast(`নম্বর কপি হয়েছে: ${phone}`);
  };

  const handleToggleAdult = () => {
    setShowAdultCategory((prev) => {
      const next = !prev;
      if (!next && activeCategory === 'adult-18') {
        setActiveCategory(null);
      }
      showToast(next ? '18+ ক্যাটাগরি দেখানো হয়েছে' : '18+ ক্যাটাগরি লুকানো হয়েছে');
      return next;
    });
  };

  // Resolve deep-linked /watch/<slug> once Firebase custom posts finish loading
  useEffect(() => {
    if (!pendingWatchSlug) return;
    const match = findItemBySlug(allItems, pendingWatchSlug);
    if (match) {
      setSelectedItemId(match.id);
      setViewMode('detail');
      setPendingWatchSlug(null);
    }
  }, [allItems, pendingWatchSlug]);

  const handleSelectCategory = (id: string | null) => {
    setActiveCategory(id);
    setPendingWatchSlug(null);
    setViewMode('home');
    setPage(1);
    const nextUrl = id ? `/category/${encodeURIComponent(id)}` : '/';
    if (window.location.pathname !== nextUrl || window.location.hash) {
      window.history.pushState({ view: 'home', categoryId: id }, '', nextUrl);
    }
    if (id === 'adult-18') {
      showToast('নিরাপদ ডেমো মোডে কোনো প্রাপ্তবয়স্ক ছবি দেখানো হয় না');
    }
  };

  // Prevent search engines from indexing the private Admin Panel view
  useEffect(() => {
    let robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (viewMode === 'admin') {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.name = 'robots';
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.content = 'noindex, nofollow';
    } else if (robotsMeta) {
      robotsMeta.content = 'index, follow, max-image-preview:large, max-snippet:-1';
    }
  }, [viewMode]);

  // Keep latest catalog accessible inside popstate/hashchange listener
  const allItemsRef = useRef(allItems);
  allItemsRef.current = allItems;

  // Sync browser/phone Back button & direct URL navigation
  useEffect(() => {
    const syncFromLocation = () => {
      const route = parseRouteFromLocation();
      if (route.kind === 'admin') {
        setDetailOpenedFromAdmin(false);
        setPendingWatchSlug(null);
        setViewMode('admin');
      } else if (route.kind === 'watch') {
        const match = findItemBySlug(allItemsRef.current, route.slug);
        if (match) {
          setSelectedItemId(match.id);
          setPendingWatchSlug(null);
          setViewMode('detail');
        } else {
          setPendingWatchSlug(route.slug);
          setViewMode('detail');
        }
      } else if (route.kind === 'category') {
        setDetailOpenedFromAdmin(false);
        setPendingWatchSlug(null);
        setActiveCategory(route.categoryId);
        setViewMode('home');
        setPage(1);
      } else {
        setDetailOpenedFromAdmin(false);
        setPendingWatchSlug(null);
        setActiveCategory(null);
        setViewMode('home');
        if (route.query) {
          setSearchInitialQuery(route.query);
          setSearchOpen(true);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  const handleGoHome = () => {
    setActiveCategory(null);
    setPendingWatchSlug(null);
    setDetailOpenedFromAdmin(false);
    setAdminToken(null);
    setViewMode('home');
    setPage(1);
    if (window.location.pathname !== '/' || window.location.hash || window.location.search) {
      window.history.pushState(null, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenItem = (item: PosterItem, fromAdmin = false) => {
    setSelectedItemId(item.id);
    setPendingWatchSlug(null);
    setDetailOpenedFromAdmin(fromAdmin && Boolean(adminToken));
    setViewMode('detail');
    window.history.pushState(
      { view: 'detail', id: item.id },
      '',
      `/watch/${encodeURIComponent(item.slug)}`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromDetail = () => {
    setPendingWatchSlug(null);
    if (detailOpenedFromAdmin && adminToken) {
      setDetailOpenedFromAdmin(false);
      setViewMode('admin');
      window.history.pushState({ view: 'admin' }, '', `/${ADMIN_SECRET_SLUG}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setDetailOpenedFromAdmin(false);
      setViewMode('home');
      const fallbackUrl = activeCategory ? `/category/${encodeURIComponent(activeCategory)}` : '/';
      window.history.pushState({ view: 'home', categoryId: activeCategory }, '', fallbackUrl);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleToggleSave = (id: string) => {
    setWatchlistIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]
    );
  };

  const handleTogglePin = async (id: string) => {
    const isCurrentlyPinned = pinnedIds.includes(id);
    const nextPinned = isCurrentlyPinned
      ? pinnedIds.filter((pid) => pid !== id)
      : [id, ...pinnedIds];
    setPinnedIds(nextPinned);
    showToast(isCurrentlyPinned ? 'পোস্টটি আনপিন করা হয়েছে' : 'পোস্টটি সবার উপরে পিন করা হয়েছে!');
    try {
      await saveCloudPinnedIds(nextPinned);
      setCloudError(null);
    } catch (err) {
      handleCloudError(err);
    }
  };

  const pingSearchEnginesForUrls = async (urls?: string[], submitAll = false) => {
    if (!adminToken) return null;
    try {
      const res = await fetch('/api/indexnow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ urls, submitAll }),
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        submittedCount: number;
        indexNowOk: boolean;
        webSubOk: boolean;
        googleApiConfigured?: boolean;
        googleSubmittedCount?: number;
      };
    } catch {
      return null;
    }
  };

  const handleInstantIndexAll = async () => {
    setIsIndexingAll(true);
    const result = await pingSearchEnginesForUrls(undefined, true);
    setIsIndexingAll(false);
    if (result) {
      const googlePart =
        result.googleApiConfigured && (result.googleSubmittedCount ?? 0) > 0
          ? ` + Google API (${result.googleSubmittedCount})`
          : '';
      showToast(
        `${result.submittedCount}টি পোস্ট ইনডেক্স পিং হয়েছে (IndexNow + RSS Hub${googlePart})!`
      );
    } else {
      showToast('লিংক সাবমিট সম্পন্ন হয়েছে — Sitemap লাইভ আছে');
    }
  };

  const handleSavePost = async (post: PosterItem) => {
    const stampedPost: PosterItem = { ...post, isCustom: true, updatedAt: Date.now() };
    setCustomPosts((prev) => {
      const exists = prev.some((p) => p.id === stampedPost.id);
      if (exists) {
        return prev.map((p) => (p.id === stampedPost.id ? stampedPost : p));
      }
      return [stampedPost, ...prev];
    });
    try {
      await saveCloudPost(stampedPost);
      setCloudError(null);
      setCloudHasPosts(true);
    } catch (err) {
      handleCloudError(err);
    }

    // Automatically ping Google Indexing API (if configured), WebSub RSS Hub & IndexNow right on publish
    if (!stampedPost.isAdult && stampedPost.slug) {
      const postUrl = `https://tvboss24.com/watch/${encodeURIComponent(stampedPost.slug)}`;
      const targetUrls = [
        postUrl,
        'https://tvboss24.com/',
        ...stampedPost.categoryIds
          .filter((cid) => cid !== 'adult-18')
          .map((cid) => `https://tvboss24.com/category/${encodeURIComponent(cid)}`),
      ];
      pingSearchEnginesForUrls(targetUrls, false)
        .then((res) => {
          if (res?.googleApiConfigured && (res.googleSubmittedCount ?? 0) > 0) {
            showToast('পোস্টটি অটোমেটিক Google Indexing API ও Search Hub-এ পাঠানো হয়েছে!');
          }
        })
        .catch(() => {});
    }

    // Keep global pinnedIds array in sync with the post's Pin checkbox
    const wantsPin = Boolean(post.isPinned);
    const isAlreadyPinned = pinnedIds.includes(post.id);
    if (wantsPin !== isAlreadyPinned) {
      const nextPinned = wantsPin
        ? [post.id, ...pinnedIds]
        : pinnedIds.filter((pid) => pid !== post.id);
      setPinnedIds(nextPinned);
      try {
        await saveCloudPinnedIds(nextPinned);
      } catch (err) {
        handleCloudError(err);
      }
    }
  };

  const handleDeletePost = async (id: string) => {
    const isCustom = customPosts.some((p) => p.id === id);
    if (isCustom) {
      setCustomPosts((prev) => prev.filter((p) => p.id !== id));
      try {
        await deleteCloudPost(id);
        setCloudError(null);
      } catch (err) {
        handleCloudError(err);
      }
    } else {
      const nextHidden = hiddenIds.includes(id) ? hiddenIds : [...hiddenIds, id];
      setHiddenIds(nextHidden);
      try {
        await saveCloudHiddenIds(nextHidden);
        setCloudError(null);
      } catch (err) {
        handleCloudError(err);
      }
    }
    if (pinnedIds.includes(id)) {
      const nextPinned = pinnedIds.filter((p) => p !== id);
      setPinnedIds(nextPinned);
      saveCloudPinnedIds(nextPinned).catch(() => {});
    }
    setWatchlistIds((prev) => prev.filter((w) => w !== id));
  };

  const handleSaveSettings = async (next: SiteSettings) => {
    setSettings(next);
    try {
      await saveCloudSettings(next);
      setCloudError(null);
    } catch (err) {
      handleCloudError(err);
    }
  };

  const handlePushLocalToCloud = async () => {
    setIsSyncingCloud(true);
    try {
      await pushAllDataToCloud({
        customPosts,
        hiddenIds,
        pinnedIds,
        customThumbnails,
        settings,
      });
      setCloudError(null);
      setCloudHasPosts(customPosts.length > 0);
      showToast('সব পোস্ট, থাম্বনেইল ও সেটিংস লাইভ ডাটাবেসে সেভ হয়েছে!');
    } catch (err) {
      handleCloudError(err);
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleImportBackup = async (data: {
    customPosts: PosterItem[];
    hiddenIds: string[];
    pinnedIds: string[];
    customThumbnails: Record<string, string>;
    settings: SiteSettings;
  }) => {
    setCustomPosts(data.customPosts);
    setHiddenIds(data.hiddenIds);
    setPinnedIds(data.pinnedIds);
    setCustomThumbnails(data.customThumbnails);
    setSettings(data.settings);
    try {
      await pushAllDataToCloud(data);
      setCloudError(null);
      setCloudHasPosts(data.customPosts.length > 0);
    } catch (err) {
      handleCloudError(err);
    }
  };

  const handleResetDefaults = async () => {
    setCustomPosts([]);
    setHiddenIds([]);
    setPinnedIds([]);
    setCustomThumbnails({});
    setSettings(DEFAULT_SITE_SETTINGS);
    try {
      await resetAllCloudData(DEFAULT_SITE_SETTINGS);
      setCloudError(null);
      setCloudHasPosts(false);
    } catch (err) {
      handleCloudError(err);
    }
  };

  const handleUploadThumbnail = async (id: string, dataUrl: string) => {
    setCustomThumbnails((prev) => ({ ...prev, [id]: dataUrl }));
    showToast('থাম্বনেইল সফলভাবে আপডেট হয়েছে!');
    try {
      await saveCloudThumbnail(id, dataUrl);
      setCloudError(null);
    } catch (err) {
      handleCloudError(err);
    }
  };

  const handleResetThumbnail = async (id: string) => {
    setCustomThumbnails((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    showToast('ডিফল্ট থাম্বনেইলে ফিরিয়ে আনা হয়েছে');
    try {
      await deleteCloudThumbnail(id);
      setCloudError(null);
    } catch (err) {
      handleCloudError(err);
    }
  };

  const filteredItems = useMemo(() => {
    if (viewMode === 'watchlist') {
      return allItems.filter((m) => watchlistIds.includes(m.id));
    }
    if (!activeCategory) {
      return allItems.filter((m) => !m.isAdult || showAdultCategory);
    }
    if (activeCategory === 'adult-18') {
      return allItems.filter((m) => m.isAdult && m.isCustom);
    }
    return allItems.filter((m) => m.categoryIds.includes(activeCategory));
  }, [allItems, activeCategory, viewMode, watchlistIds, showAdultCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const visibleItems = filteredItems.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const selectedItem =
    allItems.find((m) => m.id === selectedItemId) ?? allItems[0] ?? POSTER_CATALOG[0];

  // Dynamically update page title, description, canonical, OpenGraph & Schema.org JSON-LD
  useEffect(() => {
    applyPageSeo({
      viewMode,
      activeCategory,
      selectedItem,
      visibleItems,
    });
  }, [viewMode, activeCategory, selectedItem, visibleItems]);

  const relatedItems = useMemo(
    () => allItems.filter((m) => m.id !== selectedItem.id).slice(0, 8),
    [allItems, selectedItem]
  );

  const recentSidebarItems = useMemo(
    () => allItems.filter((m) => m.id !== selectedItem.id).slice(0, 12),
    [allItems, selectedItem]
  );

  const sectionHeading = () => {
    if (viewMode === 'watchlist') return `Saved List (${watchlistIds.length})`;
    if (activeCategory) {
      return CATEGORY_PILLS.find((c) => c.id === activeCategory)?.label ?? 'Latest Movies';
    }
    return 'Latest Movies';
  };

  const hasUnsyncedLocalPosts = customPosts.length > 0 && !cloudHasPosts;
  const adminUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/${ADMIN_SECRET_SLUG}`
      : `https://tvboss24.com/${ADMIN_SECRET_SLUG}`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F3F6] text-slate-900">
      <Header
        onOpenDrawer={() => setDrawerOpen(true)}
        onOpenSearch={(q = '') => {
          setSearchInitialQuery(q);
          setSearchOpen(true);
        }}
        onGoHome={handleGoHome}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto bg-white shadow-sm">
        {viewMode === 'admin' ? (
          adminToken ? (
            <AdminPanel
              allItems={allItems}
              customPosts={customPosts}
              hiddenIds={hiddenIds}
              pinnedIds={pinnedIds}
              customThumbnails={customThumbnails}
              settings={settings}
              adminUrl={adminUrl}
              cloudError={cloudError}
              isQuotaPaused={isQuotaPaused}
              hasUnsyncedLocalPosts={hasUnsyncedLocalPosts}
              isSyncingCloud={isSyncingCloud}
              isIndexingAll={isIndexingAll}
              onPushLocalToCloud={handlePushLocalToCloud}
              onInstantIndexAll={handleInstantIndexAll}
              onRetryCloud={handleRetryCloud}
              onPauseCloud={handlePauseCloud}
              onCloudError={handleCloudError}
              onBack={handleGoHome}
              onSavePost={handleSavePost}
              onDeletePost={handleDeletePost}
              onTogglePin={handleTogglePin}
              onOpenPost={(item) => handleOpenItem(item, true)}
              onSaveSettings={handleSaveSettings}
              onImportBackup={handleImportBackup}
              onResetDefaults={handleResetDefaults}
              onLogout={() => {
                setAdminToken(null);
                showToast('অ্যাডমিন প্যানেল লক করা হয়েছে');
              }}
              onToast={showToast}
            />
          ) : (
            <AdminAuthGate
              onAuthenticated={(token) => {
                setAdminToken(token);
                showToast('সফলভাবে অ্যাডমিন প্যানেলে প্রবেশ করেছেন');
              }}
              onBack={handleGoHome}
            />
          )
        ) : viewMode === 'detail' ? (
          <DetailView
            item={selectedItem}
            recentPosts={recentSidebarItems}
            related={relatedItems}
            settings={settings}
            showAdultCategory={showAdultCategory}
            watchlistIds={watchlistIds}
            hasCustomThumbnail={Boolean(customThumbnails[selectedItem.id])}
            canEditThumbnail={detailOpenedFromAdmin && Boolean(adminToken)}
            ads={settings.ads}
            onBack={handleBackFromDetail}
            onOpenItem={(item) => handleOpenItem(item, detailOpenedFromAdmin)}
            onToggleSave={handleToggleSave}
            onToggleAdult={handleToggleAdult}
            onCopyPhone={handleCopyPhone}
            onJoinTelegram={() => setInfoPage('telegram')}
            onUploadThumbnail={handleUploadThumbnail}
            onResetThumbnail={handleResetThumbnail}
          />
        ) : (
          <>
            <NoticeSection
              settings={settings}
              showAdultCategory={showAdultCategory}
              activeCategory={activeCategory}
              onToggleAdult={handleToggleAdult}
              onSelectCategory={handleSelectCategory}
              onCopyPhone={handleCopyPhone}
            />

            {settings.ads?.enabled && settings.ads.topBannerCode.trim() && (
              <div className="px-3 sm:px-5 lg:px-7 pt-2 pb-1">
                <AdSlot code={settings.ads.topBannerCode} height={100} title="Top Advertisement" />
              </div>
            )}

            <TelegramBanner
              sectionTitle={sectionHeading()}
              isFiltered={Boolean(activeCategory) || viewMode === 'watchlist'}
              telegramUrl={settings.telegramUrl}
              onJoinTelegram={() => setInfoPage('telegram')}
              onClearFilter={handleGoHome}
            />

            {/* Responsive 2-col mobile / 3-col sm / 4-col md / 6-col desktop glowing portrait poster grid */}
            <section className="px-3 sm:px-5 lg:px-7 pt-3.5 pb-8">
              {visibleItems.length === 0 ? (
                <div className="py-12 px-4 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50">
                  <p className="text-base font-semibold text-slate-800 mb-1">
                    {activeCategory === 'adult-18'
                      ? 'নিরাপদ প্রিভিউ মোডে এই ক্যাটাগরিতে কোনো ডিফল্ট ছবি নেই।'
                      : viewMode === 'watchlist'
                        ? 'আপনার সংরক্ষিত তালিকায় এখনো কোনো পোস্ট নেই।'
                        : 'এই ক্যাটাগরিতে কোনো পোস্ট পাওয়া যায়নি।'}
                  </p>
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className="mt-4 px-5 py-2 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-sm font-semibold cursor-pointer"
                  >
                    সব পোস্ট দেখুন
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-3.5">
                  {visibleItems.map((item) => (
                    <PosterCard key={item.id} item={item} onOpen={handleOpenItem} />
                  ))}
                </div>
              )}

              {/* Adsterra Grid/Bottom Banner & Direct Link (only when enabled) */}
              {settings.ads?.enabled && (
                <div className="mt-6 space-y-3">
                  <AdSlot code={settings.ads.midGridBannerCode} height={105} title="Grid Advertisement" />
                  <DirectLinkBanner url={settings.ads.directLinkUrl} label={settings.ads.directLinkLabel} />
                </div>
              )}

              {/* Pagination matching portal style */}
              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 420, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[#2E3E50] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev</span>
                  </button>

                  {Array.from({ length: totalPages }).map((_, idx) => {
                    const num = idx + 1;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setPage(num);
                          window.scrollTo({ top: 420, behavior: 'smooth' });
                        }}
                        className={`w-9 h-9 rounded text-sm font-mono font-semibold cursor-pointer transition-colors ${
                          safePage === num
                            ? 'bg-[#E61E1E] text-white'
                            : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 420, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[#2E3E50] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {viewMode !== 'admin' && settings.ads?.enabled && settings.ads.nativeBannerCode.trim() && (
        <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-7 pt-4 bg-white">
          <AdSlot code={settings.ads.nativeBannerCode} height={180} title="Native Advertisement" />
        </div>
      )}

      <Footer />

      <DrawerMenu
        open={drawerOpen}
        showAdultCategory={showAdultCategory}
        activeCategory={activeCategory}
        watchlistCount={watchlistIds.length}
        onClose={() => setDrawerOpen(false)}
        onGoHome={handleGoHome}
        onSelectCategory={handleSelectCategory}
        onOpenWatchlist={() => {
          setViewMode('watchlist');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenInfo={setInfoPage}
      />

      <SearchModal
        open={searchOpen}
        initialQuery={searchInitialQuery}
        items={allItems}
        onClose={() => setSearchOpen(false)}
        onOpenItem={handleOpenItem}
      />

      <InfoModal pageId={infoPage} settings={settings} onClose={() => setInfoPage(null)} />

      {/* Copy / action feedback toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#2E3E50] text-white text-sm font-medium shadow-xl flex items-center gap-2 whitespace-nowrap"
        >
          <Check className="w-4 h-4 text-[#34E600]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
