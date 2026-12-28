import { CfContext, getPasscodeSource, isConfigured, jsonResponse } from '../../../server-lib/cfAdminAuth';

export async function onRequestGet(context: CfContext): Promise<Response> {
  return jsonResponse({
    configured: isConfigured(context.env),
    source: getPasscodeSource(context.env),
  });
}
