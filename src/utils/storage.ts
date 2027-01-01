import { AdSettings, PosterItem, SiteSettings } from '../types/media';
import { SITE_CONTACT } from '../data/catalog';

const WATCHLIST_KEY = 'bdboss24_watchlist_v2';
const ADULT_KEY = 'bdboss24_show_adult_v1';
const CUSTOM_POSTS_KEY = 'tvboss24_custom_posts_v1';
const HIDDEN_POSTS_KEY = 'tvboss24_hidden_posts_v1';
const PINNED_POSTS_KEY = 'tvboss24_pinned_posts_v1';
const SITE_SETTINGS_KEY = 'tvboss24_site_settings_v1';
const CUSTOM_THUMBS_KEY = 'tvboss24_custom_thumbs_v1';

export const DEFAULT_NOTICE_HEADLINE =
  'স্টার জলসা, জি বাংলা, কালার্স বাংলা, সান বাংলা, এন্টার 10 বাংলার নাটক পেতে আমাদের সাথে যোগাযোগ করুন !';

export const DEFAULT_AD_SETTINGS: AdSettings = {
  enabled: false,
  topBannerCode: '',
  midGridBannerCode: '',
  detailBannerCode: '',
  nativeBannerCode: '',
  socialBarScriptUrl: '',
  popunderScriptUrl: '',
  directLinkUrl: '',
  directLinkLabel: 'Direct Sponsor Link',
  preRollEnabled: false,
  preRollSkipSec: 5,
  preRollRepeatMinutes: 0,
  preRollAdCode: '',
  preRollVideoUrl: '',
  preRollClickUrl: '',
  preRollCtaLabel: 'বিজ্ঞাপন দেখুন',
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  primaryPhone: SITE_CONTACT.primaryPhone,
  emergencyPhone: SITE_CONTACT.primaryPhone,
  monthlyPrice: SITE_CONTACT.monthlyPrice,
  paymentMethods: SITE_CONTACT.paymentMethods,
  telegramHandle: SITE_CONTACT.telegramHandle,
  telegramUrl: SITE_CONTACT.telegramUrl,
  noticeHeadline: DEFAULT_NOTICE_HEADLINE,
  customNoticeText: '',
  ads: DEFAULT_AD_SETTINGS,
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const loadWatchlist = (): string[] => safeRead<string[]>(WATCHLIST_KEY, []);
export const saveWatchlist = (ids: string[]) => safeWrite(WATCHLIST_KEY, ids);

export const loadShowAdult = (): boolean => safeRead<boolean>(ADULT_KEY, true);
export const saveShowAdult = (show: boolean) => safeWrite(ADULT_KEY, show);

export const loadCustomPosts = (): PosterItem[] => safeRead<PosterItem[]>(CUSTOM_POSTS_KEY, []);
export const saveCustomPosts = (items: PosterItem[]) => safeWrite(CUSTOM_POSTS_KEY, items);

export const loadHiddenPostIds = (): string[] => safeRead<string[]>(HIDDEN_POSTS_KEY, []);
export const saveHiddenPostIds = (ids: string[]) => safeWrite(HIDDEN_POSTS_KEY, ids);

export const loadPinnedPostIds = (): string[] => safeRead<string[]>(PINNED_POSTS_KEY, []);
export const savePinnedPostIds = (ids: string[]) => safeWrite(PINNED_POSTS_KEY, ids);

export const loadCustomThumbnails = (): Record<string, string> =>
  safeRead<Record<string, string>>(CUSTOM_THUMBS_KEY, {});
export const saveCustomThumbnails = (map: Record<string, string>) =>
  safeWrite(CUSTOM_THUMBS_KEY, map);

export const loadSiteSettings = (): SiteSettings => {
  const stored = safeRead<Partial<SiteSettings>>(SITE_SETTINGS_KEY, {});
  const rawHandle = stored.telegramHandle?.trim();
  const rawUrl = stored.telegramUrl?.trim();
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...stored,
    telegramHandle:
      rawHandle && rawHandle !== '@tvboss24_updates'
        ? rawHandle
        : SITE_CONTACT.telegramHandle,
    telegramUrl: rawUrl || SITE_CONTACT.telegramUrl,
    ads: {
      ...DEFAULT_AD_SETTINGS,
      ...(stored.ads ?? {}),
    },
  };
};
export const saveSiteSettings = (settings: SiteSettings) => safeWrite(SITE_SETTINGS_KEY, settings);

export const isSafeHttpUrl = (value?: string): boolean => {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
};

/**
 * Extracts a safe https:// script src URL whether the admin pasted a plain URL
 * or a full <script src="https://..."></script> snippet from Adsterra.
 */
export const extractSafeScriptUrl = (raw?: string): string => {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const srcMatch = trimmed.match(/src=["'](https:\/\/[^"']+)["']/i);
  if (srcMatch?.[1]) return srcMatch[1];
  if (trimmed.startsWith('https://') && !/\s/.test(trimmed)) return trimmed;
  return '';
};

/**
 * Compresses an uploaded image file to a compact JPEG data URL suitable for localStorage.
 */
export function compressImageFile(
  file: File,
  maxWidth = 640,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const LOCAL_ANALYTICS_KEY = 'tvboss24_local_analytics_v1';
const QUOTA_PAUSE_KEY = 'tvboss24_quota_pause_until_v1';

export interface LocalAnalyticsCache {
  totalVisits: number;
  daily: Record<string, number>;
}

export const getTodayDateKey = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const loadLocalAnalytics = (): LocalAnalyticsCache =>
  safeRead<LocalAnalyticsCache>(LOCAL_ANALYTICS_KEY, { totalVisits: 0, daily: {} });

export const saveLocalAnalytics = (data: LocalAnalyticsCache) =>
  safeWrite(LOCAL_ANALYTICS_KEY, data);

export const bumpLocalAnalytics = (): LocalAnalyticsCache => {
  const key = getTodayDateKey();
  const current = loadLocalAnalytics();
  const nextDaily = { ...current.daily, [key]: (current.daily[key] ?? 0) + 1 };
  // Keep only last 14 days locally to keep storage tidy
  const sortedKeys = Object.keys(nextDaily).sort().slice(-14);
  const trimmedDaily: Record<string, number> = {};
  sortedKeys.forEach((k) => {
    trimmedDaily[k] = nextDaily[k];
  });
  const next: LocalAnalyticsCache = {
    totalVisits: current.totalVisits + 1,
    daily: trimmedDaily,
  };
  saveLocalAnalytics(next);
  return next;
};

export const loadQuotaPausedUntil = (): number => safeRead<number>(QUOTA_PAUSE_KEY, 0);
export const saveQuotaPausedUntil = (ts: number) => safeWrite(QUOTA_PAUSE_KEY, ts);

