import { CfContext, jsonResponse, verifyToken } from '../../server-lib/cfAdminAuth';
import { pingSearchEngines } from '../../server-lib/sitemapAndMeta';

export async function onRequestPost(context: CfContext): Promise<Response> {
  const authHeader = context.request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !(await verifyToken(match[1].trim(), context.env))) {
    return jsonResponse({ error: 'অননুমোদিত অনুরোধ।' }, 401);
  }

  let body: { urls?: unknown; submitAll?: unknown } = {};
  try {
    body = (await context.request.json()) as { urls?: unknown; submitAll?: unknown };
  } catch {
    body = {};
  }

  const urls = Array.isArray(body.urls)
    ? body.urls.filter((u): u is string => typeof u === 'string')
    : undefined;
  const submitAll = Boolean(body.submitAll);

  const result = await pingSearchEngines(
    urls,
    submitAll,
    context.env.GOOGLE_INDEXING_SA_JSON
  );
  return jsonResponse(result, 200);
}
