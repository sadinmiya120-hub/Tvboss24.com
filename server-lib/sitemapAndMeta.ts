import { CATEGORY_PILLS, POSTER_CATALOG } from '../src/data/catalog.ts';
import type { PosterItem } from '../src/types/media.ts';

const SITE_ORIGIN = 'https://tvboss24.com';
const SITE_NAME = 'tvboss24.com';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/favicon-512x512.png`;
const FIREBASE_DB_URL = 'https://tvboss24-161ed-default-rtdb.firebaseio.com';

interface CloudCatalogSnapshot {
  posts: PosterItem[];
  hiddenIds: string[];
}

let cachedSnapshot: { data: CloudCatalogSnapshot; expiresAt: number } | null = null;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 2500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadCloudCatalogSnapshot(): Promise<CloudCatalogSnapshot> {
  if (cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return cachedSnapshot.data;
  }

  const [rawPosts, rawHidden] = await Promise.all([
    fetchJsonWithTimeout<Record<string, PosterItem> | PosterItem[]>(
      `${FIREBASE_DB_URL}/tvboss24/posts.json`
    ),
    fetchJsonWithTimeout<Record<string, string> | string[]>(
      `${FIREBASE_DB_URL}/tvboss24/hiddenIds.json`
    ),
  ]);

  const posts: PosterItem[] = rawPosts
    ? (Array.isArray(rawPosts) ? rawPosts : Object.values(rawPosts)).filter(
        (p): p is PosterItem => Boolean(p && p.id && p.slug)
      )
    : [];

  const hiddenIds: string[] = rawHidden
    ? (Array.isArray(rawHidden) ? rawHidden : Object.values(rawHidden)).filter(
        (id): id is string => typeof id === 'string'
      )
    : [];

  const data = { posts, hiddenIds };
  cachedSnapshot = { data, expiresAt: Date.now() + 60 * 1000 };
  return data;
}

export async function buildDynamicSitemapXml(): Promise<string> {
  const { posts, hiddenIds } = await loadCloudCatalogSnapshot();
  const todayIso = new Date().toISOString().split('T')[0];
  const seenUrls = new Set<string>();
  const urlEntries: string[] = [];

  const addEntry = (loc: string, lastmod: string, changefreq: string, priority: string) => {
    if (seenUrls.has(loc)) return;
    seenUrls.add(loc);
    urlEntries.push(
      `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`
    );
  };

  addEntry(`${SITE_ORIGIN}/`, todayIso, 'hourly', '1.0');

  for (const cat of CATEGORY_PILLS) {
    if (cat.isAdult) continue;
    addEntry(`${SITE_ORIGIN}/category/${encodeURIComponent(cat.id)}`, todayIso, 'daily', '0.85');
  }

  for (const post of posts) {
    if (!post.slug || post.isAdult) continue;
    const modDate =
      typeof post.updatedAt === 'number' && Number.isFinite(post.updatedAt)
        ? new Date(post.updatedAt).toISOString().split('T')[0]
        : todayIso;
    addEntry(`${SITE_ORIGIN}/watch/${encodeURIComponent(post.slug)}`, modDate, 'daily', '0.90');
  }

  for (const item of POSTER_CATALOG) {
    if (hiddenIds.includes(item.id) || item.isAdult) continue;
    addEntry(`${SITE_ORIGIN}/watch/${encodeURIComponent(item.slug)}`, todayIso, 'weekly', '0.75');
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries.join('\n')}\n</urlset>\n`;
}

function replaceMetaTag(html: string, attr: 'name' | 'property', key: string, value: string): string {
  const escaped = escapeHtmlAttr(value);
  const regex = new RegExp(
    `(<meta[^>]+${attr}=["']${escapeRegex(key)}["'][^>]+content=["'])[^"']*(["'][^>]*>)`,
    'i'
  );
  if (regex.test(html)) {
    return html.replace(regex, `$1${escaped}$2`);
  }
  return html.replace('</head>', `    <meta ${attr}="${key}" content="${escaped}" />\n  </head>`);
}

export async function injectWatchSeoIntoHtml(baseHtml: string, rawSlug: string): Promise<string> {
  const slug = decodeURIComponent(rawSlug).trim();
  if (!slug) return baseHtml;

  const { posts, hiddenIds } = await loadCloudCatalogSnapshot();
  const visibleDefaults = POSTER_CATALOG.filter((m) => !hiddenIds.includes(m.id));
  const found =
    posts.find((p) => p.slug === slug) || visibleDefaults.find((p) => p.slug === slug);

  if (!found) return baseHtml;

  const pageTitle = `${found.title} | ${SITE_NAME}`;
  const pageDesc = `${found.title} (${found.channelName}, ${found.quality}) — ${found.synopsis}`.slice(
    0,
    160
  );
  const canonicalUrl = `${SITE_ORIGIN}/watch/${encodeURIComponent(found.slug)}`;
  const rawImg = found.thumbnail || found.image || '';
  const ogImg =
    rawImg.startsWith('http://') || rawImg.startsWith('https://')
      ? rawImg
      : rawImg && !rawImg.startsWith('data:')
        ? `${SITE_ORIGIN}${rawImg.startsWith('/') ? rawImg : `/${rawImg}`}`
        : DEFAULT_IMAGE;

  let out = baseHtml;
  out = out.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtmlAttr(pageTitle)}</title>`);
  out = out.replace(
    /(<link[^>]+rel=["']canonical["'][^>]+href=["'])[^"']*(["'][^>]*>)/i,
    `$1${escapeHtmlAttr(canonicalUrl)}$2`
  );
  out = replaceMetaTag(out, 'name', 'description', pageDesc);
  out = replaceMetaTag(out, 'property', 'og:url', canonicalUrl);
  out = replaceMetaTag(out, 'property', 'og:title', pageTitle);
  out = replaceMetaTag(out, 'property', 'og:description', pageDesc);
  out = replaceMetaTag(out, 'property', 'og:image', ogImg);
  out = replaceMetaTag(out, 'name', 'twitter:title', pageTitle);
  out = replaceMetaTag(out, 'name', 'twitter:description', pageDesc);
  out = replaceMetaTag(out, 'name', 'twitter:image', ogImg);

  const schemaJson = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': found.fileType === '1Click' ? 'Movie' : 'TVSeries',
    name: found.title,
    description: found.synopsis,
    image: ogImg,
    url: canonicalUrl,
    datePublished: found.date,
    inLanguage: 'bn',
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_ORIGIN,
    },
  }).replace(/</g, '\\u003c');

  out = out.replace(
    '</head>',
    `    <script type="application/ld+json">${schemaJson}</script>\n  </head>`
  );
  return out;
}
