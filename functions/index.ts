import { injectCollectionSeoIntoHtml } from '../server-lib/sitemapAndMeta';

interface HomeContext {
  request: Request;
  env: {
    ASSETS?: {
      fetch: (req: Request) => Promise<Response>;
    };
  };
}

export async function onRequestGet(context: HomeContext): Promise<Response> {
  const assets = context.env.ASSETS;
  if (!assets) {
    return new Response('Assets binding unavailable', { status: 500 });
  }

  const res = await assets.fetch(new Request(new URL('/', context.request.url)));
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('text/html')) {
    return res;
  }

  const reqUrl = new URL(context.request.url);
  const forceFresh = reqUrl.searchParams.get('fresh') === '1';
  const baseHtml = await res.text();
  const enhancedHtml = await injectCollectionSeoIntoHtml(baseHtml, undefined, forceFresh);
  const headers = new Headers(res.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1');
  headers.set('Cache-Control', 'public, max-age=30, s-maxage=60');
  return new Response(enhancedHtml, { status: res.status, headers });
}
