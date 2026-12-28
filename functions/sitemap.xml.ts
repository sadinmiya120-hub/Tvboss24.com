import { buildDynamicSitemapXml } from '../server-lib/sitemapAndMeta';

export async function onRequestGet(): Promise<Response> {
  const xml = await buildDynamicSitemapXml();
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
