import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  buildDynamicRssXml,
  buildDynamicSitemapXml,
  injectCollectionSeoIntoHtml,
  injectWatchSeoIntoHtml,
  pingSearchEngines,
} from './server-lib/sitemapAndMeta.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ADMIN_PATH = '/sadin120';
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_FAILED_ATTEMPTS = 8;

// Signing secret stays strictly in server memory when SESSION_SECRET is unset
const SIGNING_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface StoredHash {
  salt: string;
  hash: string;
}

// First-run fallback passcode hash stored strictly in server memory (locked once claimed).
// Configuring process.env.ADMIN_PASSCODE always takes precedence over this fallback.
let claimedPasscodeHash: StoredHash | null = null;

interface RateEntry {
  count: number;
  resetAt: number;
}

const loginAttempts = new Map<string, RateEntry>();

function hashPasscode(passcode: string, salt?: string): StoredHash {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function isPasscodeConfigured(): boolean {
  return getEnvPasscode().length > 0 || claimedPasscodeHash !== null;
}

function verifyPasscode(input: string): boolean {
  const envCode = getEnvPasscode();
  if (envCode.length > 0) {
    // Compare scrypt digests to prevent length timing leaks
    const candidateHash = hashPasscode(input, 'env-compare-salt-v1').hash;
    const expectedHash = hashPasscode(envCode, 'env-compare-salt-v1').hash;
    return safeEqualStrings(candidateHash, expectedHash);
  }
  if (!claimedPasscodeHash) return false;
  const candidate = hashPasscode(input, claimedPasscodeHash.salt).hash;
  return safeEqualStrings(candidate, claimedPasscodeHash.hash);
}

function createSignedToken(): { token: string; expiresIn: number } {
  const now = Date.now();
  const payload = JSON.stringify({
    sub: 'admin',
    iat: now,
    exp: now + TOKEN_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  return { token: `${encoded}.${sig}`, expiresIn: TOKEN_TTL_MS };
}

function verifySignedToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    return parsed.sub === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
    loginAttempts.set(ip, entry);
  }
}

function clearFailedAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Baseline security headers
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const cleanPath = req.path.replace(/\/+$/, '');
    if (cleanPath === ADMIN_PATH || req.path.startsWith('/api/admin')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Admin auth status endpoint (never exposes secrets or hashes)
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    res.json({
      configured: isPasscodeConfigured(),
      source: getEnvPasscode().length > 0 ? 'env' : claimedPasscodeHash ? 'claimed' : 'none',
    });
  });

  // One-time first-run setup/claim route (disabled once env secret is set or hash is claimed)
  app.post('/api/admin/setup', (req: Request, res: Response) => {
    if (isPasscodeConfigured()) {
      res.status(409).json({ error: 'পাসওয়ার্ড ইতিমধ্যে সেট করা আছে।' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const confirmPasscode =
      typeof req.body?.confirmPasscode === 'string' ? req.body.confirmPasscode.trim() : '';

    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
      return;
    }
    if (passcode !== confirmPasscode) {
      res.status(400).json({ error: 'দুটি পাসওয়ার্ড এক মেলেনি।' });
      return;
    }

    claimedPasscodeHash = hashPasscode(passcode);
    const { token, expiresIn } = createSignedToken();
    res.status(201).json({ token, expiresIn });
  });

  // Rate-limited passcode verification route
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা হয়েছে। ১০ মিনিট পর আবার চেষ্টা করুন।' });
      return;
    }

    if (!isPasscodeConfigured()) {
      res.status(409).json({ error: 'প্রথমে অ্যাডমিন পাসওয়ার্ড সেট করুন।' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || !verifyPasscode(passcode)) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।' });
      return;
    }

    clearFailedAttempts(ip);
    const { token, expiresIn } = createSignedToken();
    res.json({ token, expiresIn });
  });

  // Verify Bearer token route
  app.get('/api/admin/verify', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !verifySignedToken(match[1].trim())) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true });
  });

  // Dynamic XML Sitemap reflecting live Firebase posts + catalog + categories
  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    try {
      const forceFresh = req.query.fresh === '1';
      const xml = await buildDynamicSitemapXml(forceFresh);
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', forceFresh ? 'no-store' : 'public, max-age=60');
      res.send(xml);
    } catch {
      res.status(500).send('Failed to generate sitemap');
    }
  });

  // Dynamic RSS 2.0 feed for instant discovery
  app.get('/rss.xml', async (req: Request, res: Response) => {
    try {
      const forceFresh = req.query.fresh === '1';
      const xml = await buildDynamicRssXml(forceFresh);
      res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
      res.setHeader('Cache-Control', forceFresh ? 'no-store' : 'public, max-age=60');
      res.send(xml);
    } catch {
      res.status(500).send('Failed to generate RSS feed');
    }
  });

  // Authenticated instant indexing ping (IndexNow + WebSub RSS hub)
  app.post('/api/indexnow', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !verifySignedToken(match[1].trim())) {
      res.status(401).json({ error: 'অননুমোদিত অনুরোধ।' });
      return;
    }
    const urls = Array.isArray(req.body?.urls)
      ? req.body.urls.filter((u: unknown): u is string => typeof u === 'string')
      : undefined;
    const submitAll = Boolean(req.body?.submitAll);
    const result = await pingSearchEngines(
      urls,
      submitAll,
      process.env.GOOGLE_INDEXING_SA_JSON
    );
    res.json(result);
  });

  if (!IS_PROD) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(404).send('Build output not found. Run npm run build first.');
        return;
      }

      if (req.path.startsWith('/watch/')) {
        try {
          const slug = req.path.slice('/watch/'.length).replace(/\/+$/, '');
          const baseHtml = fs.readFileSync(indexPath, 'utf8');
          const seoHtml = await injectWatchSeoIntoHtml(baseHtml, slug);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1');
          res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
          res.send(seoHtml);
          return;
        } catch {
          // fallback to standard index.html
        }
      }

      if (req.path === '/' || req.path.startsWith('/category/')) {
        try {
          const catId = req.path.startsWith('/category/')
            ? req.path.slice('/category/'.length).replace(/\/+$/, '')
            : undefined;
          const forceFresh = req.query.fresh === '1';
          const baseHtml = fs.readFileSync(indexPath, 'utf8');
          const seoHtml = await injectCollectionSeoIntoHtml(baseHtml, catId, forceFresh);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1');
          res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
          res.send(seoHtml);
          return;
        } catch {
          // fallback to standard index.html
        }
      }

      res.sendFile(indexPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tvboss24 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
