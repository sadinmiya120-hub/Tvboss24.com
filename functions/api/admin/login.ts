import {
  CfContext,
  clearFailedAttempts,
  createToken,
  getClientIp,
  isConfigured,
  isRateLimited,
  jsonResponse,
  recordFailedAttempt,
  verifyPasscode,
} from '../../../server-lib/cfAdminAuth';

export async function onRequestPost(context: CfContext): Promise<Response> {
  const ip = getClientIp(context.request);
  if (isRateLimited(ip)) {
    return jsonResponse(
      { error: 'অনেকবার ভুল চেষ্টা হয়েছে। ১০ মিনিট পর আবার চেষ্টা করুন।' },
      429
    );
  }

  if (!isConfigured(context.env)) {
    return jsonResponse({ error: 'প্রথমে অ্যাডমিন পাসওয়ার্ড সেট করুন।' }, 409);
  }

  let body: { passcode?: unknown } = {};
  try {
    body = (await context.request.json()) as { passcode?: unknown };
  } catch {
    return jsonResponse({ error: 'অবৈধ অনুরোধ।' }, 400);
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  if (!passcode || !(await verifyPasscode(passcode, context.env))) {
    recordFailedAttempt(ip);
    return jsonResponse({ error: 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।' }, 401);
  }

  clearFailedAttempts(ip);
  const tokenData = await createToken(context.env);
  return jsonResponse(tokenData, 200);
}
