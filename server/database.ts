import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import pg from 'pg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ActivityLog,
  CatalogItem,
  Category,
  NewsletterSubscriber,
  Order,
  PaymentMethod,
  Product,
  ProductReview,
  ProductVariant,
  SocialLink,
  StoreSettings,
} from '../src/types/store';
import { INITIAL_STORE_STATE } from '../src/data/defaults';
import {
  type ActiveSession,
  type AdminStorePayload,
  DatabaseConfigurationError,
  type OtpChallenge,
  type PublicStorePayload,
  type RateLimitEntry,
  type ServerDatabase,
  type StorageMode,
} from './types';

const { Pool } = pg;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'store-db.json');
const DB_BACKUP_FILE = path.join(DATA_DIR, 'store-db.backup.json');
const VIDEO_DIR = path.join(DATA_DIR, 'uploads', 'videos');
const STORAGE_BUCKET = (process.env.SUPABASE_STORAGE_BUCKET || 'mighty-media').trim();

let pgPool: pg.Pool | null = null;
let supabaseClient: SupabaseClient | null = null;

function cleanEnv(value: string | undefined): string {
  const trimmed = (value || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isServerlessRuntime(): boolean {
  if (process.env.NETLIFY_LOCAL === 'true' || process.env.NETLIFY_DEV === 'true') {
    return false;
  }
  return Boolean(
    process.env.NETLIFY === 'true' ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT ||
      process.env.VERCEL === '1',
  );
}

function getPostgresConnectionString(): string {
  const direct = cleanEnv(process.env.DATABASE_URL) || cleanEnv(process.env.SUPABASE_DB_URL);
  if (direct) return direct;
  const extUrl = cleanEnv(process.env.SUPABASE_DATABASE_URL);
  return /^postgres(ql)?:\/\//i.test(extUrl) ? extUrl : '';
}

function getSupabaseProjectUrl(): string {
  const primary = cleanEnv(process.env.SUPABASE_URL);
  if (primary) return primary;
  const extUrl = cleanEnv(process.env.SUPABASE_DATABASE_URL);
  return /^https?:\/\//i.test(extUrl) ? extUrl : '';
}

export function getStorageMode(): StorageMode {
  if (getPostgresConnectionString()) {
    return 'postgres';
  }
  if (getSupabaseProjectUrl() && cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)) {
    return 'supabase';
  }
  if (isServerlessRuntime()) {
    throw new DatabaseConfigurationError(
      'Database is not configured on Netlify yet. Connect Supabase in Netlify (or add DATABASE_URL / SUPABASE_DATABASE_URL + SUPABASE_SERVICE_ROLE_KEY), then redeploy.',
    );
  }
  return 'local_json';
}

function getPgPool(): pg.Pool {
  if (!pgPool) {
    const conn = getPostgresConnectionString();
    const isLocal = conn.includes('localhost') || conn.includes('127.0.0.1');
    pgPool = new Pool({
      connectionString: conn,
      max: isServerlessRuntime() ? 3 : 5,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 8_000,
      ssl: isLocal ? false : { rejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTHORIZED === 'true' },
    });
  }
  return pgPool;
}

function getSupabaseClient(): SupabaseClient | null {
  const url = getSupabaseProjectUrl();
  const key = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !key) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseClient;
}

function createInitialDb(): ServerDatabase {
  return {
    settings: { ...INITIAL_STORE_STATE.settings },
    paymentMethods: INITIAL_STORE_STATE.paymentMethods.map((m) => ({ ...m })),
    socialLinks: INITIAL_STORE_STATE.socialLinks.map((s) => ({ ...s })),
    categories: INITIAL_STORE_STATE.categories.map((c) => ({ ...c })),
    catalogs: INITIAL_STORE_STATE.catalogs.map((c) => ({ ...c })),
    localProducts: INITIAL_STORE_STATE.localProducts.map((p) => ({
      ...p,
      variants: p.variants.map((v) => ({ ...v })),
      highlights: [...p.highlights],
      specs: p.specs.map((s) => ({ ...s })),
      tags: [...p.tags],
      images: [...p.images],
      videos: [...(p.videos ?? [])],
    })),
    reviews: INITIAL_STORE_STATE.reviews.map((r) => ({ ...r })),
    orders: [],
    newsletter: [],
    activityLogs: INITIAL_STORE_STATE.activityLogs.map((l) => ({ ...l })),
    adminEmail: '',
    adminPasscodeHash: null,
    adminOtpEnabled: false,
    nextOrderSeq: 1041,
    sessions: [],
    otpChallenges: [],
    rateLimits: [],
  };
}

// --- Local JSON atomic fallback (development / AI Studio only) ---

function ensureLocalDirs() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(VIDEO_DIR)) fs.mkdirSync(VIDEO_DIR, { recursive: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
      throw new DatabaseConfigurationError(
        'Database is not configured on this server (read-only filesystem). Add DATABASE_URL (or SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) in Netlify Environment Variables, then redeploy.',
      );
    }
    throw err;
  }
}

function readLocalDb(): ServerDatabase {
  ensureLocalDirs();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    writeLocalDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerDatabase>;
    const defaults = createInitialDb();
    return {
      ...defaults,
      ...parsed,
      settings: { ...defaults.settings, ...(parsed.settings ?? {}) },
      paymentMethods: Array.isArray(parsed.paymentMethods) ? parsed.paymentMethods : defaults.paymentMethods,
      socialLinks: Array.isArray(parsed.socialLinks) ? parsed.socialLinks : defaults.socialLinks,
      categories: Array.isArray(parsed.categories) ? parsed.categories : defaults.categories,
      catalogs: Array.isArray(parsed.catalogs) ? parsed.catalogs : defaults.catalogs,
      localProducts: Array.isArray(parsed.localProducts) ? parsed.localProducts : defaults.localProducts,
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : defaults.reviews,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      newsletter: Array.isArray(parsed.newsletter) ? parsed.newsletter : [],
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : defaults.activityLogs,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      otpChallenges: Array.isArray(parsed.otpChallenges) ? parsed.otpChallenges : [],
      rateLimits: Array.isArray(parsed.rateLimits) ? parsed.rateLimits : [],
      nextOrderSeq:
        typeof parsed.nextOrderSeq === 'number' && parsed.nextOrderSeq >= 1000
          ? parsed.nextOrderSeq
          : 1041 + (Array.isArray(parsed.orders) ? parsed.orders.length : 0),
    };
  } catch (err) {
    console.error('Local store-db.json parse failed, attempting backup recovery:', err);
    if (fs.existsSync(DB_BACKUP_FILE)) {
      const backupRaw = fs.readFileSync(DB_BACKUP_FILE, 'utf8');
      return { ...createInitialDb(), ...(JSON.parse(backupRaw) as Partial<ServerDatabase>) };
    }
    const fresh = createInitialDb();
    writeLocalDb(fresh);
    return fresh;
  }
}

function writeLocalDb(db: ServerDatabase): void {
  ensureLocalDirs();
  const payload = JSON.stringify(db, null, 2);
  const tmpFile = `${DB_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, payload, 'utf8');
  if (fs.existsSync(DB_FILE)) {
    try {
      fs.copyFileSync(DB_FILE, DB_BACKUP_FILE);
    } catch {
      // ignore backup copy issue
    }
  }
  fs.renameSync(tmpFile, DB_FILE);
}

// --- Row mappers for PostgreSQL / Supabase ---

function mapSettingsFromRow(row: Record<string, unknown> | undefined): StoreSettings {
  if (!row) return { ...INITIAL_STORE_STATE.settings };
  const data = (row.data as Partial<StoreSettings> | undefined) ?? {};
  return { ...INITIAL_STORE_STATE.settings, ...data };
}

function mapPaymentRow(r: Record<string, unknown>): PaymentMethod {
  return {
    id: String(r.id),
    kind: String(r.kind) as PaymentMethod['kind'],
    name: String(r.name ?? ''),
    subtitle: String(r.subtitle ?? ''),
    enabled: Boolean(r.enabled),
    extraFee: Number(r.extra_fee ?? 0),
    minOrderAmount: Number(r.min_order_amount ?? 0),
    maxOrderAmount: Number(r.max_order_amount ?? 0),
    bankName: r.bank_name ? String(r.bank_name) : '',
    accountTitle: String(r.account_title ?? ''),
    accountNumber: String(r.account_number ?? ''),
    iban: r.iban ? String(r.iban) : '',
    merchantId: String(r.merchant_id ?? ''),
    qrCodeUrl: String(r.qr_code_url ?? ''),
    requireTransactionId: Boolean(r.require_transaction_id),
    requirePaymentProof: Boolean(r.require_payment_proof),
    instructions: String(r.instructions ?? ''),
    displayOrder: Number(r.display_order ?? 1),
  };
}

function mapSocialRow(r: Record<string, unknown>): SocialLink {
  return {
    id: String(r.id),
    platform: String(r.platform) as SocialLink['platform'],
    name: String(r.name ?? ''),
    displayName: String(r.display_name ?? r.name ?? ''),
    handle: String(r.handle ?? ''),
    url: String(r.url ?? ''),
    iconUrl: String(r.icon_url ?? ''),
    active: Boolean(r.active),
    displayOrder: Number(r.display_order ?? 1),
  };
}

function mapCategoryRow(r: Record<string, unknown>): Category {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    slug: String(r.slug ?? ''),
    description: String(r.description ?? ''),
    imageUrl: String(r.image_url ?? ''),
    accentTone: (String(r.accent_tone || 'burgundy') as Category['accentTone']),
    active: Boolean(r.active),
    displayOrder: Number(r.display_order ?? 1),
  };
}

function mapCatalogRow(r: Record<string, unknown>): CatalogItem {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    edition: String(r.edition ?? ''),
    description: String(r.description ?? ''),
    category: String(r.category ?? ''),
    publishedOn: String(r.published_on ?? ''),
    pageCount: Number(r.page_count ?? 12),
    coverUrl: String(r.cover_url ?? ''),
    coverTone: (String(r.cover_tone || 'burgundy') as CatalogItem['coverTone']),
    fileUrl: String(r.file_url ?? ''),
    highlights: Array.isArray(r.highlights) ? r.highlights.map(String) : [],
    featured: Boolean(r.featured),
    active: Boolean(r.active),
    displayOrder: Number(r.display_order ?? 1),
  };
}

function mapProductRows(
  products: Record<string, unknown>[],
  variants: Record<string, unknown>[],
): Product[] {
  const varByProd = new Map<string, ProductVariant[]>();
  for (const v of variants) {
    const pid = String(v.product_id);
    const list = varByProd.get(pid) ?? [];
    list.push({
      id: String(v.id),
      title: String(v.title ?? 'Standard'),
      sku: String(v.sku ?? ''),
      price: Number(v.price ?? 0),
      compareAtPrice:
        v.compare_at_price !== null && v.compare_at_price !== undefined
          ? Number(v.compare_at_price)
          : undefined,
      stock: Number(v.stock ?? 0),
      availableForSale: Boolean(v.available_for_sale),
      swatchColor: v.swatch_color ? String(v.swatch_color) : undefined,
    });
    varByProd.set(pid, list);
  }

  return products.map((p) => {
    const pid = String(p.id);
    return {
      id: pid,
      handle: String(p.handle),
      title: String(p.title),
      subtitle: String(p.subtitle ?? ''),
      productType: String(p.product_type ?? ''),
      categorySlug: String(p.category_slug ?? 'skincare'),
      description: String(p.description ?? ''),
      highlights: Array.isArray(p.highlights) ? p.highlights.map(String) : [],
      specs: Array.isArray(p.specs) ? (p.specs as Product['specs']) : [],
      tags: Array.isArray(p.tags) ? p.tags.map(String) : [],
      images: Array.isArray(p.images) ? p.images.map(String) : [],
      videos: Array.isArray(p.videos) ? p.videos.map(String) : [],
      artworkStyle: (String(p.artwork_style || 'serum') as Product['artworkStyle']),
      artworkTone: (String(p.artwork_tone || 'amber') as Product['artworkTone']),
      variants: varByProd.get(pid) ?? [],
      featured: Boolean(p.featured),
      specialDeal: Boolean(p.special_deal),
      dealDiscountPercent:
        p.deal_discount_percent !== null && p.deal_discount_percent !== undefined
          ? Number(p.deal_discount_percent)
          : undefined,
      popularPick: Boolean(p.popular_pick),
      active: Boolean(p.active),
      source: p.source === 'shopify' ? 'shopify' : 'local',
      createdAt: p.created_at ? new Date(String(p.created_at)).toISOString() : new Date().toISOString(),
    };
  });
}

function mapReviewRow(r: Record<string, unknown>): ProductReview {
  return {
    id: String(r.id),
    productHandle: String(r.product_handle),
    authorName: String(r.author_name),
    city: String(r.city ?? 'Pakistan'),
    rating: Number(r.rating ?? 5),
    title: String(r.title ?? ''),
    comment: String(r.comment ?? ''),
    verifiedPurchase: Boolean(r.verified_purchase),
    createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
  };
}

function mapOrderRows(
  orders: Record<string, unknown>[],
  items: Record<string, unknown>[],
): Order[] {
  const itemsByOrder = new Map<string, Order['items']>();
  for (const it of items) {
    const oid = String(it.order_id);
    const list = itemsByOrder.get(oid) ?? [];
    list.push({
      key: String(it.item_key),
      productId: String(it.product_id),
      productHandle: String(it.product_handle ?? ''),
      title: String(it.title ?? ''),
      variantId: String(it.variant_id ?? ''),
      variantTitle: String(it.variant_title ?? 'Standard'),
      price: Number(it.unit_price ?? 0),
      quantity: Number(it.quantity ?? 1),
      imageUrl: String(it.image_url ?? ''),
      artworkStyle: (String(it.artwork_style || 'serum') as Order['items'][number]['artworkStyle']),
      artworkTone: (String(it.artwork_tone || 'amber') as Order['items'][number]['artworkTone']),
    });
    itemsByOrder.set(oid, list);
  }

  return orders.map((o) => {
    const oid = String(o.id);
    const customer = (o.customer as Partial<Order['customer']> | undefined) ?? {};
    return {
      id: oid,
      orderNumber: String(o.order_number),
      createdAt: o.created_at ? new Date(String(o.created_at)).toISOString() : new Date().toISOString(),
      status: String(o.status) as Order['status'],
      paymentKind: String(o.payment_kind) as Order['paymentKind'],
      paymentMethodName: String(o.payment_method_name ?? ''),
      paymentVerificationStatus: (String(
        o.payment_verification_status ||
          (o.payment_kind === 'cod' ? 'not_required' : 'pending'),
      ) as Order['paymentVerificationStatus']),
      jazzCashTid: o.payment_reference ? String(o.payment_reference) : undefined,
      paymentProofUrl: o.payment_proof_url ? String(o.payment_proof_url) : undefined,
      idempotencyKey: o.idempotency_key ? String(o.idempotency_key) : undefined,
      customer: {
        fullName: String(customer.fullName ?? ''),
        phone: String(customer.phone ?? ''),
        email: String(customer.email ?? ''),
        province: String(customer.province ?? 'Punjab'),
        city: String(customer.city ?? ''),
        address: String(customer.address ?? ''),
        postalCode: String(customer.postalCode ?? ''),
        notes: String(customer.notes ?? ''),
      },
      items: itemsByOrder.get(oid) ?? [],
      subtotal: Number(o.subtotal ?? 0),
      shippingFee: Number(o.shipping_fee ?? 0),
      codFee: Number(o.cod_fee ?? 0),
      total: Number(o.total ?? 0),
      currency: String(o.currency ?? 'PKR'),
    };
  });
}

function mapSubscriberRow(r: Record<string, unknown>): NewsletterSubscriber {
  return {
    id: String(r.id),
    email: String(r.email),
    createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
  };
}

function mapLogRow(r: Record<string, unknown>): ActivityLog {
  return {
    id: String(r.id),
    createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
    action: (String(r.action || 'Updated') as ActivityLog['action']),
    section: String(r.section ?? 'System'),
    item: String(r.item ?? ''),
  };
}

// --- Load full state for Postgres / Supabase / Local ---

export async function loadDatabase(): Promise<ServerDatabase> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    return readLocalDb();
  }

  if (mode === 'postgres') {
    const pool = getPgPool();
    const [
      settingsRes,
      paymentsRes,
      socialRes,
      catsRes,
      catalogsRes,
      prodsRes,
      varsRes,
      reviewsRes,
      ordersRes,
      orderItemsRes,
      newsRes,
      logsRes,
      adminRes,
      sessionsRes,
      otpsRes,
      ratesRes,
    ] = await Promise.all([
      pool.query('SELECT id, data, next_order_seq FROM store_settings WHERE id = $1', ['default']),
      pool.query('SELECT * FROM payment_methods ORDER BY display_order ASC'),
      pool.query('SELECT * FROM social_links ORDER BY display_order ASC'),
      pool.query('SELECT * FROM categories ORDER BY display_order ASC'),
      pool.query('SELECT * FROM catalogs ORDER BY display_order ASC'),
      pool.query('SELECT * FROM products ORDER BY created_at DESC'),
      pool.query('SELECT * FROM product_variants ORDER BY sort_order ASC'),
      pool.query('SELECT * FROM product_reviews ORDER BY created_at DESC'),
      pool.query('SELECT * FROM orders ORDER BY created_at DESC'),
      pool.query('SELECT * FROM order_items'),
      pool.query('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC'),
      pool.query('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 100'),
      pool.query('SELECT * FROM admin_accounts WHERE id = $1', ['primary']),
      pool.query('SELECT * FROM admin_sessions WHERE expires_at > NOW()'),
      pool.query('SELECT * FROM admin_otp_codes WHERE expires_at > NOW()'),
      pool.query('SELECT * FROM rate_limits'),
    ]);

    const defaults = createInitialDb();
    const settingsRow = settingsRes.rows[0] as Record<string, unknown> | undefined;
    const adminRow = adminRes.rows[0] as Record<string, unknown> | undefined;

    return {
      settings: mapSettingsFromRow(settingsRow),
      paymentMethods:
        paymentsRes.rows.length > 0
          ? paymentsRes.rows.map((r) => mapPaymentRow(r as Record<string, unknown>))
          : defaults.paymentMethods,
      socialLinks:
        socialRes.rows.length > 0
          ? socialRes.rows.map((r) => mapSocialRow(r as Record<string, unknown>))
          : defaults.socialLinks,
      categories:
        catsRes.rows.length > 0
          ? catsRes.rows.map((r) => mapCategoryRow(r as Record<string, unknown>))
          : defaults.categories,
      catalogs:
        catalogsRes.rows.length > 0
          ? catalogsRes.rows.map((r) => mapCatalogRow(r as Record<string, unknown>))
          : defaults.catalogs,
      localProducts:
        prodsRes.rows.length > 0
          ? mapProductRows(
              prodsRes.rows as Record<string, unknown>[],
              varsRes.rows as Record<string, unknown>[],
            )
          : defaults.localProducts,
      reviews: reviewsRes.rows.map((r) => mapReviewRow(r as Record<string, unknown>)),
      orders: mapOrderRows(
        ordersRes.rows as Record<string, unknown>[],
        orderItemsRes.rows as Record<string, unknown>[],
      ),
      newsletter: newsRes.rows.map((r) => mapSubscriberRow(r as Record<string, unknown>)),
      activityLogs: logsRes.rows.map((r) => mapLogRow(r as Record<string, unknown>)),
      adminEmail: adminRow ? String(adminRow.email ?? '') : '',
      adminPasscodeHash: adminRow?.password_hash ? String(adminRow.password_hash) : null,
      adminOtpEnabled: Boolean(adminRow?.otp_enabled),
      nextOrderSeq: settingsRow?.next_order_seq ? Number(settingsRow.next_order_seq) : 1041,
      sessions: sessionsRes.rows.map((r) => ({
        tokenHash: String(r.token_hash),
        email: String(r.admin_email),
        createdAt: new Date(String(r.created_at)).toISOString(),
        expiresAt: new Date(String(r.expires_at)).getTime(),
      })),
      otpChallenges: otpsRes.rows.map((r) => ({
        id: String(r.id),
        email: String(r.admin_email),
        codeHash: String(r.code_hash),
        salt: String(r.salt),
        createdAt: new Date(String(r.created_at)).getTime(),
        expiresAt: new Date(String(r.expires_at)).getTime(),
        attempts: Number(r.attempts ?? 0),
        resendCount: Number(r.resend_count ?? 0),
        lastSentAt: new Date(String(r.last_sent_at)).getTime(),
      })),
      rateLimits: ratesRes.rows.map((r) => ({
        key: String(r.key),
        count: Number(r.count ?? 0),
        resetAt: new Date(String(r.reset_at)).getTime(),
        lockedUntil: r.locked_until ? new Date(String(r.locked_until)).getTime() : undefined,
      })),
    };
  }

  // Supabase JS service-role adapter
  const sb = getSupabaseClient();
  if (!sb) {
    throw new DatabaseConfigurationError('Supabase service-role client could not be initialized.');
  }

  const [
    settingsRes,
    paymentsRes,
    socialRes,
    catsRes,
    catalogsRes,
    prodsRes,
    varsRes,
    reviewsRes,
    ordersRes,
    orderItemsRes,
    newsRes,
    logsRes,
    adminRes,
    sessionsRes,
    otpsRes,
    ratesRes,
  ] = await Promise.all([
    sb.from('store_settings').select('id, data, next_order_seq').eq('id', 'default').maybeSingle(),
    sb.from('payment_methods').select('*').order('display_order', { ascending: true }),
    sb.from('social_links').select('*').order('display_order', { ascending: true }),
    sb.from('categories').select('*').order('display_order', { ascending: true }),
    sb.from('catalogs').select('*').order('display_order', { ascending: true }),
    sb.from('products').select('*').order('created_at', { ascending: false }),
    sb.from('product_variants').select('*').order('sort_order', { ascending: true }),
    sb.from('product_reviews').select('*').order('created_at', { ascending: false }),
    sb.from('orders').select('*').order('created_at', { ascending: false }),
    sb.from('order_items').select('*'),
    sb.from('newsletter_subscribers').select('*').order('created_at', { ascending: false }),
    sb.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(100),
    sb.from('admin_accounts').select('*').eq('id', 'primary').maybeSingle(),
    sb.from('admin_sessions').select('*').gt('expires_at', new Date().toISOString()),
    sb.from('admin_otp_codes').select('*').gt('expires_at', new Date().toISOString()),
    sb.from('rate_limits').select('*'),
  ]);

  const checkErr = (res: { error: { message: string } | null }, table: string) => {
    if (res.error) throw new Error(`Supabase read error (${table}): ${res.error.message}`);
  };
  checkErr(settingsRes, 'store_settings');
  checkErr(paymentsRes, 'payment_methods');
  checkErr(ordersRes, 'orders');
  checkErr(adminRes, 'admin_accounts');
  checkErr(sessionsRes, 'admin_sessions');

  const defaults = createInitialDb();
  const sRow = settingsRes.data as Record<string, unknown> | null;
  const aRow = adminRes.data as Record<string, unknown> | null;

  return {
    settings: mapSettingsFromRow(sRow ?? undefined),
    paymentMethods:
      (paymentsRes.data?.length ?? 0) > 0
        ? (paymentsRes.data as Record<string, unknown>[]).map(mapPaymentRow)
        : defaults.paymentMethods,
    socialLinks:
      (socialRes.data?.length ?? 0) > 0
        ? (socialRes.data as Record<string, unknown>[]).map(mapSocialRow)
        : defaults.socialLinks,
    categories:
      (catsRes.data?.length ?? 0) > 0
        ? (catsRes.data as Record<string, unknown>[]).map(mapCategoryRow)
        : defaults.categories,
    catalogs:
      (catalogsRes.data?.length ?? 0) > 0
        ? (catalogsRes.data as Record<string, unknown>[]).map(mapCatalogRow)
        : defaults.catalogs,
    localProducts:
      (prodsRes.data?.length ?? 0) > 0
        ? mapProductRows(
            (prodsRes.data ?? []) as Record<string, unknown>[],
            (varsRes.data ?? []) as Record<string, unknown>[],
          )
        : defaults.localProducts,
    reviews: ((reviewsRes.data ?? []) as Record<string, unknown>[]).map(mapReviewRow),
    orders: mapOrderRows(
      (ordersRes.data ?? []) as Record<string, unknown>[],
      (orderItemsRes.data ?? []) as Record<string, unknown>[],
    ),
    newsletter: ((newsRes.data ?? []) as Record<string, unknown>[]).map(mapSubscriberRow),
    activityLogs: ((logsRes.data ?? []) as Record<string, unknown>[]).map(mapLogRow),
    adminEmail: aRow ? String(aRow.email ?? '') : '',
    adminPasscodeHash: aRow?.password_hash ? String(aRow.password_hash) : null,
    adminOtpEnabled: Boolean(aRow?.otp_enabled),
    nextOrderSeq: sRow?.next_order_seq ? Number(sRow.next_order_seq) : 1041,
    sessions: ((sessionsRes.data ?? []) as Record<string, unknown>[]).map((r) => ({
      tokenHash: String(r.token_hash),
      email: String(r.admin_email),
      createdAt: new Date(String(r.created_at)).toISOString(),
      expiresAt: new Date(String(r.expires_at)).getTime(),
    })),
    otpChallenges: ((otpsRes.data ?? []) as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      email: String(r.admin_email),
      codeHash: String(r.code_hash),
      salt: String(r.salt),
      createdAt: new Date(String(r.created_at)).getTime(),
      expiresAt: new Date(String(r.expires_at)).getTime(),
      attempts: Number(r.attempts ?? 0),
      resendCount: Number(r.resend_count ?? 0),
      lastSentAt: new Date(String(r.last_sent_at)).getTime(),
    })),
    rateLimits: ((ratesRes.data ?? []) as Record<string, unknown>[]).map((r) => ({
      key: String(r.key),
      count: Number(r.count ?? 0),
      resetAt: new Date(String(r.reset_at)).getTime(),
      lockedUntil: r.locked_until ? new Date(String(r.locked_until)).getTime() : undefined,
    })),
  };
}

// --- Atomic targeted persistence helpers ---

export async function saveOrderRecord(order: Order, nextOrderSeq: number): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.orders = [order, ...db.orders.filter((o) => o.id !== order.id)];
    db.nextOrderSeq = Math.max(db.nextOrderSeq, nextOrderSeq);
    writeLocalDb(db);
    return;
  }

  if (mode === 'postgres') {
    const pool = getPgPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO customers (phone, full_name, email, province, city, address, postal_code, last_order_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         ON CONFLICT (phone) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           province = EXCLUDED.province,
           city = EXCLUDED.city,
           address = EXCLUDED.address,
           postal_code = EXCLUDED.postal_code,
           last_order_at = NOW()`,
        [
          order.customer.phone,
          order.customer.fullName,
          order.customer.email,
          order.customer.province,
          order.customer.city,
          order.customer.address,
          order.customer.postalCode,
        ],
      );

      await client.query(
        `INSERT INTO orders (
           id, order_number, created_at, status, payment_kind, payment_method_name,
           payment_verification_status, payment_reference, payment_proof_url, idempotency_key,
           customer_phone, customer, subtotal, shipping_fee, cod_fee, total, currency
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17)`,
        [
          order.id,
          order.orderNumber,
          order.createdAt,
          order.status,
          order.paymentKind,
          order.paymentMethodName,
          order.paymentVerificationStatus ?? (order.paymentKind === 'cod' ? 'not_required' : 'pending'),
          order.jazzCashTid ?? null,
          order.paymentProofUrl ?? null,
          order.idempotencyKey ?? null,
          order.customer.phone,
          JSON.stringify(order.customer),
          order.subtotal,
          order.shippingFee,
          order.codFee,
          order.total,
          order.currency,
        ],
      );

      for (const item of order.items) {
        await client.query(
          `INSERT INTO order_items (
             id, order_id, item_key, product_id, product_handle, title,
             variant_id, variant_title, unit_price, quantity, image_url, artwork_style, artwork_tone
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            `oi-${crypto.randomBytes(8).toString('hex')}`,
            order.id,
            item.key,
            item.productId,
            item.productHandle,
            item.title,
            item.variantId,
            item.variantTitle,
            item.price,
            item.quantity,
            item.imageUrl,
            item.artworkStyle,
            item.artworkTone,
          ],
        );
      }

      await client.query(
        `UPDATE store_settings SET next_order_seq = GREATEST(next_order_seq, $1), updated_at = NOW() WHERE id = 'default'`,
        [nextOrderSeq],
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return;
  }

  const sb = getSupabaseClient()!;
  await sb.from('customers').upsert(
    {
      phone: order.customer.phone,
      full_name: order.customer.fullName,
      email: order.customer.email,
      province: order.customer.province,
      city: order.customer.city,
      address: order.customer.address,
      postal_code: order.customer.postalCode,
      last_order_at: new Date().toISOString(),
    },
    { onConflict: 'phone' },
  );

  const { error: orderErr } = await sb.from('orders').insert({
    id: order.id,
    order_number: order.orderNumber,
    created_at: order.createdAt,
    status: order.status,
    payment_kind: order.paymentKind,
    payment_method_name: order.paymentMethodName,
    payment_verification_status:
      order.paymentVerificationStatus ?? (order.paymentKind === 'cod' ? 'not_required' : 'pending'),
    payment_reference: order.jazzCashTid ?? null,
    payment_proof_url: order.paymentProofUrl ?? null,
    idempotency_key: order.idempotencyKey ?? null,
    customer_phone: order.customer.phone,
    customer: order.customer,
    subtotal: order.subtotal,
    shipping_fee: order.shippingFee,
    cod_fee: order.codFee,
    total: order.total,
    currency: order.currency,
  });
  if (orderErr) throw new Error(`Failed to persist order: ${orderErr.message}`);

  const itemRows = order.items.map((item) => ({
    id: `oi-${crypto.randomBytes(8).toString('hex')}`,
    order_id: order.id,
    item_key: item.key,
    product_id: item.productId,
    product_handle: item.productHandle,
    title: item.title,
    variant_id: item.variantId,
    variant_title: item.variantTitle,
    unit_price: item.price,
    quantity: item.quantity,
    image_url: item.imageUrl,
    artwork_style: item.artworkStyle,
    artwork_tone: item.artworkTone,
  }));
  const { error: itemErr } = await sb.from('order_items').insert(itemRows);
  if (itemErr) throw new Error(`Failed to persist order items: ${itemErr.message}`);

  await sb
    .from('store_settings')
    .update({ next_order_seq: nextOrderSeq, updated_at: new Date().toISOString() })
    .eq('id', 'default');
}

export async function saveReviewRecord(review: ProductReview): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.reviews = [review, ...db.reviews];
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query(
      `INSERT INTO product_reviews (id, product_handle, author_name, city, rating, title, comment, verified_purchase, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        review.id,
        review.productHandle,
        review.authorName,
        review.city,
        review.rating,
        review.title,
        review.comment,
        review.verifiedPurchase,
        review.createdAt,
      ],
    );
    return;
  }
  const sb = getSupabaseClient()!;
  await sb.from('product_reviews').insert({
    id: review.id,
    product_handle: review.productHandle,
    author_name: review.authorName,
    city: review.city,
    rating: review.rating,
    title: review.title,
    comment: review.comment,
    verified_purchase: review.verifiedPurchase,
    created_at: review.createdAt,
  });
}

export async function saveNewsletterRecord(sub: NewsletterSubscriber): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    if (!db.newsletter.some((s) => s.email === sub.email)) {
      db.newsletter = [sub, ...db.newsletter];
      writeLocalDb(db);
    }
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query(
      `INSERT INTO newsletter_subscribers (id, email, created_at) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING`,
      [sub.id, sub.email, sub.createdAt],
    );
    return;
  }
  const sb = getSupabaseClient()!;
  await sb.from('newsletter_subscribers').upsert(
    { id: sub.id, email: sub.email, created_at: sub.createdAt },
    { onConflict: 'email', ignoreDuplicates: true },
  );
}

export async function saveActivityLog(log: ActivityLog): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.activityLogs = [log, ...db.activityLogs.slice(0, 99)];
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query(
      `INSERT INTO activity_logs (id, action, section, item, created_at) VALUES ($1,$2,$3,$4,$5)`,
      [log.id, log.action, log.section, log.item, log.createdAt],
    );
    return;
  }
  await getSupabaseClient()!.from('activity_logs').insert({
    id: log.id,
    action: log.action,
    section: log.section,
    item: log.item,
    created_at: log.createdAt,
  });
}

export async function saveAdminAccount(params: {
  email: string;
  passwordHash: string | null;
  otpEnabled: boolean;
}): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.adminEmail = params.email;
    db.adminPasscodeHash = params.passwordHash;
    db.adminOtpEnabled = params.otpEnabled;
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query(
      `INSERT INTO admin_accounts (id, email, password_hash, otp_enabled, updated_at)
       VALUES ('primary', $1, $2, $3, NOW())
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         password_hash = EXCLUDED.password_hash,
         otp_enabled = EXCLUDED.otp_enabled,
         updated_at = NOW()`,
      [params.email, params.passwordHash, params.otpEnabled],
    );
    return;
  }
  const { error: adminErr } = await getSupabaseClient()!.from('admin_accounts').upsert(
    {
      id: 'primary',
      email: params.email,
      password_hash: params.passwordHash,
      otp_enabled: params.otpEnabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (adminErr) throw new Error(`Supabase write error (admin_accounts): ${adminErr.message}`);
}

export async function saveSession(session: ActiveSession): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.sessions = [session, ...db.sessions.filter((s) => s.expiresAt > Date.now() && s.tokenHash !== session.tokenHash)];
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query(
      `INSERT INTO admin_sessions (token_hash, admin_email, created_at, expires_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (token_hash) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
      [session.tokenHash, session.email, session.createdAt, new Date(session.expiresAt).toISOString()],
    );
    return;
  }
  const { error: sessionErr } = await getSupabaseClient()!.from('admin_sessions').upsert(
    {
      token_hash: session.tokenHash,
      admin_email: session.email,
      created_at: session.createdAt,
      expires_at: new Date(session.expiresAt).toISOString(),
    },
    { onConflict: 'token_hash' },
  );
  if (sessionErr) throw new Error(`Supabase write error (admin_sessions): ${sessionErr.message}`);
}

export async function deleteSession(tokenHash: string): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash]);
    return;
  }
  await getSupabaseClient()!.from('admin_sessions').delete().eq('token_hash', tokenHash);
}

export async function clearOtherSessions(keepTokenHash: string | null): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.sessions = keepTokenHash ? db.sessions.filter((s) => s.tokenHash === keepTokenHash) : [];
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    if (keepTokenHash) {
      await getPgPool().query('DELETE FROM admin_sessions WHERE token_hash <> $1', [keepTokenHash]);
    } else {
      await getPgPool().query('DELETE FROM admin_sessions');
    }
    return;
  }
  const sb = getSupabaseClient()!;
  if (keepTokenHash) {
    await sb.from('admin_sessions').delete().neq('token_hash', keepTokenHash);
  } else {
    await sb.from('admin_sessions').delete().neq('token_hash', '__none__');
  }
}

export async function saveOtpChallenge(challenge: OtpChallenge): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.otpChallenges = [
      challenge,
      ...db.otpChallenges.filter((c) => c.expiresAt > Date.now() && c.id !== challenge.id),
    ];
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query(
      `INSERT INTO admin_otp_codes (id, admin_email, code_hash, salt, created_at, expires_at, attempts, resend_count, last_sent_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO UPDATE SET
         code_hash = EXCLUDED.code_hash,
         salt = EXCLUDED.salt,
         expires_at = EXCLUDED.expires_at,
         attempts = EXCLUDED.attempts,
         resend_count = EXCLUDED.resend_count,
         last_sent_at = EXCLUDED.last_sent_at`,
      [
        challenge.id,
        challenge.email,
        challenge.codeHash,
        challenge.salt,
        new Date(challenge.createdAt).toISOString(),
        new Date(challenge.expiresAt).toISOString(),
        challenge.attempts,
        challenge.resendCount,
        new Date(challenge.lastSentAt).toISOString(),
      ],
    );
    return;
  }
  await getSupabaseClient()!.from('admin_otp_codes').upsert(
    {
      id: challenge.id,
      admin_email: challenge.email,
      code_hash: challenge.codeHash,
      salt: challenge.salt,
      created_at: new Date(challenge.createdAt).toISOString(),
      expires_at: new Date(challenge.expiresAt).toISOString(),
      attempts: challenge.attempts,
      resend_count: challenge.resendCount,
      last_sent_at: new Date(challenge.lastSentAt).toISOString(),
    },
    { onConflict: 'id' },
  );
}

export async function deleteOtpChallenge(id: string): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.otpChallenges = db.otpChallenges.filter((c) => c.id !== id);
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query('DELETE FROM admin_otp_codes WHERE id = $1', [id]);
    return;
  }
  await getSupabaseClient()!.from('admin_otp_codes').delete().eq('id', id);
}

export async function saveRateLimit(entry: RateLimitEntry): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.rateLimits = [entry, ...db.rateLimits.filter((r) => r.key !== entry.key && r.resetAt > Date.now() - 3600_000)];
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query(
      `INSERT INTO rate_limits (key, count, reset_at, locked_until)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (key) DO UPDATE SET
         count = EXCLUDED.count,
         reset_at = EXCLUDED.reset_at,
         locked_until = EXCLUDED.locked_until`,
      [
        entry.key,
        entry.count,
        new Date(entry.resetAt).toISOString(),
        entry.lockedUntil ? new Date(entry.lockedUntil).toISOString() : null,
      ],
    );
    return;
  }
  await getSupabaseClient()!.from('rate_limits').upsert(
    {
      key: entry.key,
      count: entry.count,
      reset_at: new Date(entry.resetAt).toISOString(),
      locked_until: entry.lockedUntil ? new Date(entry.lockedUntil).toISOString() : null,
    },
    { onConflict: 'key' },
  );
}

export async function deleteRateLimit(key: string): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    db.rateLimits = db.rateLimits.filter((r) => r.key !== key);
    writeLocalDb(db);
    return;
  }
  if (mode === 'postgres') {
    await getPgPool().query('DELETE FROM rate_limits WHERE key = $1', [key]);
    return;
  }
  await getSupabaseClient()!.from('rate_limits').delete().eq('key', key);
}

// --- Full Admin State Sync (preserves admin credentials/sessions) ---

export async function syncAdminStoreState(payload: Partial<AdminStorePayload>): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    if (payload.settings) db.settings = payload.settings;
    if (Array.isArray(payload.paymentMethods)) db.paymentMethods = payload.paymentMethods;
    if (Array.isArray(payload.socialLinks)) db.socialLinks = payload.socialLinks;
    if (Array.isArray(payload.categories)) db.categories = payload.categories;
    if (Array.isArray(payload.catalogs)) db.catalogs = payload.catalogs;
    if (Array.isArray(payload.localProducts)) db.localProducts = payload.localProducts;
    if (Array.isArray(payload.reviews)) db.reviews = payload.reviews;
    if (Array.isArray(payload.orders)) db.orders = payload.orders;
    if (Array.isArray(payload.newsletter)) db.newsletter = payload.newsletter;
    if (Array.isArray(payload.activityLogs)) db.activityLogs = payload.activityLogs.slice(0, 100);
    writeLocalDb(db);
    return;
  }

  if (mode === 'postgres') {
    const pool = getPgPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      if (payload.settings) {
        await client.query(
          `INSERT INTO store_settings (id, data, next_order_seq, updated_at)
           VALUES ('default', $1::jsonb, 1041, NOW())
           ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
          [JSON.stringify(payload.settings)],
        );
      }

      if (Array.isArray(payload.paymentMethods)) {
        await client.query('DELETE FROM payment_methods');
        for (const m of payload.paymentMethods) {
          await client.query(
            `INSERT INTO payment_methods (
               id, kind, name, subtitle, enabled, extra_fee, min_order_amount, max_order_amount,
               bank_name, account_title, account_number, iban, merchant_id, qr_code_url,
               require_transaction_id, require_payment_proof, instructions, display_order
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
            [
              m.id, m.kind, m.name, m.subtitle, m.enabled, m.extraFee, m.minOrderAmount, m.maxOrderAmount,
              m.bankName ?? '', m.accountTitle, m.accountNumber, m.iban ?? '', m.merchantId, m.qrCodeUrl,
              m.requireTransactionId, m.requirePaymentProof, m.instructions, m.displayOrder,
            ],
          );
        }
      }

      if (Array.isArray(payload.socialLinks)) {
        await client.query('DELETE FROM social_links');
        for (const s of payload.socialLinks) {
          await client.query(
            `INSERT INTO social_links (id, platform, name, display_name, handle, url, icon_url, active, display_order)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [s.id, s.platform, s.name, s.displayName, s.handle, s.url, s.iconUrl, s.active, s.displayOrder],
          );
        }
      }

      if (Array.isArray(payload.categories)) {
        await client.query('DELETE FROM categories');
        for (const c of payload.categories) {
          await client.query(
            `INSERT INTO categories (id, name, slug, description, image_url, accent_tone, active, display_order)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [c.id, c.name, c.slug, c.description, c.imageUrl, c.accentTone, c.active, c.displayOrder],
          );
        }
      }

      if (Array.isArray(payload.catalogs)) {
        await client.query('DELETE FROM catalogs');
        for (const c of payload.catalogs) {
          await client.query(
            `INSERT INTO catalogs (id, title, edition, description, category, published_on, page_count, cover_url, cover_tone, file_url, highlights, featured, active, display_order)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14)`,
            [
              c.id, c.title, c.edition, c.description, c.category, c.publishedOn, c.pageCount,
              c.coverUrl, c.coverTone, c.fileUrl, JSON.stringify(c.highlights), c.featured, c.active, c.displayOrder,
            ],
          );
        }
      }

      if (Array.isArray(payload.localProducts)) {
        await client.query('DELETE FROM product_variants');
        await client.query('DELETE FROM products');
        for (const p of payload.localProducts) {
          await client.query(
            `INSERT INTO products (
               id, handle, title, subtitle, product_type, category_slug, description,
               highlights, specs, tags, images, videos, artwork_style, artwork_tone,
               featured, special_deal, deal_discount_percent, popular_pick, active, source, created_at
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
            [
              p.id, p.handle, p.title, p.subtitle, p.productType, p.categorySlug, p.description,
              JSON.stringify(p.highlights), JSON.stringify(p.specs), JSON.stringify(p.tags),
              JSON.stringify(p.images), JSON.stringify(p.videos ?? []), p.artworkStyle, p.artworkTone,
              p.featured, Boolean(p.specialDeal), p.dealDiscountPercent ?? null, Boolean(p.popularPick),
              p.active, p.source, p.createdAt,
            ],
          );
          for (let i = 0; i < p.variants.length; i++) {
            const v = p.variants[i]!;
            await client.query(
              `INSERT INTO product_variants (id, product_id, title, sku, price, compare_at_price, stock, available_for_sale, swatch_color, sort_order)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
              [v.id, p.id, v.title, v.sku, v.price, v.compareAtPrice ?? null, v.stock, v.availableForSale, v.swatchColor ?? null, i],
            );
          }
        }
      }

      if (Array.isArray(payload.orders)) {
        const keepIds = payload.orders.map((o) => o.id);
        if (keepIds.length > 0) {
          await client.query('DELETE FROM orders WHERE NOT (id = ANY($1::text[]))', [keepIds]);
        } else {
          await client.query('DELETE FROM orders');
        }
        for (const o of payload.orders) {
          await client.query(
            `UPDATE orders SET status = $2, payment_verification_status = $3 WHERE id = $1`,
            [
              o.id,
              o.status,
              o.paymentVerificationStatus ?? (o.paymentKind === 'cod' ? 'not_required' : 'pending'),
            ],
          );
        }
      }

      if (Array.isArray(payload.reviews)) {
        await client.query('DELETE FROM product_reviews');
        for (const r of payload.reviews) {
          await client.query(
            `INSERT INTO product_reviews (id, product_handle, author_name, city, rating, title, comment, verified_purchase, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [r.id, r.productHandle, r.authorName, r.city, r.rating, r.title, r.comment, r.verifiedPurchase, r.createdAt],
          );
        }
      }

      if (Array.isArray(payload.newsletter)) {
        await client.query('DELETE FROM newsletter_subscribers');
        for (const n of payload.newsletter) {
          await client.query(
            `INSERT INTO newsletter_subscribers (id, email, created_at) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING`,
            [n.id, n.email, n.createdAt],
          );
        }
      }

      if (Array.isArray(payload.activityLogs)) {
        for (const l of payload.activityLogs.slice(0, 40)) {
          await client.query(
            `INSERT INTO activity_logs (id, action, section, item, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
            [l.id, l.action, l.section, l.item, l.createdAt],
          );
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return;
  }

  // Supabase JS service-role sync
  const sb = getSupabaseClient()!;
  if (payload.settings) {
    await sb
      .from('store_settings')
      .upsert({ id: 'default', data: payload.settings, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  }
  if (Array.isArray(payload.paymentMethods)) {
    await sb.from('payment_methods').delete().neq('id', '__none__');
    if (payload.paymentMethods.length > 0) {
      await sb.from('payment_methods').insert(
        payload.paymentMethods.map((m) => ({
          id: m.id, kind: m.kind, name: m.name, subtitle: m.subtitle, enabled: m.enabled,
          extra_fee: m.extraFee, min_order_amount: m.minOrderAmount, max_order_amount: m.maxOrderAmount,
          bank_name: m.bankName ?? '', account_title: m.accountTitle, account_number: m.accountNumber,
          iban: m.iban ?? '', merchant_id: m.merchantId, qr_code_url: m.qrCodeUrl,
          require_transaction_id: m.requireTransactionId, require_payment_proof: m.requirePaymentProof,
          instructions: m.instructions, display_order: m.displayOrder,
        })),
      );
    }
  }
  if (Array.isArray(payload.socialLinks)) {
    await sb.from('social_links').delete().neq('id', '__none__');
    if (payload.socialLinks.length > 0) {
      await sb.from('social_links').insert(
        payload.socialLinks.map((s) => ({
          id: s.id, platform: s.platform, name: s.name, display_name: s.displayName,
          handle: s.handle, url: s.url, icon_url: s.iconUrl, active: s.active, display_order: s.displayOrder,
        })),
      );
    }
  }
  if (Array.isArray(payload.categories)) {
    await sb.from('categories').delete().neq('id', '__none__');
    if (payload.categories.length > 0) {
      await sb.from('categories').insert(
        payload.categories.map((c) => ({
          id: c.id, name: c.name, slug: c.slug, description: c.description,
          image_url: c.imageUrl, accent_tone: c.accentTone, active: c.active, display_order: c.displayOrder,
        })),
      );
    }
  }
  if (Array.isArray(payload.catalogs)) {
    await sb.from('catalogs').delete().neq('id', '__none__');
    if (payload.catalogs.length > 0) {
      await sb.from('catalogs').insert(
        payload.catalogs.map((c) => ({
          id: c.id, title: c.title, edition: c.edition, description: c.description,
          category: c.category, published_on: c.publishedOn, page_count: c.pageCount,
          cover_url: c.coverUrl, cover_tone: c.coverTone, file_url: c.fileUrl,
          highlights: c.highlights, featured: c.featured, active: c.active, display_order: c.displayOrder,
        })),
      );
    }
  }
  if (Array.isArray(payload.localProducts)) {
    await sb.from('product_variants').delete().neq('id', '__none__');
    await sb.from('products').delete().neq('id', '__none__');
    if (payload.localProducts.length > 0) {
      await sb.from('products').insert(
        payload.localProducts.map((p) => ({
          id: p.id, handle: p.handle, title: p.title, subtitle: p.subtitle,
          product_type: p.productType, category_slug: p.categorySlug, description: p.description,
          highlights: p.highlights, specs: p.specs, tags: p.tags, images: p.images,
          videos: p.videos ?? [], artwork_style: p.artworkStyle, artwork_tone: p.artworkTone,
          featured: p.featured, special_deal: Boolean(p.specialDeal),
          deal_discount_percent: p.dealDiscountPercent ?? null, popular_pick: Boolean(p.popularPick),
          active: p.active, source: p.source, created_at: p.createdAt,
        })),
      );
      const allVars = payload.localProducts.flatMap((p) =>
        p.variants.map((v, idx) => ({
          id: v.id, product_id: p.id, title: v.title, sku: v.sku, price: v.price,
          compare_at_price: v.compareAtPrice ?? null, stock: v.stock,
          available_for_sale: v.availableForSale, swatch_color: v.swatchColor ?? null, sort_order: idx,
        })),
      );
      if (allVars.length > 0) {
        await sb.from('product_variants').insert(allVars);
      }
    }
  }
  if (Array.isArray(payload.orders)) {
    const keepIds = new Set(payload.orders.map((o) => o.id));
    const existing = await sb.from('orders').select('id');
    for (const row of (existing.data ?? []) as { id: string }[]) {
      if (!keepIds.has(row.id)) {
        await sb.from('orders').delete().eq('id', row.id);
      }
    }
    for (const o of payload.orders) {
      await sb
        .from('orders')
        .update({
          status: o.status,
          payment_verification_status:
            o.paymentVerificationStatus ?? (o.paymentKind === 'cod' ? 'not_required' : 'pending'),
        })
        .eq('id', o.id);
    }
  }
  if (Array.isArray(payload.reviews)) {
    await sb.from('product_reviews').delete().neq('id', '__none__');
    if (payload.reviews.length > 0) {
      await sb.from('product_reviews').insert(
        payload.reviews.map((r) => ({
          id: r.id, product_handle: r.productHandle, author_name: r.authorName,
          city: r.city, rating: r.rating, title: r.title, comment: r.comment,
          verified_purchase: r.verifiedPurchase, created_at: r.createdAt,
        })),
      );
    }
  }
  if (Array.isArray(payload.newsletter)) {
    await sb.from('newsletter_subscribers').delete().neq('id', '__none__');
    if (payload.newsletter.length > 0) {
      await sb.from('newsletter_subscribers').insert(
        payload.newsletter.map((n) => ({ id: n.id, email: n.email, created_at: n.createdAt })),
      );
    }
  }
}

export async function updateOrderPaymentVerificationRecord(
  orderId: string,
  verificationStatus: NonNullable<Order['paymentVerificationStatus']>,
): Promise<Order | null> {
  const mode = getStorageMode();
  if (mode === 'local_json') {
    const db = readLocalDb();
    const idx = db.orders.findIndex((o) => o.id === orderId);
    if (idx < 0) return null;
    db.orders[idx] = { ...db.orders[idx]!, paymentVerificationStatus: verificationStatus };
    writeLocalDb(db);
    return db.orders[idx]!;
  }

  if (mode === 'postgres') {
    const res = await getPgPool().query(
      `UPDATE orders SET payment_verification_status = $2 WHERE id = $1 RETURNING *`,
      [orderId, verificationStatus],
    );
    if (res.rows.length === 0) return null;
    const itemRes = await getPgPool().query('SELECT * FROM order_items WHERE order_id = $1', [orderId]);
    return mapOrderRows(res.rows as Record<string, unknown>[], itemRes.rows as Record<string, unknown>[])[0] ?? null;
  }

  const sb = getSupabaseClient()!;
  const { data } = await sb
    .from('orders')
    .update({ payment_verification_status: verificationStatus })
    .eq('id', orderId)
    .select('*')
    .maybeSingle();
  if (!data) return null;
  const { data: items } = await sb.from('order_items').select('*').eq('order_id', orderId);
  return mapOrderRows([data as Record<string, unknown>], (items ?? []) as Record<string, unknown>[])[0] ?? null;
}

export async function resetStoreDefaultsPreservingAdmin(): Promise<AdminStorePayload> {
  const defaults = createInitialDb();
  await syncAdminStoreState({
    settings: defaults.settings,
    paymentMethods: defaults.paymentMethods,
    socialLinks: defaults.socialLinks,
    categories: defaults.categories,
    catalogs: defaults.catalogs,
    localProducts: defaults.localProducts,
    reviews: defaults.reviews,
    orders: [],
    newsletter: [],
    activityLogs: [
      {
        id: `log-${Date.now()}`,
        createdAt: new Date().toISOString(),
        action: 'Updated',
        section: 'Settings',
        item: 'Store reset to defaults (admin credentials preserved)',
      },
    ],
  });
  return {
    settings: defaults.settings,
    paymentMethods: defaults.paymentMethods,
    socialLinks: defaults.socialLinks,
    categories: defaults.categories,
    catalogs: defaults.catalogs,
    localProducts: defaults.localProducts,
    reviews: defaults.reviews,
    orders: [],
    newsletter: [],
    activityLogs: [],
  };
}

// --- Media uploads (Supabase Storage or confined local filesystem) ---

export async function saveUploadedVideo(
  buffer: Buffer,
  ext: '.mp4' | '.webm' | '.mov',
  mime: string,
): Promise<string> {
  const filename = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
  const sb = getSupabaseClient();

  if (sb) {
    const objectPath = `videos/${filename}`;
    const { error } = await sb.storage.from(STORAGE_BUCKET).upload(objectPath, buffer, {
      contentType: mime,
      upsert: false,
    });
    if (error) {
      throw new Error(`Cloud storage upload failed: ${error.message}`);
    }
    const { data } = sb.storage.from(STORAGE_BUCKET).getPublicUrl(objectPath);
    if (data?.publicUrl) return data.publicUrl;
  }

  ensureLocalDirs();
  const resolved = path.resolve(VIDEO_DIR, path.basename(filename));
  if (!resolved.startsWith(VIDEO_DIR + path.sep)) {
    throw new Error('Invalid upload destination.');
  }
  fs.writeFileSync(resolved, buffer);
  return `/api/uploads/videos/${filename}`;
}

export function resolveLocalVideoPath(filename: string): { filePath: string; mime: string } | null {
  const safeName = path.basename(filename);
  if (!/^[a-zA-Z0-9._-]+\.(mp4|webm|mov)$/i.test(safeName)) return null;
  const resolved = path.resolve(VIDEO_DIR, safeName);
  if (!resolved.startsWith(VIDEO_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  const ext = path.extname(safeName).toLowerCase();
  const mime = ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4';
  return { filePath: resolved, mime };
}

export function buildPublicPayload(db: ServerDatabase): PublicStorePayload {
  return {
    settings: db.settings,
    paymentMethods: db.paymentMethods,
    socialLinks: db.socialLinks,
    categories: db.categories,
    catalogs: db.catalogs,
    localProducts: db.localProducts,
    reviews: db.reviews,
  };
}

export function buildAdminPayload(db: ServerDatabase): AdminStorePayload {
  return {
    ...buildPublicPayload(db),
    orders: db.orders,
    newsletter: db.newsletter,
    activityLogs: db.activityLogs,
  };
}
