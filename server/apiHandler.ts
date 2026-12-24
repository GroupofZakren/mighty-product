import crypto from 'crypto';
import fs from 'fs';
import type {
  CartItem,
  Order,
  OrderStatus,
  PaymentKind,
  PaymentVerificationStatus,
  ProductReview,
} from '../src/types/store';
import {
  buildAdminPayload,
  buildPublicPayload,
  clearOtherSessions,
  deleteOtpChallenge,
  deleteRateLimit,
  deleteSession,
  getStorageMode,
  loadDatabase,
  resetStoreDefaultsPreservingAdmin,
  resolveLocalVideoPath,
  saveActivityLog,
  saveAdminAccount,
  saveNewsletterRecord,
  saveOrderRecord,
  saveOtpChallenge,
  saveRateLimit,
  saveReviewRecord,
  saveSession,
  saveUploadedVideo,
  syncAdminStoreState,
  updateOrderPaymentVerificationRecord,
} from './database';
import { isOtpEmailConfigured, sendAdminOtpEmail } from './email';
import {
  buildAdminSessionCookie,
  buildClearAdminCookie,
  buildCorsHeaders,
  detectVideoExtensionFromBytes,
  extractAuthToken,
  generateOtpCode,
  generateSessionToken,
  hashOtp,
  hashPassword,
  hashToken,
  isCsrfSafeMutation,
  maskEmail,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_RESENDS,
  OTP_TTL_MS,
  sanitizeEmail,
  sanitizeMediaOrDataUrl,
  sanitizeText,
  sanitizeUrl,
  sanitizeVideoUrl,
  SESSION_TTL_MS,
  timingSafeTextEqual,
  verifyOtpCode,
  verifyPassword,
} from './security';
import { fetchShopifyProductsServer, verifyShopifyVariantServer } from './shopifyServer';
import {
  type ApiRequestContext,
  type ApiResponseResult,
  DatabaseConfigurationError,
  type OtpChallenge,
  type ServerDatabase,
} from './types';

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  'pending_verification',
  'confirmed',
  'preparing',
  'dispatched',
  'delivered',
  'cancelled',
]);
const VALID_PAYMENT_VERIFICATION = new Set<PaymentVerificationStatus>([
  'not_required',
  'pending',
  'verified',
  'rejected',
]);

function jsonResponse(
  req: ApiRequestContext,
  status: number,
  data: Record<string, unknown>,
  setCookies?: string[],
): ApiResponseResult {
  return {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
    },
    setCookies,
    body: JSON.stringify(data),
  };
}

function parseJsonBody(rawBody: Buffer): Record<string, unknown> | null {
  if (!rawBody || rawBody.length === 0) return {};
  try {
    const parsed = JSON.parse(rawBody.toString('utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function getEnvAdminPasscode(): string {
  const raw = (process.env.ADMIN_PASSCODE || '').trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

function describeSafeServerError(err: unknown): { status: number; message: string } {
  if (err instanceof DatabaseConfigurationError) {
    return { status: err.statusCode, message: err.message };
  }
  const e = err as { code?: string; message?: string };
  const code = String(e?.code || '').toUpperCase();
  const rawMsg = String(e?.message || '');

  if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
    return {
      status: 503,
      message:
        'Database is not configured on Netlify yet. Add DATABASE_URL (or SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) in Netlify Environment Variables, then redeploy.',
    };
  }
  if (
    code === '42P01' ||
    /relation .* does not exist/i.test(rawMsg) ||
    /could not find the table/i.test(rawMsg)
  ) {
    return {
      status: 503,
      message:
        'Database tables are missing. Please run supabase/migrations/001_initial_schema.sql in your Supabase SQL Editor.',
    };
  }
  if (code === '42703' || /column .* does not exist/i.test(rawMsg)) {
    return {
      status: 503,
      message:
        'Database schema is outdated. Please re-run supabase/migrations/001_initial_schema.sql in your Supabase SQL Editor.',
    };
  }
  if (code === '28P01' || /password authentication failed/i.test(rawMsg)) {
    return {
      status: 503,
      message:
        'Database login failed. Please check the password inside DATABASE_URL in Netlify Environment Variables.',
    };
  }
  if (
    code === 'ENETUNREACH' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    /connection terminated|timeout expired/i.test(rawMsg)
  ) {
    return {
      status: 503,
      message:
        'Could not connect to the database server. Check DATABASE_URL in Netlify (for Supabase, use the Transaction Pooler URI on port 6543).',
    };
  }
  if (/self[- ]signed|certificate|ssl|tls/i.test(rawMsg)) {
    return {
      status: 503,
      message: 'Database SSL connection failed. Check your DATABASE_URL settings in Netlify.',
    };
  }
  if (/invalid api key|jwt|supabase (read|write) error/i.test(rawMsg)) {
    return {
      status: 503,
      message:
        'Supabase connection failed. Please verify SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and that migrations have been run.',
    };
  }
  return {
    status: 500,
    message: 'An unexpected server error occurred. Please check your Netlify Function logs.',
  };
}

function getEnvAdminEmail(): string {
  return sanitizeEmail(process.env.ADMIN_EMAIL) || 'admin@mightyproduct.local';
}

function resolveEffectiveAdmin(db: ServerDatabase): {
  configured: boolean;
  envOverrideActive: boolean;
  email: string;
  verify: (inputPassword: string) => boolean;
  otpEnabled: boolean;
} {
  // DB-stored scrypt hash takes priority so password changes inside Admin Panel persist permanently
  if (db.adminPasscodeHash) {
    return {
      configured: true,
      envOverrideActive: false,
      email: db.adminEmail || getEnvAdminEmail(),
      otpEnabled: false,
      verify: (inputPassword: string) => verifyPassword(inputPassword, db.adminPasscodeHash),
    };
  }
  const envPass = getEnvAdminPasscode();
  if (envPass) {
    return {
      configured: true,
      envOverrideActive: false,
      email: db.adminEmail || getEnvAdminEmail(),
      otpEnabled: false,
      verify: (inputPassword: string) => timingSafeTextEqual(inputPassword, envPass),
    };
  }
  return {
    configured: false,
    envOverrideActive: false,
    email: '',
    otpEnabled: false,
    verify: () => false,
  };
}

async function checkRateLimit(
  db: ServerDatabase,
  key: string,
  maxCount: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const now = Date.now();
  const existing = db.rateLimits.find((r) => r.key === key);
  if (existing?.lockedUntil && existing.lockedUntil > now) {
    return { allowed: false, retryAfterSec: Math.ceil((existing.lockedUntil - now) / 1000) };
  }
  if (!existing || existing.resetAt <= now) {
    const next = { key, count: 1, resetAt: now + windowMs };
    await saveRateLimit(next);
    return { allowed: true };
  }
  if (existing.count >= maxCount) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  await saveRateLimit({ ...existing, count: existing.count + 1 });
  return { allowed: true };
}

async function recordLoginFailure(db: ServerDatabase, key: string): Promise<boolean> {
  const now = Date.now();
  const existing = db.rateLimits.find((r) => r.key === key);
  const count = !existing || existing.resetAt <= now ? 1 : existing.count + 1;
  const resetAt = !existing || existing.resetAt <= now ? now + LOGIN_WINDOW_MS : existing.resetAt;
  const locked = count >= LOGIN_MAX_ATTEMPTS;
  await saveRateLimit({
    key,
    count,
    resetAt,
    lockedUntil: locked ? now + LOGIN_LOCKOUT_MS : undefined,
  });
  return locked;
}

async function requireAdminSession(
  req: ApiRequestContext,
  db: ServerDatabase,
  checkCsrf = true,
): Promise<{ ok: true; email: string; tokenHash: string } | { ok: false; response: ApiResponseResult }> {
  const { token, viaCookie } = extractAuthToken(req);
  if (!token) {
    return {
      ok: false,
      response: jsonResponse(req, 401, { error: 'Admin authentication required.' }),
    };
  }
  if (checkCsrf && !isCsrfSafeMutation(req, viaCookie)) {
    return {
      ok: false,
      response: jsonResponse(req, 403, { error: 'Cross-site request rejected.' }),
    };
  }
  const tokenHash = hashToken(token);
  const now = Date.now();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > now);
  if (!session) {
    return {
      ok: false,
      response: jsonResponse(
        req,
        401,
        { error: 'Your admin session has expired. Please sign in again.' },
        viaCookie ? [buildClearAdminCookie(req.isSecure)] : undefined,
      ),
    };
  }
  return { ok: true, email: session.email, tokenHash };
}

function sanitizeIncomingAdminState(body: Record<string, unknown>, existingDb: ServerDatabase) {
  const settingsRaw = body.settings as Record<string, unknown> | undefined;
  const nextSettings = settingsRaw
    ? {
        ...existingDb.settings,
        brandName: sanitizeText(settingsRaw.brandName, 100) || existingDb.settings.brandName,
        tagline: sanitizeText(settingsRaw.tagline, 160),
        logoUrl: sanitizeMediaOrDataUrl(settingsRaw.logoUrl, 'image/') || existingDb.settings.logoUrl,
        announcementText: sanitizeText(settingsRaw.announcementText, 240),
        announcementHighlight: sanitizeText(settingsRaw.announcementHighlight, 120),
        announcementEnabled: Boolean(settingsRaw.announcementEnabled),
        heroEyebrow: sanitizeText(settingsRaw.heroEyebrow, 100),
        heroTitle: sanitizeText(settingsRaw.heroTitle, 140),
        heroTitleAccent: sanitizeText(settingsRaw.heroTitleAccent, 140),
        heroDescription: sanitizeText(settingsRaw.heroDescription, 400),
        heroImage: sanitizeMediaOrDataUrl(settingsRaw.heroImage, 'image/') || existingDb.settings.heroImage,
        storyEyebrow: sanitizeText(settingsRaw.storyEyebrow, 100),
        storyTitle: sanitizeText(settingsRaw.storyTitle, 140),
        storyDescription: sanitizeText(settingsRaw.storyDescription, 600),
        storySecondary: sanitizeText(settingsRaw.storySecondary, 600),
        supportEmail: sanitizeText(settingsRaw.supportEmail, 160),
        phone: sanitizeText(settingsRaw.phone, 40),
        whatsapp: sanitizeText(settingsRaw.whatsapp, 40),
        businessAddress: sanitizeText(settingsRaw.businessAddress, 260),
        currency: sanitizeText(settingsRaw.currency, 8) || 'PKR',
        shippingCharge: Math.max(0, Number(settingsRaw.shippingCharge) || 0),
        freeShippingThreshold: Math.max(0, Number(settingsRaw.freeShippingThreshold) || 0),
        deliveryEstimate: sanitizeText(settingsRaw.deliveryEstimate, 120),
        privacyPolicy: sanitizeText(settingsRaw.privacyPolicy, 4000),
        termsConditions: sanitizeText(settingsRaw.termsConditions, 4000),
        returnPolicy: sanitizeText(settingsRaw.returnPolicy, 4000),
        specialDealsEnabled: settingsRaw.specialDealsEnabled !== false,
        specialDealsTitle: sanitizeText(settingsRaw.specialDealsTitle, 100),
        popularPicksEnabled: settingsRaw.popularPicksEnabled !== false,
        popularPicksTitle: sanitizeText(settingsRaw.popularPicksTitle, 100),
      }
    : undefined;

  const paymentMethods = Array.isArray(body.paymentMethods)
    ? body.paymentMethods
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .map((m, idx) => ({
          id: sanitizeText(m.id, 64) || `pm-${idx}`,
          kind: (['cod', 'jazzcash', 'easypaisa', 'sadapay', 'bank'].includes(String(m.kind))
            ? String(m.kind)
            : 'cod') as PaymentKind,
          name: sanitizeText(m.name, 80),
          subtitle: sanitizeText(m.subtitle, 160),
          enabled: Boolean(m.enabled),
          extraFee: Math.max(0, Number(m.extraFee) || 0),
          minOrderAmount: Math.max(0, Number(m.minOrderAmount) || 0),
          maxOrderAmount: Math.max(0, Number(m.maxOrderAmount) || 0),
          bankName: sanitizeText(m.bankName, 120),
          accountTitle: sanitizeText(m.accountTitle, 120),
          accountNumber: sanitizeText(m.accountNumber, 80),
          iban: sanitizeText(m.iban, 64),
          merchantId: sanitizeText(m.merchantId, 64),
          qrCodeUrl: sanitizeMediaOrDataUrl(m.qrCodeUrl, 'image/'),
          requireTransactionId: Boolean(m.requireTransactionId),
          requirePaymentProof: Boolean(m.requirePaymentProof),
          instructions: sanitizeText(m.instructions, 600),
          displayOrder: Number(m.displayOrder) || idx + 1,
        }))
    : undefined;

  const socialLinks = Array.isArray(body.socialLinks)
    ? body.socialLinks
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, idx) => ({
          id: sanitizeText(s.id, 64) || `soc-${idx}`,
          platform: sanitizeText(s.platform, 32) as ServerDatabase['socialLinks'][number]['platform'],
          name: sanitizeText(s.name, 60),
          displayName: sanitizeText(s.displayName, 60) || sanitizeText(s.name, 60),
          handle: sanitizeText(s.handle, 80),
          url: sanitizeUrl(s.url, 500),
          iconUrl: sanitizeMediaOrDataUrl(s.iconUrl, 'image/'),
          active: Boolean(s.active),
          displayOrder: Number(s.displayOrder) || idx + 1,
        }))
    : undefined;

  const categories = Array.isArray(body.categories)
    ? body.categories
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c, idx) => ({
          id: sanitizeText(c.id, 64) || `cat-${idx}`,
          name: sanitizeText(c.name, 80),
          slug: sanitizeText(c.slug, 80).toLowerCase(),
          description: sanitizeText(c.description, 400),
          imageUrl: sanitizeMediaOrDataUrl(c.imageUrl, 'image/'),
          accentTone: (['burgundy', 'amber', 'emerald', 'rose', 'travertine'].includes(String(c.accentTone))
            ? String(c.accentTone)
            : 'burgundy') as ServerDatabase['categories'][number]['accentTone'],
          active: Boolean(c.active),
          displayOrder: Number(c.displayOrder) || idx + 1,
        }))
    : undefined;

  const catalogs = Array.isArray(body.catalogs)
    ? body.catalogs
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c, idx) => ({
          id: sanitizeText(c.id, 64) || `catlog-${idx}`,
          title: sanitizeText(c.title, 120),
          edition: sanitizeText(c.edition, 80),
          description: sanitizeText(c.description, 800),
          category: sanitizeText(c.category, 80),
          publishedOn: sanitizeText(c.publishedOn, 32),
          pageCount: Math.max(1, Number(c.pageCount) || 12),
          coverUrl: sanitizeMediaOrDataUrl(c.coverUrl, 'image/'),
          coverTone: (['burgundy', 'amber', 'emerald', 'rose'].includes(String(c.coverTone))
            ? String(c.coverTone)
            : 'burgundy') as ServerDatabase['catalogs'][number]['coverTone'],
          fileUrl: sanitizeMediaOrDataUrl(c.fileUrl, 'application/pdf', 4_500_000),
          highlights: Array.isArray(c.highlights)
            ? c.highlights.map((h) => sanitizeText(h, 200)).filter(Boolean).slice(0, 12)
            : [],
          featured: Boolean(c.featured),
          active: Boolean(c.active),
          displayOrder: Number(c.displayOrder) || idx + 1,
        }))
    : undefined;

  const localProducts = Array.isArray(body.localProducts)
    ? body.localProducts
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p) => ({
          id: sanitizeText(p.id, 120),
          handle: sanitizeText(p.handle, 120),
          title: sanitizeText(p.title, 160),
          subtitle: sanitizeText(p.subtitle, 160),
          productType: sanitizeText(p.productType, 80),
          categorySlug: sanitizeText(p.categorySlug, 80),
          description: sanitizeText(p.description, 4000),
          highlights: Array.isArray(p.highlights)
            ? p.highlights.map((h) => sanitizeText(h, 240)).filter(Boolean).slice(0, 20)
            : [],
          specs: Array.isArray(p.specs)
            ? p.specs
                .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
                .map((s) => ({
                  label: sanitizeText(s.label, 80),
                  value: sanitizeText(s.value, 240),
                }))
                .slice(0, 20)
            : [],
          tags: Array.isArray(p.tags)
            ? p.tags.map((t) => sanitizeText(t, 40)).filter(Boolean).slice(0, 20)
            : [],
          images: Array.isArray(p.images)
            ? p.images
                .map((u) => sanitizeMediaOrDataUrl(u, 'image/'))
                .filter(Boolean)
                .slice(0, 12)
            : [],
          videos: Array.isArray(p.videos)
            ? p.videos
                .map((u) => sanitizeVideoUrl(u))
                .filter(Boolean)
                .slice(0, 8)
            : [],
          artworkStyle: (sanitizeText(p.artworkStyle, 24) || 'serum') as ServerDatabase['localProducts'][number]['artworkStyle'],
          artworkTone: (sanitizeText(p.artworkTone, 24) || 'amber') as ServerDatabase['localProducts'][number]['artworkTone'],
          variants: Array.isArray(p.variants)
            ? p.variants
                .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
                .map((v) => ({
                  id: sanitizeText(v.id, 120),
                  title: sanitizeText(v.title, 80) || 'Standard',
                  sku: sanitizeText(v.sku, 60),
                  price: Math.max(0, Number(v.price) || 0),
                  compareAtPrice:
                    v.compareAtPrice !== undefined && v.compareAtPrice !== null && Number(v.compareAtPrice) > 0
                      ? Number(v.compareAtPrice)
                      : undefined,
                  stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
                  availableForSale: Boolean(v.availableForSale),
                  swatchColor: sanitizeText(v.swatchColor, 24) || undefined,
                }))
            : [],
          featured: Boolean(p.featured),
          specialDeal: Boolean(p.specialDeal),
          dealDiscountPercent:
            p.dealDiscountPercent !== undefined && p.dealDiscountPercent !== null
              ? Math.min(95, Math.max(0, Number(p.dealDiscountPercent) || 0))
              : undefined,
          popularPick: Boolean(p.popularPick),
          active: Boolean(p.active),
          source: p.source === 'shopify' ? ('shopify' as const) : ('local' as const),
          createdAt: sanitizeText(p.createdAt, 40) || new Date().toISOString(),
        }))
    : undefined;

  // Preserve server-authoritative order amounts & customer data; allow admin to update status / deletion only
  const orders = Array.isArray(body.orders)
    ? body.orders
        .map((incoming): Order | null => {
          if (!incoming || typeof incoming !== 'object') return null;
          const inc = incoming as Record<string, unknown>;
          const existing = existingDb.orders.find((o) => o.id === String(inc.id));
          if (!existing) return null;
          const nextStatus = VALID_ORDER_STATUSES.has(inc.status as OrderStatus)
            ? (inc.status as OrderStatus)
            : existing.status;
          const nextVerify = VALID_PAYMENT_VERIFICATION.has(
            inc.paymentVerificationStatus as PaymentVerificationStatus,
          )
            ? (inc.paymentVerificationStatus as PaymentVerificationStatus)
            : existing.paymentVerificationStatus;
          return {
            ...existing,
            status: nextStatus,
            paymentVerificationStatus: nextVerify,
          };
        })
        .filter((o): o is Order => Boolean(o))
    : undefined;

  const reviews = Array.isArray(body.reviews)
    ? body.reviews
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: sanitizeText(r.id, 64),
          productHandle: sanitizeText(r.productHandle, 120),
          authorName: sanitizeText(r.authorName, 80),
          city: sanitizeText(r.city, 80),
          rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))),
          title: sanitizeText(r.title, 120),
          comment: sanitizeText(r.comment, 1000),
          verifiedPurchase: Boolean(r.verifiedPurchase),
          createdAt: sanitizeText(r.createdAt, 40) || new Date().toISOString(),
        }))
    : undefined;

  const newsletter = Array.isArray(body.newsletter)
    ? body.newsletter
        .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
        .map((n) => ({
          id: sanitizeText(n.id, 64),
          email: sanitizeEmail(n.email),
          createdAt: sanitizeText(n.createdAt, 40) || new Date().toISOString(),
        }))
        .filter((n) => Boolean(n.email))
    : undefined;

  const activityLogs = Array.isArray(body.activityLogs)
    ? body.activityLogs
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
        .map((l) => ({
          id: sanitizeText(l.id, 64),
          createdAt: sanitizeText(l.createdAt, 40) || new Date().toISOString(),
          action: (['Created', 'Updated', 'Deleted', 'Synced', 'Security'].includes(String(l.action))
            ? String(l.action)
            : 'Updated') as ServerDatabase['activityLogs'][number]['action'],
          section: sanitizeText(l.section, 60),
          item: sanitizeText(l.item, 200),
        }))
        .slice(0, 100)
    : undefined;

  return {
    settings: nextSettings,
    paymentMethods,
    socialLinks,
    categories,
    catalogs,
    localProducts,
    orders,
    reviews,
    newsletter,
    activityLogs,
  };
}

export async function handleApiRequest(req: ApiRequestContext): Promise<ApiResponseResult> {
  if (req.method === 'OPTIONS') {
    return {
      status: 204,
      headers: buildCorsHeaders(req),
      body: '',
    };
  }

  try {
    const pathname = req.path.replace(/\/+$/, '') || '/api';

    // 1. Health check (proves live database connectivity without exposing secrets)
    if (req.method === 'GET' && pathname === '/api/health') {
      const storageMode = getStorageMode();
      try {
        const healthDb = await loadDatabase();
        const effective = resolveEffectiveAdmin(healthDb);
        return jsonResponse(req, 200, {
          ok: true,
          service: 'mighty-product-api',
          storageMode,
          databaseReady: true,
          adminPasswordConfigured: effective.configured,
          otpEmailConfigured: isOtpEmailConfigured(),
        });
      } catch (healthErr) {
        const safe = describeSafeServerError(healthErr);
        return jsonResponse(req, safe.status, {
          ok: false,
          service: 'mighty-product-api',
          storageMode,
          databaseReady: false,
          adminPasswordConfigured: Boolean(getEnvAdminPasscode()),
          error: safe.message,
        });
      }
    }

    // 2. Uploaded local video streaming
    if (req.method === 'GET' && pathname.startsWith('/api/uploads/videos/')) {
      const filename = decodeURIComponent(pathname.slice('/api/uploads/videos/'.length));
      const resolved = resolveLocalVideoPath(filename);
      if (!resolved) {
        return jsonResponse(req, 404, { error: 'Video not found.' });
      }
      const data = fs.readFileSync(resolved.filePath);
      return {
        status: 200,
        headers: {
          ...buildCorsHeaders(req),
          'Content-Type': resolved.mime,
          'Cache-Control': 'public, max-age=86400',
        },
        body: data,
        isBase64Encoded: true,
      };
    }

    // 3. Shopify proxy (keeps private tokens strictly server-side)
    if (req.method === 'GET' && pathname === '/api/shopify/products') {
      const result = await fetchShopifyProductsServer();
      return jsonResponse(req, 200, result);
    }

    // Load DB once for request
    const db = await loadDatabase();

    // 4. Public storefront state (zero sensitive records)
    if (req.method === 'GET' && pathname === '/api/store/public') {
      return jsonResponse(req, 200, buildPublicPayload(db) as unknown as Record<string, unknown>);
    }

    // 5. Server-authoritative Order Placement with Idempotency
    if (req.method === 'POST' && pathname === '/api/orders') {
      const rate = await checkRateLimit(db, `order:${req.clientIp}`, 30, 15 * 60 * 1000);
      if (!rate.allowed) {
        return jsonResponse(req, 429, {
          error: `Too many order attempts. Please wait ${rate.retryAfterSec ?? 60} seconds and try again.`,
        });
      }

      const body = parseJsonBody(req.rawBody);
      if (!body) {
        return jsonResponse(req, 400, { error: 'Invalid order payload.' });
      }

      const idempotencyKey = sanitizeText(
        req.headers['idempotency-key'] || body.idempotencyKey,
        120,
      );
      if (idempotencyKey) {
        const duplicate = db.orders.find((o) => o.idempotencyKey === idempotencyKey);
        if (duplicate) {
          return jsonResponse(req, 200, { ok: true, order: duplicate, duplicate: true });
        }
      }

      const customerRaw = (body.customer ?? {}) as Record<string, unknown>;
      const customer = {
        fullName: sanitizeText(customerRaw.fullName, 120),
        phone: sanitizeText(customerRaw.phone, 40),
        email: sanitizeEmail(customerRaw.email),
        province: sanitizeText(customerRaw.province, 80) || 'Punjab',
        city: sanitizeText(customerRaw.city, 80),
        address: sanitizeText(customerRaw.address, 300),
        postalCode: sanitizeText(customerRaw.postalCode, 20),
        notes: sanitizeText(customerRaw.notes, 400),
      };

      if (!customer.fullName || !customer.phone || !customer.city || !customer.address) {
        return jsonResponse(req, 400, {
          error: 'Please complete your name, phone number, city, and full street address.',
        });
      }

      const paymentKind = String(body.paymentKind || '') as PaymentKind;
      const paymentMethod = db.paymentMethods.find((m) => m.kind === paymentKind && m.enabled);
      if (!paymentMethod) {
        return jsonResponse(req, 400, {
          error: 'The selected payment method is not currently available.',
        });
      }

      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0 || rawItems.length > 50) {
        return jsonResponse(req, 400, { error: 'Your bag is empty or contains too many items.' });
      }

      const verifiedItems: CartItem[] = [];
      let subtotal = 0;

      for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') {
          return jsonResponse(req, 400, { error: 'Invalid item in order.' });
        }
        const raw = entry as Record<string, unknown>;
        const productId = sanitizeText(raw.productId, 160);
        const variantId = sanitizeText(raw.variantId, 160);
        const quantity = Math.floor(Number(raw.quantity));
        if (!productId || !variantId || !Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
          return jsonResponse(req, 400, { error: 'Invalid product or quantity in order.' });
        }

        if (productId.startsWith('gid://shopify/')) {
          const verifiedShopify = await verifyShopifyVariantServer(productId, variantId);
          if (!verifiedShopify) {
            return jsonResponse(req, 400, {
              error: 'One of the Shopify products could not be verified on the server.',
            });
          }
          if (!verifiedShopify.availableForSale) {
            return jsonResponse(req, 400, {
              error: `${verifiedShopify.productTitle} is currently out of stock.`,
            });
          }
          subtotal += verifiedShopify.price * quantity;
          verifiedItems.push({
            key: `${productId}::${variantId}`,
            productId,
            productHandle: verifiedShopify.productHandle,
            title: verifiedShopify.productTitle,
            variantId,
            variantTitle: verifiedShopify.variantTitle,
            price: verifiedShopify.price,
            quantity,
            imageUrl: verifiedShopify.imageUrl,
            artworkStyle: 'serum',
            artworkTone: 'burgundy',
          });
        } else {
          const product = db.localProducts.find((p) => p.id === productId && p.active);
          if (!product) {
            return jsonResponse(req, 400, {
              error: 'A product in your bag is no longer available.',
            });
          }
          const variant = product.variants.find((v) => v.id === variantId);
          if (!variant) {
            return jsonResponse(req, 400, {
              error: `Selected option for ${product.title} is unavailable.`,
            });
          }
          if (!variant.availableForSale) {
            return jsonResponse(req, 400, {
              error: `${product.title} (${variant.title}) is currently out of stock.`,
            });
          }
          subtotal += variant.price * quantity;
          verifiedItems.push({
            key: `${product.id}::${variant.id}`,
            productId: product.id,
            productHandle: product.handle,
            title: product.title,
            variantId: variant.id,
            variantTitle: variant.title,
            price: variant.price,
            quantity,
            imageUrl: product.images[0] || '',
            artworkStyle: product.artworkStyle,
            artworkTone: product.artworkTone,
          });
        }
      }

      const threshold = Math.max(0, Number(db.settings.freeShippingThreshold) || 0);
      const shippingFee =
        threshold > 0 && subtotal >= threshold
          ? 0
          : Math.max(0, Number(db.settings.shippingCharge) || 0);
      const isCod = paymentMethod.kind === 'cod';
      const codFee = isCod ? Math.max(0, Number(paymentMethod.extraFee) || 0) : 0;
      const total = subtotal + shippingFee + codFee;

      if (paymentMethod.minOrderAmount > 0 && total < paymentMethod.minOrderAmount) {
        return jsonResponse(req, 400, {
          error: `Minimum order amount for ${paymentMethod.name} is ${db.settings.currency} ${paymentMethod.minOrderAmount.toLocaleString()}.`,
        });
      }
      if (paymentMethod.maxOrderAmount > 0 && total > paymentMethod.maxOrderAmount) {
        return jsonResponse(req, 400, {
          error: `${paymentMethod.name} is limited to ${db.settings.currency} ${paymentMethod.maxOrderAmount.toLocaleString()}. Please choose another payment method.`,
        });
      }

      const jazzCashTid = !isCod ? sanitizeText(body.jazzCashTid, 80) : '';
      const paymentProofUrl = !isCod ? sanitizeMediaOrDataUrl(body.paymentProofUrl, 'image/') : '';

      if (!isCod && paymentMethod.requireTransactionId && !jazzCashTid) {
        return jsonResponse(req, 400, {
          error: `Please provide your ${paymentMethod.name} Transaction / Reference ID.`,
        });
      }
      if (!isCod && paymentMethod.requirePaymentProof && !paymentProofUrl) {
        return jsonResponse(req, 400, {
          error: `Please upload your ${paymentMethod.name} payment screenshot.`,
        });
      }

      const seq = Math.max(1041, db.nextOrderSeq);
      const orderNumber = `MP-${seq}`;
      const order: Order = {
        id: `ord-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`,
        orderNumber,
        createdAt: new Date().toISOString(),
        status: isCod ? 'confirmed' : 'pending_verification',
        paymentKind: paymentMethod.kind,
        paymentMethodName: paymentMethod.name,
        // NEVER auto-mark online payments as verified from customer TID/screenshot
        paymentVerificationStatus: isCod ? 'not_required' : 'pending',
        jazzCashTid: jazzCashTid || undefined,
        paymentProofUrl: paymentProofUrl || undefined,
        idempotencyKey: idempotencyKey || undefined,
        customer,
        items: verifiedItems,
        subtotal,
        shippingFee,
        codFee,
        total,
        currency: db.settings.currency || 'PKR',
      };

      await saveOrderRecord(order, seq + 1);
      await saveActivityLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        createdAt: new Date().toISOString(),
        action: 'Created',
        section: 'Orders',
        item: `${order.orderNumber} (${paymentMethod.name} · ${order.currency} ${order.total.toLocaleString()})`,
      }).catch(() => {});

      return jsonResponse(req, 201, { ok: true, order });
    }

    // 6. Privacy-safe Order Tracking
    if (req.method === 'GET' && pathname === '/api/orders/track') {
      const rate = await checkRateLimit(db, `track:${req.clientIp}`, 60, 10 * 60 * 1000);
      if (!rate.allowed) {
        return jsonResponse(req, 429, { error: 'Too many tracking requests. Please wait a moment.' });
      }
      const q = sanitizeText(req.query.q, 80).toLowerCase();
      if (!q || q.length < 4) {
        return jsonResponse(req, 400, { error: 'Please enter a full order number or phone number.' });
      }
      const digitsOnly = q.replace(/\D/g, '');
      const matches = db.orders
        .filter((o) => {
          if (o.orderNumber.toLowerCase() === q) return true;
          if (digitsOnly.length >= 10) {
            return o.customer.phone.replace(/\D/g, '') === digitsOnly;
          }
          return false;
        })
        .slice(0, 10)
        .map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          createdAt: o.createdAt,
          status: o.status,
          paymentKind: o.paymentKind,
          paymentMethodName: o.paymentMethodName,
          paymentVerificationStatus:
            o.paymentVerificationStatus ?? (o.paymentKind === 'cod' ? 'not_required' : 'pending'),
          customerFirstName: o.customer.fullName.split(' ')[0] || 'Customer',
          city: o.customer.city,
          items: o.items.map((it) => ({
            key: it.key,
            title: it.title,
            variantTitle: it.variantTitle,
            quantity: it.quantity,
            price: it.price,
          })),
          total: o.total,
          currency: o.currency,
        }));

      return jsonResponse(req, 200, { orders: matches });
    }

    // 7. Public Reviews & Newsletter
    if (req.method === 'POST' && pathname === '/api/reviews') {
      const rate = await checkRateLimit(db, `rev:${req.clientIp}`, 20, 15 * 60 * 1000);
      if (!rate.allowed) {
        return jsonResponse(req, 429, { error: 'Too many review submissions. Please try later.' });
      }
      const body = parseJsonBody(req.rawBody);
      if (!body) return jsonResponse(req, 400, { error: 'Invalid review payload.' });
      const review: ProductReview = {
        id: `rev-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        productHandle: sanitizeText(body.productHandle, 120),
        authorName: sanitizeText(body.authorName, 80),
        city: sanitizeText(body.city, 80) || 'Pakistan',
        rating: Math.min(5, Math.max(1, Math.round(Number(body.rating) || 5))),
        title: sanitizeText(body.title, 120) || 'Customer Review',
        comment: sanitizeText(body.comment, 1000),
        verifiedPurchase: false,
        createdAt: new Date().toISOString(),
      };
      if (!review.productHandle || !review.authorName || !review.comment) {
        return jsonResponse(req, 400, { error: 'Name, product, and review comment are required.' });
      }
      await saveReviewRecord(review);
      return jsonResponse(req, 201, { ok: true, review });
    }

    if (req.method === 'POST' && pathname === '/api/newsletter') {
      const rate = await checkRateLimit(db, `news:${req.clientIp}`, 20, 15 * 60 * 1000);
      if (!rate.allowed) {
        return jsonResponse(req, 429, { error: 'Please wait a moment before trying again.' });
      }
      const body = parseJsonBody(req.rawBody);
      const email = sanitizeEmail(body?.email);
      if (!email) return jsonResponse(req, 400, { error: 'Please enter a valid email address.' });
      await saveNewsletterRecord({
        id: `sub-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        email,
        createdAt: new Date().toISOString(),
      });
      return jsonResponse(req, 200, { ok: true });
    }

    // 8. Admin Auth Endpoints (NO public /api/admin/setup endpoint)
    if (req.method === 'GET' && pathname === '/api/admin/status') {
      const effective = resolveEffectiveAdmin(db);
      const auth = await requireAdminSession(req, db, false);
      return jsonResponse(req, 200, {
        configured: effective.configured,
        envOverrideActive: effective.envOverrideActive,
        authenticated: auth.ok,
        otpEnabled: effective.otpEnabled,
      });
    }

    if (req.method === 'POST' && pathname === '/api/admin/login') {
      const effective = resolveEffectiveAdmin(db);
      if (!effective.configured) {
        return jsonResponse(req, 503, {
          error:
            'Admin password is not configured on the server yet. Set ADMIN_PASSCODE in your environment variables.',
        });
      }

      const body = parseJsonBody(req.rawBody);
      const inputPassword = typeof body?.password === 'string' ? body.password : '';
      if (!inputPassword) {
        return jsonResponse(req, 400, { error: 'Please enter the admin password.' });
      }

      if (!effective.verify(inputPassword)) {
        return jsonResponse(req, 401, {
          error: 'Incorrect password. Access denied.',
        });
      }

      // Optional Email OTP 2FA step
      if (effective.otpEnabled) {
        if (!isOtpEmailConfigured()) {
          return jsonResponse(req, 503, {
            error:
              'Email OTP two-factor verification is enabled, but RESEND_API_KEY / OTP_FROM_EMAIL are not configured on the server.',
          });
        }
        const code = generateOtpCode();
        const salt = crypto.randomBytes(12).toString('hex');
        const challenge: OtpChallenge = {
          id: `otp-${crypto.randomBytes(16).toString('hex')}`,
          email: effective.email,
          codeHash: hashOtp(code, salt),
          salt,
          createdAt: Date.now(),
          expiresAt: Date.now() + OTP_TTL_MS,
          attempts: 0,
          resendCount: 0,
          lastSentAt: Date.now(),
        };
        await saveOtpChallenge(challenge);
        const sent = await sendAdminOtpEmail(effective.email, code, db.settings.brandName);
        if (!sent.ok) {
          await deleteOtpChallenge(challenge.id);
          return jsonResponse(req, 502, { error: sent.error || 'Could not send verification email.' });
        }
        return jsonResponse(req, 200, {
          ok: true,
          otpRequired: true,
          challengeId: challenge.id,
          maskedEmail: maskEmail(effective.email),
        });
      }

      const token = generateSessionToken();
      await saveSession({
        tokenHash: hashToken(token),
        email: effective.email,
        createdAt: new Date().toISOString(),
        expiresAt: Date.now() + SESSION_TTL_MS,
      });

      return jsonResponse(
        req,
        200,
        {
          ok: true,
          token,
          adminEmail: effective.email,
          otpEnabled: effective.otpEnabled,
          data: buildAdminPayload(db),
        },
        [buildAdminSessionCookie(token, req.isSecure)],
      );
    }

    if (req.method === 'POST' && pathname === '/api/admin/verify-otp') {
      const body = parseJsonBody(req.rawBody);
      const challengeId = sanitizeText(body?.challengeId, 80);
      const code = sanitizeText(body?.code, 10);
      if (!challengeId || !code) {
        return jsonResponse(req, 400, { error: 'Verification code is required.' });
      }
      const challenge = db.otpChallenges.find((c) => c.id === challengeId);
      if (!challenge || challenge.expiresAt <= Date.now()) {
        if (challenge) await deleteOtpChallenge(challenge.id);
        return jsonResponse(req, 401, {
          error: 'Verification code has expired. Please sign in again.',
        });
      }
      if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
        await deleteOtpChallenge(challenge.id);
        return jsonResponse(req, 429, {
          error: 'Too many invalid verification attempts. Please sign in again.',
        });
      }
      if (!verifyOtpCode(code, challenge.salt, challenge.codeHash)) {
        await saveOtpChallenge({ ...challenge, attempts: challenge.attempts + 1 });
        return jsonResponse(req, 401, { error: 'Incorrect verification code.' });
      }

      await deleteOtpChallenge(challenge.id);
      const token = generateSessionToken();
      await saveSession({
        tokenHash: hashToken(token),
        email: challenge.email,
        createdAt: new Date().toISOString(),
        expiresAt: Date.now() + SESSION_TTL_MS,
      });

      return jsonResponse(
        req,
        200,
        {
          ok: true,
          token,
          adminEmail: challenge.email,
          otpEnabled: true,
          data: buildAdminPayload(db),
        },
        [buildAdminSessionCookie(token, req.isSecure)],
      );
    }

    if (req.method === 'POST' && pathname === '/api/admin/resend-otp') {
      const body = parseJsonBody(req.rawBody);
      const challengeId = sanitizeText(body?.challengeId, 80);
      const challenge = db.otpChallenges.find((c) => c.id === challengeId);
      if (!challenge || challenge.expiresAt <= Date.now()) {
        return jsonResponse(req, 404, { error: 'Verification session expired. Please sign in again.' });
      }
      if (Date.now() - challenge.lastSentAt < 30_000) {
        return jsonResponse(req, 429, { error: 'Please wait 30 seconds before requesting another code.' });
      }
      if (challenge.resendCount >= OTP_MAX_RESENDS) {
        await deleteOtpChallenge(challenge.id);
        return jsonResponse(req, 429, { error: 'Maximum resends reached. Please sign in again.' });
      }

      const code = generateOtpCode();
      const salt = crypto.randomBytes(12).toString('hex');
      const sent = await sendAdminOtpEmail(challenge.email, code, db.settings.brandName);
      if (!sent.ok) {
        return jsonResponse(req, 502, { error: sent.error || 'Could not resend verification code.' });
      }
      await saveOtpChallenge({
        ...challenge,
        codeHash: hashOtp(code, salt),
        salt,
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
        resendCount: challenge.resendCount + 1,
        lastSentAt: Date.now(),
      });
      return jsonResponse(req, 200, { ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/admin/logout') {
      const { token } = extractAuthToken(req);
      if (token) {
        await deleteSession(hashToken(token)).catch(() => {});
      }
      return jsonResponse(req, 200, { ok: true }, [buildClearAdminCookie(req.isSecure)]);
    }

    // 9. Protected Admin Routes (every route below requires valid server session)
    if (pathname.startsWith('/api/admin/')) {
      const auth = await requireAdminSession(req, db, true);
      if (!auth.ok) return auth.response;
      const effective = resolveEffectiveAdmin(db);

      if (req.method === 'GET' && pathname === '/api/admin/data') {
        return jsonResponse(req, 200, {
          ok: true,
          adminEmail: auth.email,
          otpEnabled: effective.otpEnabled,
          data: buildAdminPayload(db),
        });
      }

      if (req.method === 'GET' && pathname === '/api/admin/backup') {
        return jsonResponse(req, 200, {
          exportedAt: new Date().toISOString(),
          ...buildAdminPayload(db),
        });
      }

      if (req.method === 'PUT' && pathname === '/api/admin/state') {
        const body = parseJsonBody(req.rawBody);
        if (!body) return jsonResponse(req, 400, { error: 'Invalid state payload.' });
        const sanitized = sanitizeIncomingAdminState(body, db);
        await syncAdminStoreState(sanitized);
        return jsonResponse(req, 200, { ok: true });
      }

      if (req.method === 'POST' && pathname === '/api/admin/reset') {
        const data = await resetStoreDefaultsPreservingAdmin();
        return jsonResponse(req, 200, { ok: true, data });
      }

      const paymentVerifyMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/payment-verification$/);
      if (req.method === 'PATCH' && paymentVerifyMatch) {
        const orderId = decodeURIComponent(paymentVerifyMatch[1]!);
        const body = parseJsonBody(req.rawBody);
        const status = String(body?.verificationStatus || '') as PaymentVerificationStatus;
        if (!VALID_PAYMENT_VERIFICATION.has(status)) {
          return jsonResponse(req, 400, { error: 'Invalid payment verification status.' });
        }
        const updated = await updateOrderPaymentVerificationRecord(orderId, status);
        if (!updated) return jsonResponse(req, 404, { error: 'Order not found.' });
        await saveActivityLog({
          id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          createdAt: new Date().toISOString(),
          action: 'Security',
          section: 'Payments',
          item: `${updated.orderNumber} marked ${status}`,
        }).catch(() => {});
        return jsonResponse(req, 200, { ok: true, order: updated });
      }

      if (req.method === 'POST' && pathname === '/api/admin/upload-video') {
        if (!req.rawBody || req.rawBody.length === 0) {
          return jsonResponse(req, 400, { error: 'No video file received.' });
        }
        if (req.rawBody.length > MAX_VIDEO_BYTES) {
          return jsonResponse(req, 413, { error: 'Video must be 25 MB or smaller.' });
        }
        const detected = detectVideoExtensionFromBytes(req.rawBody);
        if (!detected) {
          return jsonResponse(req, 400, {
            error: 'Unsupported video format. Please upload an MP4, WebM, or MOV video file.',
          });
        }
        const url = await saveUploadedVideo(req.rawBody, detected.ext, detected.mime);
        return jsonResponse(req, 201, { ok: true, url });
      }

      if (req.method === 'POST' && pathname === '/api/admin/security/email') {
        const body = parseJsonBody(req.rawBody);
        const newEmail = sanitizeEmail(body?.newEmail);
        const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
        if (!newEmail) return jsonResponse(req, 400, { error: 'Please enter a valid email address.' });
        if (!effective.verify(currentPassword)) {
          return jsonResponse(req, 401, { error: 'Current password is incorrect.' });
        }
        await saveAdminAccount({
          email: newEmail,
          passwordHash: db.adminPasscodeHash,
          otpEnabled: false,
        });
        const newToken = generateSessionToken();
        const newHash = hashToken(newToken);
        await clearOtherSessions(null);
        await saveSession({
          tokenHash: newHash,
          email: newEmail,
          createdAt: new Date().toISOString(),
          expiresAt: Date.now() + SESSION_TTL_MS,
        });
        return jsonResponse(
          req,
          200,
          { ok: true, adminEmail: newEmail, token: newToken },
          [buildAdminSessionCookie(newToken, req.isSecure)],
        );
      }

      if (req.method === 'POST' && pathname === '/api/admin/security/password') {
        const body = parseJsonBody(req.rawBody);
        const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
        const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
        if (!newPassword) {
          return jsonResponse(req, 400, { error: 'Please enter a new password.' });
        }
        if (!effective.verify(currentPassword)) {
          return jsonResponse(req, 401, { error: 'Current password is incorrect.' });
        }
        const adminEmail = db.adminEmail || effective.email || getEnvAdminEmail();
        await saveAdminAccount({
          email: adminEmail,
          passwordHash: hashPassword(newPassword),
          otpEnabled: false,
        });
        const newToken = generateSessionToken();
        const newHash = hashToken(newToken);
        await clearOtherSessions(null);
        await saveSession({
          tokenHash: newHash,
          email: adminEmail,
          createdAt: new Date().toISOString(),
          expiresAt: Date.now() + SESSION_TTL_MS,
        });
        return jsonResponse(
          req,
          200,
          { ok: true, token: newToken },
          [buildAdminSessionCookie(newToken, req.isSecure)],
        );
      }

      if (req.method === 'POST' && pathname === '/api/admin/security/otp') {
        return jsonResponse(req, 200, { ok: true, otpEnabled: false });
      }
    }

    return jsonResponse(req, 404, { error: `API endpoint not found: ${req.method} ${pathname}` });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      return jsonResponse(req, err.statusCode, { error: err.message });
    }
    console.error('Unhandled API error:', err);
    const safe = describeSafeServerError(err);
    return jsonResponse(req, safe.status, { error: safe.message });
  }
}
