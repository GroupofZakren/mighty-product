import { Link } from 'react-router-dom';
import { Eye, Heart, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { Product } from '@/types/store';
import { useStore } from '@/context/StoreContext';
import { formatMoney } from '@/lib/shopify';
import { ProductArtwork, StarRating } from '@/components/BrandVisuals';

export function ProductCard({ product }: { product: Product }) {
  const { state, addToCart, toggleWishlist, setCartOpen, setQuickViewProduct } = useStore();
  const variant = product.variants[0];
  const isSaved = state.wishlist.includes(product.handle);

  const productReviews = state.reviews.filter((r) => r.productHandle === product.handle);
  const avgRating =
    productReviews.length > 0
      ? productReviews.reduce((sum, r) => sum + r.rating, 0) / productReviews.length
      : 0;

  const hasDiscount =
    variant?.compareAtPrice !== undefined && variant.compareAtPrice > variant.price;
  const discountPct = hasDiscount
    ? Math.round(((variant!.compareAtPrice! - variant!.price) / variant!.compareAtPrice!) * 100)
    : 0;

  return (
    <article className="group flex h-full flex-col overflow-hidden border border-[#e6dcd0] bg-white transition-all duration-300 hover:-translate-y-0.5 hover:border-[#c89b5b]/70 hover:shadow-[0_14px_34px_rgba(59,10,22,0.06)] sm:overflow-visible sm:border-0 sm:bg-transparent sm:hover:shadow-none">
      <div className="relative aspect-square overflow-hidden bg-[#f3ede5] sm:aspect-[4/5] sm:border sm:border-[#e6dcd0] sm:transition-colors sm:duration-300 sm:group-hover:border-[#c89b5b]/70">
        <Link to={`/product/${product.handle}`} className="block h-full w-full">
          <ProductArtwork
            imageUrl={product.images[0]}
            title={product.title}
            subtitle={product.variants.length > 1 ? `${product.variants.length} Options` : undefined}
            style={product.artworkStyle}
            tone={product.artworkTone}
            className="transition-transform duration-500 ease-out group-hover:scale-[1.035]"
          />
        </Link>

        {hasDiscount && (
          <span className="pointer-events-none absolute left-2 top-2 border border-[#c89b5b]/55 bg-[#3b0a16]/95 px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.12em] text-[#f3e1c9] backdrop-blur-sm sm:left-3 sm:top-3 sm:px-2.5 sm:py-1 sm:text-[9.5px]">
            Save {discountPct}%
          </span>
        )}

        <div className="absolute right-1.5 top-1.5 flex flex-col gap-1.5 sm:right-3 sm:top-3 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              const added = toggleWishlist(product.handle);
              toast.success(added ? 'Saved to wishlist' : 'Removed from wishlist');
            }}
            aria-label={isSaved ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`}
            className={`flex h-7 w-7 items-center justify-center rounded-full border bg-white/95 transition-colors sm:h-9 sm:w-9 ${
              isSaved
                ? 'border-[#3b0a16] text-[#3b0a16]'
                : 'border-[#e5dbd0] text-[#6f5e5b] hover:border-[#3b0a16] hover:text-[#3b0a16]'
            }`}
          >
            <Heart
              size={13}
              className="sm:h-[15px] sm:w-[15px]"
              fill={isSaved ? 'currentColor' : 'none'}
              strokeWidth={1.8}
            />
          </button>

          <button
            type="button"
            onClick={() => setQuickViewProduct(product)}
            aria-label={`Quick view ${product.title}`}
            className="hidden h-9 w-9 items-center justify-center rounded-full border border-[#e5dbd0] bg-white/95 text-[#6f5e5b] opacity-0 transition-all hover:border-[#3b0a16] hover:text-[#3b0a16] sm:flex md:group-hover:opacity-100"
          >
            <Eye size={15} strokeWidth={1.8} />
          </button>
        </div>

        <div className="absolute inset-x-3 bottom-3 hidden translate-y-2 opacity-0 transition-all duration-200 md:block md:group-hover:translate-y-0 md:group-hover:opacity-100">
          <button
            type="button"
            disabled={!variant?.availableForSale}
            onClick={() => {
              if (!variant) return;
              addToCart(product, variant.id, 1);
              toast.success(`Added ${product.title} to bag`);
              setCartOpen(true);
            }}
            className="flex w-full items-center justify-center gap-2 border border-[#c89b5b]/40 bg-[#3b0a16]/95 py-2.5 text-[10.5px] font-medium uppercase tracking-[0.14em] text-[#faf7f3] backdrop-blur-sm transition-colors hover:bg-[#3b0a16] disabled:opacity-50"
          >
            <Plus size={14} />
            {variant?.availableForSale ? 'Quick Add to Bag' : 'Out of Stock'}
          </button>
        </div>

        {!variant?.availableForSale && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#231518]/80 py-1 text-center text-[9px] font-medium uppercase tracking-[0.14em] text-[#faf7f3] sm:hidden">
            Sold out
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col px-3 pb-3 pt-2.5 sm:mt-4 sm:p-0">
        <div className="flex items-center justify-between gap-1 text-[9px] text-[#8a6b48] sm:gap-2 sm:text-[10px]">
          <span className="truncate font-medium uppercase tracking-[0.16em]">
            {product.productType}
          </span>
          {productReviews.length > 0 && (
            <span className="hidden shrink-0 items-center gap-1 text-[#6f5e5b] sm:inline-flex">
              <StarRating rating={avgRating} size={11} />
              <span className="tabular-nums text-[10px]">({productReviews.length})</span>
            </span>
          )}
        </div>

        <Link
          to={`/product/${product.handle}`}
          className="mt-1 line-clamp-2 font-display text-[17px] font-semibold leading-[1.18] tracking-[-0.01em] text-[#231518] transition-colors hover:text-[#3b0a16] sm:mt-1.5 sm:line-clamp-none sm:text-[22px] sm:leading-[1.16]"
        >
          {product.title}
        </Link>

        {productReviews.length > 0 && (
          <div className="mt-1 flex items-center gap-1 sm:hidden">
            <StarRating rating={avgRating} size={10} />
            <span className="tabular-nums text-[9px] text-[#8f7f7a]">({productReviews.length})</span>
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 border-t border-[#f0e8de] pt-2.5 sm:gap-3 sm:border-[#e6dcd0]/70 sm:pt-3">
          <div className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
            <span className="tabular-nums truncate text-[13.5px] font-semibold leading-tight tracking-[0.01em] text-[#3b0a16] sm:text-[15.5px]">
              {formatMoney(variant?.price ?? 0, state.settings.currency)}
            </span>
            {hasDiscount && (
              <span className="tabular-nums text-[10px] leading-tight text-[#9a8b84] line-through sm:text-[12px]">
                {formatMoney(variant!.compareAtPrice!, state.settings.currency)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!variant?.availableForSale}
            onClick={() => {
              if (!variant) return;
              addToCart(product, variant.id, 1);
              toast.success(`Added ${product.title} to bag`);
            }}
            aria-label={`Add ${product.title} to bag`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#c89b5b]/45 bg-[#3b0a16] text-[#faf7f3] transition-colors hover:bg-[#541222] active:scale-95 disabled:opacity-40 sm:hidden"
          >
            <Plus size={14} strokeWidth={2} />
          </button>

          <button
            type="button"
            disabled={!variant?.availableForSale}
            onClick={() => {
              if (!variant) return;
              addToCart(product, variant.id, 1);
              toast.success(`Added ${product.title} to bag`);
            }}
            className="hidden shrink-0 items-center gap-1 border-b border-[#c89b5b] pb-0.5 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[#3b0a16] transition-opacity hover:opacity-75 disabled:opacity-40 sm:inline-flex"
          >
            {variant?.availableForSale ? 'Add to bag' : 'Sold out'}
          </button>
        </div>
      </div>
    </article>
  );
}
