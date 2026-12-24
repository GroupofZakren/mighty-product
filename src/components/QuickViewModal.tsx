import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Heart, Minus, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { useStore } from '@/context/StoreContext';
import { formatMoney } from '@/lib/shopify';
import { ProductArtwork, StarRating } from '@/components/BrandVisuals';

export function QuickViewModal() {
  const {
    state,
    enabledPaymentMethods,
    quickViewProduct,
    setQuickViewProduct,
    addToCart,
    setCartOpen,
    toggleWishlist,
  } = useStore();
  const navigate = useNavigate();

  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (quickViewProduct) {
      setSelectedVariantId(quickViewProduct.variants[0]?.id ?? '');
      setQuantity(1);
    }
  }, [quickViewProduct]);

  if (!quickViewProduct) return null;

  const variant =
    quickViewProduct.variants.find((v) => v.id === selectedVariantId) ??
    quickViewProduct.variants[0];
  const isSaved = state.wishlist.includes(quickViewProduct.handle);
  const reviews = state.reviews.filter((r) => r.productHandle === quickViewProduct.handle);
  const avgRating =
    reviews.length > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-[#1c080d]/60 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view: ${quickViewProduct.title}`}
      onClick={() => setQuickViewProduct(null)}
    >
      <div
        className="animate-modal-in relative grid max-h-[92vh] w-full max-w-4xl grid-cols-1 overflow-y-auto border border-[#e5dbd0] bg-[#faf7f3] shadow-2xl md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setQuickViewProduct(null)}
          aria-label="Close quick view"
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-[#e5dbd0] bg-white text-[#231518] hover:border-[#3b0a16] sm:right-4 sm:top-4"
        >
          <X size={17} />
        </button>

        <div className="aspect-square bg-[#f3ede5] sm:aspect-[4/4] md:aspect-auto md:min-h-[460px]">
          <ProductArtwork
            imageUrl={quickViewProduct.images[0]}
            title={quickViewProduct.title}
            subtitle={quickViewProduct.subtitle}
            style={quickViewProduct.artworkStyle}
            tone={quickViewProduct.artworkTone}
          />
        </div>

        <div className="flex flex-col justify-between p-5 sm:p-8">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#8a6b48]">
              {quickViewProduct.productType}
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold leading-tight text-[#3b0a16] sm:text-3xl">
              {quickViewProduct.title}
            </h2>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#6f5e5b]">
              {reviews.length > 0 && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <StarRating rating={avgRating} size={13} />
                    <span className="tabular-nums">{reviews.length} reviews</span>
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{variant?.availableForSale ? 'In stock' : 'Out of stock'}</span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
              <span className="tabular-nums text-2xl font-semibold text-[#3b0a16]">
                {formatMoney(variant?.price ?? 0, state.settings.currency)}
              </span>
              {variant?.compareAtPrice && variant.compareAtPrice > variant.price && (
                <span className="tabular-nums text-sm text-[#8f7f7a] line-through">
                  {formatMoney(variant.compareAtPrice, state.settings.currency)}
                </span>
              )}
            </div>

            <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[#6f5e5b]">
              {quickViewProduct.description}
            </p>

            {quickViewProduct.variants.length > 1 && (
              <div className="mt-5">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#6f5e5b]">
                  Select Option
                </p>
                <div className="flex flex-wrap gap-2">
                  {quickViewProduct.variants.map((v) => {
                    const active = v.id === variant?.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`border px-3.5 py-2 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#3b0a16] bg-[#3b0a16] text-[#faf7f3]'
                            : 'border-[#d8cbbd] bg-white text-[#231518] hover:border-[#3b0a16]'
                        }`}
                      >
                        {v.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center gap-3">
              <div className="inline-flex items-center border border-[#d8cbbd] bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-10 w-10 items-center justify-center hover:bg-[#f3ede5]"
                  aria-label="Decrease quantity"
                >
                  <Minus size={14} />
                </button>
                <span className="tabular-nums w-9 text-center text-sm font-medium">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                  className="flex h-10 w-10 items-center justify-center hover:bg-[#f3ede5]"
                  aria-label="Increase quantity"
                >
                  <Plus size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const added = toggleWishlist(quickViewProduct.handle);
                  toast.success(added ? 'Saved to wishlist' : 'Removed from wishlist');
                }}
                aria-label="Toggle wishlist"
                className={`flex h-10 w-10 items-center justify-center border transition-colors ${
                  isSaved
                    ? 'border-[#3b0a16] bg-[#3b0a16] text-white'
                    : 'border-[#d8cbbd] bg-white text-[#231518] hover:border-[#3b0a16]'
                }`}
              >
                <Heart size={16} fill={isSaved ? 'currentColor' : 'none'} />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-[#6f5e5b]">
              {enabledPaymentMethods.map((method) => (
                <span key={method.id} className="inline-flex items-center gap-1">
                  <Check size={13} className="text-[#46693e]" /> {method.name}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              disabled={!variant?.availableForSale}
              onClick={() => {
                if (!variant) return;
                addToCart(quickViewProduct, variant.id, quantity);
                setQuickViewProduct(null);
                setCartOpen(true);
                toast.success(`Added ${quickViewProduct.title} to bag`);
              }}
              className="w-full bg-[#3b0a16] py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] transition-colors hover:bg-[#541222] disabled:opacity-50"
            >
              Add to Shopping Bag
            </button>
            <Link
              to={`/product/${quickViewProduct.handle}`}
              onClick={() => {
                setQuickViewProduct(null);
                navigate(`/product/${quickViewProduct.handle}`);
              }}
              className="inline-flex w-full items-center justify-center gap-2 border border-[#d8cbbd] bg-white py-2.5 text-xs font-medium text-[#3b0a16] transition-colors hover:border-[#3b0a16]"
            >
              View Full Product Details <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
