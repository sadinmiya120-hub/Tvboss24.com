interface CfEnv {
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
}

interface CfContext {
  request: Request;
  env: CfEnv;
  params: {
    route?: string;
  };
}

interface StoredPbkdf2 {
  saltHex: string;
  hashHex: string;
}

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 8;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Runtime fallback signing key in isolate memory when SESSION_SECRET is unset
const runtimeFallbackSecret = crypto.getRandomValues(new Uint8Array(32));
let claimedPasscode: StoredPbkdf2 | null = null;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivePbkdf2Hex(passcode: string, saltBytes: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toHex(new Uint8Array(bits));
}

async function getSigningKey(env: CfEnv): Promise<CryptoKey> {
  const rawSecret = env.SESSION_SECRET?.trim()
    ? encoder.encode(env.SESSION_SECRET.trim())
    : runtimeFallbackSecret;
  return crypto.subtle.importKey(
    'raw',
    rawSecret as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function createToken(env: CfEnv): Promise<{ token: string; expiresIn: number }> {
  const now = Date.now();
  const payload = JSON.stringify({
    sub: 'admin',
    iat: now,
    exp: now + TOKEN_TTL_MS,
    jti: toHex(crypto.getRandomValues(new Uint8Array(12))),
  });
  const encodedPayload = toBase64Url(encoder.encode(payload));
  const key = await getSigningKey(env);
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(encodedPayload));
  const encodedSig = toBase64Url(new Uint8Array(sigBuf));
  return { token: `${encodedPayload}.${encodedSig}`, expiresIn: TOKEN_TTL_MS };
}

async function verifyToken(token: string, env: CfEnv): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return false;

  try {
    const key = await getSigningKey(env);
    const sigBytes = fromBase64Url(encodedSig);
    const validSig = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes as BufferSource,
      encoder.encode(encodedPayload)
    );
    if (!validSig) return false;

    const payloadJson = decoder.decode(fromBase64Url(encodedPayload));
    const parsed = JSON.parse(payloadJson) as { sub?: string; exp?: number };
    return parsed.sub === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getEnvPasscode(env: CfEnv): string {
  return (env.ADMIN_PASSCODE ?? '').trim();
}

function isConfigured(env: CfEnv): boolean {
  return getEnvPasscode(env).length > 0 || claimedPasscode !== null;
}

async function verifyPasscode(input: string, env: CfEnv): Promise<boolean> {
  const envPass = getEnvPasscode(env);
  if (envPass.length > 0) {
    const salt = encoder.encode('tvboss24-cf-env-salt-v1');
    const [candHex, expectedHex] = await Promise.all([
      derivePbkdf2Hex(input, salt),
      derivePbkdf2Hex(envPass, salt),
    ]);
    return timingSafeEqualBytes(fromHex(candHex), fromHex(expectedHex));
  }
  if (!claimedPasscode) return false;
  const candHex = await derivePbkdf2Hex(input, fromHex(claimedPasscode.saltHex));
  return timingSafeEqualBytes(fromHex(candHex), fromHex(claimedPasscode.hashHex));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function onRequest(context: CfContext): Promise<Response> {
  const { request, env, params } = context;
  const route = (params.route || '').toLowerCase();
  const method = request.method.toUpperCase();

  if (route === 'status' && method === 'GET') {
    return jsonResponse({
      configured: isConfigured(env),
      source: getEnvPasscode(env).length > 0 ? 'env' : claimedPasscode ? 'claimed' : 'none',
    });
  }

  if (route === 'setup' && method === 'POST') {
    if (isConfigured(env)) {
      return jsonResponse({ error: 'পাসওয়ার্ড ইতিমধ্যে সেট করা আছে।' }, 409);
    }
    let body: { passcode?: unknown; confirmPasscode?: unknown } = {};
    try {
      body = (await request.json()) as { passcode?: unknown; confirmPasscode?: unknown };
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

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hashHex = await derivePbkdf2Hex(passcode, salt);
    claimedPasscode = { saltHex: toHex(salt), hashHex };

    const tokenData = await createToken(env);
    return jsonResponse(tokenData, 201);
  }

  if (route === 'login' && method === 'POST') {
    const ip = getClientIp(request);
    const attempt = loginAttempts.get(ip);
    if (attempt && Date.now() <= attempt.resetAt && attempt.count >= MAX_FAILED_ATTEMPTS) {
      return jsonResponse(
        { error: 'অনেকবার ভুল চেষ্টা হয়েছে। ১০ মিনিট পর আবার চেষ্টা করুন।' },
        429
      );
    }

    if (!isConfigured(env)) {
      return jsonResponse({ error: 'প্রথমে অ্যাডমিন পাসওয়ার্ড সেট করুন।' }, 409);
    }

    let body: { passcode?: unknown } = {};
    try {
      body = (await request.json()) as { passcode?: unknown };
    } catch {
      return jsonResponse({ error: 'অবৈধ অনুরোধ।' }, 400);
    }
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!passcode || !(await verifyPasscode(passcode, env))) {
      const now = Date.now();
      if (!attempt || now > attempt.resetAt) {
        loginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
      } else {
        loginAttempts.set(ip, { count: attempt.count + 1, resetAt: attempt.resetAt });
      }
      return jsonResponse({ error: 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।' }, 401);
    }

    loginAttempts.delete(ip);
    const tokenData = await createToken(env);
    return jsonResponse(tokenData, 200);
  }

  if (route === 'verify' && method === 'GET') {
    const authHeader = request.headers.get('Authorization') || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !(await verifyToken(match[1].trim(), env))) {
      return jsonResponse({ valid: false }, 401);
    }
    return jsonResponse({ valid: true }, 200);
  }

  return jsonResponse({ error: 'Not found' }, 404);
}
