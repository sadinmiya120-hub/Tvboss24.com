import { injectWatchSeoIntoHtml } from '../../server-lib/sitemapAndMeta';

interface WatchContext {
  request: Request;
  env: {
    ASSETS?: {
      fetch: (req: Request) => Promise<Response>;
    };
  };
  params: {
    slug?: string;
  };
}

export async function onRequestGet(context: WatchContext): Promise<Response> {
  const assets = context.env.ASSETS;
  if (!assets) {
    return new Response('Assets binding unavailable', { status: 500 });
  }

  const indexReq = new Request(new URL('/', context.request.url));
  const res = await assets.fetch(indexReq);
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('text/html') || !context.params.slug) {
    return res;
  }

  const baseHtml = await res.text();
  const enhancedHtml = await injectWatchSeoIntoHtml(baseHtml, context.params.slug);
  const headers = new Headers(res.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1');
  headers.set('Cache-Control', 'public, max-age=30, s-maxage=60');
  return new Response(enhancedHtml, { status: res.status, headers });
}
