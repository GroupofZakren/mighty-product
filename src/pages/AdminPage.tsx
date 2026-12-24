import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CreditCard,
  Download,
  FolderTree,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Package,
  Settings,
  Share2,
  ShoppingBag,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  Order,
  OrderStatus,
  PaymentVerificationStatus,
  StoreSettings,
} from '@/types/store';
import { useStore } from '@/context/StoreContext';
import { formatMoney, readFileAsCompressedDataUrl } from '@/lib/shopify';
import { LogoMark } from '@/components/BrandVisuals';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AdminPaymentsTab } from '@/components/admin/AdminPaymentsTab';
import { AdminSocialTab } from '@/components/admin/AdminSocialTab';
import { AdminProductsTab } from '@/components/admin/AdminProductsTab';
import { AdminCatalogsTab, AdminCategoriesTab } from '@/components/admin/AdminCatalogsCategoriesTab';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'payments'
  | 'social'
  | 'products'
  | 'catalogs'
  | 'categories'
  | 'community'
  | 'settings';

const NAV_ITEMS: { id: AdminTab; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', Icon: ShoppingBag },
  { id: 'payments', label: 'Payment Accounts', Icon: CreditCard },
  { id: 'social', label: 'Social Media', Icon: Share2 },
  { id: 'products', label: 'Products', Icon: Package },
  { id: 'catalogs', label: 'Catalogs', Icon: BookOpen },
  { id: 'categories', label: 'Categories', Icon: FolderTree },
  { id: 'community', label: 'Reviews & Newsletter', Icon: MessageSquare },
  { id: 'settings', label: 'Store & Security', Icon: Settings },
];

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending_verification: 'Pending Verification',
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  dispatched: 'Dispatched',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const PAYMENT_VERIFICATION_LABELS: Record<PaymentVerificationStatus, string> = {
  not_required: 'COD (No Pre-Payment)',
  pending: 'Pending Manual Check',
  verified: 'Payment Verified',
  rejected: 'Payment Rejected',
};

export function AdminPage() {
  const {
    state,
    isAdminUnlocked,
    adminAuthStatus,
    updateAdminPassword,
    unlockAdmin,
    lockAdmin,
    updateSettings,
    updateOrderStatus,
    updateOrderPaymentVerification,
    deleteOrder,
    deleteReview,
    removeSubscriber,
    exportBackupJson,
    downloadServerBackup,
    importBackupJson,
    resetStoreToDefaults,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [orderFilter, setOrderFilter] = useState<
    'all' | 'cod' | 'jazzcash' | 'easypaisa' | 'sadapay' | 'bank'
  >('all');
  const [proofPreview, setProofPreview] = useState<Order | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<Order | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(state.settings);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmNewPasscode, setConfirmNewPasscode] = useState('');

  useEffect(() => {
    setSettingsDraft(state.settings);
  }, [state.settings, activeTab]);

  // Admin Access Gate — Password only (no email, no character limit)
  if (!isAdminUnlocked) {
    const handleUnlock = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthError(null);
      if (!passcodeInput) {
        const msg = 'Please enter the admin password.';
        setAuthError(msg);
        toast.error(msg);
        return;
      }
      setAuthSubmitting(true);
      const res = await unlockAdmin(passcodeInput);
      setAuthSubmitting(false);
      if (res.ok) {
        setPasscodeInput('');
        toast.success('Welcome back to Admin Studio');
      } else {
        const msg = res.error ?? 'Incorrect password. Access denied.';
        setAuthError(msg);
        toast.error(msg);
      }
    };

    const isUnconfigured =
      !adminAuthStatus.loading && !adminAuthStatus.configured && !adminAuthStatus.envOverrideActive;

    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[#f3ede5] px-4 py-12 sm:px-5 sm:py-16">
        <div className="w-full max-w-md border border-[#e5dbd0] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-center text-center">
            <LogoMark src={state.settings.logoUrl} size={64} />
            <h1 className="mt-4 font-display text-3xl font-semibold text-[#3b0a16]">
              {state.settings.brandName} Admin
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6f5e5b]">
              Enter your password to open Admin Panel.
            </p>
          </div>

          {adminAuthStatus.statusError && (
            <div className="mt-5 border border-[#9b2226]/40 bg-[#faf2f2] px-3.5 py-3 text-[11px] leading-relaxed text-[#9b2226]">
              {adminAuthStatus.statusError}
            </div>
          )}

          {!adminAuthStatus.statusError && isUnconfigured && (
            <div className="mt-5 border border-[#c89b5b]/60 bg-[#faf7f3] px-3.5 py-3 text-[11px] leading-relaxed text-[#5c4c49]">
              Admin password is not configured on this server yet. Set{' '}
              <strong className="font-semibold text-[#3b0a16]">ADMIN_PASSCODE</strong> in your
              environment variables.
            </div>
          )}

          <form onSubmit={(e) => void handleUnlock(e)} className="mt-6 space-y-4">
            <label className="block text-xs font-medium text-[#231518]">
              Admin Password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter your password"
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            {authError && (
              <p role="alert" className="text-center text-xs text-[#9b2226]">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="flex w-full items-center justify-center gap-2 bg-[#3b0a16] py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] hover:bg-[#541222] disabled:opacity-60"
            >
              <Lock size={14} /> {authSubmitting ? 'Signing in...' : 'Open Admin Panel'}
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3b0a16] hover:underline">
              <ArrowLeft size={13} /> Back to Storefront
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const totalRevenue = state.orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.total, 0);
  const pendingOrdersCount = state.orders.filter(
    (o) => o.status === 'pending_verification' || o.status === 'confirmed',
  ).length;

  const filteredOrders =
    orderFilter === 'all'
      ? state.orders
      : state.orders.filter((o) => o.paymentKind === orderFilter);

  const handleDownloadBackup = () => {
    const blob = new Blob([exportBackupJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mighty-product-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Backup JSON downloaded');
  };

  const handleServerBackup = async () => {
    const res = await downloadServerBackup();
    if (res.ok) {
      toast.success('Server database backup downloaded');
    } else {
      toast.error(res.error ?? 'Could not download server backup');
    }
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = importBackupJson(text);
    if (res.ok) {
      toast.success('Store backup restored successfully');
    } else {
      toast.error(res.error ?? 'Import failed');
    }
  };

  const handleExportNewsletterCsv = () => {
    const rows = ['Email,Subscribed Date', ...state.newsletter.map((s) => `${s.email},${s.createdAt}`)];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mighty-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Subscriber CSV exported');
  };

  const handleSettingsImageUpload = async (
    file: File | undefined,
    field: 'logoUrl' | 'heroImage',
  ) => {
    if (!file) return;
    try {
      const url = await readFileAsCompressedDataUrl(file, field === 'logoUrl' ? 480 : 1400, 0.84);
      setSettingsDraft((prev) => ({ ...prev, [field]: url }));
      toast.success('Image ready — click Save Website Settings');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  return (
    <div className="grid min-h-[100dvh] grid-cols-1 bg-[#faf7f3] lg:grid-cols-[260px_1fr]">
      {/* Burgundy Admin Sidebar */}
      <aside className="bg-[#2d0711] text-[#f4ebe2] lg:min-h-[100dvh]">
        <div className="flex items-center justify-between gap-3 border-b border-[#e2be84]/15 px-4 py-4 sm:px-5 sm:py-5">
          <Link
            to="/"
            aria-label="Back to home"
            title="Back to Home"
            className="group flex min-w-0 items-center gap-3 rounded-sm transition-opacity hover:opacity-85"
          >
            <LogoMark src={state.settings.logoUrl} size={36} />
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold text-[#faf7f3] transition-colors group-hover:text-[#e2be84]">
                Admin Studio
              </p>
              <p className="truncate text-[10px] uppercase tracking-[0.14em] text-[#dcb092]">
                {state.settings.brandName}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => void lockAdmin()}
            aria-label="Lock Admin"
            className="inline-flex shrink-0 items-center gap-1.5 border border-[#e2be84]/35 px-2.5 py-1.5 text-[11px] font-medium text-[#e2be84] hover:bg-[#541222] lg:hidden"
          >
            <LogOut size={13} /> Lock
          </button>
        </div>

        <nav className="no-scrollbar flex gap-1 overflow-x-auto p-2.5 sm:p-3 lg:flex-col lg:space-y-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  if (id === 'settings') {
                    setSettingsDraft(state.settings);
                  }
                }}
                className={`flex shrink-0 items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium transition-colors sm:gap-3 sm:px-3.5 sm:py-2.5 sm:text-[13px] lg:w-full ${
                  active
                    ? 'bg-[#541222] text-[#faf7f3]'
                    : 'text-[#e5d6cb]/75 hover:bg-[#3f0c1a] hover:text-white'
                }`}
              >
                <Icon size={16} className={active ? 'text-[#e2be84]' : 'text-[#c89b5b]'} />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-[#e2be84]/15 p-4 lg:block">
          <Link
            to="/"
            className="flex w-full items-center gap-2 px-3 py-2 text-xs text-[#dcb092] hover:text-white"
          >
            <ArrowLeft size={14} /> View Live Store
          </Link>
          <button
            type="button"
            onClick={() => void lockAdmin()}
            className="mt-1 flex w-full items-center gap-2 px-3 py-2 text-xs text-[#e5d6cb]/70 hover:text-white"
          >
            <LogOut size={14} /> Lock Admin
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="min-w-0 p-4 sm:p-8 lg:p-10">
        {/* OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5dbd0] pb-4">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[#3b0a16] sm:text-4xl">
                  Store Overview
                </h1>
                <p className="mt-1 text-sm text-[#6f5e5b]">
                  Quick snapshot of orders, payment accounts (COD, JazzCash, EasyPaisa, SadaPay, Bank), and store content.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleServerBackup()}
                  className="inline-flex items-center gap-2 bg-[#3b0a16] px-4 py-2 text-xs font-medium text-[#faf7f3] hover:bg-[#541222]"
                >
                  <Download size={13} /> Server Backup
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-2 border border-[#d8cbbd] bg-white px-4 py-2 text-xs font-medium text-[#3b0a16] hover:border-[#3b0a16]"
                >
                  <Download size={13} /> Export JSON
                </button>
                <label className="inline-flex cursor-pointer items-center gap-2 border border-[#d8cbbd] bg-white px-4 py-2 text-xs font-medium text-[#3b0a16] hover:border-[#3b0a16]">
                  <Upload size={13} /> Import Backup
                  <input
                    type="file"
                    accept="application/json"
                    onChange={(e) => void handleImportBackup(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Total Orders', value: state.orders.length, note: `${pendingOrdersCount} pending action` },
                {
                  label: 'Gross Revenue',
                  value: formatMoney(totalRevenue, state.settings.currency),
                  note: 'Excluding cancelled orders',
                },
                {
                  label: 'Products Listed',
                  value: state.localProducts.length,
                  note: `${state.catalogs.length} digital catalogs`,
                },
                {
                  label: 'Social Channels',
                  value: state.socialLinks.filter((s) => s.active).length,
                  note: `${state.newsletter.length} newsletter subscribers`,
                },
              ].map((stat) => (
                <div key={stat.label} className="border border-[#e5dbd0] bg-white p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#8a6b48]">
                    {stat.label}
                  </p>
                  <p className="tabular-nums mt-2 font-display text-3xl font-semibold text-[#3b0a16] sm:text-4xl">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-[#6f5e5b]">{stat.note}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() => setActiveTab('payments')}
                className="border border-[#e5dbd0] bg-white p-5 text-left transition-colors hover:border-[#c89b5b]"
              >
                <CreditCard size={20} className="text-[#3b0a16]" />
                <p className="mt-3 font-display text-2xl font-semibold text-[#3b0a16]">
                  Payment Accounts
                </p>
                <p className="mt-1 text-xs text-[#6f5e5b]">
                  Manage COD, JazzCash, EasyPaisa, SadaPay &amp; Bank Account — show or hide anytime.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('social')}
                className="border border-[#e5dbd0] bg-white p-5 text-left transition-colors hover:border-[#c89b5b]"
              >
                <Share2 size={20} className="text-[#3b0a16]" />
                <p className="mt-3 font-display text-2xl font-semibold text-[#3b0a16]">
                  Add Social Media
                </p>
                <p className="mt-1 text-xs text-[#6f5e5b]">
                  Add Instagram, Facebook, TikTok, WhatsApp, YouTube, or custom links.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className="border border-[#e5dbd0] bg-white p-5 text-left transition-colors hover:border-[#c89b5b]"
              >
                <Package size={20} className="text-[#3b0a16]" />
                <p className="mt-3 font-display text-2xl font-semibold text-[#3b0a16]">
                  Manage Products
                </p>
                <p className="mt-1 text-xs text-[#6f5e5b]">
                  Add new items, change prices/variants, or upload photos directly.
                </p>
              </button>
            </div>

            <div className="border border-[#e5dbd0] bg-white p-5 sm:p-6">
              <h2 className="font-display text-2xl font-semibold text-[#3b0a16]">Recent Activity</h2>
              <div className="mt-4 divide-y divide-[#efe7dd] text-xs">
                {state.activityLogs.slice(0, 8).map((log) => (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0 text-[#231518]">
                      <strong>{log.action}</strong> · {log.section} — {log.item}
                    </span>
                    <span className="tabular-nums shrink-0 text-[#8f7f7a]">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ORDERS */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5dbd0] pb-4">
              <div>
                <h2 className="font-display text-3xl font-semibold text-[#3b0a16]">Orders Manager</h2>
                <p className="mt-1 text-sm text-[#6f5e5b]">
                  Verify online payment Transaction / Reference IDs and update fulfillment statuses.
                </p>
              </div>
              <div className="flex max-w-full flex-wrap gap-1 bg-[#f3ede5] p-1">
                {(['all', 'cod', 'jazzcash', 'easypaisa', 'sadapay', 'bank'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setOrderFilter(f)}
                    className={`px-3 py-1.5 text-xs font-medium ${
                      orderFilter === f ? 'bg-[#3b0a16] text-white' : 'text-[#5c4c49]'
                    }`}
                  >
                    {f === 'all'
                      ? 'All'
                      : f === 'cod'
                        ? 'COD'
                        : f === 'jazzcash'
                          ? 'JazzCash'
                          : f === 'easypaisa'
                            ? 'EasyPaisa'
                            : f === 'sadapay'
                              ? 'SadaPay'
                              : 'Bank'}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="border border-[#e5dbd0] bg-white p-12 text-center text-sm text-[#6f5e5b]">
                No orders yet. Once customers check out, orders appear here.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const payVerify =
                    order.paymentVerificationStatus ??
                    (order.paymentKind === 'cod' ? 'not_required' : 'pending');
                  return (
                    <div key={order.id} className="border border-[#e5dbd0] bg-white p-4 sm:p-5">
                      <div className="flex flex-col justify-between gap-4 border-b border-[#efe7dd] pb-4 sm:flex-row sm:items-start">
                        <div className="min-w-0">
                          <p className="tabular-nums text-xs font-semibold text-[#3b0a16]">
                            {order.orderNumber} · {order.paymentMethodName}
                          </p>
                          <h3 className="font-display text-2xl font-semibold text-[#231518]">
                            {order.customer.fullName}
                          </h3>
                          <p className="text-xs text-[#6f5e5b]">
                            {order.customer.phone} · {order.customer.city}, {order.customer.province}
                          </p>
                          <p className="mt-1 break-words text-xs text-[#6f5e5b]">{order.customer.address}</p>
                          {order.jazzCashTid && (
                            <p className="tabular-nums mt-2 break-all text-xs font-semibold text-[#3b0a16]">
                              TID / Ref ID: {order.jazzCashTid}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-start gap-2 sm:items-end">
                          <span className="tabular-nums text-xl font-semibold text-[#3b0a16]">
                            {formatMoney(order.total, order.currency)}
                          </span>
                          <select
                            aria-label={`Order status for ${order.orderNumber}`}
                            value={order.status}
                            onChange={(e) => updateOrderStatus(order.id, e.target.value as OrderStatus)}
                            className="border border-[#d8cbbd] bg-[#faf7f3] px-3 py-1.5 text-xs font-medium text-[#231518]"
                          >
                            {Object.entries(STATUS_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>{label}</option>
                            ))}
                          </select>
                          {order.paymentKind !== 'cod' && (
                            <select
                              aria-label={`Payment verification for ${order.orderNumber}`}
                              value={payVerify}
                              onChange={async (e) => {
                                const next = e.target.value as PaymentVerificationStatus;
                                const res = await updateOrderPaymentVerification(order.id, next);
                                if (res.ok) toast.success('Payment verification updated');
                                else toast.error(res.error ?? 'Could not update payment status');
                              }}
                              className="border border-[#c89b5b] bg-white px-3 py-1.5 text-xs font-medium text-[#3b0a16]"
                            >
                              {(['pending', 'verified', 'rejected'] as const).map((k) => (
                                <option key={k} value={k}>{PAYMENT_VERIFICATION_LABELS[k]}</option>
                              ))}
                            </select>
                          )}
                          <div className="flex items-center gap-2">
                            {order.paymentProofUrl && (
                              <button
                                type="button"
                                onClick={() => setProofPreview(order)}
                                className="text-xs font-medium text-[#3b0a16] underline"
                              >
                                View Screenshot
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeletingOrder(order)}
                              className="p-1 text-[#9b2226]"
                              aria-label={`Delete order ${order.orderNumber}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </div>

                      <ul className="mt-3 space-y-1 text-xs text-[#5c4c49]">
                        {order.items.map((item) => (
                          <li key={item.key} className="flex items-start justify-between gap-3">
                            <span className="min-w-0">
                              {item.title} ({item.variantTitle}) × {item.quantity}
                            </span>
                            <span className="tabular-nums shrink-0">
                              {formatMoney(item.price * item.quantity, order.currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'payments' && <AdminPaymentsTab />}
        {activeTab === 'social' && <AdminSocialTab />}
        {activeTab === 'products' && <AdminProductsTab />}
        {activeTab === 'catalogs' && <AdminCatalogsTab />}
        {activeTab === 'categories' && <AdminCategoriesTab />}

        {/* REVIEWS & NEWSLETTER */}
        {activeTab === 'community' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5dbd0] pb-4">
              <div>
                <h2 className="font-display text-3xl font-semibold text-[#3b0a16]">
                  Reviews &amp; Newsletter
                </h2>
                <p className="mt-1 text-sm text-[#6f5e5b]">
                  Moderate customer reviews and export your subscriber list.
                </p>
              </div>
              {state.newsletter.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportNewsletterCsv}
                  className="inline-flex items-center gap-2 border border-[#d8cbbd] bg-white px-4 py-2 text-xs font-medium text-[#3b0a16]"
                >
                  <Download size={13} /> Export Subscribers CSV
                </button>
              )}
            </div>

            <section className="border border-[#e5dbd0] bg-white p-5 sm:p-6">
              <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">
                Product Reviews ({state.reviews.length})
              </h3>
              <div className="mt-4 divide-y divide-[#efe7dd]">
                {state.reviews.map((rev) => (
                  <div key={rev.id} className="flex items-start justify-between gap-4 py-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#3b0a16]">
                        {rev.authorName} · {rev.rating}★ · {rev.productHandle}
                      </p>
                      <p className="mt-1 text-sm text-[#231518]">{rev.comment}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        deleteReview(rev.id);
                        toast.success('Review removed');
                      }}
                      className="shrink-0 p-1.5 text-[#9b2226]"
                      aria-label="Delete review"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="border border-[#e5dbd0] bg-white p-5 sm:p-6">
              <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">
                Newsletter Subscribers ({state.newsletter.length})
              </h3>
              {state.newsletter.length === 0 ? (
                <p className="mt-3 text-sm text-[#6f5e5b]">No subscribers yet.</p>
              ) : (
                <div className="mt-4 divide-y divide-[#efe7dd]">
                  {state.newsletter.map((sub) => (
                    <div key={sub.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="min-w-0 truncate">{sub.email}</span>
                      <button
                        type="button"
                        onClick={() => removeSubscriber(sub.id)}
                        className="shrink-0 text-xs text-[#9b2226] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* WEBSITE SETTINGS & SECURITY */}
        {activeTab === 'settings' && (
          <div className="space-y-8">
            <div className="border-b border-[#e5dbd0] pb-4">
              <h2 className="font-display text-3xl font-semibold text-[#3b0a16]">
                Store, Branding &amp; Security
              </h2>
              <p className="mt-1 text-sm text-[#6f5e5b]">
                Customize your logo, hero banner, shipping charges, contact info, and policies.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateSettings(settingsDraft);
                toast.success('Website settings updated');
              }}
              className="space-y-5 border border-[#e5dbd0] bg-white p-5 sm:p-6"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium">
                  Brand Name
                  <input
                    type="text"
                    value={settingsDraft.brandName}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, brandName: e.target.value })}
                    className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium">
                  Tagline
                  <input
                    type="text"
                    value={settingsDraft.tagline}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, tagline: e.target.value })}
                    className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
                  />
                </label>
                <div>
                  <p className="mb-1.5 text-xs font-medium">Brand Logo</p>
                  <label className="inline-flex cursor-pointer items-center gap-2 border border-dashed border-[#c8b9a9] bg-[#faf7f3] px-4 py-2 text-xs">
                    <Upload size={14} /> Upload New Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleSettingsImageUpload(e.target.files?.[0], 'logoUrl')}
                      className="hidden"
                    />
                  </label>
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-medium">Hero Banner Image</p>
                  <label className="inline-flex cursor-pointer items-center gap-2 border border-dashed border-[#c8b9a9] bg-[#faf7f3] px-4 py-2 text-xs">
                    <Upload size={14} /> Upload Hero Image
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleSettingsImageUpload(e.target.files?.[0], 'heroImage')}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="mt-2 border-t border-[#efe7dd] pt-4 sm:col-span-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#3b0a16]">
                    Footer &amp; Store Contact Details
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6f5e5b]">
                    These details appear live in your website Footer, Announcement Bar, and WhatsApp order buttons.
                  </p>
                </div>
                <label className="text-xs font-medium">
                  Phone Number (Shown in Footer)
                  <input
                    type="text"
                    value={settingsDraft.phone}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, phone: e.target.value })}
                    placeholder="03124183183"
                    className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                  />
                </label>
                <label className="text-xs font-medium">
                  Support Email (Shown in Footer)
                  <input
                    type="email"
                    value={settingsDraft.supportEmail}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })}
                    placeholder="support@mightyproduct.pk"
                    className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                  />
                </label>
                <label className="text-xs font-medium">
                  WhatsApp Number (for Quick Orders)
                  <input
                    type="text"
                    value={settingsDraft.whatsapp}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, whatsapp: e.target.value })}
                    placeholder="03124183183"
                    className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                  />
                </label>
                <label className="text-xs font-medium">
                  Business Address (Shown in Footer)
                  <input
                    type="text"
                    value={settingsDraft.businessAddress}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, businessAddress: e.target.value })}
                    placeholder="Main Boulevard, Gulberg III, Lahore, Pakistan"
                    className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                  />
                </label>
                <label className="text-xs font-medium">
                  Standard Shipping ({settingsDraft.currency})
                  <input
                    type="number"
                    min="0"
                    value={settingsDraft.shippingCharge}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, shippingCharge: Number(e.target.value) || 0 })
                    }
                    className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium">
                  Free Shipping Threshold ({settingsDraft.currency})
                  <input
                    type="number"
                    min="0"
                    value={settingsDraft.freeShippingThreshold}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        freeShippingThreshold: Number(e.target.value) || 0,
                      })
                    }
                    className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium sm:col-span-2">
                  Return Policy
                  <textarea
                    rows={2}
                    value={settingsDraft.returnPolicy}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, returnPolicy: e.target.value })}
                    className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium sm:col-span-2">
                  Privacy Policy
                  <textarea
                    rows={2}
                    value={settingsDraft.privacyPolicy}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, privacyPolicy: e.target.value })}
                    className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="bg-[#3b0a16] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white"
              >
                Save Website Settings
              </button>
            </form>

            {/* Server-Hashed Admin Password & Reset */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!currentPassword) {
                    toast.error('Please enter your current password.');
                    return;
                  }
                  if (!newPasscode) {
                    toast.error('Please enter a new password.');
                    return;
                  }
                  if (confirmNewPasscode && confirmNewPasscode !== newPasscode) {
                    toast.error('New password and confirm password must match.');
                    return;
                  }
                  const res = await updateAdminPassword(newPasscode, currentPassword);
                  if (!res.ok) {
                    toast.error(res.error ?? 'Could not update password');
                    return;
                  }
                  setCurrentPassword('');
                  setNewPasscode('');
                  setConfirmNewPasscode('');
                  toast.success('Admin password updated successfully');
                }}
                className="border border-[#c89b5b] bg-white p-5 sm:p-6"
              >
                <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">
                  Change Admin Password
                </h3>
                <p className="mt-1 text-xs text-[#6f5e5b]">
                  Any password length is allowed. Stored hashed on the server — never visible in source code.
                </p>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="mt-4 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  placeholder="New password (no length limit)"
                  className="mt-3 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmNewPasscode}
                  onChange={(e) => setConfirmNewPasscode(e.target.value)}
                  placeholder="Confirm new password"
                  className="mt-3 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
                <button
                  type="submit"
                  className="mt-3 bg-[#3b0a16] px-5 py-2 text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#541222]"
                >
                  Update Password
                </button>
              </form>

              <div className="border border-[#e5dbd0] bg-white p-5 sm:p-6">
                <h3 className="font-display text-2xl font-semibold text-[#9b2226]">
                  Reset Store Defaults
                </h3>
                <p className="mt-1 text-xs text-[#6f5e5b]">
                  Restores default Mighty Product settings, payment account templates, social
                  links, and sample items while keeping your admin login locked.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="mt-4 border border-[#9b2226] px-5 py-2 text-xs font-semibold text-[#9b2226] hover:bg-[#9b2226] hover:text-white"
                >
                  Reset to Default Data
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Payment Screenshot Preview */}
      {proofPreview && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setProofPreview(null)}
        >
          <div className="max-w-lg bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <p className="mb-2 break-all text-xs font-semibold text-[#3b0a16]">
              Payment Proof — {proofPreview.orderNumber} (TID: {proofPreview.jazzCashTid || 'N/A'})
            </p>
            <img
              src={proofPreview.paymentProofUrl}
              alt="Payment screenshot"
              className="max-h-[75vh] w-auto object-contain"
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingOrder)}
        title="Delete order?"
        description={`Delete order ${deletingOrder?.orderNumber} permanently?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeletingOrder(null)}
        onConfirm={() => {
          if (deletingOrder) {
            deleteOrder(deletingOrder.id);
            toast.success('Order deleted');
            setDeletingOrder(null);
          }
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reset all store data?"
        description="This restores the default settings, payment account templates, and removes local orders."
        confirmLabel="Reset Store"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          const res = await resetStoreToDefaults();
          setConfirmReset(false);
          if (res.ok) {
            toast.success('Store reset to defaults');
          } else {
            toast.error(res.error ?? 'Could not reset store');
          }
        }}
      />
    </div>
  );
}
