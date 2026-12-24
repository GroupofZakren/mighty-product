import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Calendar, Download, ExternalLink, FileText, X } from 'lucide-react';
import type { CatalogItem } from '@/types/store';
import { useStore } from '@/context/StoreContext';
import { LogoMark } from '@/components/BrandVisuals';

const COVER_STYLES = {
  burgundy: 'from-[#3b0a16] via-[#4b101f] to-[#26060f] text-[#faf7f3]',
  amber: 'from-[#6b421c] via-[#8c5a2a] to-[#4a2b10] text-[#faf7f3]',
  emerald: 'from-[#284024] via-[#375532] to-[#1b2c18] text-[#faf7f3]',
  rose: 'from-[#75473e] via-[#8f5b51] to-[#56312a] text-[#faf7f3]',
};

function CatalogCover({ catalog }: { catalog: CatalogItem }) {
  const [failed, setFailed] = useState(false);

  if (catalog.coverUrl && !failed) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#2d0711]">
        <img
          src={catalog.coverUrl}
          alt={catalog.title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#26060f]/90 via-[#26060f]/25 to-transparent" />
        <div className="absolute bottom-5 left-5 right-5 text-[#faf7f3]">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#e2be84]">{catalog.edition}</p>
          <p className="mt-1 font-display text-2xl font-semibold leading-tight">{catalog.title}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between bg-gradient-to-br p-7 ${
        COVER_STYLES[catalog.coverTone] ?? COVER_STYLES.burgundy
      }`}
    >
      <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-[#e2be84]">
        <span>Mighty Product</span>
        <span>{catalog.edition}</span>
      </div>
      <div className="border-y border-[#e2be84]/35 py-6">
        <p className="font-display text-3xl font-medium leading-tight">{catalog.title}</p>
        <p className="mt-2 text-xs text-white/75">{catalog.category}</p>
      </div>
      <div className="tabular-nums flex items-center justify-between text-[11px] text-[#e2be84]">
        <span>{catalog.pageCount || 12} Pages</span>
        <span>{catalog.publishedOn}</span>
      </div>
    </div>
  );
}

export function CatalogsPage() {
  const { state, activeCatalogs } = useStore();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [previewCatalog, setPreviewCatalog] = useState<CatalogItem | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(activeCatalogs.map((c) => c.category).filter(Boolean)));
    return ['All', ...unique];
  }, [activeCatalogs]);

  const filtered = useMemo(
    () =>
      selectedCategory === 'All'
        ? activeCatalogs
        : activeCatalogs.filter((c) => c.category === selectedCategory),
    [activeCatalogs, selectedCategory],
  );

  const featured = filtered.find((c) => c.featured) ?? filtered[0] ?? null;
  const others = featured ? filtered.filter((c) => c.id !== featured.id) : [];

  return (
    <main className="mx-auto min-h-[70vh] max-w-[1380px] px-4 py-10 sm:px-5 sm:py-12 lg:px-8 lg:py-16">
      <div className="border-b border-[#e5dbd0] pb-8 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8a6b48]">
          Seasonal Editions &amp; Lookbooks
        </p>
        <h1 className="mt-2 font-display text-4xl font-medium text-[#3b0a16] sm:text-5xl">
          Digital Catalogs
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-[#6f5e5b]">
          Browse our latest product lookbooks, skincare guides, and gifting menus with complete
          pricing in {state.settings.currency}.
        </p>
      </div>

      {/* Category Filter */}
      {categories.length > 1 && (
        <div className="mx-auto mt-8 flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5 bg-[#f3ede5] p-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 text-xs font-medium transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#3b0a16] text-[#faf7f3]'
                  : 'text-[#5c4c49] hover:text-[#231518]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {!featured ? (
        <div className="mt-12 border border-[#e5dbd0] bg-white px-6 py-20 text-center">
          <BookOpen size={36} strokeWidth={1.2} className="mx-auto text-[#c89b5b]" />
          <h2 className="mt-4 font-display text-3xl text-[#3b0a16]">No catalogs published yet</h2>
          <p className="mt-2 text-sm text-[#6f5e5b]">
            Our next digital lookbook edition is currently being prepared.
          </p>
          <Link
            to="/shop"
            className="mt-6 inline-flex items-center gap-2 bg-[#3b0a16] px-6 py-2.5 text-xs font-semibold text-white"
          >
            Browse Products <ArrowRight size={14} />
          </Link>
        </div>
      ) : (
        <>
          {/* Featured Catalog Spotlight */}
          <section className="group mt-10 grid grid-cols-1 overflow-hidden border border-[#e5dbd0] bg-white lg:grid-cols-12">
            <div className="aspect-[4/3] lg:col-span-5 lg:aspect-auto lg:min-h-[380px]">
              <CatalogCover catalog={featured} />
            </div>
            <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#8a6b48]">
                <span>Featured Catalog</span>
                <span aria-hidden="true">·</span>
                <span>{featured.category}</span>
                {featured.publishedOn && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{featured.publishedOn}</span>
                  </>
                )}
              </div>
              <h2 className="mt-3 font-display text-3xl font-semibold text-[#3b0a16] sm:text-4xl">
                {featured.title}
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#6f5e5b]">
                {featured.description}
              </p>

              {featured.highlights.length > 0 && (
                <ul className="mt-6 space-y-2 border-t border-[#efe7dd] pt-5 text-sm text-[#3d2f2d]">
                  {featured.highlights.map((line, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c89b5b]" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPreviewCatalog(featured)}
                  className="inline-flex items-center gap-2 bg-[#3b0a16] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] transition-colors hover:bg-[#541222]"
                >
                  <BookOpen size={14} /> Open Lookbook Preview
                </button>
                {featured.fileUrl && (
                  <a
                    href={featured.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={`${featured.title}.pdf`}
                    className="inline-flex items-center gap-2 border border-[#d8cbbd] bg-white px-5 py-3 text-xs font-medium text-[#3b0a16] hover:border-[#3b0a16]"
                  >
                    <Download size={14} /> Download PDF
                  </a>
                )}
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#3b0a16] underline underline-offset-4"
                >
                  Shop Collection
                </Link>
              </div>
            </div>
          </section>

          {/* Remaining Catalog Grid */}
          {others.length > 0 && (
            <section className="mt-10 grid grid-cols-1 gap-6 sm:mt-12 sm:gap-8 md:grid-cols-2 lg:grid-cols-3">
              {others.map((catalog) => (
                <article
                  key={catalog.id}
                  className="group flex h-full flex-col overflow-hidden border border-[#e5dbd0] bg-white transition-all hover:border-[#c89b5b]"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <CatalogCover catalog={catalog} />
                  </div>
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center gap-2 text-[11px] text-[#6f5e5b]">
                      <span>{catalog.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{catalog.pageCount || 12} pages</span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl font-semibold text-[#3b0a16]">
                      {catalog.title}
                    </h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-[#6f5e5b]">
                      {catalog.description}
                    </p>
                    <div className="mt-5 flex items-center justify-between border-t border-[#efe7dd] pt-4 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#8f7f7a] tabular-nums">
                        <Calendar size={13} /> {catalog.publishedOn || catalog.edition}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewCatalog(catalog)}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#3b0a16] hover:underline"
                      >
                        Read Catalog <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          )}
        </>
      )}

      {/* Interactive Lookbook Preview Modal */}
      {previewCatalog && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-[#1c080d]/65 p-3 backdrop-blur-[2px] sm:p-4"
          onClick={() => setPreviewCatalog(null)}
          role="dialog"
          aria-modal="true"
          aria-label={previewCatalog.title}
        >
          <div
            className="animate-modal-in flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden border border-[#e5dbd0] bg-[#faf7f3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#e5dbd0] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="flex min-w-0 items-center gap-3">
                <LogoMark src={state.settings.logoUrl} size={34} />
                <div className="min-w-0">
                  <h3 className="truncate font-display text-lg font-semibold text-[#3b0a16] sm:text-xl">
                    {previewCatalog.title}
                  </h3>
                  <p className="tabular-nums text-[11px] text-[#6f5e5b]">
                    {previewCatalog.edition} · {previewCatalog.pageCount || 12} Pages
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCatalog(null)}
                aria-label="Close catalog preview"
                className="shrink-0 p-2 text-[#6f5e5b] hover:text-[#231518]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-8">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                <div className="aspect-[3/4] overflow-hidden border border-[#e5dbd0] md:col-span-5">
                  <CatalogCover catalog={previewCatalog} />
                </div>
                <div className="flex flex-col justify-between md:col-span-7">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#8a6b48]">
                      Inside This Edition
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-[#5c4c49]">
                      {previewCatalog.description}
                    </p>

                    {previewCatalog.highlights.length > 0 && (
                      <div className="mt-6 space-y-2.5 border-t border-[#e5dbd0] pt-5">
                        {previewCatalog.highlights.map((h, i) => (
                          <div key={i} className="flex items-start gap-2.5 text-sm text-[#231518]">
                            <FileText size={15} className="mt-0.5 shrink-0 text-[#c89b5b]" />
                            <span>{h}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-8 flex flex-wrap gap-3">
                    {previewCatalog.fileUrl ? (
                      <a
                        href={previewCatalog.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-white"
                      >
                        <ExternalLink size={14} /> Open Full PDF
                      </a>
                    ) : (
                      <Link
                        to="/shop"
                        onClick={() => setPreviewCatalog(null)}
                        className="inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-white"
                      >
                        Shop Items Featured <ArrowRight size={14} />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setPreviewCatalog(null)}
                      className="border border-[#d8cbbd] bg-white px-5 py-2.5 text-xs font-medium text-[#231518]"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
