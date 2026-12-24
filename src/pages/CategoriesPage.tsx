import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { ProductArtwork } from '@/components/BrandVisuals';

export function CategoriesPage() {
  const { activeCategories, activeProducts } = useStore();

  return (
    <main className="mx-auto min-h-[70vh] max-w-[1380px] px-4 py-10 sm:px-5 sm:py-12 lg:px-8 lg:py-16">
      <div className="border-b border-[#e5dbd0] pb-8 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8a6b48]">
          Curated With Intention
        </p>
        <h1 className="mt-2 font-display text-4xl font-medium text-[#3b0a16] sm:text-5xl">
          Our Collections
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-[#6f5e5b]">
          Explore thoughtfully grouped collections designed to elevate everyday routines and gifting.
        </p>
      </div>

      {activeCategories.length === 0 ? (
        <div className="mt-12 border border-[#e5dbd0] bg-white px-6 py-16 text-center">
          <h2 className="font-display text-3xl text-[#3b0a16]">No collections added yet</h2>
          <p className="mt-2 text-sm text-[#6f5e5b]">Add categories inside Store Admin Studio.</p>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-6 sm:mt-12 sm:gap-8 md:grid-cols-2 lg:grid-cols-3">
          {activeCategories.map((category, idx) => {
            const count = activeProducts.filter((p) => p.categorySlug === category.slug).length;
            const style =
              category.accentTone === 'burgundy'
                ? 'perfume'
                : category.accentTone === 'emerald'
                  ? 'mist'
                  : 'serum';
            return (
              <Link
                key={category.id}
                to={`/shop?category=${encodeURIComponent(category.slug)}`}
                className="group flex h-full flex-col overflow-hidden border border-[#e5dbd0] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c89b5b]"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#f3ede5]">
                  <ProductArtwork
                    imageUrl={category.imageUrl}
                    title={category.name}
                    subtitle={`0${idx + 1} Collection`}
                    style={style}
                    tone={category.accentTone}
                    className="transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-[#8a6b48]">
                    <span>Collection 0{idx + 1}</span>
                    <span className="tabular-nums">{count} product{count === 1 ? '' : 's'}</span>
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-semibold text-[#3b0a16] sm:text-3xl">
                    {category.name}
                  </h2>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-[#6f5e5b]">
                    {category.description}
                  </p>
                  <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#3b0a16]">
                    Explore Collection <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
