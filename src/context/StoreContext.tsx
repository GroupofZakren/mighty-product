import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActivityLog,
  CartItem,
  CatalogItem,
  Category,
  Order,
  OrderCustomer,
  OrderStatus,
  PaymentKind,
  PaymentMethod,
  PaymentVerificationStatus,
  PersistedStoreState,
  Product,
  ProductReview,
  SocialLink,
  StoreSettings,
} from '@/types/store';
import { INITIAL_STORE_STATE } from '@/data/defaults';
import { apiRequest, apiUrl } from '@/lib/api';
import { fetchShopifyProducts } from '@/lib/shopify';

const CART_STORAGE_KEY = 'mighty-product-cart-v1';
const WISHLIST_STORAGE_KEY = 'mighty-product-wishlist-v1';

function loadBrowserArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function buildPublicInitialState(): PersistedStoreState {
  // Never seed admin credentials or private customer records from client localStorage
  return {
    settings: { ...INITIAL_STORE_STATE.settings },
    paymentMethods: INITIAL_STORE_STATE.paymentMethods.map((m) => ({ ...m })),
    socialLinks: INITIAL_STORE_STATE.socialLinks.map((s) => ({ ...s })),
    categories: INITIAL_STORE_STATE.categories.map((c) => ({ ...c })),
    catalogs: INITIAL_STORE_STATE.catalogs.map((c) => ({ ...c })),
    localProducts: INITIAL_STORE_STATE.localProducts.map((p) => ({ ...p })),
    reviews: INITIAL_STORE_STATE.reviews.map((r) => ({ ...r })),
    orders: [],
    wishlist: loadBrowserArray<string>(WISHLIST_STORAGE_KEY),
    cart: loadBrowserArray<CartItem>(CART_STORAGE_KEY),
    newsletter: [],
    activityLogs: [],
    adminEmail: '',
    adminPasscodeHash: null,
  };
}

interface ShopifyStatus {
  connected: boolean;
  syncing: boolean;
  lastChecked: string | null;
  productCount: number;
  message: string;
}

export interface AdminAuthStatus {
  configured: boolean;
  envOverrideActive: boolean;
  authenticated: boolean;
  otpEnabled: boolean;
  loading: boolean;
  statusError?: string;
}

export interface UnlockResult {
  ok: boolean;
  otpRequired?: boolean;
  challengeId?: string;
  maskedEmail?: string;
  error?: string;
}

interface StoreContextValue {
  state: PersistedStoreState;
  allProducts: Product[];
  activeProducts: Product[];
  activeCategories: Category[];
  activeCatalogs: CatalogItem[];
  activeSocialLinks: SocialLink[];
  enabledPaymentMethods: PaymentMethod[];
  cartCount: number;
  cartSubtotal: number;
  shopifyStatus: ShopifyStatus;
  // Drawer UI state
  isCartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  isWishlistOpen: boolean;
  setWishlistOpen: (open: boolean) => void;
  quickViewProduct: Product | null;
  setQuickViewProduct: (product: Product | null) => void;
  // Cart operations
  addToCart: (product: Product, variantId?: string, quantity?: number) => void;
  updateCartQuantity: (key: string, quantity: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
  // Wishlist
  toggleWishlist: (handle: string) => boolean;
  // Shipping calculation
  calculateShipping: (subtotal: number) => number;
  // Orders (server-authoritative)
  placeOrder: (params: {
    customer: OrderCustomer;
    paymentKind: PaymentKind;
    jazzCashTid?: string;
    paymentProofUrl?: string;
    itemsOverride?: CartItem[];
    idempotencyKey?: string;
  }) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  updateOrderPaymentVerification: (
    orderId: string,
    verificationStatus: PaymentVerificationStatus,
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteOrder: (orderId: string) => void;
  // Reviews
  addReview: (review: Omit<ProductReview, 'id' | 'createdAt' | 'verifiedPurchase'>) => void;
  deleteReview: (reviewId: string) => void;
  // Newsletter
  subscribeNewsletter: (email: string) => { ok: boolean; duplicate?: boolean };
  removeSubscriber: (id: string) => void;
  // Admin CRUD
  updateSettings: (patch: Partial<StoreSettings>) => void;
  updatePaymentMethod: (id: string, patch: Partial<PaymentMethod>) => void;
  upsertSocialLink: (link: SocialLink) => void;
  deleteSocialLink: (id: string) => void;
  upsertCategory: (category: Category) => void;
  deleteCategory: (id: string) => void;
  upsertCatalog: (catalog: CatalogItem) => void;
  deleteCatalog: (id: string) => void;
  upsertProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;
  uploadProductVideo: (file: File) => Promise<string>;
  syncShopify: () => Promise<void>;
  // Admin security & backup (strictly server-verified; HttpOnly cookie + in-memory fallback)
  isAdminUnlocked: boolean;
  adminAuthStatus: AdminAuthStatus;
  refreshAdminStatus: () => Promise<void>;
  unlockAdmin: (password: string) => Promise<UnlockResult>;
  verifyAdminOtp: (challengeId: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  resendAdminOtp: (challengeId: string) => Promise<{ ok: boolean; error?: string }>;
  lockAdmin: () => Promise<void>;
  updateAdminEmail: (newEmail: string, currentPassword: string) => Promise<{ ok: boolean; error?: string }>;
  updateAdminPassword: (newPassword: string, currentPassword: string) => Promise<{ ok: boolean; error?: string }>;
  toggleAdminOtp: (enabled: boolean, currentPassword: string) => Promise<{ ok: boolean; error?: string }>;
  exportBackupJson: () => string;
  downloadServerBackup: () => Promise<{ ok: boolean; error?: string }>;
  importBackupJson: (jsonText: string) => { ok: boolean; error?: string };
  resetStoreToDefaults: () => Promise<{ ok: boolean; error?: string }>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedStoreState>(buildPublicInitialState);
  const [shopifyProducts, setShopifyProducts] = useState<Product[]>([]);
  const [shopifyStatus, setShopifyStatus] = useState<ShopifyStatus>({
    connected: false,
    syncing: false,
    lastChecked: null,
    productCount: 0,
    message: 'Not synced yet',
  });

  const [isCartOpen, setCartOpen] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [isWishlistOpen, setWishlistOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  // Admin session relies on HttpOnly cookie with an optional in-memory Bearer fallback
  // (never stored in localStorage or sessionStorage).
  const adminTokenRef = useRef<string | null>(null);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const isAdminUnlockedRef = useRef(false);
  const [adminAuthStatus, setAdminAuthStatus] = useState<AdminAuthStatus>({
    configured: true,
    envOverrideActive: false,
    authenticated: false,
    otpEnabled: false,
    loading: true,
  });

  const syncTimerRef = useRef<number | null>(null);
  const lastAdminVersionRef = useRef<number>(0);

  useEffect(() => {
    isAdminUnlockedRef.current = isAdminUnlocked;
  }, [isAdminUnlocked]);

  // Persist only customer's own cart & wishlist locally
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
    } catch {
      // ignore storage quota errors
    }
  }, [state.cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(state.wishlist));
    } catch {
      // ignore storage quota errors
    }
  }, [state.wishlist]);

  // Load public storefront state from backend server
  useEffect(() => {
    let active = true;
    void apiRequest<{
      settings?: Partial<StoreSettings>;
      paymentMethods?: PaymentMethod[];
      socialLinks?: SocialLink[];
      categories?: Category[];
      catalogs?: CatalogItem[];
      localProducts?: Product[];
      reviews?: ProductReview[];
    }>('/api/store/public').then((res) => {
      if (!active || !res.ok || !res.data) return;
      const data = res.data;
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...(data.settings ?? {}) },
        paymentMethods: Array.isArray(data.paymentMethods) ? data.paymentMethods : prev.paymentMethods,
        socialLinks: Array.isArray(data.socialLinks) ? data.socialLinks : prev.socialLinks,
        categories: Array.isArray(data.categories) ? data.categories : prev.categories,
        catalogs: Array.isArray(data.catalogs) ? data.catalogs : prev.catalogs,
        localProducts: Array.isArray(data.localProducts) ? data.localProducts : prev.localProducts,
        reviews: Array.isArray(data.reviews) ? data.reviews : prev.reviews,
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  const loadProtectedAdminData = useCallback(async () => {
    const res = await apiRequest<{
      adminEmail?: string;
      otpEnabled?: boolean;
      data?: Partial<PersistedStoreState>;
    }>('/api/admin/data', { token: adminTokenRef.current });

    if (res.ok && res.data?.data) {
      const { adminEmail, otpEnabled, data } = res.data;
      setIsAdminUnlocked(true);
      setAdminAuthStatus((prev) => ({
        ...prev,
        authenticated: true,
        otpEnabled: typeof otpEnabled === 'boolean' ? otpEnabled : prev.otpEnabled,
        loading: false,
      }));
      setState((prev) => ({
        ...prev,
        ...data,
        settings: { ...prev.settings, ...(data.settings ?? {}) },
        adminEmail: adminEmail || prev.adminEmail,
        adminPasscodeHash: null,
        cart: prev.cart,
        wishlist: prev.wishlist,
      }));
      return true;
    }
    return false;
  }, []);

  const refreshAdminStatus = useCallback(async () => {
    const res = await apiRequest<{
      configured?: boolean;
      envOverrideActive?: boolean;
      authenticated?: boolean;
      otpEnabled?: boolean;
    }>('/api/admin/status', { token: adminTokenRef.current });

    if (!res.ok || !res.data) {
      setAdminAuthStatus((prev) => ({
        ...prev,
        loading: false,
        statusError: res.error ?? undefined,
      }));
      return;
    }

    const data = res.data;
    const authed = Boolean(data.authenticated);
    setAdminAuthStatus({
      configured: Boolean(data.configured),
      envOverrideActive: Boolean(data.envOverrideActive),
      authenticated: authed,
      otpEnabled: Boolean(data.otpEnabled),
      loading: false,
      statusError: undefined,
    });

    if (authed) {
      await loadProtectedAdminData();
    } else {
      adminTokenRef.current = null;
      setIsAdminUnlocked(false);
    }
  }, [loadProtectedAdminData]);

  useEffect(() => {
    void refreshAdminStatus();
  }, [refreshAdminStatus]);

  const queueAdminSync = useCallback((nextState: PersistedStoreState) => {
    if (!isAdminUnlockedRef.current && !adminTokenRef.current) return;
    const version = ++lastAdminVersionRef.current;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      if (version !== lastAdminVersionRef.current) return;
      if (!isAdminUnlockedRef.current && !adminTokenRef.current) return;
      void apiRequest('/api/admin/state', {
        method: 'PUT',
        token: adminTokenRef.current,
        body: JSON.stringify({
          settings: nextState.settings,
          paymentMethods: nextState.paymentMethods,
          socialLinks: nextState.socialLinks,
          categories: nextState.categories,
          catalogs: nextState.catalogs,
          localProducts: nextState.localProducts,
          orders: nextState.orders,
          reviews: nextState.reviews,
          newsletter: nextState.newsletter,
          activityLogs: nextState.activityLogs,
        }),
      }).then((res) => {
        if (res.status === 401) {
          adminTokenRef.current = null;
          setIsAdminUnlocked(false);
          setAdminAuthStatus((prev) => ({ ...prev, authenticated: false }));
        }
      });
    }, 280);
  }, []);

  const updateAdminState = useCallback(
    (updater: (prev: PersistedStoreState) => PersistedStoreState) => {
      setState((prev) => {
        const next = updater(prev);
        if (isAdminUnlockedRef.current || adminTokenRef.current) {
          queueAdminSync(next);
        }
        return next;
      });
    },
    [queueAdminSync],
  );

  const appendLog = useCallback(
    (action: ActivityLog['action'], section: string, item: string): ActivityLog => ({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      action,
      section,
      item,
    }),
    [],
  );

  const syncShopify = useCallback(async () => {
    setShopifyStatus((prev) => ({ ...prev, syncing: true }));
    const res = await fetchShopifyProducts();
    setShopifyProducts(res.products);
    setShopifyStatus({
      connected: res.connected,
      syncing: false,
      lastChecked: new Date().toISOString(),
      productCount: res.products.length,
      message: res.message,
    });
  }, []);

  useEffect(() => {
    void syncShopify();
  }, [syncShopify]);

  const allProducts = useMemo(() => {
    const localHandles = new Set(state.localProducts.map((p) => p.handle));
    const mergedShopify = shopifyProducts.filter((p) => !localHandles.has(p.handle));
    return [...mergedShopify, ...state.localProducts];
  }, [shopifyProducts, state.localProducts]);

  const activeProducts = useMemo(() => allProducts.filter((p) => p.active), [allProducts]);

  const activeCategories = useMemo(
    () =>
      [...state.categories]
        .filter((c) => c.active)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [state.categories],
  );

  const activeCatalogs = useMemo(
    () =>
      [...state.catalogs]
        .filter((c) => c.active)
        .sort((a, b) => Number(b.featured) - Number(a.featured) || a.displayOrder - b.displayOrder),
    [state.catalogs],
  );

  const activeSocialLinks = useMemo(
    () =>
      [...state.socialLinks]
        .filter((s) => s.active)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [state.socialLinks],
  );

  const enabledPaymentMethods = useMemo(
    () =>
      [...state.paymentMethods]
        .filter(
          (p) =>
            p.enabled &&
            ['cod', 'jazzcash', 'easypaisa', 'sadapay', 'bank'].includes(p.kind),
        )
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [state.paymentMethods],
  );

  const cartCount = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.quantity, 0),
    [state.cart],
  );

  const cartSubtotal = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [state.cart],
  );

  const calculateShipping = useCallback(
    (subtotal: number) => {
      if (subtotal <= 0) return 0;
      const threshold = Number(state.settings.freeShippingThreshold) || 0;
      if (threshold > 0 && subtotal >= threshold) return 0;
      return Number(state.settings.shippingCharge) || 0;
    },
    [state.settings.freeShippingThreshold, state.settings.shippingCharge],
  );

  // Cart CRUD
  const addToCart = useCallback(
    (product: Product, variantId?: string, quantity = 1) => {
      const variant = product.variants.find((v) => v.id === variantId) ?? product.variants[0];
      if (!variant) return;
      const key = `${product.id}::${variant.id}`;
      setState((prev) => {
        const existing = prev.cart.find((item) => item.key === key);
        const nextCart = existing
          ? prev.cart.map((item) =>
              item.key === key ? { ...item, quantity: Math.min(99, item.quantity + quantity) } : item,
            )
          : [
              ...prev.cart,
              {
                key,
                productId: product.id,
                productHandle: product.handle,
                title: product.title,
                variantId: variant.id,
                variantTitle: variant.title,
                price: variant.price,
                quantity: Math.min(99, Math.max(1, quantity)),
                imageUrl: product.images[0] ?? '',
                artworkStyle: product.artworkStyle,
                artworkTone: product.artworkTone,
              },
            ];
        return { ...prev, cart: nextCart };
      });
    },
    [],
  );

  const updateCartQuantity = useCallback((key: string, quantity: number) => {
    setState((prev) => ({
      ...prev,
      cart:
        quantity <= 0
          ? prev.cart.filter((i) => i.key !== key)
          : prev.cart.map((i) => (i.key === key ? { ...i, quantity: Math.min(99, quantity) } : i)),
    }));
  }, []);

  const removeFromCart = useCallback((key: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.filter((i) => i.key !== key),
    }));
  }, []);

  const clearCart = useCallback(() => {
    setState((prev) => ({ ...prev, cart: [] }));
  }, []);

  const toggleWishlist = useCallback((handle: string): boolean => {
    let added = false;
    setState((prev) => {
      const exists = prev.wishlist.includes(handle);
      added = !exists;
      return {
        ...prev,
        wishlist: exists ? prev.wishlist.filter((h) => h !== handle) : [handle, ...prev.wishlist],
      };
    });
    return added;
  }, []);

  // Server-authoritative Order Placement with Idempotency
  const placeOrder = useCallback(
    async ({
      customer,
      paymentKind,
      jazzCashTid,
      paymentProofUrl,
      itemsOverride,
      idempotencyKey,
    }: {
      customer: OrderCustomer;
      paymentKind: PaymentKind;
      jazzCashTid?: string;
      paymentProofUrl?: string;
      itemsOverride?: CartItem[];
      idempotencyKey?: string;
    }): Promise<Order> => {
      const items = itemsOverride ?? state.cart;
      const res = await apiRequest<{ order?: Order; error?: string }>('/api/orders', {
        method: 'POST',
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        body: JSON.stringify({
          customer,
          paymentKind,
          jazzCashTid,
          paymentProofUrl,
          items,
          idempotencyKey,
        }),
      });
      if (!res.ok || !res.data?.order) {
        throw new Error(res.error || 'Could not place your order. Please try again.');
      }
      const order = res.data.order;
      setState((prev) => {
        const exists = prev.orders.some((o) => o.id === order.id);
        return {
          ...prev,
          orders:
            isAdminUnlockedRef.current && !exists ? [order, ...prev.orders] : prev.orders,
          cart: itemsOverride ? prev.cart : [],
        };
      });
      return order;
    },
    [state.cart],
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus) => {
      updateAdminState((prev) => {
        const target = prev.orders.find((o) => o.id === orderId);
        return {
          ...prev,
          orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
          activityLogs: target
            ? [
                appendLog('Updated', 'Orders', `${target.orderNumber} → ${status.replace('_', ' ')}`),
                ...prev.activityLogs.slice(0, 79),
              ]
            : prev.activityLogs,
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const updateOrderPaymentVerification = useCallback(
    async (
      orderId: string,
      verificationStatus: PaymentVerificationStatus,
    ): Promise<{ ok: boolean; error?: string }> => {
      const res = await apiRequest<{ ok?: boolean; order?: Order; error?: string }>(
        `/api/admin/orders/${encodeURIComponent(orderId)}/payment-verification`,
        {
          method: 'PATCH',
          token: adminTokenRef.current,
          body: JSON.stringify({ verificationStatus }),
        },
      );
      if (!res.ok) {
        return { ok: false, error: res.error || 'Could not update payment verification.' };
      }
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                ...(res.data?.order ?? {}),
                paymentVerificationStatus: verificationStatus,
              }
            : o,
        ),
        activityLogs: [
          appendLog(
            'Security',
            'Payments',
            `Order payment marked ${verificationStatus}`,
          ),
          ...prev.activityLogs.slice(0, 79),
        ],
      }));
      return { ok: true };
    },
    [appendLog],
  );

  const deleteOrder = useCallback(
    (orderId: string) => {
      updateAdminState((prev) => {
        const target = prev.orders.find((o) => o.id === orderId);
        return {
          ...prev,
          orders: prev.orders.filter((o) => o.id !== orderId),
          activityLogs: target
            ? [
                appendLog('Deleted', 'Orders', target.orderNumber),
                ...prev.activityLogs.slice(0, 79),
              ]
            : prev.activityLogs,
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const addReview = useCallback(
    (review: Omit<ProductReview, 'id' | 'createdAt' | 'verifiedPurchase'>) => {
      const optimistic: ProductReview = {
        ...review,
        id: `rev-${Date.now()}`,
        verifiedPurchase: false,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        reviews: [optimistic, ...prev.reviews],
      }));
      void apiRequest<{ review?: ProductReview }>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify(review),
      }).then((res) => {
        if (res.ok && res.data?.review) {
          setState((prev) => ({
            ...prev,
            reviews: prev.reviews.map((r) => (r.id === optimistic.id ? res.data!.review! : r)),
          }));
        }
      });
    },
    [],
  );

  const deleteReview = useCallback(
    (reviewId: string) => {
      updateAdminState((prev) => ({
        ...prev,
        reviews: prev.reviews.filter((r) => r.id !== reviewId),
        activityLogs: [appendLog('Deleted', 'Reviews', reviewId), ...prev.activityLogs.slice(0, 79)],
      }));
    },
    [updateAdminState, appendLog],
  );

  const subscribeNewsletter = useCallback((email: string) => {
    const clean = email.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return { ok: false };
    }
    let duplicate = false;
    setState((prev) => {
      if (prev.newsletter.some((s) => s.email === clean)) {
        duplicate = true;
        return prev;
      }
      return {
        ...prev,
        newsletter: [
          { id: `sub-${Date.now()}`, email: clean, createdAt: new Date().toISOString() },
          ...prev.newsletter,
        ],
      };
    });
    void apiRequest('/api/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email: clean }),
    });
    return { ok: true, duplicate };
  }, []);

  const removeSubscriber = useCallback(
    (id: string) => {
      updateAdminState((prev) => ({
        ...prev,
        newsletter: prev.newsletter.filter((n) => n.id !== id),
      }));
    },
    [updateAdminState],
  );

  // Admin CRUD
  const updateSettings = useCallback(
    (patch: Partial<StoreSettings>) => {
      updateAdminState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
        activityLogs: [
          appendLog('Updated', 'Settings', 'Updated store configuration'),
          ...prev.activityLogs.slice(0, 79),
        ],
      }));
    },
    [updateAdminState, appendLog],
  );

  const updatePaymentMethod = useCallback(
    (id: string, patch: Partial<PaymentMethod>) => {
      updateAdminState((prev) => {
        const current = prev.paymentMethods.find((m) => m.id === id);
        return {
          ...prev,
          paymentMethods: prev.paymentMethods.map((m) => (m.id === id ? { ...m, ...patch } : m)),
          activityLogs: [
            appendLog('Updated', 'Payments', current?.name ?? id),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const upsertSocialLink = useCallback(
    (link: SocialLink) => {
      updateAdminState((prev) => {
        const exists = prev.socialLinks.some((s) => s.id === link.id);
        return {
          ...prev,
          socialLinks: exists
            ? prev.socialLinks.map((s) => (s.id === link.id ? link : s))
            : [...prev.socialLinks, link],
          activityLogs: [
            appendLog(exists ? 'Updated' : 'Created', 'Social Media', link.name),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const deleteSocialLink = useCallback(
    (id: string) => {
      updateAdminState((prev) => {
        const target = prev.socialLinks.find((s) => s.id === id);
        return {
          ...prev,
          socialLinks: prev.socialLinks.filter((s) => s.id !== id),
          activityLogs: [
            appendLog('Deleted', 'Social Media', target?.name ?? id),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const upsertCategory = useCallback(
    (category: Category) => {
      updateAdminState((prev) => {
        const exists = prev.categories.some((c) => c.id === category.id);
        return {
          ...prev,
          categories: exists
            ? prev.categories.map((c) => (c.id === category.id ? category : c))
            : [...prev.categories, category],
          activityLogs: [
            appendLog(exists ? 'Updated' : 'Created', 'Categories', category.name),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const deleteCategory = useCallback(
    (id: string) => {
      updateAdminState((prev) => {
        const target = prev.categories.find((c) => c.id === id);
        return {
          ...prev,
          categories: prev.categories.filter((c) => c.id !== id),
          activityLogs: [
            appendLog('Deleted', 'Categories', target?.name ?? id),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const upsertCatalog = useCallback(
    (catalog: CatalogItem) => {
      updateAdminState((prev) => {
        const exists = prev.catalogs.some((c) => c.id === catalog.id);
        return {
          ...prev,
          catalogs: exists
            ? prev.catalogs.map((c) => (c.id === catalog.id ? catalog : c))
            : [catalog, ...prev.catalogs],
          activityLogs: [
            appendLog(exists ? 'Updated' : 'Created', 'Catalogs', catalog.title),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const deleteCatalog = useCallback(
    (id: string) => {
      updateAdminState((prev) => {
        const target = prev.catalogs.find((c) => c.id === id);
        return {
          ...prev,
          catalogs: prev.catalogs.filter((c) => c.id !== id),
          activityLogs: [
            appendLog('Deleted', 'Catalogs', target?.title ?? id),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const upsertProduct = useCallback(
    (product: Product) => {
      updateAdminState((prev) => {
        const exists = prev.localProducts.some((p) => p.id === product.id);
        return {
          ...prev,
          localProducts: exists
            ? prev.localProducts.map((p) => (p.id === product.id ? product : p))
            : [product, ...prev.localProducts],
          activityLogs: [
            appendLog(exists ? 'Updated' : 'Created', 'Products', product.title),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const deleteProduct = useCallback(
    (id: string) => {
      updateAdminState((prev) => {
        const target = prev.localProducts.find((p) => p.id === id);
        return {
          ...prev,
          localProducts: prev.localProducts.filter((p) => p.id !== id),
          activityLogs: [
            appendLog('Deleted', 'Products', target?.title ?? id),
            ...prev.activityLogs.slice(0, 79),
          ],
        };
      });
    },
    [updateAdminState, appendLog],
  );

  const uploadProductVideo = useCallback(async (file: File): Promise<string> => {
    if (!isAdminUnlockedRef.current && !adminTokenRef.current) {
      throw new Error('Please sign in to Admin Studio to upload videos.');
    }
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('Video must be 25 MB or smaller. You can also paste a YouTube or Vimeo link.');
    }
    const contentType =
      file.type && ['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)
        ? file.type
        : 'application/octet-stream';

    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'X-Requested-With': 'MightyProduct',
    };
    if (adminTokenRef.current) {
      headers.Authorization = `Bearer ${adminTokenRef.current}`;
    }

    const res = await fetch(apiUrl('/api/admin/upload-video'), {
      method: 'POST',
      credentials: 'include',
      headers,
      body: file,
    });
    const payload = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!res.ok || !payload.url) {
      throw new Error(payload.error || 'Could not upload video file.');
    }
    return payload.url;
  }, []);

  // --- Server-Verified Admin Auth & Security ---
  const applyAuthenticatedPayload = useCallback(
    (
      token: string | undefined,
      adminEmail: string,
      otpEnabled: boolean | undefined,
      data?: Partial<PersistedStoreState>,
    ) => {
      if (token) adminTokenRef.current = token;
      setIsAdminUnlocked(true);
      setAdminAuthStatus((prev) => ({
        ...prev,
        configured: true,
        authenticated: true,
        otpEnabled: typeof otpEnabled === 'boolean' ? otpEnabled : prev.otpEnabled,
        loading: false,
      }));
      if (data) {
        setState((prev) => ({
          ...prev,
          ...data,
          settings: { ...prev.settings, ...(data.settings ?? {}) },
          adminEmail,
          adminPasscodeHash: null,
          cart: prev.cart,
          wishlist: prev.wishlist,
        }));
      }
    },
    [],
  );

  const unlockAdmin = useCallback(
    async (password: string): Promise<UnlockResult> => {
      const res = await apiRequest<{
        token?: string;
        adminEmail?: string;
        otpRequired?: boolean;
        otpEnabled?: boolean;
        challengeId?: string;
        maskedEmail?: string;
        data?: Partial<PersistedStoreState>;
        error?: string;
      }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });

      if (!res.ok || !res.data) {
        return { ok: false, error: res.error || 'Incorrect password. Access denied.' };
      }

      if (!res.data.data && !res.data.token) {
        return { ok: false, error: res.error || 'Access denied.' };
      }

      applyAuthenticatedPayload(
        res.data.token,
        res.data.adminEmail || 'admin@mightyproduct.local',
        false,
        res.data.data,
      );
      return { ok: true };
    },
    [applyAuthenticatedPayload],
  );

  const verifyAdminOtp = useCallback(
    async (challengeId: string, code: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await apiRequest<{
        token?: string;
        adminEmail?: string;
        otpEnabled?: boolean;
        data?: Partial<PersistedStoreState>;
        error?: string;
      }>('/api/admin/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ challengeId, code: code.trim() }),
      });

      if (!res.ok || !res.data?.data) {
        return { ok: false, error: res.error || 'Invalid or expired verification code.' };
      }

      applyAuthenticatedPayload(
        res.data.token,
        res.data.adminEmail || '',
        res.data.otpEnabled,
        res.data.data,
      );
      return { ok: true };
    },
    [applyAuthenticatedPayload],
  );

  const resendAdminOtp = useCallback(
    async (challengeId: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await apiRequest<{ ok?: boolean; error?: string }>('/api/admin/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ challengeId }),
      });
      if (!res.ok) {
        return { ok: false, error: res.error || 'Could not resend verification code.' };
      }
      return { ok: true };
    },
    [],
  );

  const lockAdmin = useCallback(async () => {
    const token = adminTokenRef.current;
    adminTokenRef.current = null;
    setIsAdminUnlocked(false);
    setAdminAuthStatus((prev) => ({ ...prev, authenticated: false }));
    // Immediately scrub sensitive orders/subscribers/email from memory upon sign-out
    setState((prev) => ({
      ...prev,
      orders: [],
      newsletter: [],
      activityLogs: [],
      adminEmail: '',
    }));
    await apiRequest('/api/admin/logout', {
      method: 'POST',
      token,
    }).catch(() => {});
  }, []);

  const updateAdminEmail = useCallback(
    async (newEmail: string, currentPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isAdminUnlockedRef.current && !adminTokenRef.current) {
        return { ok: false, error: 'Not authenticated.' };
      }
      const res = await apiRequest<{
        ok?: boolean;
        adminEmail?: string;
        token?: string;
        error?: string;
      }>('/api/admin/security/email', {
        method: 'POST',
        token: adminTokenRef.current,
        body: JSON.stringify({ newEmail: newEmail.trim().toLowerCase(), currentPassword }),
      });
      if (!res.ok || !res.data?.ok) {
        return { ok: false, error: res.error || 'Could not update admin email.' };
      }
      if (res.data.token) adminTokenRef.current = res.data.token;
      if (res.data.adminEmail) {
        setState((prev) => ({ ...prev, adminEmail: res.data!.adminEmail! }));
      }
      return { ok: true };
    },
    [],
  );

  const updateAdminPassword = useCallback(
    async (newPassword: string, currentPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isAdminUnlockedRef.current && !adminTokenRef.current) {
        return { ok: false, error: 'Not authenticated.' };
      }
      const res = await apiRequest<{
        ok?: boolean;
        token?: string;
        error?: string;
      }>('/api/admin/security/password', {
        method: 'POST',
        token: adminTokenRef.current,
        body: JSON.stringify({ newPassword, currentPassword }),
      });
      if (!res.ok || !res.data?.ok) {
        return { ok: false, error: res.error || 'Could not update password.' };
      }
      if (res.data.token) adminTokenRef.current = res.data.token;
      return { ok: true };
    },
    [],
  );

  const toggleAdminOtp = useCallback(
    async (enabled: boolean, currentPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isAdminUnlockedRef.current && !adminTokenRef.current) {
        return { ok: false, error: 'Not authenticated.' };
      }
      const res = await apiRequest<{ ok?: boolean; otpEnabled?: boolean; error?: string }>(
        '/api/admin/security/otp',
        {
          method: 'POST',
          token: adminTokenRef.current,
          body: JSON.stringify({ enabled, currentPassword }),
        },
      );
      if (!res.ok || !res.data?.ok) {
        return { ok: false, error: res.error || 'Could not update two-factor verification.' };
      }
      setAdminAuthStatus((prev) => ({ ...prev, otpEnabled: Boolean(res.data?.otpEnabled) }));
      return { ok: true };
    },
    [],
  );

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        settings: state.settings,
        paymentMethods: state.paymentMethods,
        socialLinks: state.socialLinks,
        categories: state.categories,
        catalogs: state.catalogs,
        localProducts: state.localProducts,
        reviews: state.reviews,
        orders: state.orders,
        newsletter: state.newsletter,
      },
      null,
      2,
    );
  }, [state]);

  const downloadServerBackup = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiRequest<Record<string, unknown>>('/api/admin/backup', {
      token: adminTokenRef.current,
    });
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Could not download server backup.' };
    }
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mighty-product-server-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return { ok: true };
  }, []);

  const importBackupJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<PersistedStoreState>;
        if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
          return { ok: false, error: 'Invalid backup file format.' };
        }
        updateAdminState((prev) => ({
          ...prev,
          settings: { ...prev.settings, ...parsed.settings },
          paymentMethods: Array.isArray(parsed.paymentMethods) ? parsed.paymentMethods : prev.paymentMethods,
          socialLinks: Array.isArray(parsed.socialLinks) ? parsed.socialLinks : prev.socialLinks,
          categories: Array.isArray(parsed.categories) ? parsed.categories : prev.categories,
          catalogs: Array.isArray(parsed.catalogs) ? parsed.catalogs : prev.catalogs,
          localProducts: Array.isArray(parsed.localProducts) ? parsed.localProducts : prev.localProducts,
          reviews: Array.isArray(parsed.reviews) ? parsed.reviews : prev.reviews,
          orders: Array.isArray(parsed.orders) ? parsed.orders : prev.orders,
          newsletter: Array.isArray(parsed.newsletter) ? parsed.newsletter : prev.newsletter,
          activityLogs: [
            appendLog('Synced', 'Backup', 'Restored store data from JSON backup'),
            ...prev.activityLogs.slice(0, 79),
          ],
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not parse JSON backup.' };
      }
    },
    [updateAdminState, appendLog],
  );

  const resetStoreToDefaults = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!isAdminUnlockedRef.current && !adminTokenRef.current) {
      return { ok: false, error: 'Not authenticated.' };
    }
    const res = await apiRequest<{
      ok?: boolean;
      data?: Partial<PersistedStoreState>;
      error?: string;
    }>('/api/admin/reset', {
      method: 'POST',
      token: adminTokenRef.current,
    });
    if (!res.ok || !res.data?.ok || !res.data.data) {
      return { ok: false, error: res.error || 'Could not reset store.' };
    }
    setState((prev) => ({
      ...prev,
      ...res.data!.data,
      cart: prev.cart,
      wishlist: prev.wishlist,
    }));
    return { ok: true };
  }, []);

  const value: StoreContextValue = {
    state,
    allProducts,
    activeProducts,
    activeCategories,
    activeCatalogs,
    activeSocialLinks,
    enabledPaymentMethods,
    cartCount,
    cartSubtotal,
    shopifyStatus,
    isCartOpen,
    setCartOpen,
    isSearchOpen,
    setSearchOpen,
    isWishlistOpen,
    setWishlistOpen,
    quickViewProduct,
    setQuickViewProduct,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    toggleWishlist,
    calculateShipping,
    placeOrder,
    updateOrderStatus,
    updateOrderPaymentVerification,
    deleteOrder,
    addReview,
    deleteReview,
    subscribeNewsletter,
    removeSubscriber,
    updateSettings,
    updatePaymentMethod,
    upsertSocialLink,
    deleteSocialLink,
    upsertCategory,
    deleteCategory,
    upsertCatalog,
    deleteCatalog,
    upsertProduct,
    deleteProduct,
    uploadProductVideo,
    syncShopify,
    isAdminUnlocked,
    adminAuthStatus,
    refreshAdminStatus,
    unlockAdmin,
    verifyAdminOtp,
    resendAdminOtp,
    lockAdmin,
    updateAdminEmail,
    updateAdminPassword,
    toggleAdminOtp,
    exportBackupJson,
    downloadServerBackup,
    importBackupJson,
    resetStoreToDefaults,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside <StoreProvider>');
  }
  return ctx;
}
