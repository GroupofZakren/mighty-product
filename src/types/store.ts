export type PaymentKind = 'cod' | 'jazzcash' | 'easypaisa' | 'sadapay' | 'bank';

export type OrderStatus =
  | 'pending_verification'
  | 'confirmed'
  | 'preparing'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export type PaymentVerificationStatus = 'not_required' | 'pending' | 'verified' | 'rejected';

export interface StoreSettings {
  brandName: string;
  tagline: string;
  logoUrl: string;
  announcementText: string;
  announcementHighlight: string;
  announcementEnabled: boolean;
  heroEyebrow: string;
  heroTitle: string;
  heroTitleAccent: string;
  heroDescription: string;
  heroImage: string;
  storyEyebrow: string;
  storyTitle: string;
  storyDescription: string;
  storySecondary: string;
  supportEmail: string;
  phone: string;
  whatsapp: string;
  businessAddress: string;
  currency: string;
  shippingCharge: number;
  freeShippingThreshold: number;
  deliveryEstimate: string;
  privacyPolicy: string;
  termsConditions: string;
  returnPolicy: string;
  specialDealsEnabled?: boolean;
  specialDealsTitle?: string;
  popularPicksEnabled?: boolean;
  popularPicksTitle?: string;
}

export interface PaymentMethod {
  id: string;
  kind: PaymentKind;
  name: string;
  subtitle: string;
  enabled: boolean;
  // Cash on Delivery fields
  extraFee: number;
  minOrderAmount: number;
  maxOrderAmount: number;
  // Wallet & Bank fields
  bankName?: string;
  accountTitle: string;
  accountNumber: string;
  iban?: string;
  merchantId: string;
  qrCodeUrl: string;
  requireTransactionId: boolean;
  requirePaymentProof: boolean;
  // Common
  instructions: string;
  displayOrder: number;
}

export type SocialPlatform =
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'youtube'
  | 'whatsapp'
  | 'pinterest'
  | 'twitter'
  | 'snapchat'
  | 'linkedin'
  | 'custom';

export interface SocialLink {
  id: string;
  platform: SocialPlatform;
  name: string;
  displayName: string;
  handle: string;
  url: string;
  iconUrl: string;
  active: boolean;
  displayOrder: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  accentTone: 'burgundy' | 'amber' | 'emerald' | 'rose' | 'travertine';
  active: boolean;
  displayOrder: number;
}

export interface CatalogItem {
  id: string;
  title: string;
  edition: string;
  description: string;
  category: string;
  publishedOn: string;
  pageCount: number;
  coverUrl: string;
  coverTone: 'burgundy' | 'amber' | 'emerald' | 'rose';
  fileUrl: string;
  highlights: string[];
  featured: boolean;
  active: boolean;
  displayOrder: number;
}

export interface ProductVariant {
  id: string;
  title: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  availableForSale: boolean;
  swatchColor?: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export type ProductArtworkStyle =
  | 'serum'
  | 'perfume'
  | 'cream'
  | 'elixir'
  | 'candle'
  | 'balm'
  | 'mist'
  | 'box';

export interface Product {
  id: string;
  handle: string;
  title: string;
  subtitle: string;
  productType: string;
  categorySlug: string;
  description: string;
  highlights: string[];
  specs: ProductSpec[];
  tags: string[];
  images: string[];
  videos?: string[];
  artworkStyle: ProductArtworkStyle;
  artworkTone: 'burgundy' | 'amber' | 'emerald' | 'rose' | 'travertine';
  variants: ProductVariant[];
  featured: boolean;
  specialDeal?: boolean;
  dealDiscountPercent?: number;
  popularPick?: boolean;
  active: boolean;
  source: 'local' | 'shopify';
  createdAt: string;
}

export interface ProductReview {
  id: string;
  productHandle: string;
  authorName: string;
  city: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface CartItem {
  key: string; // `${productId}::${variantId}`
  productId: string;
  productHandle: string;
  title: string;
  variantId: string;
  variantTitle: string;
  price: number;
  quantity: number;
  imageUrl: string;
  artworkStyle: ProductArtworkStyle;
  artworkTone: Product['artworkTone'];
}

export interface OrderCustomer {
  fullName: string;
  phone: string;
  email: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  notes: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  paymentKind: PaymentKind;
  paymentMethodName: string;
  paymentVerificationStatus?: PaymentVerificationStatus;
  jazzCashTid?: string;
  paymentProofUrl?: string;
  idempotencyKey?: string;
  customer: OrderCustomer;
  items: CartItem[];
  subtotal: number;
  shippingFee: number;
  codFee: number;
  total: number;
  currency: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  createdAt: string;
  action: 'Created' | 'Updated' | 'Deleted' | 'Synced' | 'Security';
  section: string;
  item: string;
}

export interface PersistedStoreState {
  settings: StoreSettings;
  paymentMethods: PaymentMethod[];
  socialLinks: SocialLink[];
  categories: Category[];
  catalogs: CatalogItem[];
  localProducts: Product[];
  reviews: ProductReview[];
  orders: Order[];
  wishlist: string[];
  cart: CartItem[];
  newsletter: NewsletterSubscriber[];
  activityLogs: ActivityLog[];
  adminEmail: string;
  adminPasscodeHash: string | null;
}
