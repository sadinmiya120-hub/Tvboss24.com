import { injectCollectionSeoIntoHtml } from '../../server-lib/sitemapAndMeta';

interface CategoryContext {
  request: Request;
  env: {
    ASSETS?: {
      fetch: (req: Request) => Promise<Response>;
    };
  };
  params: {
    id?: string;
  };
}

export async function onRequestGet(context: CategoryContext): Promise<Response> {
  const assets = context.env.ASSETS;
  if (!assets) {
    return new Response('Assets binding unavailable', { status: 500 });
  }

  const res = await assets.fetch(new Request(new URL('/', context.request.url)));
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('text/html')) {
    return res;
  }

  const baseHtml = await res.text();
  const enhancedHtml = await injectCollectionSeoIntoHtml(baseHtml, context.params.id);
  const headers = new Headers(res.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  return new Response(enhancedHtml, { status: res.status, headers });
}
