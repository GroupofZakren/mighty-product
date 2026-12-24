import type {
  ActivityLog,
  CatalogItem,
  Category,
  NewsletterSubscriber,
  Order,
  PaymentMethod,
  Product,
  ProductReview,
  SocialLink,
  StoreSettings,
} from '../src/types/store';

export type StorageMode = 'postgres' | 'supabase' | 'local_json';

export interface ActiveSession {
  tokenHash: string;
  email: string;
  createdAt: string;
  expiresAt: number;
}

export interface OtpChallenge {
  id: string;
  email: string;
  codeHash: string;
  salt: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  resendCount: number;
  lastSentAt: number;
}

export interface RateLimitEntry {
  key: string;
  count: number;
  resetAt: number;
  lockedUntil?: number;
}

export interface AdminSecurityRecord {
  adminEmail: string;
  adminPasscodeHash: string | null;
  otpEnabled: boolean;
}

export interface PublicStorePayload {
  settings: StoreSettings;
  paymentMethods: PaymentMethod[];
  socialLinks: SocialLink[];
  categories: Category[];
  catalogs: CatalogItem[];
  localProducts: Product[];
  reviews: ProductReview[];
}

export interface AdminStorePayload extends PublicStorePayload {
  orders: Order[];
  newsletter: NewsletterSubscriber[];
  activityLogs: ActivityLog[];
}

export interface ServerDatabase {
  settings: StoreSettings;
  paymentMethods: PaymentMethod[];
  socialLinks: SocialLink[];
  categories: Category[];
  catalogs: CatalogItem[];
  localProducts: Product[];
  reviews: ProductReview[];
  orders: Order[];
  newsletter: NewsletterSubscriber[];
  activityLogs: ActivityLog[];
  adminEmail: string;
  adminPasscodeHash: string | null;
  adminOtpEnabled: boolean;
  nextOrderSeq: number;
  sessions: ActiveSession[];
  otpChallenges: OtpChallenge[];
  rateLimits: RateLimitEntry[];
}

export interface ApiRequestContext {
  method: string;
  /** Path starting with /api/... (without query string) */
  path: string;
  query: Record<string, string | undefined>;
  headers: Record<string, string | undefined>;
  /** Raw request body as Buffer (empty buffer for GET/HEAD) */
  rawBody: Buffer;
  /** Client IP address for rate limiting */
  clientIp: string;
  /** Whether request arrived over HTTPS */
  isSecure: boolean;
  /** Incoming host (e.g. mightyproduct.netlify.app or localhost:3000) */
  host: string;
}

export interface ApiResponseResult {
  status: number;
  headers?: Record<string, string>;
  setCookies?: string[];
  body: string | Buffer;
  isBase64Encoded?: boolean;
}

export class DatabaseConfigurationError extends Error {
  statusCode = 503;
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseConfigurationError';
  }
}
