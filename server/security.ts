import crypto from 'crypto';
import type { ApiRequestContext } from './types';

export const ADMIN_COOKIE_NAME = 'mp_admin_session';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
export const OTP_TTL_MS = 1000 * 60 * 10; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_RESENDS = 3;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    // Compare against dummy buffer to avoid fast-return timing signal
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  const secret = process.env.SESSION_SECRET?.trim() || '';
  return crypto
    .createHash('sha256')
    .update(secret ? `${secret}:${token}` : token)
    .digest('hex');
}

export function generateOtpCode(): string {
  const num = crypto.randomInt(0, 1_000_000);
  return String(num).padStart(6, '0');
}

export function hashOtp(code: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

export function verifyOtpCode(code: string, salt: string, storedHash: string): boolean {
  const candidate = hashOtp(code.trim(), salt);
  return timingSafeTextEqual(candidate, storedHash);
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(5, Math.max(2, local.length - 2)))}@${domain}`;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function buildAdminSessionCookie(token: string, isSecure: boolean): string {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function buildClearAdminCookie(isSecure: boolean): string {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (isSecure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function extractAuthToken(req: ApiRequestContext): {
  token: string | null;
  viaCookie: boolean;
} {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[ADMIN_COOKIE_NAME]?.trim();
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export function getAllowedOrigins(host: string): Set<string> {
  const allowed = new Set<string>();
  const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  for (const origin of envOrigins) {
    allowed.add(origin);
  }
  const appUrl = (process.env.APP_URL || process.env.URL || process.env.DEPLOY_PRIME_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (appUrl) allowed.add(appUrl);
  if (host) {
    allowed.add(`https://${host}`);
    if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) {
      allowed.add(`http://${host}`);
    }
  }
  return allowed;
}

export function buildCorsHeaders(req: ApiRequestContext): Record<string, string> {
  const origin = req.headers.origin?.trim().replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': 'no-store',
  };

  if (origin) {
    const allowed = getAllowedOrigins(req.host);
    if (allowed.has(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Credentials'] = 'true';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
      headers['Access-Control-Allow-Headers'] =
        'Content-Type, Authorization, X-Requested-With, Idempotency-Key';
    }
  }

  return headers;
}

export function isCsrfSafeMutation(req: ApiRequestContext, viaCookie: boolean): boolean {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return true;
  if (!viaCookie) return true; // Bearer token auth is not ambiently sent by browsers

  const requestedWith = (req.headers['x-requested-with'] || '').trim();
  const origin = (req.headers.origin || '').trim().replace(/\/+$/, '');
  if (origin) {
    const allowed = getAllowedOrigins(req.host);
    if (!allowed.has(origin)) return false;
  }
  return requestedWith === 'MightyProduct' || Boolean(origin);
}

// --- Input Sanitizers ---

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}

export function sanitizeEmail(value: unknown): string {
  if (typeof value !== 'string') return '';
  const clean = value.trim().toLowerCase();
  if (!clean || clean.length > 180) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return '';
  return clean;
}

export function sanitizeUrl(value: unknown, maxLen = 1000): string {
  if (typeof value !== 'string') return '';
  const clean = value.trim();
  if (!clean || clean.length > maxLen) return '';
  if (clean.startsWith('/') && !clean.startsWith('//')) return clean;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeMediaOrDataUrl(
  value: unknown,
  allowedMimePrefix: 'image/' | 'application/pdf',
  maxChars = 1_600_000,
): string {
  if (typeof value !== 'string') return '';
  const clean = value.trim();
  if (!clean || clean.length > maxChars) return '';
  if (clean.startsWith(`data:${allowedMimePrefix}`)) {
    if (allowedMimePrefix === 'image/' && clean.toLowerCase().startsWith('data:image/svg')) {
      return '';
    }
    return clean;
  }
  return sanitizeUrl(clean, 1500);
}

export function sanitizeVideoUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const clean = value.trim();
  if (!clean || clean.length > 1200) return '';
  if (clean.startsWith('/api/uploads/videos/') && !clean.includes('..')) {
    return clean;
  }
  return sanitizeUrl(clean, 1200);
}

export function detectVideoExtensionFromBytes(
  buf: Buffer,
): { ext: '.mp4' | '.webm' | '.mov'; mime: string } | null {
  if (buf.length < 12) return null;
  // WebM EBML header: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: '.webm', mime: 'video/webm' };
  }
  // MP4 / MOV ISO BMFF: bytes 4..7 are 'ftyp'
  const boxType = buf.subarray(4, 8).toString('ascii');
  if (boxType === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand.startsWith('qt')) {
      return { ext: '.mov', mime: 'video/quicktime' };
    }
    return { ext: '.mp4', mime: 'video/mp4' };
  }
  return null;
}
