import { CATEGORY_PILLS, POSTER_CATALOG } from '../src/data/catalog.ts';
import type { PosterItem } from '../src/types/media.ts';

export const SITE_ORIGIN = 'https://tvboss24.com';
const SITE_NAME = 'tvboss24.com';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/favicon-512x512.png`;
const FIREBASE_DB_URL = 'https://tvboss24-161ed-default-rtdb.firebaseio.com';
const INDEXNOW_KEY = 'tvboss24indexnow2026key';
const INDEXNOW_KEY_LOCATION = `${SITE_ORIGIN}/${INDEXNOW_KEY}.txt`;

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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolvePublicImageUrl(rawImg?: string): string {
  if (!rawImg) return DEFAULT_IMAGE;
  if (rawImg.startsWith('http://') || rawImg.startsWith('https://')) return rawImg;
  if (rawImg.startsWith('data:')) return DEFAULT_IMAGE;
  return `${SITE_ORIGIN}${rawImg.startsWith('/') ? rawImg : `/${rawImg}`}`;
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

export async function loadCloudCatalogSnapshot(forceFresh = false): Promise<CloudCatalogSnapshot> {
  if (!forceFresh && cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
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
    ? (Array.isArray(rawPosts) ? rawPosts : Object.values(rawPosts))
        .filter((p): p is PosterItem => Boolean(p && p.id && p.slug))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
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

function getCombinedPublicItems(snapshot: CloudCatalogSnapshot): PosterItem[] {
  const { posts, hiddenIds } = snapshot;
  const visibleDefaults = POSTER_CATALOG.filter((m) => !hiddenIds.includes(m.id));
  const combined = [...posts, ...visibleDefaults];
  const seen = new Set<string>();
  return combined.filter((item) => {
    if (!item.slug || item.isAdult || seen.has(item.slug)) return false;
    seen.add(item.slug);
    return true;
  });
}

export async function buildDynamicSitemapXml(forceFresh = false): Promise<string> {
  const snapshot = await loadCloudCatalogSnapshot(forceFresh);
  const todayIso = new Date().toISOString();
  const seenUrls = new Set<string>();
  const urlEntries: string[] = [];

  const addEntry = (
    loc: string,
    lastmod: string,
    changefreq: string,
    priority: string,
    imageUrl?: string,
    imageTitle?: string
  ) => {
    if (seenUrls.has(loc)) return;
    seenUrls.add(loc);
    const imgBlock =
      imageUrl && !imageUrl.startsWith('data:')
        ? `\n    <image:image>\n      <image:loc>${escapeXml(imageUrl)}</image:loc>${
            imageTitle ? `\n      <image:title>${escapeXml(imageTitle)}</image:title>` : ''
          }\n    </image:image>`
        : '';
    urlEntries.push(
      `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>${imgBlock}\n  </url>`
    );
  };

  addEntry(`${SITE_ORIGIN}/`, todayIso, 'hourly', '1.0');

  for (const cat of CATEGORY_PILLS) {
    if (cat.isAdult) continue;
    addEntry(`${SITE_ORIGIN}/category/${encodeURIComponent(cat.id)}`, todayIso, 'daily', '0.85');
  }

  for (const post of snapshot.posts) {
    if (!post.slug || post.isAdult) continue;
    const modDate =
      typeof post.updatedAt === 'number' && Number.isFinite(post.updatedAt)
        ? new Date(post.updatedAt).toISOString()
        : todayIso;
    const imgUrl = resolvePublicImageUrl(post.thumbnail || post.image);
    addEntry(
      `${SITE_ORIGIN}/watch/${encodeURIComponent(post.slug)}`,
      modDate,
      'hourly',
      '0.95',
      imgUrl,
      post.title
    );
  }

  for (const item of POSTER_CATALOG) {
    if (snapshot.hiddenIds.includes(item.id) || item.isAdult) continue;
    const imgUrl = resolvePublicImageUrl(item.thumbnail || item.image);
    addEntry(
      `${SITE_ORIGIN}/watch/${encodeURIComponent(item.slug)}`,
      todayIso,
      'weekly',
      '0.75',
      imgUrl,
      item.title
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urlEntries.join('\n')}\n</urlset>\n`;
}

export async function buildDynamicRssXml(forceFresh = false): Promise<string> {
  const snapshot = await loadCloudCatalogSnapshot(forceFresh);
  const items = getCombinedPublicItems(snapshot).slice(0, 60);
  const buildDate = new Date().toUTCString();

  const itemXml = items
    .map((item) => {
      const link = `${SITE_ORIGIN}/watch/${encodeURIComponent(item.slug)}`;
      const pubDate =
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
          ? new Date(item.updatedAt).toUTCString()
          : buildDate;
      const desc = `${item.title} (${item.channelName}, ${item.quality}) — ${item.synopsis}`;
      const imgUrl = resolvePublicImageUrl(item.thumbnail || item.image);
      const enclosure = imgUrl
        ? `\n      <enclosure url="${escapeXml(imgUrl)}" type="image/jpeg" length="0" />`
        : '';
      return `    <item>\n      <title>${escapeXml(item.title)}</title>\n      <link>${escapeXml(link)}</link>\n      <guid isPermaLink="true">${escapeXml(link)}</guid>\n      <pubDate>${escapeXml(pubDate)}</pubDate>\n      <category>${escapeXml(item.channelName)}</category>\n      <description>${escapeXml(desc)}</description>${enclosure}\n    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${escapeXml(SITE_NAME)} — Latest Bangla Serial, Natok &amp; Movies</title>\n    <link>${SITE_ORIGIN}/</link>\n    <atom:link href="${SITE_ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />\n    <description>Daily updated Star Jalsha, Zee Bangla, Colors Bangla, Sun Bangla, Sony Aath serials, Bangla Natok, Bengali &amp; Hindi Dubbed Movies, and TV Cartoons on ${escapeXml(SITE_NAME)}.</description>\n    <language>bn</language>\n    <lastBuildDate>${escapeXml(buildDate)}</lastBuildDate>\n${itemXml}\n  </channel>\n</rss>\n`;
}

export async function collectAllIndexableUrls(forceFresh = false): Promise<string[]> {
  const snapshot = await loadCloudCatalogSnapshot(forceFresh);
  const urls: string[] = [`${SITE_ORIGIN}/`];

  for (const cat of CATEGORY_PILLS) {
    if (!cat.isAdult) {
      urls.push(`${SITE_ORIGIN}/category/${encodeURIComponent(cat.id)}`);
    }
  }

  for (const item of getCombinedPublicItems(snapshot)) {
    urls.push(`${SITE_ORIGIN}/watch/${encodeURIComponent(item.slug)}`);
  }

  return Array.from(new Set(urls));
}

export interface IndexPingResult {
  submittedCount: number;
  indexNowOk: boolean;
  indexNowStatus: number;
  webSubOk: boolean;
  webSubStatus: number;
}

export async function pingSearchEngines(
  inputUrls?: string[],
  submitAll = false
): Promise<IndexPingResult> {
  const rawUrls =
    submitAll || !inputUrls || inputUrls.length === 0
      ? await collectAllIndexableUrls(true)
      : inputUrls;

  const cleanUrls = Array.from(
    new Set(
      rawUrls
        .map((u) => u.trim())
        .filter((u) => u.startsWith(SITE_ORIGIN))
    )
  ).slice(0, 500);

  if (cleanUrls.length === 0) {
    cleanUrls.push(`${SITE_ORIGIN}/`);
  }

  let indexNowOk = false;
  let indexNowStatus = 0;
  let webSubOk = false;
  let webSubStatus = 0;

  // Ping IndexNow (Bing, Yandex, Naver, Seznam, Yep, DuckDuckGo feed) + WebSub RSS hub in parallel
  const [indexNowRes, webSubRes] = await Promise.allSettled([
    fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: 'tvboss24.com',
        key: INDEXNOW_KEY,
        keyLocation: INDEXNOW_KEY_LOCATION,
        urlList: cleanUrls,
      }),
    }),
    fetch('https://pubsubhubbub.appspot.com/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        'hub.mode': 'publish',
        'hub.url': `${SITE_ORIGIN}/rss.xml`,
      }).toString(),
    }),
  ]);

  if (indexNowRes.status === 'fulfilled') {
    indexNowStatus = indexNowRes.value.status;
    indexNowOk = indexNowRes.value.ok;
  }

  if (webSubRes.status === 'fulfilled') {
    webSubStatus = webSubRes.value.status;
    webSubOk = webSubRes.value.ok;
  }

  return {
    submittedCount: cleanUrls.length,
    indexNowOk,
    indexNowStatus,
    webSubOk,
    webSubStatus,
  };
}

function replaceMetaTag(html: string, attr: 'name' | 'property', key: string, value: string): string {
  const escaped = escapeHtml(value);
  const regex = new RegExp(
    `(<meta[^>]+${attr}=["']${escapeRegex(key)}["'][^>]+content=["'])[^"']*(["'][^>]*>)`,
    'i'
  );
  if (regex.test(html)) {
    return html.replace(regex, `$1${escaped}$2`);
  }
  return html.replace('</head>', `    <meta ${attr}="${key}" content="${escaped}" />\n  </head>`);
}

function injectRootSsrHtml(html: string, innerHtml: string): string {
  return html.replace(/<div id="root">\s*<\/div>/i, `<div id="root">${innerHtml}</div>`);
}

export async function injectWatchSeoIntoHtml(baseHtml: string, rawSlug: string): Promise<string> {
  const slug = decodeURIComponent(rawSlug).trim();
  if (!slug) return baseHtml;

  const snapshot = await loadCloudCatalogSnapshot();
  const visibleDefaults = POSTER_CATALOG.filter((m) => !snapshot.hiddenIds.includes(m.id));
  const found =
    snapshot.posts.find((p) => p.slug === slug) || visibleDefaults.find((p) => p.slug === slug);

  if (!found) return baseHtml;

  const pageTitle = `${found.title} | ${SITE_NAME}`;
  const pageDesc = `${found.title} (${found.channelName}, ${found.quality}) — ${found.synopsis}`.slice(
    0,
    160
  );
  const canonicalUrl = `${SITE_ORIGIN}/watch/${encodeURIComponent(found.slug)}`;
  const ogImg = resolvePublicImageUrl(found.thumbnail || found.image);
  const isMovie =
    found.categoryIds.some((c) => c.includes('movie') || c === 'dual-audio') ||
    found.fileType === '1Click';
  const primaryCat = CATEGORY_PILLS.find((c) => found.categoryIds.includes(c.id));

  let out = baseHtml;
  out = out.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(pageTitle)}</title>`);
  out = out.replace(
    /(<link[^>]+rel=["']canonical["'][^>]+href=["'])[^"']*(["'][^>]*>)/i,
    `$1${escapeHtml(canonicalUrl)}$2`
  );
  out = replaceMetaTag(out, 'name', 'description', pageDesc);
  out = replaceMetaTag(
    out,
    'name',
    'keywords',
    `${found.title}, ${found.shortTitle}, ${found.channelName}, ${found.quality}, tvboss24.com`
  );
  out = replaceMetaTag(out, 'property', 'og:type', isMovie ? 'video.movie' : 'video.tv_show');
  out = replaceMetaTag(out, 'property', 'og:url', canonicalUrl);
  out = replaceMetaTag(out, 'property', 'og:title', pageTitle);
  out = replaceMetaTag(out, 'property', 'og:description', pageDesc);
  out = replaceMetaTag(out, 'property', 'og:image', ogImg);
  out = replaceMetaTag(out, 'name', 'twitter:title', pageTitle);
  out = replaceMetaTag(out, 'name', 'twitter:description', pageDesc);
  out = replaceMetaTag(out, 'name', 'twitter:image', ogImg);

  const schemaJson = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': isMovie ? 'Movie' : 'TVSeries',
        name: found.title,
        alternateName: found.shortTitle,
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
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_ORIGIN },
          ...(primaryCat
            ? [
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: primaryCat.label,
                  item: `${SITE_ORIGIN}/category/${encodeURIComponent(primaryCat.id)}`,
                },
              ]
            : []),
          {
            '@type': 'ListItem',
            position: primaryCat ? 3 : 2,
            name: found.shortTitle,
            item: canonicalUrl,
          },
        ],
      },
    ],
  }).replace(/</g, '\\u003c');

  out = out.replace(
    '</head>',
    `    <script type="application/ld+json">${schemaJson}</script>\n  </head>`
  );

  // Inject semantic HTML inside #root so Googlebot/Bingbot reads full post content & internal links before hydration
  const related = getCombinedPublicItems(snapshot)
    .filter((it) => it.slug !== found.slug)
    .slice(0, 12);

  const ssrBody = `
<article style="max-width:960px;margin:0 auto;padding:16px;font-family:sans-serif;background:#fff">
  <nav aria-label="Breadcrumb"><a href="/">Home</a>${
    primaryCat
      ? ` &rsaquo; <a href="/category/${escapeHtml(primaryCat.id)}">${escapeHtml(primaryCat.label)}</a>`
      : ''
  }</nav>
  <h1>${escapeHtml(found.title)}</h1>
  <p>Date: ${escapeHtml(found.date)} | Channel: ${escapeHtml(found.channelName)} | Quality: ${escapeHtml(found.quality)}</p>
  <img src="${escapeHtml(ogImg)}" alt="${escapeHtml(found.title)}" width="430" />
  <p>${escapeHtml(found.synopsis)}</p>
  <section>
    <h2>Recent Posts</h2>
    <ul>${related
      .map(
        (rel) =>
          `<li><a href="/watch/${escapeHtml(rel.slug)}">${escapeHtml(rel.title)}</a></li>`
      )
      .join('')}</ul>
  </section>
</article>`;

  return injectRootSsrHtml(out, ssrBody);
}

export async function injectCollectionSeoIntoHtml(
  baseHtml: string,
  rawCategoryId?: string
): Promise<string> {
  const categoryId = rawCategoryId ? decodeURIComponent(rawCategoryId).trim() : '';
  const catObj = categoryId ? CATEGORY_PILLS.find((c) => c.id === categoryId) : null;
  if (categoryId && !catObj) return baseHtml;

  const snapshot = await loadCloudCatalogSnapshot();
  const allPublic = getCombinedPublicItems(snapshot);
  const items = catObj
    ? allPublic.filter((m) => m.categoryIds.includes(catObj.id))
    : allPublic;

  const title = catObj
    ? `${catObj.label} — Bangla Serial, Natok & Movies | ${SITE_NAME}`
    : `${SITE_NAME} — Bangla Serial, Natok, Movies & TV Shows`;
  const description = catObj
    ? `Watch and download latest ${catObj.label} episodes, Bengali TV serials, Natok, and HD movies on ${SITE_NAME} with daily fast server links.`
    : `Daily updated Star Jalsha, Zee Bangla, Colors Bangla, Sun Bangla, Sony Aath serials, Bangla Natok, Bengali & Hindi Dubbed Movies, and TV Cartoons on ${SITE_NAME}.`;
  const canonicalUrl = catObj
    ? `${SITE_ORIGIN}/category/${encodeURIComponent(catObj.id)}`
    : `${SITE_ORIGIN}/`;

  let out = baseHtml;
  out = out.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  out = out.replace(
    /(<link[^>]+rel=["']canonical["'][^>]+href=["'])[^"']*(["'][^>]*>)/i,
    `$1${escapeHtml(canonicalUrl)}$2`
  );
  out = replaceMetaTag(out, 'name', 'description', description.slice(0, 160));
  out = replaceMetaTag(out, 'property', 'og:url', canonicalUrl);
  out = replaceMetaTag(out, 'property', 'og:title', title);
  out = replaceMetaTag(out, 'property', 'og:description', description.slice(0, 160));
  out = replaceMetaTag(out, 'name', 'twitter:title', title);
  out = replaceMetaTag(out, 'name', 'twitter:description', description.slice(0, 160));

  const listed = items.slice(0, 60);
  const collectionSchema = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: title,
        url: canonicalUrl,
        description: description.slice(0, 160),
      },
      {
        '@type': 'ItemList',
        name: catObj ? catObj.label : 'Latest Bengali Serials & Movies',
        numberOfItems: listed.length,
        itemListElement: listed.map((it, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: it.title,
          url: `${SITE_ORIGIN}/watch/${encodeURIComponent(it.slug)}`,
        })),
      },
    ],
  }).replace(/</g, '\\u003c');

  out = out.replace(
    '</head>',
    `    <script type="application/ld+json">${collectionSchema}</script>\n  </head>`
  );

  // Inject crawlable links to all categories & posts inside #root so Google/Bing discovers every post immediately
  const ssrBody = `
<main style="max-width:1200px;margin:0 auto;padding:16px;font-family:sans-serif;background:#fff">
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(description)}</p>
  <nav aria-label="Categories">${CATEGORY_PILLS.filter((c) => !c.isAdult)
    .map(
      (c) =>
        `<a href="/category/${escapeHtml(c.id)}" style="margin-right:10px">${escapeHtml(c.label)}</a>`
    )
    .join('')}</nav>
  <ul>${listed
    .map(
      (it) =>
        `<li><a href="/watch/${escapeHtml(it.slug)}">${escapeHtml(it.title)} (${escapeHtml(it.date)})</a></li>`
    )
    .join('')}</ul>
</main>`;

  return injectRootSsrHtml(out, ssrBody);
}
