import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Heart,
  Lock,
  Menu,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { formatMoney } from '@/lib/shopify';
import { LogoMark, ProductArtwork } from '@/components/BrandVisuals';

export function Header() {
  const {
    state,
    activeProducts,
    enabledPaymentMethods,
    cartCount,
    cartSubtotal,
    isCartOpen,
    setCartOpen,
    isSearchOpen,
    setSearchOpen,
    isWishlistOpen,
    setWishlistOpen,
    updateCartQuantity,
    removeFromCart,
    toggleWishlist,
    addToCart,
    calculateShipping,
  } = useStore();

  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [announcementHidden, setAnnouncementHidden] = useState(false);
  const [announcementIdx, setAnnouncementIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  const announcementMessages = useMemo(() => {
    const msgs: { text: string; highlight?: string; href?: string }[] = [];
    if (state.settings.announcementText) {
      msgs.push({
        text: state.settings.announcementText,
        highlight: state.settings.announcementHighlight || undefined,
      });
    }
    if (state.settings.whatsapp) {
      msgs.push({
        text: 'Official WhatsApp Support',
        highlight: state.settings.whatsapp,
      });
    }
    if (state.settings.supportEmail) {
      msgs.push({
        text: 'Customer Care',
        highlight: state.settings.supportEmail,
        href: `mailto:${state.settings.supportEmail}`,
      });
    }
    if (enabledPaymentMethods.length > 0) {
      msgs.push({
        text: enabledPaymentMethods.map((m) => m.name).join(' · '),
        highlight: 'All Over Pakistan',
      });
    }
    return msgs;
  }, [
    state.settings.announcementText,
    state.settings.announcementHighlight,
    state.settings.whatsapp,
    state.settings.supportEmail,
    enabledPaymentMethods,
  ]);

  useEffect(() => {
    if (announcementMessages.length <= 1) return;
    const id = window.setInterval(() => {
      setAnnouncementIdx((prev) => (prev + 1) % announcementMessages.length);
    }, 4200);
    return () => window.clearInterval(id);
  }, [announcementMessages.length]);

  const currentAnnouncement =
    announcementMessages[announcementIdx % Math.max(1, announcementMessages.length)];

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setCartOpen(false);
        setWishlistOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSearchOpen, setCartOpen, setWishlistOpen]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeProducts.slice(0, 4);
    return activeProducts
      .filter((p) =>
        `${p.title} ${p.subtitle} ${p.productType} ${p.categorySlug} ${p.tags.join(' ')}`
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 6);
  }, [searchQuery, activeProducts]);

  const wishlistProducts = useMemo(
    () => activeProducts.filter((p) => state.wishlist.includes(p.handle)),
    [activeProducts, state.wishlist],
  );

  const freeThreshold = Number(state.settings.freeShippingThreshold) || 0;
  const remainingForFreeShipping = Math.max(0, freeThreshold - cartSubtotal);
  const shippingFee = calculateShipping(cartSubtotal);
  const freeProgress = freeThreshold > 0 ? Math.min(100, (cartSubtotal / freeThreshold) * 100) : 100;

  const navItems = [
    { label: 'Home', to: '/' },
    { label: 'Shop', to: '/shop' },
    { label: 'Catalogs', to: '/catalogs' },
    { label: 'Categories', to: '/categories' },
    { label: 'Track Order', to: '/track-order' },
  ];

  const isNavActive = (to: string) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  return (
    <>
      {state.settings.announcementEnabled && !announcementHidden && currentAnnouncement && (
        <div className="no-print relative flex h-8 items-center justify-center bg-[#3b0a16] px-9 text-[10.5px] tracking-[0.04em] text-[#f7eee5] sm:px-10 sm:text-[11px]">
          <p key={announcementIdx} className="animate-fade-up truncate text-center">
            {currentAnnouncement.href ? (
              <a href={currentAnnouncement.href} className="hover:underline">
                {currentAnnouncement.text}
                {currentAnnouncement.highlight && (
                  <>
                    <span className="mx-2 text-[#c89b5b]">·</span>
                    <span className="text-[#e2be84]">{currentAnnouncement.highlight}</span>
                  </>
                )}
              </a>
            ) : (
              <>
                {currentAnnouncement.text}
                {currentAnnouncement.highlight && (
                  <>
                    <span className="mx-2 text-[#c89b5b]">·</span>
                    <span className="text-[#e2be84]">{currentAnnouncement.highlight}</span>
                  </>
                )}
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => setAnnouncementHidden(true)}
            aria-label="Dismiss announcement"
            className="absolute right-2 p-1 text-[#dcb092] transition-colors hover:text-white sm:right-3"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <header className="no-print sticky top-0 z-40 w-full border-b border-[#e5dbd0] bg-[#faf7f3]/95 backdrop-blur-md">
        <div className="flex h-[62px] w-full items-center justify-between gap-2 px-3 sm:h-[74px] sm:gap-4 sm:px-6 lg:px-8">
          {/* Zone 1: Top-left logo opens Admin Panel email/password screen (/admin); brand name links Home (/) */}
          <div className="flex min-w-0 shrink items-center gap-2 whitespace-nowrap sm:gap-3">
            <Link
              to="/admin"
              className="shrink-0 rounded-full transition-transform duration-150 hover:scale-105"
              aria-label={`Open ${state.settings.brandName} Admin Panel`}
              title="Admin Panel"
            >
              <span className="block sm:hidden">
                <LogoMark src={state.settings.logoUrl} size={34} alt={`${state.settings.brandName} logo`} />
              </span>
              <span className="hidden sm:block">
                <LogoMark src={state.settings.logoUrl} size={44} alt={`${state.settings.brandName} logo`} />
              </span>
            </Link>
            <Link
              to="/"
              className="truncate font-display text-[15px] font-semibold tracking-[0.05em] text-[#3b0a16] uppercase sm:text-[21px] sm:tracking-[0.09em] lg:text-[22px]"
            >
              {state.settings.brandName}
            </Link>
          </div>

          {/* Zone 2: Clean single-line centered navigation */}
          <nav
            className="hidden flex-1 items-center justify-center gap-5 md:flex lg:gap-8"
            aria-label="Primary navigation"
          >
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`relative shrink-0 whitespace-nowrap py-1 text-[13px] font-medium transition-colors ${
                  isNavActive(item.to)
                    ? 'text-[#3b0a16]'
                    : 'text-[#6f5e5b] hover:text-[#3b0a16]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute bottom-0 left-0 h-[1.5px] bg-[#c89b5b] transition-all duration-200 ${
                    isNavActive(item.to) ? 'w-full' : 'w-0'
                  }`}
                />
              </Link>
            ))}
          </nav>

          {/* Zone 3: Search, Wishlist, Bag & Mobile Menu flush right */}
          <div className="ml-auto flex shrink-0 items-center justify-end gap-0.5 sm:gap-2 lg:gap-3">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search products"
              className="flex h-8 w-8 items-center justify-center text-[#231518] transition-colors hover:text-[#3b0a16] sm:h-10 sm:w-10"
            >
              <Search size={18} className="sm:h-[19px] sm:w-[19px]" strokeWidth={1.7} />
            </button>

            <button
              type="button"
              onClick={() => setWishlistOpen(true)}
              aria-label={`Saved wishlist, ${state.wishlist.length} items`}
              className="relative flex h-8 w-8 items-center justify-center text-[#231518] transition-colors hover:text-[#3b0a16] sm:h-10 sm:w-10"
            >
              <Heart size={18} className="sm:h-[19px] sm:w-[19px]" strokeWidth={1.7} />
              {state.wishlist.length > 0 && (
                <span className="tabular-nums absolute right-0 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#c89b5b] px-1 text-[9px] font-semibold text-white sm:right-1 sm:top-1 sm:h-4 sm:min-w-[16px] sm:text-[10px]">
                  {state.wishlist.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Shopping bag, ${cartCount} items`}
              className="relative flex h-8 items-center gap-1 px-1 text-[#231518] transition-colors hover:text-[#3b0a16] sm:h-10 sm:gap-1.5 sm:pl-2 sm:pr-0"
            >
              <ShoppingBag size={18} className="sm:h-[19px] sm:w-[19px]" strokeWidth={1.7} />
              <span className="tabular-nums flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#3b0a16] px-1 text-[9px] font-semibold text-[#faf7f3] sm:h-5 sm:min-w-[20px] sm:px-1.5 sm:text-[10px]">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="flex h-8 w-8 items-center justify-end text-[#231518] md:hidden"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown navigation */}
        {mobileMenuOpen && (
          <nav
            className="border-t border-[#e5dbd0] bg-[#faf7f3] px-5 py-4 md:hidden"
            aria-label="Mobile navigation"
          >
            <div className="flex flex-col divide-y divide-[#ede4da]">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`py-3 text-[14px] font-medium ${
                    isNavActive(item.to) ? 'text-[#3b0a16]' : 'text-[#6f5e5b]'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setWishlistOpen(true);
                }}
                className="flex items-center justify-between py-3 text-left text-[14px] font-medium text-[#6f5e5b]"
              >
                <span>Wishlist</span>
                <span className="tabular-nums text-xs text-[#3b0a16]">{state.wishlist.length}</span>
              </button>
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 py-3 text-[14px] font-medium text-[#3b0a16]"
              >
                <Lock size={14} className="text-[#c89b5b]" />
                <span>Admin Panel</span>
              </Link>
            </div>
          </nav>
        )}
      </header>

      {/* Search Overlay Modal */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center bg-[#1c080d]/55 p-3 pt-10 backdrop-blur-[2px] sm:p-4 sm:pt-16"
          onClick={() => setSearchOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Search catalog"
        >
          <div
            className="animate-modal-in max-h-[85vh] w-full max-w-2xl overflow-y-auto border border-[#e5dbd0] bg-[#faf7f3] p-4 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#d9cec1] pb-3.5 sm:pb-4">
              <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                <Search size={18} className="shrink-0 text-[#6f5e5b]" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setSearchOpen(false);
                      navigate(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
                    }
                  }}
                  placeholder="Search skincare, oud perfumes, gift sets..."
                  className="w-full min-w-0 bg-transparent text-[15px] text-[#231518] placeholder-[#8f7f7a] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="shrink-0 p-1 text-[#6f5e5b] hover:text-[#231518]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mt-4 sm:mt-5">
              <div className="mb-3 flex items-center justify-between text-[12px] text-[#6f5e5b]">
                <span>{searchQuery.trim() ? 'Matching Products' : 'Popular Essentials'}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    navigate(`/shop${searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : ''}`);
                  }}
                  className="font-medium text-[#3b0a16] hover:underline"
                >
                  View all in Shop
                </button>
              </div>

              {searchResults.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#6f5e5b]">
                  No products matched &ldquo;{searchQuery}&rdquo;. Try another keyword.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {searchResults.map((product) => {
                    const price = product.variants[0]?.price ?? 0;
                    return (
                      <Link
                        key={product.id}
                        to={`/product/${product.handle}`}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-center gap-3.5 border border-[#e5dbd0] bg-white p-2.5 transition-colors hover:border-[#c89b5b]"
                      >
                        <div className="h-16 w-14 shrink-0 overflow-hidden bg-[#f3ede5]">
                          <ProductArtwork
                            imageUrl={product.images[0]}
                            title={product.title}
                            style={product.artworkStyle}
                            tone={product.artworkTone}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-[17px] font-semibold text-[#231518]">
                            {product.title}
                          </p>
                          <p className="truncate text-[11px] text-[#6f5e5b]">{product.productType}</p>
                          <p className="tabular-nums mt-1 text-[12px] font-semibold text-[#3b0a16]">
                            {formatMoney(price, state.settings.currency)}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Wishlist Drawer */}
      {isWishlistOpen && (
        <div
          className="fixed inset-0 z-[100] flex justify-end bg-[#1c080d]/50 backdrop-blur-[2px]"
          onClick={() => setWishlistOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Saved wishlist"
        >
          <aside
            className="animate-drawer-right flex h-full w-full max-w-md flex-col bg-[#faf7f3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e5dbd0] px-5 py-4 sm:px-6 sm:py-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#3b0a16]">Saved Wishlist</h2>
                <p className="tabular-nums text-xs text-[#6f5e5b]">
                  {wishlistProducts.length} saved item{wishlistProducts.length === 1 ? '' : 's'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWishlistOpen(false)}
                aria-label="Close wishlist"
                className="p-2 text-[#6f5e5b] hover:text-[#231518]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
              {wishlistProducts.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <Heart size={36} strokeWidth={1.2} className="text-[#c89b5b]" />
                  <h3 className="mt-4 font-display text-2xl text-[#3b0a16]">Your wishlist is empty</h3>
                  <p className="mt-2 max-w-[260px] text-sm text-[#6f5e5b]">
                    Tap the heart icon on any product to save your favorites here.
                  </p>
                  <Link
                    to="/shop"
                    onClick={() => setWishlistOpen(false)}
                    className="mt-6 inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-medium text-[#faf7f3] hover:bg-[#541222]"
                  >
                    Browse Collection <ArrowRight size={14} />
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[#e5dbd0]">
                  {wishlistProducts.map((product) => {
                    const variant = product.variants[0];
                    return (
                      <div key={product.id} className="flex gap-4 py-4">
                        <Link
                          to={`/product/${product.handle}`}
                          onClick={() => setWishlistOpen(false)}
                          className="h-24 w-20 shrink-0 overflow-hidden bg-[#f3ede5]"
                        >
                          <ProductArtwork
                            imageUrl={product.images[0]}
                            title={product.title}
                            style={product.artworkStyle}
                            tone={product.artworkTone}
                          />
                        </Link>
                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <Link
                              to={`/product/${product.handle}`}
                              onClick={() => setWishlistOpen(false)}
                              className="font-display text-lg font-semibold leading-snug text-[#231518] hover:text-[#3b0a16]"
                            >
                              {product.title}
                            </Link>
                            <p className="tabular-nums mt-1 text-sm font-medium text-[#3b0a16]">
                              {formatMoney(variant?.price ?? 0, state.settings.currency)}
                            </p>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                addToCart(product, variant?.id, 1);
                                setWishlistOpen(false);
                                setCartOpen(true);
                              }}
                              className="bg-[#3b0a16] px-3 py-1.5 text-[11px] font-medium text-[#faf7f3] hover:bg-[#541222]"
                            >
                              Move to Bag
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleWishlist(product.handle)}
                              className="text-[11px] text-[#6f5e5b] underline hover:text-[#9b2226]"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Shopping Bag Drawer */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-[100] flex justify-end bg-[#1c080d]/50 backdrop-blur-[2px]"
          onClick={() => setCartOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Shopping bag"
        >
          <aside
            className="animate-drawer-right flex h-full w-full max-w-md flex-col bg-[#faf7f3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e5dbd0] px-5 py-4 sm:px-6 sm:py-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#3b0a16]">Shopping Bag</h2>
                <p className="tabular-nums text-xs text-[#6f5e5b]">
                  {cartCount} item{cartCount === 1 ? '' : 's'} ready for checkout
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close shopping bag"
                className="p-2 text-[#6f5e5b] hover:text-[#231518]"
              >
                <X size={20} />
              </button>
            </div>

            {state.cart.length > 0 && freeThreshold > 0 && (
              <div className="border-b border-[#e5dbd0] bg-[#f3ede5] px-5 py-3 sm:px-6">
                <p className="text-[12px] text-[#3b0a16]">
                  {remainingForFreeShipping === 0 ? (
                    <span>You have unlocked free nationwide delivery.</span>
                  ) : (
                    <span>
                      Add{' '}
                      <strong className="tabular-nums font-semibold">
                        {formatMoney(remainingForFreeShipping, state.settings.currency)}
                      </strong>{' '}
                      more for free delivery.
                    </span>
                  )}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden bg-[#dfd4c6]">
                  <div
                    className="h-full bg-[#3b0a16] transition-all duration-300"
                    style={{ width: `${freeProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
              {state.cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingBag size={40} strokeWidth={1.2} className="text-[#c89b5b]" />
                  <h3 className="mt-4 font-display text-2xl text-[#3b0a16]">
                    Your shopping bag is empty
                  </h3>
                  <p className="mt-2 max-w-[260px] text-sm text-[#6f5e5b]">
                    Explore our curated essentials with fast delivery and flexible payments across Pakistan.
                  </p>
                  <Link
                    to="/shop"
                    onClick={() => setCartOpen(false)}
                    className="mt-6 inline-flex items-center gap-2 bg-[#3b0a16] px-6 py-3 text-xs font-medium text-[#faf7f3] hover:bg-[#541222]"
                  >
                    Explore Collection <ArrowRight size={14} />
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[#e5dbd0]">
                  {state.cart.map((item) => (
                    <div key={item.key} className="flex gap-3.5 py-4 sm:gap-4">
                      <Link
                        to={`/product/${item.productHandle}`}
                        onClick={() => setCartOpen(false)}
                        className="h-24 w-20 shrink-0 overflow-hidden bg-[#f3ede5]"
                      >
                        <ProductArtwork
                          imageUrl={item.imageUrl}
                          title={item.title}
                          style={item.artworkStyle}
                          tone={item.artworkTone}
                        />
                      </Link>
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              to={`/product/${item.productHandle}`}
                              onClick={() => setCartOpen(false)}
                              className="line-clamp-1 font-display text-[17px] font-semibold text-[#231518] hover:text-[#3b0a16]"
                            >
                              {item.title}
                            </Link>
                            <p className="text-[11px] text-[#6f5e5b]">{item.variantTitle}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.key)}
                            aria-label={`Remove ${item.title}`}
                            className="p-1 text-[#8f7f7a] transition-colors hover:text-[#9b2226]"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center border border-[#d8cbbd] bg-white">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => updateCartQuantity(item.key, item.quantity - 1)}
                              className="flex h-8 w-8 items-center justify-center text-[#231518] hover:bg-[#f3ede5]"
                            >
                              <Minus size={13} />
                            </button>
                            <span className="tabular-nums w-8 text-center text-xs font-medium">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => updateCartQuantity(item.key, item.quantity + 1)}
                              className="flex h-8 w-8 items-center justify-center text-[#231518] hover:bg-[#f3ede5]"
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                          <span className="tabular-nums text-sm font-semibold text-[#3b0a16]">
                            {formatMoney(item.price * item.quantity, state.settings.currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {state.cart.length > 0 && (
              <div className="border-t border-[#e5dbd0] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-6">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#6f5e5b]">
                    <span>Subtotal</span>
                    <span className="tabular-nums font-medium text-[#231518]">
                      {formatMoney(cartSubtotal, state.settings.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#6f5e5b]">
                    <span>Delivery</span>
                    <span className="tabular-nums">
                      {shippingFee === 0 ? 'Free' : formatMoney(shippingFee, state.settings.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#efe7dd] pt-2.5 text-base font-semibold text-[#3b0a16]">
                    <span>Estimated Total</span>
                    <span className="tabular-nums">
                      {formatMoney(cartSubtotal + shippingFee, state.settings.currency)}
                    </span>
                  </div>
                </div>

                {enabledPaymentMethods.length > 0 && (
                  <p className="mt-3 text-[11px] text-[#6f5e5b]">
                    Accepted payments: {enabledPaymentMethods.map((m) => m.name).join(' · ')}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    navigate('/checkout');
                  }}
                  className="mt-4 flex w-full items-center justify-center gap-2 bg-[#3b0a16] px-6 py-3.5 text-xs font-semibold tracking-[0.06em] text-[#faf7f3] uppercase transition-colors hover:bg-[#541222]"
                >
                  Proceed to Checkout <ArrowRight size={15} />
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
