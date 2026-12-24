import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Banknote,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useStore } from '@/context/StoreContext';
import { ProductCard } from '@/components/ProductCard';
import { LogoMark, StarRating } from '@/components/BrandVisuals';
import { HERO_IMAGE_URL } from '@/data/defaults';
import { getWhatsAppUrl } from '@/lib/shopify';

function useHorizontalRail(itemCount: number, resetKey?: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [progress, setProgress] = useState(0);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) {
      setCanLeft(false);
      setCanRight(false);
      setProgress(0);
      return;
    }
    const max = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(max - el.scrollLeft > 4);
    setProgress(max > 0 ? Math.min(1, Math.max(0, el.scrollLeft / max)) : 1);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTo({ left: 0, behavior: 'auto' });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [itemCount, resetKey, update]);

  const scroll = (dir: 'left' | 'right') => {
    const el = ref.current;
    if (!el) return;
    const dist = Math.max(250, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir === 'left' ? -dist : dist, behavior: 'smooth' });
  };

  return { ref, canLeft, canRight, progress, update, scroll };
}

export function HomePage() {
  const { state, activeProducts, activeCategories, activeCatalogs, subscribeNewsletter } = useStore();
  const { settings } = state;

  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [heroSlide, setHeroSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const heroImage = settings.heroImage || HERO_IMAGE_URL;

  const heroSlides = useMemo(
    () => [
      {
        eyebrow: settings.heroEyebrow,
        title: settings.heroTitle,
        accent: settings.heroTitleAccent,
        description: settings.heroDescription,
        primaryLabel: 'Shop Collection',
        primaryTo: '/shop',
        secondaryLabel: 'View Catalogs',
        secondaryTo: '/catalogs',
      },
      {
        eyebrow: 'Limited Time Offers',
        title: 'Signature Savings',
        accent: 'Across Best Sellers',
        description:
          'Discover discounted essentials and curated favorites with Cash on Delivery and instant JazzCash across Pakistan.',
        primaryLabel: 'Explore Deals',
        primaryTo: '/shop',
        secondaryLabel: 'Browse Categories',
        secondaryTo: '/categories',
      },
      {
        eyebrow: 'Digital Lookbooks',
        title: 'Curated Editions',
        accent: 'Crafted to Inspire',
        description:
          'Flip through our seasonal catalogs, product details, and gift collections — order effortlessly in minutes.',
        primaryLabel: 'Open Catalogs',
        primaryTo: '/catalogs',
        secondaryLabel: 'Track Your Order',
        secondaryTo: '/track-order',
      },
    ],
    [settings.heroEyebrow, settings.heroTitle, settings.heroTitleAccent, settings.heroDescription],
  );

  useEffect(() => {
    if (heroPaused) return;
    const id = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % heroSlides.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, [heroPaused, heroSlides.length]);

  const orderedProducts = useMemo(() => {
    const featured = activeProducts.filter((p) => p.featured);
    const others = activeProducts.filter((p) => !p.featured);
    return [...featured, ...others];
  }, [activeProducts]);

  const dealProducts = useMemo(() => {
    const marked = activeProducts.filter((p) => p.specialDeal === true);
    if (marked.length > 0) return marked;
    return activeProducts.filter((p) => {
      const v = p.variants[0];
      return v?.compareAtPrice !== undefined && v.compareAtPrice > v.price;
    });
  }, [activeProducts]);

  const popularProducts = useMemo(() => {
    const marked = activeProducts.filter((p) => p.popularPick === true);
    if (marked.length > 0) return marked;
    return orderedProducts.slice(0, 8);
  }, [activeProducts, orderedProducts]);

  const showSpecialDeals = settings.specialDealsEnabled !== false && dealProducts.length > 0;
  const specialDealsTitle = settings.specialDealsTitle?.trim() || 'Special Deals & Savings';
  const showPopularPicks = settings.popularPicksEnabled !== false && popularProducts.length > 0;
  const popularPicksTitle = settings.popularPicksTitle?.trim() || 'Popular Picks';

  const displayProducts = useMemo(() => {
    if (selectedCategory === 'all') return orderedProducts;
    return orderedProducts.filter(
      (p) =>
        p.categorySlug === selectedCategory ||
        p.tags.some((t) => t.toLowerCase() === selectedCategory.toLowerCase()),
    );
  }, [orderedProducts, selectedCategory]);

  const dealsRail = useHorizontalRail(dealProducts.length);
  const featuredRail = useHorizontalRail(displayProducts.length, selectedCategory);

  const avgStoreRating = useMemo(() => {
    if (state.reviews.length === 0) return 0;
    return state.reviews.reduce((sum, r) => sum + r.rating, 0) / state.reviews.length;
  }, [state.reviews]);

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = subscribeNewsletter(email);
    if (!res.ok) {
      toast.error('Please enter a valid email address.');
      return;
    }
    setSubscribed(true);
    setEmail('');
    toast.success(res.duplicate ? 'You are already on our list.' : 'Welcome to the Mighty Inner Circle.');
  };

  const tickerItems = [
    { Icon: Banknote, label: 'Cash on Delivery Nationwide' },
    { Icon: Smartphone, label: 'JazzCash Instant Verification' },
    { Icon: Truck, label: settings.deliveryEstimate || '2–5 Working Days Delivery' },
    { Icon: ShieldCheck, label: 'Quality Inspected Before Dispatch' },
    { Icon: PackageCheck, label: 'Secure Luxury Packaging' },
    { Icon: MessageCircle, label: 'Official WhatsApp Support' },
  ];

  const activeSlide = heroSlides[heroSlide] ?? heroSlides[0];
  const waHref = settings.whatsapp
    ? getWhatsAppUrl(settings.whatsapp, `Assalam-o-Alaikum! I want to order from ${settings.brandName}.`)
    : '';

  return (
    <main>
      {/* 1. Multi-Slide Hero Campaign Slideshow */}
      <section
        className="relative min-h-[410px] overflow-hidden bg-[#2d0711] text-[#faf7f3] sm:min-h-[540px] lg:min-h-[620px]"
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
      >
        <img
          src={heroImage}
          alt="Gold ring, amber vessel, and botanical leaf on deep burgundy silk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-90 transition-transform duration-700"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(95deg, rgba(42,6,15,0.93) 0%, rgba(42,6,15,0.74) 46%, rgba(42,6,15,0.18) 100%)',
          }}
        />

        <div className="relative z-10 mx-auto flex min-h-[410px] max-w-[1380px] flex-col justify-center px-4 py-12 sm:min-h-[540px] sm:px-6 sm:py-20 lg:min-h-[620px] lg:px-8">
          <div key={heroSlide} className="animate-fade-up max-w-2xl">
            <p className="flex items-center gap-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#e2be84] sm:gap-3 sm:text-[11px]">
              <span className="h-[1px] w-6 bg-[#c89b5b] sm:w-7" aria-hidden="true" />
              {activeSlide.eyebrow}
            </p>

            <h1 className="mt-4 font-display text-[clamp(2.25rem,5.4vw,4.9rem)] font-medium leading-[1.03] tracking-[-0.02em] text-[#faf7f3] sm:mt-6">
              {activeSlide.title}
              <br />
              <em className="font-normal italic text-[#e2be84]">{activeSlide.accent}</em>
            </h1>

            <p className="mt-4 max-w-lg text-[13.5px] leading-relaxed text-[#f1e5dc]/85 sm:mt-6 sm:text-[15px]">
              {activeSlide.description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3.5 sm:mt-9 sm:gap-4">
              <Link
                to={activeSlide.primaryTo}
                className="inline-flex items-center gap-2.5 bg-[#dcb092] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2d0711] transition-colors hover:bg-[#e8c3a9] sm:gap-3 sm:px-7 sm:py-3.5 sm:text-[12px]"
              >
                {activeSlide.primaryLabel} <ArrowRight size={14} />
              </Link>
              <Link
                to={activeSlide.secondaryTo}
                className="inline-flex items-center gap-1.5 border-b border-[#e2be84]/60 pb-1 text-[12px] font-medium text-[#faf7f3] transition-colors hover:border-[#e2be84] hover:text-[#e2be84] sm:gap-2 sm:pb-1.5 sm:text-[13px]"
              >
                <BookOpen size={14} />
                {activeSlide.secondaryLabel}
              </Link>
            </div>
          </div>

          {/* Slideshow Controls (Dots + Arrows) */}
          <div className="absolute bottom-5 left-4 right-4 flex items-center justify-between sm:bottom-7 sm:left-6 sm:right-6 lg:left-8 lg:right-8">
            <div className="flex items-center gap-2" role="tablist" aria-label="Hero slides">
              {heroSlides.map((slide, idx) => (
                <button
                  key={slide.eyebrow}
                  type="button"
                  role="tab"
                  aria-selected={heroSlide === idx}
                  aria-label={`Slide ${idx + 1}: ${slide.title}`}
                  onClick={() => setHeroSlide(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    heroSlide === idx ? 'w-7 bg-[#e2be84]' : 'w-2 bg-[#faf7f3]/40 hover:bg-[#faf7f3]/70'
                  }`}
                />
              ))}
            </div>

            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                onClick={() => setHeroSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
                aria-label="Previous slide"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e2be84]/45 bg-[#2a060f]/50 text-[#faf7f3] backdrop-blur-sm transition-colors hover:border-[#e2be84] hover:bg-[#e2be84] hover:text-[#2a060f]"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setHeroSlide((prev) => (prev + 1) % heroSlides.length)}
                aria-label="Next slide"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e2be84]/45 bg-[#2a060f]/50 text-[#faf7f3] backdrop-blur-sm transition-colors hover:border-[#e2be84] hover:bg-[#e2be84] hover:text-[#2a060f]"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Continuous Feature Marquee Ticker Strip */}
      <section className="overflow-hidden border-b border-[#e5dbd0] bg-[#3b0a16] py-2.5 text-[#f7eee5] sm:py-3">
        <div className="animate-marquee items-center gap-8 sm:gap-12">
          {[...tickerItems, ...tickerItems].map(({ Icon, label }, idx) => (
            <div key={idx} className="flex shrink-0 items-center gap-2 text-[11px] font-medium tracking-[0.06em] sm:text-[12px]">
              <Icon size={14} className="shrink-0 text-[#e2be84]" />
              <span className="whitespace-nowrap">{label}</span>
              <span className="ml-6 text-[#c89b5b]/50 sm:ml-10">✦</span>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Trust Strip */}
      <section className="border-b border-[#e5dbd0] bg-white">
        <div className="mx-auto grid max-w-[1380px] grid-cols-2 divide-x divide-y divide-[#efe7dd] lg:grid-cols-4 lg:divide-y-0">
          {[
            { Icon: Banknote, title: 'Cash on Delivery', desc: 'Pay cash at doorstep' },
            { Icon: Smartphone, title: 'Easy Online Payments', desc: 'JazzCash, EasyPaisa & SadaPay' },
            { Icon: Truck, title: 'Nationwide Delivery', desc: settings.deliveryEstimate },
            { Icon: ShieldCheck, title: 'Quality Assured', desc: 'Inspected before dispatch' },
          ].map(({ Icon, title, desc }) => (
            <div key={title} className="flex items-center gap-2.5 px-3.5 py-3.5 sm:gap-4 sm:px-6 sm:py-6">
              <Icon size={18} strokeWidth={1.5} className="shrink-0 text-[#3b0a16] sm:h-[22px] sm:w-[22px]" />
              <div className="min-w-0">
                <h2 className="truncate font-sans text-[11.5px] font-semibold text-[#231518] sm:text-[13px]">
                  {title}
                </h2>
                <p className="truncate text-[10px] text-[#6f5e5b] sm:mt-0.5 sm:text-[12px]">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Limited Time Offers / Special Deals Scrollable Rail */}
      {showSpecialDeals && (
        <section className="mx-auto max-w-[1380px] px-3.5 pb-4 pt-9 sm:px-5 sm:pb-6 sm:pt-14 lg:px-8">
          <div className="flex items-end justify-between gap-3 border-b border-[#e5dbd0] pb-3.5 sm:pb-5">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9b2226] sm:text-[11px]">
                <Tag size={12} /> Limited Time Offers
              </p>
              <h2 className="mt-1 font-display text-[25px] font-medium leading-tight text-[#3b0a16] sm:text-[38px]">
                {specialDealsTitle}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {dealProducts.length > 1 && (
                <div className="hidden items-center gap-1.5 sm:flex">
                  <button
                    type="button"
                    onClick={() => dealsRail.scroll('left')}
                    disabled={!dealsRail.canLeft}
                    aria-label="Scroll special deals left"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d8cbbd] bg-white text-[#3b0a16] transition-colors hover:border-[#3b0a16] hover:bg-[#3b0a16] hover:text-[#faf7f3] disabled:opacity-35"
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => dealsRail.scroll('right')}
                    disabled={!dealsRail.canRight}
                    aria-label="Scroll special deals right"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d8cbbd] bg-white text-[#3b0a16] transition-colors hover:border-[#3b0a16] hover:bg-[#3b0a16] hover:text-[#faf7f3] disabled:opacity-35"
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              )}
              <Link
                to="/shop"
                className="inline-flex shrink-0 items-center gap-1 border-b border-[#3b0a16] pb-0.5 text-[11.5px] font-medium text-[#3b0a16] transition-opacity hover:opacity-75 sm:gap-2 sm:text-[13px]"
              >
                All Deals <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          <div className="relative mt-4 sm:mt-6">
            <div
              ref={dealsRail.ref}
              onScroll={dealsRail.update}
              className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 sm:gap-5 lg:gap-7"
            >
              {dealProducts.map((product) => (
                <div
                  key={`deal-${product.id}`}
                  className="w-[43.5vw] min-w-[150px] max-w-[186px] shrink-0 snap-start sm:w-[232px] sm:max-w-none lg:w-[292px]"
                >
                  <ProductCard product={product} />
                </div>
              ))}
            </div>
            {(dealsRail.canLeft || dealsRail.canRight) && (
              <div className="mt-2.5 flex items-center gap-3">
                <div className="h-[2px] flex-1 overflow-hidden bg-[#e8dfd5]">
                  <div
                    className="h-full bg-[#9b2226] transition-all duration-150"
                    style={{ width: `${Math.max(24, dealsRail.progress * 100)}%` }}
                  />
                </div>
                <span className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-[#8f7f7a] sm:hidden">
                  Swipe →
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. Featured / Best Sellers Horizontal Scrollable Collection */}
      <section className="mx-auto max-w-[1380px] px-3.5 py-9 sm:px-5 sm:py-16 lg:px-8 lg:py-18">
        <div className="flex items-end justify-between gap-3 border-b border-[#e5dbd0] pb-4 sm:pb-6">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#8a6b48] sm:text-[11px]">
              Customer Favorites
            </p>
            <h2 className="mt-1 font-display text-[26px] font-medium leading-tight text-[#3b0a16] sm:mt-2 sm:text-[42px]">
              Our Best Sellers
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {displayProducts.length > 1 && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <button
                  type="button"
                  onClick={() => featuredRail.scroll('left')}
                  disabled={!featuredRail.canLeft}
                  aria-label="Scroll products left"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d8cbbd] bg-white text-[#3b0a16] transition-colors hover:border-[#3b0a16] hover:bg-[#3b0a16] hover:text-[#faf7f3] disabled:opacity-35"
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => featuredRail.scroll('right')}
                  disabled={!featuredRail.canRight}
                  aria-label="Scroll products right"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d8cbbd] bg-white text-[#3b0a16] transition-colors hover:border-[#3b0a16] hover:bg-[#3b0a16] hover:text-[#faf7f3] disabled:opacity-35"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            )}

            <Link
              to="/shop"
              className="inline-flex shrink-0 items-center gap-1 border-b border-[#3b0a16] pb-0.5 text-[11.5px] font-medium text-[#3b0a16] transition-opacity hover:opacity-75 sm:gap-2 sm:pb-1 sm:text-[13px]"
            >
              View all <ArrowRight size={13} className="sm:h-[15px] sm:w-[15px]" />
            </Link>
          </div>
        </div>

        {/* Interactive scrollable category filter tabs */}
        {activeCategories.length > 0 && (
          <div className="no-scrollbar mt-4 flex items-center gap-4 overflow-x-auto pb-1 text-[12px] sm:mt-6 sm:gap-6 sm:text-[13px]">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 transition-colors ${
                selectedCategory === 'all'
                  ? 'font-semibold text-[#3b0a16] underline underline-offset-4'
                  : 'text-[#6f5e5b] hover:text-[#3b0a16]'
              }`}
            >
              All
            </button>
            {activeCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`shrink-0 transition-colors ${
                  selectedCategory === cat.slug
                    ? 'font-semibold text-[#3b0a16] underline underline-offset-4'
                    : 'text-[#6f5e5b] hover:text-[#3b0a16]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {displayProducts.length === 0 ? (
          <div className="mt-8 border border-[#e5dbd0] bg-white px-6 py-14 text-center">
            <h3 className="font-display text-2xl text-[#3b0a16] sm:text-3xl">
              {selectedCategory === 'all' ? 'New arrivals coming soon' : 'No items in this category yet'}
            </h3>
            <p className="mt-2 text-xs text-[#6f5e5b] sm:text-sm">
              Explore our full collection or view our latest digital catalogs.
            </p>
            {selectedCategory !== 'all' ? (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="mt-5 inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-medium text-white"
              >
                Show All Products
              </button>
            ) : (
              <Link
                to="/catalogs"
                className="mt-5 inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-medium text-white"
              >
                View Digital Catalogs <ArrowRight size={14} />
              </Link>
            )}
          </div>
        ) : (
          <div className="relative mt-5 sm:mt-8">
            <div
              ref={featuredRail.ref}
              onScroll={featuredRail.update}
              className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 sm:gap-5 lg:gap-7"
            >
              {displayProducts.map((product) => (
                <div
                  key={product.id}
                  className="w-[43.5vw] min-w-[150px] max-w-[186px] shrink-0 snap-start sm:w-[232px] sm:max-w-none lg:w-[292px]"
                >
                  <ProductCard product={product} />
                </div>
              ))}
            </div>

            {(featuredRail.canLeft || featuredRail.canRight) && (
              <div className="mt-3 flex items-center justify-between gap-3 sm:mt-5">
                <div className="h-[2px] flex-1 overflow-hidden bg-[#e8dfd5]">
                  <div
                    className="h-full bg-[#3b0a16] transition-all duration-150"
                    style={{ width: `${Math.max(24, featuredRail.progress * 100)}%` }}
                  />
                </div>
                <span className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-[#8f7f7a] sm:hidden">
                  Swipe →
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 6. Compact 2-Column Mobile / 4-Column Desktop "Just For You" Grid */}
      {showPopularPicks && (
        <section className="border-t border-[#e5dbd0] bg-[#f7f2ec]">
          <div className="mx-auto max-w-[1380px] px-3.5 py-9 sm:px-5 sm:py-14 lg:px-8 lg:py-16">
            <div className="flex items-end justify-between gap-3 pb-4 sm:pb-6">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#8a6b48] sm:text-[11px]">
                  Just For You
                </p>
                <h2 className="mt-1 font-display text-[24px] font-medium leading-tight text-[#3b0a16] sm:text-[36px]">
                  {popularPicksTitle}
                </h2>
              </div>
              <Link
                to="/shop"
                className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-[#3b0a16] hover:underline sm:text-[13px]"
              >
                See more <ArrowRight size={13} />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
              {popularProducts.map((product) => (
                <ProductCard key={`grid-${product.id}`} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. Customer Love / Verified Reviews Showcase */}
      {state.reviews.length > 0 && (
        <section className="border-t border-[#e5dbd0] bg-white">
          <div className="mx-auto max-w-[1380px] px-3.5 py-10 sm:px-5 sm:py-16 lg:px-8">
            <div className="text-center">
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#8a6b48] sm:text-[11px]">
                Real Customers • Real Feedback
              </p>
              <h2 className="mt-1.5 font-display text-[28px] font-medium leading-tight text-[#3b0a16] sm:text-[40px]">
                Loved Across Pakistan
              </h2>
            </div>

            <div className="no-scrollbar mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible lg:grid-cols-3">
              {state.reviews.slice(0, 6).map((rev) => {
                const matchedProd = activeProducts.find((p) => p.handle === rev.productHandle);
                return (
                  <article
                    key={rev.id}
                    className="flex w-[80vw] max-w-[310px] shrink-0 snap-start flex-col border border-[#e8dfd5] bg-[#faf7f3] p-4 sm:w-auto sm:max-w-none sm:p-6"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StarRating rating={rev.rating} size={13} />
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#46693e]">
                          <CheckCircle2 size={12} /> Verified
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 font-display text-lg font-semibold leading-snug text-[#231518]">
                      {rev.title}
                    </h3>
                    <p className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-[#5c4c49] sm:text-[13.5px]">
                      &ldquo;{rev.comment}&rdquo;
                    </p>
                    <div className="mt-4 flex items-center justify-between border-t border-[#e5dbd0] pt-3 text-[11px]">
                      <div>
                        <p className="font-semibold text-[#3b0a16]">{rev.authorName}</p>
                        <p className="text-[#8f7f7a]">{rev.city}</p>
                      </div>
                      {matchedProd && (
                        <Link
                          to={`/product/${matchedProd.handle}`}
                          className="max-w-[130px] truncate text-[#8a6b48] underline underline-offset-2 hover:text-[#3b0a16]"
                        >
                          {matchedProd.title}
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 8. Trust Stats Bar */}
      <section className="border-t border-[#e5dbd0] bg-[#2a060f] text-[#faf7f3]">
        <div className="mx-auto grid max-w-[1380px] grid-cols-2 divide-x divide-y divide-[#faf7f3]/10 lg:grid-cols-4 lg:divide-y-0">
          {[
            {
              value: avgStoreRating > 0 ? `${avgStoreRating.toFixed(1)}/5` : '5.0/5',
              label: `Average Rating (${state.reviews.length} Reviews)`,
            },
            {
              value: `${activeProducts.length}+`,
              label: 'Curated Products in Store',
            },
            {
              value: '100%',
              label: 'Quality Checked Before Dispatch',
            },
            {
              value: '2 Ways',
              label: 'COD & JazzCash Nationwide',
            },
          ].map((stat) => (
            <div key={stat.label} className="px-4 py-6 text-center sm:py-9">
              <p className="tabular-nums font-display text-[30px] font-semibold leading-none text-[#e2be84] sm:text-[42px]">
                {stat.value}
              </p>
              <p className="mt-2 text-[10.5px] uppercase tracking-[0.14em] text-[#f1e5dc]/80 sm:text-[11px]">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 9. Brand Philosophy & Newsletter Split */}
      <section className="border-t border-[#e5dbd0] bg-[#f3ede5]">
        <div className="mx-auto grid max-w-[1380px] grid-cols-1 items-stretch lg:grid-cols-2">
          <div className="flex flex-col items-center justify-center bg-[#3b0a16] px-6 py-12 text-center text-[#faf7f3] sm:px-8 sm:py-16 lg:py-24">
            <LogoMark src={settings.logoUrl} size={116} alt={settings.brandName} />
            <p className="mt-6 font-display text-2xl font-medium uppercase tracking-[0.08em] text-[#e2be84] sm:mt-7 sm:text-3xl">
              {settings.brandName}
            </p>
            <p className="mt-1.5 text-[11px] uppercase tracking-[0.22em] text-[#dcb092] sm:mt-2 sm:text-[12px]">
              {settings.tagline}
            </p>
            {activeCatalogs.length > 0 && (
              <Link
                to="/catalogs"
                className="mt-6 inline-flex items-center gap-2 border border-[#e2be84]/50 px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#faf7f3] transition-colors hover:border-[#e2be84] hover:bg-[#e2be84] hover:text-[#2d0711] sm:mt-8 sm:px-6 sm:text-[12px]"
              >
                Explore {activeCatalogs.length} Digital Catalog{activeCatalogs.length === 1 ? '' : 's'}
                <ArrowRight size={14} />
              </Link>
            )}
          </div>

          <div className="flex flex-col justify-center px-5 py-12 sm:px-12 sm:py-16 lg:px-16">
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#8a6b48] sm:text-[11px]">
              {settings.storyEyebrow}
            </p>
            <h2 className="mt-2 font-display text-[30px] font-medium leading-[1.1] text-[#3b0a16] sm:mt-3 sm:text-[44px]">
              {settings.storyTitle}
            </h2>
            <p className="mt-4 max-w-lg text-[14px] leading-relaxed text-[#5c4c49] sm:mt-5 sm:text-[15px]">
              {settings.storyDescription}
            </p>
            <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-[#6f5e5b] sm:mt-4 sm:text-[14px]">
              {settings.storySecondary}
            </p>

            {/* Newsletter */}
            <div className="mt-8 border-t border-[#ddd1c3] pt-7 sm:mt-10 sm:pt-8">
              <p className="font-display text-2xl font-semibold text-[#3b0a16]">
                Join the Mighty Inner Circle
              </p>
              <p className="mt-1 text-[13px] text-[#6f5e5b]">
                Receive new catalog releases and seasonal offers directly.
              </p>
              {subscribed ? (
                <p className="mt-4 text-sm font-medium text-[#3e5e38]">
                  Thank you for subscribing. We look forward to sharing our next release.
                </p>
              ) : (
                <form
                  onSubmit={handleNewsletterSubmit}
                  className="mt-4 flex max-w-md flex-col gap-2.5 sm:flex-row sm:gap-3"
                >
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    aria-label="Email address for newsletter"
                    className="flex-1 border border-[#d4c6b6] bg-white px-4 py-2.5 text-sm text-[#231518] placeholder-[#8f7f7a] focus:border-[#3b0a16] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="shrink-0 bg-[#3b0a16] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] transition-colors hover:bg-[#541222]"
                  >
                    Subscribe
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 10. Pre-Footer Final CTA Banner & Guarantee Badges */}
      <section className="border-t border-[#e5dbd0] bg-[#faf7f3]">
        <div className="mx-auto max-w-4xl px-5 py-12 text-center sm:py-16">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#8a6b48] sm:text-[11px]">
            Your Next Ritual
          </p>
          <h2 className="mt-2 font-display text-[30px] font-medium leading-tight text-[#3b0a16] sm:text-[44px]">
            Ready to Elevate Your Everyday Care?
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-[13.5px] text-[#6f5e5b] sm:text-[15px]">
            Order confidently with Cash on Delivery or instant JazzCash transfer — delivered straight to your door anywhere in Pakistan.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 bg-[#3b0a16] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#faf7f3] transition-colors hover:bg-[#541222] sm:px-8 sm:py-3.5 sm:text-xs"
            >
              Shop All Products <ArrowRight size={14} />
            </Link>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-[#256948] bg-white px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#256948] transition-colors hover:bg-[#256948] hover:text-white sm:px-7 sm:py-3.5 sm:text-xs"
              >
                <MessageCircle size={15} /> Order on WhatsApp
              </a>
            )}
          </div>

          <div className="mt-9 grid grid-cols-2 gap-4 border-t border-[#e5dbd0] pt-7 sm:grid-cols-4">
            {[
              { Icon: Award, title: 'Curated Quality', sub: 'Handpicked essentials' },
              { Icon: Sparkles, title: 'Refined Packaging', sub: 'Gift-ready finish' },
              { Icon: ShieldCheck, title: 'Safe & Verified', sub: 'Checked before dispatch' },
              { Icon: Truck, title: 'COD & JazzCash', sub: 'Nationwide shipping' },
            ].map(({ Icon, title, sub }) => (
              <div key={title} className="flex flex-col items-center text-center">
                <Icon size={20} strokeWidth={1.5} className="text-[#c89b5b]" />
                <p className="mt-2 text-xs font-semibold text-[#3b0a16]">{title}</p>
                <p className="text-[11px] text-[#6f5e5b]">{sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
