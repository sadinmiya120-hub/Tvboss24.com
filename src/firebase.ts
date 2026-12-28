import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getDatabase,
  increment,
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import { PosterItem, SiteSettings } from './types/media';

const firebaseConfig = {
  apiKey: 'AIzaSyAZ7DQOc0rn0w0-Vui5UO3F-xR88iWA6fM',
  authDomain: 'tvboss24-161ed.firebaseapp.com',
  databaseURL: 'https://tvboss24-161ed-default-rtdb.firebaseio.com',
  projectId: 'tvboss24-161ed',
  storageBucket: 'tvboss24-161ed.firebasestorage.app',
  messagingSenderId: '1077217589466',
  appId: '1:1077217589466:web:0d8c21e03e0323ddf4cde3',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const rtdb = getDatabase(app);

const ROOT_PATH = 'tvboss24';

export const toSafeKey = (id: string): string =>
  id.replace(/[.#$[\]/]/g, '_');

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function extractPostTimestamp(item: PosterItem): number {
  if (typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)) {
    return item.updatedAt;
  }
  const match = item.id.match(/(\d{10,})/);
  if (match) return Number(match[1]) || 0;
  return 0;
}

export function isPermissionDeniedError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${(err as { code?: string }).code ?? ''} ${err.message}`
      : String(err);
  return msg.toLowerCase().includes('permission_denied') || msg.toLowerCase().includes('permission denied');
}

export function isQuotaExceededError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${(err as { code?: string }).code ?? ''} ${err.message}`
      : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('quota') ||
    lower.includes('resource-exhausted') ||
    lower.includes('limit') ||
    lower.includes('too many') ||
    lower.includes('bandwidth')
  );
}

export interface CloudSyncCallbacks {
  onPosts: (posts: PosterItem[] | null, exists: boolean) => void;
  onHiddenIds: (ids: string[] | null, exists: boolean) => void;
  onPinnedIds: (ids: string[] | null, exists: boolean) => void;
  onThumbnails: (map: Record<string, string> | null, exists: boolean) => void;
  onSettings: (settings: Partial<SiteSettings> | null, exists: boolean) => void;
  onError: (error: unknown, path: string) => void;
}

export function subscribeCloudData(callbacks: CloudSyncCallbacks): () => void {
  const postsRef = ref(rtdb, `${ROOT_PATH}/posts`);
  const hiddenRef = ref(rtdb, `${ROOT_PATH}/hiddenIds`);
  const pinnedRef = ref(rtdb, `${ROOT_PATH}/pinnedIds`);
  const thumbsRef = ref(rtdb, `${ROOT_PATH}/thumbnails`);
  const settingsRef = ref(rtdb, `${ROOT_PATH}/settings`);

  const unsubPosts = onValue(
    postsRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        callbacks.onPosts(null, false);
        return;
      }
      const raw = snapshot.val() as Record<string, PosterItem> | PosterItem[];
      const list = Array.isArray(raw)
        ? raw.filter((item): item is PosterItem => Boolean(item && item.id))
        : Object.values(raw).filter((item): item is PosterItem => Boolean(item && item.id));
      list.sort((a, b) => extractPostTimestamp(b) - extractPostTimestamp(a));
      callbacks.onPosts(list, true);
    },
    (error) => callbacks.onError(error, `${ROOT_PATH}/posts`)
  );

  const unsubHidden = onValue(
    hiddenRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        callbacks.onHiddenIds(null, false);
        return;
      }
      const raw = snapshot.val();
      const ids = Array.isArray(raw)
        ? raw.filter((v): v is string => typeof v === 'string')
        : Object.values(raw ?? {}).filter((v): v is string => typeof v === 'string');
      callbacks.onHiddenIds(ids, true);
    },
    (error) => callbacks.onError(error, `${ROOT_PATH}/hiddenIds`)
  );

  const unsubThumbs = onValue(
    thumbsRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        callbacks.onThumbnails(null, false);
        return;
      }
      const raw = snapshot.val() as Record<string, string | { id?: string; dataUrl?: string }>;
      const map: Record<string, string> = {};
      Object.entries(raw ?? {}).forEach(([key, value]) => {
        if (typeof value === 'string') {
          map[key] = value;
        } else if (value && typeof value.dataUrl === 'string') {
          map[value.id || key] = value.dataUrl;
        }
      });
      callbacks.onThumbnails(map, true);
    },
    (error) => callbacks.onError(error, `${ROOT_PATH}/thumbnails`)
  );

  const unsubSettings = onValue(
    settingsRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        callbacks.onSettings(null, false);
        return;
      }
      const raw = snapshot.val() as Partial<SiteSettings>;
      callbacks.onSettings(raw && typeof raw === 'object' ? raw : null, true);
    },
    (error) => callbacks.onError(error, `${ROOT_PATH}/settings`)
  );

  const unsubPinned = onValue(
    pinnedRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        callbacks.onPinnedIds(null, false);
        return;
      }
      const raw = snapshot.val();
      const ids = Array.isArray(raw)
        ? raw.filter((v): v is string => typeof v === 'string')
        : Object.values(raw ?? {}).filter((v): v is string => typeof v === 'string');
      callbacks.onPinnedIds(ids, true);
    },
    (error) => callbacks.onError(error, `${ROOT_PATH}/pinnedIds`)
  );

  return () => {
    unsubPosts();
    unsubHidden();
    unsubPinned();
    unsubThumbs();
    unsubSettings();
  };
}

export async function saveCloudPost(post: PosterItem): Promise<void> {
  const payload = stripUndefined({
    ...post,
    isCustom: true,
    updatedAt: post.updatedAt ?? Date.now(),
  });
  await set(ref(rtdb, `${ROOT_PATH}/posts/${toSafeKey(post.id)}`), payload);
}

export async function deleteCloudPost(id: string): Promise<void> {
  await remove(ref(rtdb, `${ROOT_PATH}/posts/${toSafeKey(id)}`));
}

export async function saveCloudHiddenIds(ids: string[]): Promise<void> {
  await set(ref(rtdb, `${ROOT_PATH}/hiddenIds`), ids.length > 0 ? ids : null);
}

export async function saveCloudPinnedIds(ids: string[]): Promise<void> {
  await set(ref(rtdb, `${ROOT_PATH}/pinnedIds`), ids.length > 0 ? ids : null);
}

export async function saveCloudThumbnail(id: string, dataUrl: string): Promise<void> {
  await set(ref(rtdb, `${ROOT_PATH}/thumbnails/${toSafeKey(id)}`), {
    id,
    dataUrl,
    updatedAt: Date.now(),
  });
}

export async function deleteCloudThumbnail(id: string): Promise<void> {
  await remove(ref(rtdb, `${ROOT_PATH}/thumbnails/${toSafeKey(id)}`));
}

export async function saveCloudSettings(settings: SiteSettings): Promise<void> {
  await set(ref(rtdb, `${ROOT_PATH}/settings`), stripUndefined(settings));
}

export async function pushAllDataToCloud(payload: {
  customPosts: PosterItem[];
  hiddenIds: string[];
  pinnedIds?: string[];
  customThumbnails: Record<string, string>;
  settings: SiteSettings;
}): Promise<void> {
  const postsMap: Record<string, PosterItem> = {};
  payload.customPosts.forEach((post, idx) => {
    postsMap[toSafeKey(post.id)] = stripUndefined({
      ...post,
      isCustom: true,
      updatedAt: post.updatedAt ?? Date.now() - idx,
    });
  });

  const thumbsMap: Record<string, { id: string; dataUrl: string; updatedAt: number }> = {};
  Object.entries(payload.customThumbnails).forEach(([id, dataUrl]) => {
    if (typeof dataUrl === 'string' && dataUrl) {
      thumbsMap[toSafeKey(id)] = {
        id,
        dataUrl,
        updatedAt: Date.now(),
      };
    }
  });

  const updates: Record<string, unknown> = {
    posts: Object.keys(postsMap).length > 0 ? postsMap : null,
    hiddenIds: payload.hiddenIds.length > 0 ? payload.hiddenIds : null,
    thumbnails: Object.keys(thumbsMap).length > 0 ? thumbsMap : null,
    settings: stripUndefined(payload.settings),
  };
  if (payload.pinnedIds !== undefined) {
    updates.pinnedIds = payload.pinnedIds.length > 0 ? payload.pinnedIds : null;
  }

  await update(ref(rtdb, ROOT_PATH), updates);
}

export async function resetAllCloudData(defaultSettings: SiteSettings): Promise<void> {
  await set(ref(rtdb, ROOT_PATH), {
    posts: null,
    hiddenIds: null,
    pinnedIds: null,
    thumbnails: null,
    settings: stripUndefined(defaultSettings),
  });
}

function getOrCreateSessionId(): string {
  const key = 'tvboss24_session_id';
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const generated = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

/**
 * Low-quota presence & visit tracker:
 * - Writes `true` (4 bytes) to presence/{sessionId} with automatic onDisconnect removal
 * - Increments totalVisits & daily/{todayKey} at most ONCE per browser session per day
 */
export function trackVisitorSession(
  todayKey: string,
  onError: (err: unknown) => void
): () => void {
  const sessionId = getOrCreateSessionId();
  const presenceRef = ref(rtdb, `${ROOT_PATH}/presence/${sessionId}`);
  const connectedRef = ref(rtdb, '.info/connected');

  const unsubConnected = onValue(connectedRef, (snap) => {
    if (snap.val() !== true) return;
    onDisconnect(presenceRef)
      .remove()
      .catch(() => {});
    set(presenceRef, true).catch((err) => onError(err));
  });

  // Count each unique session once per day to keep writes minimal
  const visitFlagKey = `tvboss24_visit_counted_${todayKey}`;
  let alreadyCounted = false;
  try {
    alreadyCounted = window.sessionStorage.getItem(visitFlagKey) === '1';
  } catch {
    alreadyCounted = false;
  }

  if (!alreadyCounted) {
    try {
      window.sessionStorage.setItem(visitFlagKey, '1');
    } catch {
      // ignore storage errors
    }
    update(ref(rtdb, `${ROOT_PATH}/analytics`), {
      totalVisits: increment(1),
      [`daily/${todayKey}`]: increment(1),
    }).catch((err) => onError(err));
  }

  return () => {
    unsubConnected();
    remove(presenceRef).catch(() => {});
  };
}

export interface AdminAnalyticsCallbacks {
  onOnlineCount: (count: number) => void;
  onAnalytics: (totalVisits: number, daily: Record<string, number>) => void;
  onError: (err: unknown) => void;
}

/**
 * Subscribed ONLY inside the Admin Panel so normal visitors never read presence/analytics lists.
 */
export function subscribeAdminAnalytics(callbacks: AdminAnalyticsCallbacks): () => void {
  const presenceRef = ref(rtdb, `${ROOT_PATH}/presence`);
  const analyticsRef = ref(rtdb, `${ROOT_PATH}/analytics`);

  const unsubPresence = onValue(
    presenceRef,
    (snap) => {
      if (!snap.exists()) {
        callbacks.onOnlineCount(0);
        return;
      }
      const val = snap.val();
      const count = val && typeof val === 'object' ? Object.keys(val).length : 0;
      callbacks.onOnlineCount(count);
    },
    (err) => callbacks.onError(err)
  );

  const unsubAnalytics = onValue(
    analyticsRef,
    (snap) => {
      if (!snap.exists()) {
        callbacks.onAnalytics(0, {});
        return;
      }
      const val = snap.val() as { totalVisits?: number; daily?: Record<string, number> };
      const total = typeof val.totalVisits === 'number' ? val.totalVisits : 0;
      const daily: Record<string, number> = {};
      if (val.daily && typeof val.daily === 'object') {
        Object.entries(val.daily).forEach(([k, v]) => {
          if (typeof v === 'number' && Number.isFinite(v)) {
            daily[k] = v;
          }
        });
      }
      callbacks.onAnalytics(total, daily);
    },
    (err) => callbacks.onError(err)
  );

  return () => {
    unsubPresence();
    unsubAnalytics();
  };
}

export async function resetCloudAnalytics(): Promise<void> {
  await set(ref(rtdb, `${ROOT_PATH}/analytics`), {
    totalVisits: 0,
    daily: null,
  });
}
