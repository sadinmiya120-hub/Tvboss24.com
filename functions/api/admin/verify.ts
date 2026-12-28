import { CfContext, jsonResponse, verifyToken } from '../../../server-lib/cfAdminAuth';

export async function onRequestGet(context: CfContext): Promise<Response> {
  const authHeader = context.request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !(await verifyToken(match[1].trim(), context.env))) {
    return jsonResponse({ valid: false }, 401);
  }
  return jsonResponse({ valid: true }, 200);
}
