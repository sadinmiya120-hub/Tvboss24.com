import { CfContext, claimPasscode, isConfigured, jsonResponse } from '../../../server-lib/cfAdminAuth';

export async function onRequestPost(context: CfContext): Promise<Response> {
  if (isConfigured(context.env)) {
    return jsonResponse({ error: 'পাসওয়ার্ড ইতিমধ্যে সেট করা আছে।' }, 409);
  }

  let body: { passcode?: unknown; confirmPasscode?: unknown } = {};
  try {
    body = (await context.request.json()) as { passcode?: unknown; confirmPasscode?: unknown };
  } catch {
    return jsonResponse({ error: 'অবৈধ অনুরোধ।' }, 400);
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  const confirmPasscode =
    typeof body.confirmPasscode === 'string' ? body.confirmPasscode.trim() : '';

  if (passcode.length < 4 || passcode.length > 64) {
    return jsonResponse({ error: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' }, 400);
  }
  if (passcode !== confirmPasscode) {
    return jsonResponse({ error: 'দুটি পাসওয়ার্ড এক মেলেনি।' }, 400);
  }

  const tokenData = await claimPasscode(passcode, context.env);
  return jsonResponse(tokenData, 201);
}
