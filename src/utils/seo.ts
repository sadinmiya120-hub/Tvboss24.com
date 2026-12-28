import { CATEGORY_PILLS } from '../data/catalog';
import { PosterItem } from '../types/media';

const SITE_ORIGIN = 'https://tvboss24.com';
const SITE_NAME = 'tvboss24.com';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/favicon-512x512.png`;

const BASE_KEYWORDS =
  'tvboss24, tvboss24.com, Bangla Serial, Bengali TV Serial, Star Jalsha Serial, Zee Bangla Serial, Colors Bangla, Sun Bangla, Sony Aath, Enterr10 Bangla, Bangla Natok, Bengali Movies, Bangla Dubbed Movies, Hindi Dubbed Movies, TV Cartoon, Daily Serial Zip Download';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string): void {
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = url;
}

function upsertJsonLd(data: Record<string, unknown>): void {
  const id = 'tvboss24-dynamic-jsonld';
  let script = document.getElementById(id) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

function toAbsoluteImageUrl(img?: string): string {
  if (!img) return DEFAULT_IMAGE;
  if (img.startsWith('http://') || img.startsWith('https://')) return img;
  if (img.startsWith('data:')) return DEFAULT_IMAGE;
  return `${SITE_ORIGIN}${img.startsWith('/') ? img : `/${img}`}`;
}

export function applyPageSeo(params: {
  viewMode: 'home' | 'watchlist' | 'detail' | 'admin';
  activeCategory: string | null;
  selectedItem: PosterItem;
  visibleItems: PosterItem[];
}): void {
  if (typeof document === 'undefined') return;
  const { viewMode, activeCategory, selectedItem, visibleItems } = params;

  // Keep /sadin120 completely out of search engine indexes
  if (viewMode === 'admin') {
    document.title = `Admin Panel — ${SITE_NAME}`;
    return;
  }

  if (viewMode === 'detail' && selectedItem) {
    const cleanDesc = `${selectedItem.title} (${selectedItem.channelName}, ${selectedItem.quality}) — ${selectedItem.synopsis}`.slice(
      0,
      160
    );
    const canonical = `${SITE_ORIGIN}/watch/${selectedItem.slug}`;
    const imgUrl = toAbsoluteImageUrl(selectedItem.thumbnail || selectedItem.image);
    const isMovie =
      selectedItem.categoryIds.some((c) => c.includes('movie') || c === 'dual-audio') ||
      selectedItem.fileType === '1Click';
    const primaryCat = CATEGORY_PILLS.find((c) => selectedItem.categoryIds.includes(c.id));

    document.title = `${selectedItem.title} | ${SITE_NAME}`;
    upsertMeta('name', 'description', cleanDesc);
    upsertMeta(
      'name',
      'keywords',
      `${selectedItem.title}, ${selectedItem.shortTitle}, ${selectedItem.channelName}, ${selectedItem.quality}, ${BASE_KEYWORDS}`
    );
    upsertCanonical(canonical);
    upsertMeta('property', 'og:type', isMovie ? 'video.movie' : 'video.tv_show');
    upsertMeta('property', 'og:url', canonical);
    upsertMeta('property', 'og:title', `${selectedItem.title} | ${SITE_NAME}`);
    upsertMeta('property', 'og:description', cleanDesc);
    upsertMeta('property', 'og:image', imgUrl);
    upsertMeta('name', 'twitter:title', `${selectedItem.title} | ${SITE_NAME}`);
    upsertMeta('name', 'twitter:description', cleanDesc);
    upsertMeta('name', 'twitter:image', imgUrl);

    upsertJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': isMovie ? 'Movie' : 'TVSeries',
          name: selectedItem.title,
          alternateName: selectedItem.shortTitle,
          description: selectedItem.synopsis,
          image: imgUrl,
          url: canonical,
          datePublished: selectedItem.date,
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
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: SITE_ORIGIN,
            },
            ...(primaryCat
              ? [
                  {
                    '@type': 'ListItem',
                    position: 2,
                    name: primaryCat.label,
                    item: `${SITE_ORIGIN}/category/${primaryCat.id}`,
                  },
                ]
              : []),
            {
              '@type': 'ListItem',
              position: primaryCat ? 3 : 2,
              name: selectedItem.shortTitle,
              item: canonical,
            },
          ],
        },
      ],
    });
    return;
  }

  const catObj = activeCategory ? CATEGORY_PILLS.find((c) => c.id === activeCategory) : null;
  const title = catObj
    ? `${catObj.label} — Bangla Serial, Natok & Movies | ${SITE_NAME}`
    : `${SITE_NAME} — Bangla Serial, Natok, Movies & TV Shows`;
  const description = catObj
    ? `Watch and download latest ${catObj.label} episodes, Bengali TV serials, Natok, and HD movies on ${SITE_NAME} with daily fast server links.`
    : `Daily updated Star Jalsha, Zee Bangla, Colors Bangla, Sun Bangla, Sony Aath serials, Bangla Natok, Bengali & Hindi Dubbed Movies, and TV Cartoons on ${SITE_NAME}.`;
  const canonical = catObj ? `${SITE_ORIGIN}/category/${catObj.id}` : SITE_ORIGIN;

  document.title = title;
  upsertMeta('name', 'description', description.slice(0, 160));
  upsertMeta(
    'name',
    'keywords',
    catObj ? `${catObj.label}, ${BASE_KEYWORDS}` : BASE_KEYWORDS
  );
  upsertCanonical(canonical);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:url', canonical);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description.slice(0, 160));
  upsertMeta('property', 'og:image', DEFAULT_IMAGE);
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description.slice(0, 160));
  upsertMeta('name', 'twitter:image', DEFAULT_IMAGE);

  upsertJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: SITE_NAME,
        alternateName: ['Tvboss24', 'Tvboss24.com'],
        url: SITE_ORIGIN,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${SITE_ORIGIN}/?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'CollectionPage',
        name: title,
        url: canonical,
        description: description.slice(0, 160),
      },
      {
        '@type': 'ItemList',
        name: catObj ? catObj.label : 'Latest Bengali Serials & Movies',
        numberOfItems: Math.min(visibleItems.length, 24),
        itemListElement: visibleItems.slice(0, 24).map((it, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: it.title,
          url: `${SITE_ORIGIN}/watch/${it.slug}`,
        })),
      },
    ],
  });
}
