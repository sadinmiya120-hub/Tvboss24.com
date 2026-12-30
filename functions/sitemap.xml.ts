import { buildDynamicSitemapXml } from '../server-lib/sitemapAndMeta';

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const url = new URL(context.request.url);
  const forceFresh = url.searchParams.get('fresh') === '1';
  const xml = await buildDynamicSitemapXml(forceFresh);
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': forceFresh ? 'no-store' : 'public, max-age=60, s-maxage=120',
    },
  });
}
