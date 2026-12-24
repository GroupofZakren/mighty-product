import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  MessageCircle,
  Minus,
  Play,
  Plus,
  ShieldCheck,
  Smartphone,
  Truck,
  X,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { toast } from 'sonner';
import { useStore } from '@/context/StoreContext';
import { formatMoney, getWhatsAppUrl, parseVideoEmbed } from '@/lib/shopify';
import { ProductArtwork, StarRating } from '@/components/BrandVisuals';
import { ProductCard } from '@/components/ProductCard';
import { QuickOrderModal } from '@/components/QuickOrderModal';

export function ProductDetailPage() {
  const { handle } = useParams();
  const navigate = useNavigate();
  const {
    state,
    activeProducts,
    enabledPaymentMethods,
    addToCart,
    setCartOpen,
    toggleWishlist,
    addReview,
  } = useStore();

  const product = activeProducts.find((p) => p.handle === handle);

  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'description' | 'specs' | 'delivery' | 'reviews'>('description');
  const [zoomOpen, setZoomOpen] = useState(false);
  const [quickOrderOpen, setQuickOrderOpen] = useState(false);

  const [revName, setRevName] = useState('');
  const [revCity, setRevCity] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');

  useEffect(() => {
    if (product) {
      setSelectedVariantId(product.variants[0]?.id ?? '');
      setSelectedImageIdx(0);
      setQuantity(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [product?.id]);

  const productReviews = useMemo(
    () => (product ? state.reviews.filter((r) => r.productHandle === product.handle) : []),
    [product, state.reviews],
  );

  const avgRating = useMemo(() => {
    if (productReviews.length === 0) return 0;
    return productReviews.reduce((sum, r) => sum + r.rating, 0) / productReviews.length;
  }, [productReviews]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const sameCat = activeProducts.filter(
      (p) => p.id !== product.id && p.categorySlug === product.categorySlug,
    );
    const others = activeProducts.filter(
      (p) => p.id !== product.id && p.categorySlug !== product.categorySlug,
    );
    return [...sameCat, ...others].slice(0, 3);
  }, [product, activeProducts]);

  if (!product) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-2xl flex-col items-center justify-center px-5 py-20 text-center">
        <p className="text-[11px] uppercase tracking-[0.2em] text-[#8a6b48]">Not Found</p>
        <h1 className="mt-2 font-display text-4xl text-[#3b0a16]">Product not found</h1>
        <p className="mt-3 text-sm text-[#6f5e5b]">
          This product may have been removed or moved to another collection.
        </p>
        <Link
          to="/shop"
          className="mt-7 inline-flex items-center gap-2 bg-[#3b0a16] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3]"
        >
          <ArrowLeft size={14} /> Back to Shop
        </Link>
      </main>
    );
  }

  const variant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const isSaved = state.wishlist.includes(product.handle);
  const galleryImages = product.images.length > 0 ? product.images : [''];
  const productVideos = (product.videos ?? []).filter((v) => Boolean(parseVideoEmbed(v)));
  const mediaItems: { type: 'image' | 'video'; url: string }[] = [
    ...galleryImages.map((url) => ({ type: 'image' as const, url })),
    ...productVideos.map((url) => ({ type: 'video' as const, url })),
  ];
  const currentMedia = mediaItems[selectedImageIdx] ?? mediaItems[0] ?? { type: 'image' as const, url: '' };
  const currentImage = currentMedia.type === 'image' ? currentMedia.url : '';
  const currentVideoParsed = currentMedia.type === 'video' ? parseVideoEmbed(currentMedia.url) : null;

  const hasDiscount =
    variant?.compareAtPrice !== undefined && variant.compareAtPrice > variant.price;
  const discountPct = hasDiscount
    ? Math.round(((variant!.compareAtPrice! - variant!.price) / variant!.compareAtPrice!) * 100)
    : 0;

  const onlineMethods = enabledPaymentMethods.filter((m) => m.kind !== 'cod');
  const codMethod = enabledPaymentMethods.find((m) => m.kind === 'cod');

  const whatsAppOrderHref = state.settings.whatsapp
    ? getWhatsAppUrl(
        state.settings.whatsapp,
        `Assalam-o-Alaikum! I would like to order:\n• ${product.title} (${variant?.title ?? 'Standard'})\n• Quantity: ${quantity}\n• Price: ${formatMoney((variant?.price ?? 0) * quantity, state.settings.currency)}`,
      )
    : '';

  const handleAddToBag = () => {
    if (!variant || !variant.availableForSale) return;
    addToCart(product, variant.id, quantity);
    setCartOpen(true);
    toast.success(`Added ${quantity} × ${product.title} to your bag`);
  };

  const handleBuyNow = () => {
    if (!variant || !variant.availableForSale) return;
    addToCart(product, variant.id, quantity);
    navigate('/checkout');
  };

  const handleCopyNumber = async (num: string, label = 'Account number') => {
    try {
      await navigator.clipboard.writeText(num);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Could not copy automatically');
    }
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!revName.trim() || !revComment.trim()) {
      toast.error('Please enter your name and review comment.');
      return;
    }
    addReview({
      productHandle: product.handle,
      authorName: revName.trim(),
      city: revCity.trim() || 'Pakistan',
      rating: revRating,
      title: revTitle.trim() || 'Verified Customer Feedback',
      comment: revComment.trim(),
    });
    setRevName('');
    setRevCity('');
    setRevRating(5);
    setRevTitle('');
    setRevComment('');
    toast.success('Thank you! Your review has been published.');
  };

  return (
    <main className="mx-auto max-w-[1380px] px-4 pb-32 pt-6 sm:px-5 sm:pt-8 lg:px-8 lg:pb-20">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-[12px] text-[#6f5e5b] sm:mb-8">
        <Link to="/" className="hover:text-[#3b0a16]">Home</Link>
        <ChevronRight size={13} />
        <Link to="/shop" className="hover:text-[#3b0a16]">Shop</Link>
        <ChevronRight size={13} />
        <Link
          to={`/shop?category=${encodeURIComponent(product.categorySlug)}`}
          className="capitalize hover:text-[#3b0a16]"
        >
          {product.categorySlug.replaceAll('-', ' ')}
        </Link>
        <ChevronRight size={13} />
        <span className="truncate font-medium text-[#231518]">{product.title}</span>
      </nav>

      {/* Main Contiguous Product Split */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-14">
        {/* Left: Sticky Media Gallery */}
        <div className="min-w-0 lg:col-span-6">
          <div className="lg:sticky lg:top-24">
            <div className="group relative aspect-[4/5] overflow-hidden border border-[#e5dbd0] bg-[#f3ede5]">
              {currentMedia.type === 'video' && currentVideoParsed ? (
                <div className="flex h-full w-full items-center justify-center bg-[#1b080d]">
                  {currentVideoParsed.type === 'embed' ? (
                    <iframe
                      src={currentVideoParsed.embedUrl}
                      title={`${product.title} video`}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={currentVideoParsed.src}
                      controls
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-contain"
                    />
                  )}
                </div>
              ) : (
                <ProductArtwork
                  imageUrl={currentImage}
                  title={product.title}
                  subtitle={product.subtitle}
                  style={product.artworkStyle}
                  tone={product.artworkTone}
                  className="transition-transform duration-500 group-hover:scale-[1.03]"
                />
              )}
              {hasDiscount && currentMedia.type === 'image' && (
                <span className="absolute left-4 top-4 bg-[#3b0a16] px-2.5 py-1 text-[11px] font-medium tracking-[0.06em] text-[#faf7f3]">
                  Save {discountPct}%
                </span>
              )}
              {mediaItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedImageIdx((i) => (i - 1 + mediaItems.length) % mediaItems.length)
                    }
                    aria-label="Previous product media"
                    className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#e5dbd0] bg-white/90 text-[#3b0a16] shadow-sm transition-colors hover:border-[#3b0a16] hover:bg-white"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedImageIdx((i) => (i + 1) % mediaItems.length)}
                    aria-label="Next product media"
                    className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#e5dbd0] bg-white/90 text-[#3b0a16] shadow-sm transition-colors hover:border-[#3b0a16] hover:bg-white"
                  >
                    <ChevronRight size={18} />
                  </button>
                  <span className="tabular-nums pointer-events-none absolute bottom-4 left-4 bg-[#2d0711]/75 px-2 py-0.5 text-[10px] font-medium text-[#faf7f3]">
                    {selectedImageIdx + 1} / {mediaItems.length}
                    {currentMedia.type === 'video' ? ' · Video' : ''}
                  </span>
                </>
              )}
              {currentImage && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Zoom product image"
                  className="absolute bottom-4 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#e5dbd0] bg-white/90 text-[#231518] shadow-sm transition-colors hover:border-[#3b0a16]"
                >
                  <ZoomIn size={17} />
                </button>
              )}
            </div>

            {mediaItems.length > 1 && (
              <div className="no-scrollbar mt-4 flex gap-2.5 overflow-x-auto pb-1 sm:gap-3">
                {mediaItems.map((item, i) => (
                  <button
                    key={`${item.type}-${item.url.slice(0, 28)}-${i}`}
                    type="button"
                    onClick={() => setSelectedImageIdx(i)}
                    aria-label={item.type === 'video' ? `Play video ${i + 1}` : `View image ${i + 1}`}
                    className={`relative h-20 w-16 shrink-0 overflow-hidden border transition-colors ${
                      i === selectedImageIdx ? 'border-[#3b0a16] ring-1 ring-[#3b0a16]' : 'border-[#e5dbd0] opacity-75 hover:opacity-100'
                    }`}
                  >
                    {item.type === 'video' ? (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-[#2d0711] text-[#e2be84]">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e2be84]/60 bg-[#3b0a16]">
                          <Play size={12} fill="currentColor" />
                        </span>
                        <span className="text-[9px] font-semibold uppercase tracking-[0.06em]">
                          Video
                        </span>
                      </div>
                    ) : (
                      <ProductArtwork
                        imageUrl={item.url}
                        title={`${product.title} view ${i + 1}`}
                        style={product.artworkStyle}
                        tone={product.artworkTone}
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="min-w-0 lg:col-span-6">
          <div className="flex flex-col">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#8a6b48]">
              {product.productType} · {product.subtitle}
            </p>

            <h1 className="mt-2 font-display text-[32px] font-semibold leading-[1.1] text-[#3b0a16] sm:text-[46px]">
              {product.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-[#6f5e5b]">
              <button
                type="button"
                onClick={() => setActiveTab('reviews')}
                className="inline-flex items-center gap-1.5 hover:text-[#3b0a16]"
              >
                <StarRating rating={avgRating || 5} size={13} />
                <span className="tabular-nums">
                  {productReviews.length > 0
                    ? `${avgRating.toFixed(1)} (${productReviews.length} review${productReviews.length === 1 ? '' : 's'})`
                    : 'Be first to review'}
                </span>
              </button>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">SKU: {variant?.sku || 'MP-001'}</span>
              <span aria-hidden="true">·</span>
              <span className={variant?.availableForSale ? 'font-medium text-[#3e5e38]' : 'font-medium text-[#9b2226]'}>
                {variant?.availableForSale ? 'In Stock' : 'Out of Stock'}
              </span>
            </div>

            <div className="mt-6 flex flex-wrap items-baseline gap-3 border-y border-[#e5dbd0] py-5">
              <span className="tabular-nums text-2xl font-semibold text-[#3b0a16] sm:text-3xl">
                {formatMoney(variant?.price ?? 0, state.settings.currency)}
              </span>
              {hasDiscount && (
                <>
                  <span className="tabular-nums text-base text-[#8f7f7a] line-through sm:text-lg">
                    {formatMoney(variant!.compareAtPrice!, state.settings.currency)}
                  </span>
                  <span className="text-xs font-medium text-[#3e5e38]">
                    You save {formatMoney(variant!.compareAtPrice! - variant!.price, state.settings.currency)}
                  </span>
                </>
              )}
            </div>

            <p className="mt-5 text-[15px] leading-relaxed text-[#544441]">{product.description}</p>

            {product.variants.length > 1 && (
              <div className="mt-7">
                <div className="mb-2.5 flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-[0.12em] text-[#231518]">
                    Select Option
                  </span>
                  <span className="text-[#6f5e5b]">{variant?.title}</span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {product.variants.map((v) => {
                    const active = v.id === variant?.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`border px-4 py-2.5 text-left text-xs transition-colors ${
                          active
                            ? 'border-[#3b0a16] bg-[#3b0a16] text-[#faf7f3]'
                            : 'border-[#d8cbbd] bg-white text-[#231518] hover:border-[#3b0a16]'
                        }`}
                      >
                        <span className="block font-medium">{v.title}</span>
                        <span className={`tabular-nums mt-0.5 block text-[11px] ${active ? 'text-[#e2be84]' : 'text-[#6f5e5b]'}`}>
                          {formatMoney(v.price, state.settings.currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-7 space-y-3">
              <div className="flex items-stretch gap-2.5 sm:gap-3">
                <div className="inline-flex shrink-0 items-center border border-[#d8cbbd] bg-white">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="flex h-12 w-10 items-center justify-center text-[#231518] hover:bg-[#f3ede5] sm:w-11"
                  >
                    <Minus size={15} />
                  </button>
                  <span className="tabular-nums w-8 text-center text-sm font-semibold sm:w-10">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                    className="flex h-12 w-10 items-center justify-center text-[#231518] hover:bg-[#f3ede5] sm:w-11"
                  >
                    <Plus size={15} />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!variant?.availableForSale}
                  onClick={handleAddToBag}
                  className="min-w-0 flex-1 truncate bg-[#3b0a16] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#faf7f3] transition-colors hover:bg-[#541222] disabled:opacity-50 sm:px-6 sm:text-xs sm:tracking-[0.1em]"
                >
                  {variant?.availableForSale
                    ? `Add to Bag — ${formatMoney((variant?.price ?? 0) * quantity, state.settings.currency)}`
                    : 'Currently Out of Stock'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const added = toggleWishlist(product.handle);
                    toast.success(added ? 'Saved to wishlist' : 'Removed from wishlist');
                  }}
                  aria-label="Toggle wishlist"
                  className={`flex h-12 w-12 shrink-0 items-center justify-center border transition-colors ${
                    isSaved
                      ? 'border-[#3b0a16] bg-[#3b0a16] text-white'
                      : 'border-[#d8cbbd] bg-white text-[#231518] hover:border-[#3b0a16]'
                  }`}
                >
                  <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
                </button>
              </div>

              <button
                type="button"
                disabled={!variant?.availableForSale}
                onClick={() => setQuickOrderOpen(true)}
                className="flex w-full items-center justify-center gap-2 border border-[#c89b5b] bg-[#dcb092] py-3.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#2d0711] transition-colors hover:bg-[#e8c3a9] disabled:opacity-50"
              >
                <Zap size={15} />
                Order Now — Express Checkout
              </button>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!variant?.availableForSale}
                  onClick={handleBuyNow}
                  className="border border-[#3b0a16] bg-white py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#3b0a16] transition-colors hover:bg-[#f3ede5] disabled:opacity-50"
                >
                  Full Checkout Page
                </button>

                {whatsAppOrderHref && (
                  <a
                    href={whatsAppOrderHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 border border-[#256948] bg-[#256948] py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#1e553b]"
                  >
                    <MessageCircle size={15} /> Order on WhatsApp
                  </a>
                )}
              </div>
            </div>

            {product.highlights.length > 0 && (
              <div className="mt-7 space-y-2 border-t border-[#e5dbd0] pt-6">
                {product.highlights.map((item, i) => (
                  <div key={i} className="flex items-start gap-2.5 text-[13px] text-[#3d2f2d]">
                    <Check size={15} className="mt-0.5 shrink-0 text-[#46693e]" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-7 grid grid-cols-1 gap-4 border border-[#e5dbd0] bg-white p-5 sm:grid-cols-2">
              {codMethod && (
                <div className="flex items-start gap-3">
                  <Banknote size={19} className="mt-0.5 shrink-0 text-[#3b0a16]" />
                  <div>
                    <p className="text-xs font-semibold text-[#231518]">{codMethod.name}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#6f5e5b]">
                      {codMethod.extraFee > 0
                        ? `COD fee ${formatMoney(codMethod.extraFee, state.settings.currency)}`
                        : 'No extra COD fee — pay at your door'}
                    </p>
                  </div>
                </div>
              )}

              {onlineMethods.map((method) => (
                <div key={method.id} className="flex items-start gap-3">
                  {method.kind === 'bank' ? (
                    <Building2 size={19} className="mt-0.5 shrink-0 text-[#3b0a16]" />
                  ) : (
                    <Smartphone size={19} className="mt-0.5 shrink-0 text-[#3b0a16]" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#231518]">
                      {method.kind === 'bank' && method.bankName
                        ? `${method.name} (${method.bankName})`
                        : method.name}
                    </p>
                    {method.accountNumber && (
                      <button
                        type="button"
                        onClick={() => void handleCopyNumber(method.accountNumber, `${method.name} number`)}
                        className="mt-0.5 inline-flex max-w-full items-center gap-1.5 break-all text-left text-[11px] font-medium text-[#3b0a16] hover:underline"
                      >
                        <span className="tabular-nums">{method.accountNumber}</span>
                        <Copy size={11} className="shrink-0" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <div className="flex items-start gap-3">
                <Truck size={19} className="mt-0.5 shrink-0 text-[#3b0a16]" />
                <div>
                  <p className="text-xs font-semibold text-[#231518]">Fast Delivery</p>
                  <p className="mt-0.5 text-[11px] text-[#6f5e5b]">{state.settings.deliveryEstimate}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <ShieldCheck size={19} className="mt-0.5 shrink-0 text-[#3b0a16]" />
                <div>
                  <p className="text-xs font-semibold text-[#231518]">7-Day Return Policy</p>
                  <p className="mt-0.5 text-[11px] text-[#6f5e5b]">Easy exchange on unopened items</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabbed Detailed Information Section */}
      <section className="mt-14 border-t border-[#e5dbd0] pt-10 sm:mt-16">
        <div className="no-scrollbar flex gap-5 overflow-x-auto border-b border-[#e5dbd0] sm:gap-6">
          {[
            { id: 'description', label: 'Details & Benefits' },
            { id: 'specs', label: 'Specifications' },
            { id: 'delivery', label: 'Shipping & Payment' },
            { id: 'reviews', label: `Reviews (${productReviews.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`shrink-0 border-b-2 pb-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'border-[#3b0a16] text-[#3b0a16]'
                  : 'border-transparent text-[#6f5e5b] hover:text-[#231518]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-8 max-w-4xl">
          {activeTab === 'description' && (
            <div className="space-y-4 text-[15px] leading-relaxed text-[#544441]">
              <p>{product.description}</p>
              {product.highlights.length > 0 && (
                <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {product.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2.5 border border-[#e5dbd0] bg-white p-4 text-sm text-[#231518]">
                      <Check size={16} className="mt-0.5 shrink-0 text-[#46693e]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'specs' && (
            <div className="divide-y divide-[#e5dbd0] border border-[#e5dbd0] bg-white">
              {product.specs.length === 0 ? (
                <p className="p-6 text-sm text-[#6f5e5b]">No specifications listed for this product yet.</p>
              ) : (
                product.specs.map((spec, i) => (
                  <div key={i} className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-3">
                    <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6f5e5b]">
                      {spec.label}
                    </span>
                    <span className="text-sm text-[#231518] sm:col-span-2">{spec.value}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'delivery' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="border border-[#e5dbd0] bg-white p-6">
                <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">Shipping Information</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#5c4c49]">
                  Standard nationwide delivery charge is{' '}
                  <strong className="tabular-nums font-semibold">
                    {formatMoney(state.settings.shippingCharge, state.settings.currency)}
                  </strong>
                  . Orders of{' '}
                  <strong className="tabular-nums font-semibold">
                    {formatMoney(state.settings.freeShippingThreshold, state.settings.currency)}
                  </strong>{' '}
                  or above qualify for free delivery. Estimated arrival: {state.settings.deliveryEstimate}.
                </p>
              </div>
              <div className="border border-[#e5dbd0] bg-white p-6">
                <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">Accepted Payments</h3>
                <div className="mt-3 space-y-3 text-sm text-[#5c4c49]">
                  {enabledPaymentMethods.map((method) => (
                    <div key={method.id} className="border-t border-[#efe7dd] pt-3 first:border-t-0 first:pt-0">
                      <p className="font-semibold text-[#231518]">{method.name}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#6f5e5b]">{method.instructions}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                {productReviews.length === 0 ? (
                  <p className="border border-[#e5dbd0] bg-white p-6 text-sm text-[#6f5e5b]">
                    No reviews yet for this product. Share your experience using the form.
                  </p>
                ) : (
                  productReviews.map((review) => (
                    <article key={review.id} className="border border-[#e5dbd0] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StarRating rating={review.rating} size={13} />
                        <span className="tabular-nums text-[11px] text-[#8f7f7a]">
                          {new Date(review.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <h4 className="mt-2 font-sans text-sm font-semibold text-[#231518]">
                        {review.title}
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#5c4c49]">{review.comment}</p>
                      <p className="mt-3 text-[11px] text-[#8a6b48]">
                        {review.authorName} · {review.city}
                        {review.verifiedPurchase && ' · Verified Buyer'}
                      </p>
                    </article>
                  ))
                )}
              </div>

              <form onSubmit={handleReviewSubmit} className="border border-[#e5dbd0] bg-white p-6 lg:col-span-5">
                <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">Write a Review</h3>
                <div className="mt-4 space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#231518]">Your Rating</label>
                    <div className="flex flex-wrap gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRevRating(star)}
                          className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                            star <= revRating
                              ? 'border-[#c89b5b] bg-[#c89b5b] text-white'
                              : 'border-[#e5dbd0] text-[#6f5e5b]'
                          }`}
                        >
                          {star}★
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    value={revName}
                    onChange={(e) => setRevName(e.target.value)}
                    placeholder="Your name"
                    className="w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={revCity}
                    onChange={(e) => setRevCity(e.target.value)}
                    placeholder="City (e.g. Lahore, Karachi)"
                    className="w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    placeholder="Review headline"
                    className="w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                  />
                  <textarea
                    required
                    rows={3}
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Share what you liked about this product..."
                    className="w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full bg-[#3b0a16] py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] hover:bg-[#541222]"
                  >
                    Submit Review
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-16 border-t border-[#e5dbd0] pt-12 sm:mt-20 sm:pt-14">
          <div className="mb-8 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#8a6b48]">
                Complete Your Ritual
              </p>
              <h2 className="mt-1 font-display text-3xl font-medium text-[#3b0a16] sm:text-4xl">
                You May Also Like
              </h2>
            </div>
            <Link to="/shop" className="text-xs font-medium text-[#3b0a16] underline underline-offset-4">
              View All
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-7 lg:grid-cols-3">
            {relatedProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Sticky Mobile Buy Bar positioned cleanly above bottom nav */}
      <div className="no-print fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 border-t border-[#e5dbd0] bg-[#faf7f3]/95 px-4 py-2.5 backdrop-blur-md md:bottom-0 lg:hidden">
        <div className="min-w-0">
          <p className="truncate font-display text-base font-semibold text-[#3b0a16]">{product.title}</p>
          <p className="tabular-nums text-xs font-semibold text-[#231518]">
            {formatMoney((variant?.price ?? 0) * quantity, state.settings.currency)}
          </p>
        </div>
        <button
          type="button"
          disabled={!variant?.availableForSale}
          onClick={handleAddToBag}
          className="shrink-0 bg-[#3b0a16] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#faf7f3] disabled:opacity-50"
        >
          Add to Bag
        </button>
      </div>

      {/* Image Lightbox Modal */}
      {zoomOpen && currentImage && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom view"
            className="absolute right-5 top-5 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X size={22} />
          </button>
          <img
            src={currentImage}
            alt={product.title}
            className="max-h-[90vh] max-w-[90vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Fast Order Express Modal */}
      {variant && (
        <QuickOrderModal
          open={quickOrderOpen}
          onClose={() => setQuickOrderOpen(false)}
          product={product}
          variant={variant}
          initialQuantity={quantity}
        />
      )}
    </main>
  );
}
