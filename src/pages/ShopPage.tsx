import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { ProductCard } from '@/components/ProductCard';

export function ShopPage() {
  const { state, activeProducts, activeCategories, shopifyStatus, syncShopify } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialQ = searchParams.get('q') ?? '';
  const initialCategory = searchParams.get('category') ?? 'all';
  const [query, setQuery] = useState(initialQ);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price-asc' | 'price-desc'>('featured');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);

  const filteredProducts = useMemo(() => {
    const min = minPrice.trim() !== '' ? Number(minPrice) : null;
    const max = maxPrice.trim() !== '' ? Number(maxPrice) : null;
    const q = query.trim().toLowerCase();

    const matches = activeProducts.filter((product) => {
      if (selectedCategory !== 'all') {
        const matchesCat =
          product.categorySlug === selectedCategory ||
          product.tags.some((t) => t.toLowerCase() === selectedCategory.toLowerCase());
        if (!matchesCat) return false;
      }

      if (q) {
        const haystack =
          `${product.title} ${product.subtitle} ${product.description} ${product.productType} ${product.tags.join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      const basePrice = product.variants[0]?.price ?? 0;
      if (min !== null && !Number.isNaN(min) && basePrice < min) return false;
      if (max !== null && !Number.isNaN(max) && basePrice > max) return false;

      if (inStockOnly && !product.variants.some((v) => v.availableForSale)) return false;
      return true;
    });

    return [...matches].sort((a, b) => {
      const priceA = a.variants[0]?.price ?? 0;
      const priceB = b.variants[0]?.price ?? 0;
      if (sortBy === 'price-asc') return priceA - priceB;
      if (sortBy === 'price-desc') return priceB - priceA;
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      return Number(b.featured) - Number(a.featured);
    });
  }, [activeProducts, selectedCategory, query, minPrice, maxPrice, inStockOnly, sortBy]);

  const handleCategoryChange = (slug: string) => {
    setSelectedCategory(slug);
    const next = new URLSearchParams(searchParams);
    if (slug === 'all') next.delete('category');
    else next.set('category', slug);
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setQuery('');
    setSelectedCategory('all');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSortBy('featured');
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedCategory !== 'all' ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    inStockOnly;

  return (
    <main className="mx-auto min-h-[70vh] max-w-[1380px] px-4 py-10 sm:px-5 sm:py-12 lg:px-8 lg:py-16">
      {/* Header */}
      <div className="border-b border-[#e5dbd0] pb-8 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8a6b48]">
          The Mighty Collection
        </p>
        <h1 className="mt-2 font-display text-4xl font-medium text-[#3b0a16] sm:text-5xl">
          Shop All Products
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-[#6f5e5b]">
          Explore curated skincare, signature fragrances, and keepsake rituals with Cash on Delivery
          and JazzCash across Pakistan.
        </p>
      </div>

      {/* Category Filter Tabs */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex max-w-full flex-wrap items-center gap-1.5 bg-[#f3ede5] p-1">
          <button
            type="button"
            onClick={() => handleCategoryChange('all')}
            className={`px-3.5 py-2 text-xs font-medium transition-colors sm:px-4 ${
              selectedCategory === 'all'
                ? 'bg-[#3b0a16] text-[#faf7f3]'
                : 'text-[#5c4c49] hover:text-[#231518]'
            }`}
          >
            All Products
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryChange(cat.slug)}
              className={`px-3.5 py-2 text-xs font-medium transition-colors sm:px-4 ${
                selectedCategory === cat.slug
                  ? 'bg-[#3b0a16] text-[#faf7f3]'
                  : 'text-[#5c4c49] hover:text-[#231518]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void syncShopify()}
          disabled={shopifyStatus.syncing}
          className="inline-flex items-center gap-2 border border-[#d8cbbd] bg-white px-3.5 py-2 text-xs font-medium text-[#3b0a16] transition-colors hover:border-[#3b0a16] disabled:opacity-60"
        >
          <RefreshCw size={13} className={shopifyStatus.syncing ? 'animate-spin' : ''} />
          {shopifyStatus.syncing ? 'Syncing Store...' : 'Refresh Catalog'}
        </button>
      </div>

      {/* Search, Sort & Price Filter Toolbar */}
      <div className="mt-5 grid grid-cols-1 gap-3 border border-[#e5dbd0] bg-white p-3.5 sm:grid-cols-2 sm:p-4 md:grid-cols-12 md:items-center">
        <div className="relative sm:col-span-2 md:col-span-4">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8f7f7a]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, notes, types..."
            aria-label="Search products"
            className="w-full border border-[#e5dbd0] bg-[#faf7f3] py-2 pl-9 pr-3 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <input
            type="number"
            min="0"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder={`Min ${state.settings.currency}`}
            aria-label="Minimum price"
            className="tabular-nums w-full border border-[#e5dbd0] bg-[#faf7f3] px-3 py-2 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <input
            type="number"
            min="0"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder={`Max ${state.settings.currency}`}
            aria-label="Maximum price"
            className="tabular-nums w-full border border-[#e5dbd0] bg-[#faf7f3] px-3 py-2 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort products"
            className="w-full border border-[#e5dbd0] bg-[#faf7f3] px-3 py-2 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
          >
            <option value="featured">Featured</option>
            <option value="newest">Newest Arrivals</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>

        <label className="flex cursor-pointer items-center justify-center gap-2 text-xs font-medium text-[#3b0a16] md:col-span-2">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="accent-[#3b0a16]"
          />
          In stock only
        </label>
      </div>

      {/* Results count & Clear button */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6f5e5b]">
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal size={13} />
          <span className="tabular-nums">
            Showing {filteredProducts.length} of {activeProducts.length} products
          </span>
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 font-medium text-[#3b0a16] hover:underline"
          >
            <X size={13} /> Clear filters
          </button>
        )}
      </div>

      {/* Grid */}
      {filteredProducts.length === 0 ? (
        <div className="mt-10 border border-[#e5dbd0] bg-white px-6 py-20 text-center">
          <h2 className="font-display text-3xl text-[#3b0a16]">No matching products found</h2>
          <p className="mt-2 text-sm text-[#6f5e5b]">
            Try adjusting your search keywords or clearing price filters.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-6 bg-[#3b0a16] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#541222]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-x-7 sm:gap-y-12 lg:grid-cols-3">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
}
