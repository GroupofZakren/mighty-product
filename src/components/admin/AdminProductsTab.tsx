import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Product, ProductArtworkStyle, ProductVariant } from '@/types/store';
import { useStore } from '@/context/StoreContext';
import {
  formatMoney,
  parseVideoEmbed,
  readFileAsCompressedDataUrl,
  slugify,
} from '@/lib/shopify';
import { ProductArtwork } from '@/components/BrandVisuals';
import { ConfirmDialog } from '@/components/ConfirmDialog';

const DISCOUNT_PRESETS = [0, 10, 15, 20, 25, 30, 40, 50];

function clampDiscountPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(90, Math.max(0, Math.round(value)));
}

function getBasePrice(v: ProductVariant): number {
  return v.compareAtPrice !== undefined && v.compareAtPrice > v.price
    ? v.compareAtPrice
    : v.price;
}

function deriveVariantDiscountPct(v?: ProductVariant): number {
  if (!v || !v.compareAtPrice || v.compareAtPrice <= v.price) return 0;
  return clampDiscountPct(((v.compareAtPrice - v.price) / v.compareAtPrice) * 100);
}

function getProductDiscountPct(product: Product): number {
  if (typeof product.dealDiscountPercent === 'number' && product.dealDiscountPercent > 0) {
    return clampDiscountPct(product.dealDiscountPercent);
  }
  return deriveVariantDiscountPct(product.variants[0]);
}

function applyDiscountToVariants(variants: ProductVariant[], pct: number): ProductVariant[] {
  const safePct = clampDiscountPct(pct);
  return variants.map((v) => {
    const base = getBasePrice(v);
    if (safePct === 0) {
      return { ...v, price: base, compareAtPrice: undefined };
    }
    return {
      ...v,
      compareAtPrice: base,
      price: Math.max(1, Math.round(base * (1 - safePct / 100))),
    };
  });
}

function applyDiscountToProduct(product: Product, pct: number): Product {
  const safePct = clampDiscountPct(pct);
  return {
    ...product,
    specialDeal: safePct > 0 ? true : product.specialDeal,
    dealDiscountPercent: safePct > 0 ? safePct : undefined,
    variants: applyDiscountToVariants(product.variants, safePct),
  };
}

function createBlankProduct(categorySlug: string): Product {
  return {
    id: '',
    handle: '',
    title: '',
    subtitle: '',
    productType: 'Essentials',
    categorySlug: categorySlug || 'skincare',
    description: '',
    highlights: ['Thoughtfully crafted quality guarantee'],
    specs: [{ label: 'Origin', value: 'Mighty Product Collection' }],
    tags: ['new-arrivals'],
    images: [],
    videos: [],
    artworkStyle: 'serum',
    artworkTone: 'amber',
    variants: [
      {
        id: `v-${Date.now()}`,
        title: 'Standard',
        sku: 'MP-NEW-01',
        price: 1950,
        stock: 20,
        availableForSale: true,
      },
    ],
    featured: true,
    specialDeal: false,
    popularPick: false,
    active: true,
    source: 'local',
    createdAt: new Date().toISOString(),
  };
}

export function AdminProductsTab() {
  const {
    state,
    shopifyStatus,
    syncShopify,
    upsertProduct,
    deleteProduct,
    uploadProductVideo,
    updateSettings,
  } = useStore();
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [highlightsText, setHighlightsText] = useState('');
  const [specsText, setSpecsText] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [dealsTitle, setDealsTitle] = useState(
    state.settings.specialDealsTitle || 'Special Deals & Savings',
  );
  const [popularTitle, setPopularTitle] = useState(
    state.settings.popularPicksTitle || 'Popular Picks',
  );
  const [bulkDealPct, setBulkDealPct] = useState<string>('20');
  const [rowDealDrafts, setRowDealDrafts] = useState<Record<string, string>>({});

  const dealsEnabled = state.settings.specialDealsEnabled !== false;
  const popularEnabled = state.settings.popularPicksEnabled !== false;

  const openEditor = (product: Product) => {
    const detectedPct = getProductDiscountPct(product);
    setEditing({
      ...product,
      dealDiscountPercent: detectedPct > 0 ? detectedPct : undefined,
      images: [...product.images.filter(Boolean)],
      videos: [...(product.videos ?? []).filter(Boolean)],
      variants: product.variants.map((v) => ({ ...v })),
    });
    setHighlightsText(product.highlights.join('\n'));
    setSpecsText(product.specs.map((s) => `${s.label}: ${s.value}`).join('\n'));
    setImageUrlInput('');
    setVideoUrlInput('');
  };

  const handleMultiImageUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !editing) return;
    setUploadingImages(true);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(fileList)) {
        const dataUrl = await readFileAsCompressedDataUrl(file, 960, 0.82);
        uploaded.push(dataUrl);
      }
      setEditing((prev) =>
        prev ? { ...prev, images: [...prev.images.filter(Boolean), ...uploaded] } : prev,
      );
      toast.success(
        uploaded.length === 1
          ? 'Photo added to product gallery'
          : `${uploaded.length} photos added to product gallery`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleAddImageUrl = () => {
    if (!editing) return;
    const url = imageUrlInput.trim();
    if (!url) return;
    setEditing({ ...editing, images: [...editing.images.filter(Boolean), url] });
    setImageUrlInput('');
    toast.success('Photo URL added');
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const target = idx + dir;
    if (target < 0 || target >= editing.images.length) return;
    const next = [...editing.images];
    [next[idx], next[target]] = [next[target], next[idx]];
    setEditing({ ...editing, images: next });
  };

  const setAsCover = (idx: number) => {
    if (!editing || idx === 0) return;
    const next = [...editing.images];
    const [chosen] = next.splice(idx, 1);
    next.unshift(chosen);
    setEditing({ ...editing, images: next });
    toast.success('Cover photo updated');
  };

  const removeImage = (idx: number) => {
    if (!editing) return;
    setEditing({ ...editing, images: editing.images.filter((_, i) => i !== idx) });
  };

  const handleVideoFileUpload = async (file: File | undefined) => {
    if (!file || !editing) return;
    setUploadingVideo(true);
    try {
      const url = await uploadProductVideo(file);
      setEditing((prev) =>
        prev ? { ...prev, videos: [...(prev.videos ?? []).filter(Boolean), url] } : prev,
      );
      toast.success('Video uploaded to product gallery');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Video upload failed');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleAddVideoUrl = () => {
    if (!editing) return;
    const url = videoUrlInput.trim();
    if (!url) return;
    if (!parseVideoEmbed(url)) {
      toast.error('Please paste a valid YouTube, Vimeo, or direct https:// video URL.');
      return;
    }
    setEditing({
      ...editing,
      videos: [...(editing.videos ?? []).filter(Boolean), url],
    });
    setVideoUrlInput('');
    toast.success('Video link added');
  };

  const moveVideo = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const list = [...(editing.videos ?? [])];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    setEditing({ ...editing, videos: list });
  };

  const removeVideo = (idx: number) => {
    if (!editing) return;
    setEditing({ ...editing, videos: (editing.videos ?? []).filter((_, i) => i !== idx) });
  };

  const updateVariant = (idx: number, patch: Partial<ProductVariant>) => {
    if (!editing) return;
    const next = editing.variants.map((v, i) => (i === idx ? { ...v, ...patch } : v));
    const derivedPct = deriveVariantDiscountPct(next[0]);
    setEditing({
      ...editing,
      variants: next,
      dealDiscountPercent: derivedPct > 0 ? derivedPct : undefined,
    });
  };

  const handleEditorDiscountChange = (pct: number) => {
    if (!editing) return;
    const safePct = clampDiscountPct(pct);
    setEditing({
      ...editing,
      specialDeal: safePct > 0 ? true : editing.specialDeal,
      dealDiscountPercent: safePct > 0 ? safePct : undefined,
      variants: applyDiscountToVariants(editing.variants, safePct),
    });
  };

  const handleBulkApplyDealsDiscount = () => {
    const safePct = clampDiscountPct(Number(bulkDealPct));
    const dealItems = state.localProducts.filter((p) => p.specialDeal);
    if (dealItems.length === 0) {
      toast.error('Mark at least one product as "Deal" first.');
      return;
    }
    for (const item of dealItems) {
      upsertProduct(applyDiscountToProduct(item, safePct));
    }
    setRowDealDrafts({});
    toast.success(
      safePct > 0
        ? `Applied ${safePct}% OFF to ${dealItems.length} deal product${dealItems.length === 1 ? '' : 's'}`
        : `Cleared discounts on ${dealItems.length} deal product${dealItems.length === 1 ? '' : 's'}`,
    );
  };

  const handleApplyRowDiscount = (product: Product, rawVal: string) => {
    const parsed = rawVal.trim() === '' ? 0 : Number(rawVal);
    const safePct = clampDiscountPct(parsed);
    const updated = applyDiscountToProduct(product, safePct);
    upsertProduct(updated);
    setRowDealDrafts((prev) => {
      const next = { ...prev };
      delete next[product.id];
      return next;
    });
    toast.success(
      safePct > 0
        ? `${product.title}: set to ${safePct}% OFF`
        : `${product.title}: discount removed`,
    );
  };

  const handleQuickToggle = (product: Product, field: 'featured' | 'specialDeal' | 'popularPick') => {
    const nextVal = !product[field];
    upsertProduct({ ...product, [field]: nextVal });
    const label =
      field === 'specialDeal'
        ? 'Special Deals'
        : field === 'popularPick'
          ? 'Popular Picks'
          : 'Best Sellers';
    toast.success(
      nextVal ? `Added "${product.title}" to ${label}` : `Removed "${product.title}" from ${label}`,
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) {
      toast.error('Product title is required.');
      return;
    }

    const highlights = highlightsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const specs = specsText
      .split('\n')
      .map((line) => {
        const idx = line.indexOf(':');
        if (idx === -1) return null;
        return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      })
      .filter((s): s is { label: string; value: string } => Boolean(s && s.label && s.value));

    const extraUrl = imageUrlInput.trim();
    const images = extraUrl
      ? [...editing.images.filter(Boolean), extraUrl]
      : editing.images.filter(Boolean);

    const normalizedVariants = editing.variants.map((v) => ({
      ...v,
      price: Math.max(0, Number(v.price) || 0),
      compareAtPrice:
        v.compareAtPrice !== undefined && Number(v.compareAtPrice) > 0
          ? Number(v.compareAtPrice)
          : undefined,
      stock: Math.max(0, Number(v.stock) || 0),
      availableForSale: v.availableForSale && Number(v.stock) >= 0,
    }));
    const computedPct = deriveVariantDiscountPct(normalizedVariants[0]);

    const extraVideoUrl = videoUrlInput.trim();
    const rawVideos = [...(editing.videos ?? []).filter(Boolean)];
    if (extraVideoUrl && parseVideoEmbed(extraVideoUrl)) {
      rawVideos.push(extraVideoUrl);
    }

    const saved: Product = {
      ...editing,
      id: editing.id || `prod-${Date.now()}`,
      handle: editing.handle.trim() || slugify(editing.title),
      title: editing.title.trim(),
      subtitle: editing.subtitle.trim() || editing.productType,
      productType: editing.productType.trim() || 'Essentials',
      highlights,
      specs,
      images,
      videos: rawVideos,
      dealDiscountPercent: computedPct > 0 ? computedPct : undefined,
      variants: normalizedVariants,
    };

    upsertProduct(saved);
    toast.success(`${saved.title} saved (${saved.images.length} photo${saved.images.length === 1 ? '' : 's'})`);
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5dbd0] pb-4">
        <div className="min-w-0">
          <h2 className="font-display text-3xl font-semibold text-[#3b0a16]">Products Manager</h2>
          <p className="mt-1 text-sm text-[#6f5e5b]">{shopifyStatus.message}</p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={shopifyStatus.syncing}
            onClick={() => void syncShopify()}
            className="inline-flex items-center gap-2 border border-[#d8cbbd] bg-white px-4 py-2.5 text-xs font-medium text-[#3b0a16] hover:border-[#3b0a16] disabled:opacity-50"
          >
            <RefreshCw size={13} className={shopifyStatus.syncing ? 'animate-spin' : ''} />
            Sync Shopify
          </button>

          <button
            type="button"
            onClick={() => openEditor(createBlankProduct(state.categories[0]?.slug ?? 'skincare'))}
            className="inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] hover:bg-[#541222]"
          >
            <Plus size={14} /> Add Product
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border border-[#e5dbd0] bg-white p-4 sm:p-5 md:grid-cols-2">
        <div className="space-y-2.5 border border-[#efe7dd] bg-[#faf7f3] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#9b2226]">
              <Tag size={13} /> Special Deals &amp; Savings
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#231518]">
              <input
                type="checkbox"
                checked={dealsEnabled}
                onChange={(e) => {
                  updateSettings({ specialDealsEnabled: e.target.checked });
                  toast.success(
                    e.target.checked
                      ? 'Special Deals section enabled'
                      : 'Special Deals section hidden',
                  );
                }}
                className="accent-[#3b0a16]"
              />
              Show on Home
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={dealsTitle}
              onChange={(e) => setDealsTitle(e.target.value)}
              placeholder="Section title"
              className="min-w-0 flex-1 border border-[#d8cbbd] bg-white px-3 py-1.5 text-xs focus:border-[#3b0a16] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                updateSettings({
                  specialDealsTitle: dealsTitle.trim() || 'Special Deals & Savings',
                });
                toast.success('Special Deals title updated');
              }}
              className="shrink-0 bg-[#3b0a16] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#541222]"
            >
              Save
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-[#efe7dd] pt-2.5">
            <span className="text-[11px] font-medium text-[#6f5e5b]">Set % OFF for all deals:</span>
            <div className="flex items-center border border-[#d8cbbd] bg-white">
              <input
                type="number"
                min={0}
                max={90}
                value={bulkDealPct}
                onChange={(e) => setBulkDealPct(e.target.value)}
                className="tabular-nums w-14 px-2 py-1 text-xs focus:outline-none"
                aria-label="Bulk deal discount percent"
              />
              <span className="border-l border-[#efe7dd] bg-[#faf7f3] px-1.5 py-1 text-[10px] font-semibold text-[#9b2226]">
                %
              </span>
            </div>
            <button
              type="button"
              onClick={handleBulkApplyDealsDiscount}
              className="border border-[#9b2226] bg-[#9b2226] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#7f1d1d]"
            >
              Apply % to Deals
            </button>
          </div>
          <p className="text-[10.5px] text-[#6f5e5b]">
            Tap <strong>Deal</strong> on any product below to feature it here and customize its exact % off.
          </p>
        </div>

        <div className="space-y-2.5 border border-[#efe7dd] bg-[#faf7f3] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#3b0a16]">
              <Sparkles size={13} /> Popular Picks
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#231518]">
              <input
                type="checkbox"
                checked={popularEnabled}
                onChange={(e) => {
                  updateSettings({ popularPicksEnabled: e.target.checked });
                  toast.success(
                    e.target.checked
                      ? 'Popular Picks section enabled'
                      : 'Popular Picks section hidden',
                  );
                }}
                className="accent-[#3b0a16]"
              />
              Show on Home
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={popularTitle}
              onChange={(e) => setPopularTitle(e.target.value)}
              placeholder="Section title"
              className="min-w-0 flex-1 border border-[#d8cbbd] bg-white px-3 py-1.5 text-xs focus:border-[#3b0a16] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                updateSettings({
                  popularPicksTitle: popularTitle.trim() || 'Popular Picks',
                });
                toast.success('Popular Picks title updated');
              }}
              className="shrink-0 bg-[#3b0a16] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#541222]"
            >
              Save
            </button>
          </div>
          <p className="text-[10.5px] text-[#6f5e5b]">
            Tap <strong>Popular</strong> on any product below to feature it here. (Auto-shows top items if none selected.)
          </p>
        </div>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="space-y-5 border border-[#c89b5b] bg-white p-4 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#efe7dd] pb-3">
            <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">
              {editing.id ? `Edit: ${editing.title}` : 'Add New Product'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1 text-[#6f5e5b] hover:text-[#231518]"
              aria-label="Close product editor"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium text-[#231518]">
              Product Title *
              <input
                type="text"
                required
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Subtitle / Benefit
              <input
                type="text"
                value={editing.subtitle}
                onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                placeholder="e.g. Radiance & Deep Hydration"
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Product Type
              <input
                type="text"
                value={editing.productType}
                onChange={(e) => setEditing({ ...editing, productType: e.target.value })}
                placeholder="e.g. Facial Serum, Perfume"
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Category
              <select
                value={editing.categorySlug}
                onChange={(e) => setEditing({ ...editing, categorySlug: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              >
                {state.categories.map((c) => (
                  <option key={c.id} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Fallback Studio Style (if no photo uploaded)
              <select
                value={editing.artworkStyle}
                onChange={(e) =>
                  setEditing({ ...editing, artworkStyle: e.target.value as ProductArtworkStyle })
                }
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              >
                <option value="serum">Dropper Serum Bottle</option>
                <option value="perfume">Perfume Flacon</option>
                <option value="mist">Botanical Spray Mist</option>
                <option value="cream">Frosted Cream Jar</option>
                <option value="candle">Apothecary Candle</option>
                <option value="box">Ribbon Gift Coffret</option>
              </select>
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Fallback Studio Palette
              <select
                value={editing.artworkTone}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    artworkTone: e.target.value as Product['artworkTone'],
                  })
                }
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              >
                <option value="amber">Warm Amber</option>
                <option value="burgundy">Deep Burgundy</option>
                <option value="emerald">Botanical Emerald</option>
                <option value="rose">Antique Rose</option>
                <option value="travertine">Soft Travertine</option>
              </select>
            </label>

            <div className="space-y-3 border border-[#e5dbd0] bg-[#faf7f3] p-4 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#3b0a16]">
                    Product Photos Gallery ({editing.images.length})
                  </p>
                  <p className="text-[11px] text-[#6f5e5b]">
                    Upload multiple photos or add URLs. The first photo is used as the main cover image.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 bg-[#3b0a16] px-4 py-2 text-xs font-medium text-white hover:bg-[#541222]">
                  <Upload size={14} />
                  {uploadingImages ? 'Uploading...' : 'Upload Photos (Multiple)'}
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingImages}
                    onChange={(e) => {
                      void handleMultiImageUpload(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImageUrl();
                    }
                  }}
                  placeholder="Paste photo URL (https://...) and click Add Photo"
                  className="min-w-0 flex-1 border border-[#d8cbbd] bg-white px-3 py-2 text-xs focus:border-[#3b0a16] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="inline-flex items-center gap-1.5 border border-[#3b0a16] bg-white px-3.5 py-2 text-xs font-medium text-[#3b0a16] hover:bg-[#f3ede5]"
                >
                  <ImagePlus size={14} /> Add Photo
                </button>
              </div>

              {editing.images.length > 0 && (
                <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4 md:grid-cols-5">
                  {editing.images.map((imgUrl, idx) => (
                    <div
                      key={`${imgUrl.slice(0, 28)}-${idx}`}
                      className={`group relative overflow-hidden border bg-white ${
                        idx === 0 ? 'border-[#c89b5b] ring-1 ring-[#c89b5b]' : 'border-[#d8cbbd]'
                      }`}
                    >
                      <div className="aspect-square overflow-hidden bg-[#f3ede5]">
                        <img
                          src={imgUrl}
                          alt={`Product photo ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      {idx === 0 && (
                        <span className="absolute left-1.5 top-1.5 bg-[#3b0a16] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.06em] text-[#e2be84]">
                          Cover
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/95 text-[#9b2226] shadow-sm hover:bg-[#9b2226] hover:text-white"
                      >
                        <X size={12} />
                      </button>

                      <div className="flex items-center justify-between border-t border-[#efe7dd] bg-white px-1.5 py-1">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveImage(idx, -1)}
                            aria-label="Move left"
                            className="p-0.5 text-[#3b0a16] disabled:opacity-25"
                          >
                            <ChevronLeft size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === editing.images.length - 1}
                            onClick={() => moveImage(idx, 1)}
                            aria-label="Move right"
                            className="p-0.5 text-[#3b0a16] disabled:opacity-25"
                          >
                            <ChevronRight size={13} />
                          </button>
                        </div>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => setAsCover(idx)}
                            className="text-[9.5px] font-semibold text-[#8a6b48] hover:text-[#3b0a16]"
                          >
                            Set Cover
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3 border border-[#e5dbd0] bg-[#faf7f3] p-4 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#3b0a16]">
                    <Film size={14} /> Product Videos ({editing.videos?.length ?? 0})
                  </p>
                  <p className="text-[11px] text-[#6f5e5b]">
                    Upload an MP4/WebM/MOV video (up to 25 MB) or paste a YouTube, Vimeo, or direct video link.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 bg-[#3b0a16] px-4 py-2 text-xs font-medium text-white hover:bg-[#541222]">
                  <Upload size={14} />
                  {uploadingVideo ? 'Uploading Video...' : 'Upload Video File'}
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    disabled={uploadingVideo}
                    onChange={(e) => {
                      void handleVideoFileUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={videoUrlInput}
                  onChange={(e) => setVideoUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddVideoUrl();
                    }
                  }}
                  placeholder="Paste YouTube, Vimeo, or direct .mp4 link (https://...)"
                  className="min-w-0 flex-1 border border-[#d8cbbd] bg-white px-3 py-2 text-xs focus:border-[#3b0a16] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddVideoUrl}
                  className="inline-flex items-center gap-1.5 border border-[#3b0a16] bg-white px-3.5 py-2 text-xs font-medium text-[#3b0a16] hover:bg-[#f3ede5]"
                >
                  <Link2 size={14} /> Add Video Link
                </button>
              </div>

              {(editing.videos?.length ?? 0) > 0 && (
                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
                  {(editing.videos ?? []).map((vidUrl, idx) => {
                    const parsed = parseVideoEmbed(vidUrl);
                    return (
                      <div
                        key={`${vidUrl.slice(0, 32)}-${idx}`}
                        className="relative overflow-hidden border border-[#d8cbbd] bg-white"
                      >
                        <div className="aspect-video bg-[#1f0a10]">
                          {parsed?.type === 'embed' ? (
                            <iframe
                              src={parsed.embedUrl}
                              title={`Product video ${idx + 1}`}
                              className="h-full w-full"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          ) : (
                            <video
                              src={parsed?.src ?? vidUrl}
                              controls
                              preload="metadata"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between border-t border-[#efe7dd] px-2.5 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="bg-[#f3ede5] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#3b0a16]">
                              {parsed?.provider ?? 'Video'}
                            </span>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveVideo(idx, -1)}
                              aria-label="Move video left"
                              className="p-0.5 text-[#3b0a16] disabled:opacity-25"
                            >
                              <ChevronLeft size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === (editing.videos?.length ?? 1) - 1}
                              onClick={() => moveVideo(idx, 1)}
                              aria-label="Move video right"
                              className="p-0.5 text-[#3b0a16] disabled:opacity-25"
                            >
                              <ChevronRight size={13} />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeVideo(idx)}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#9b2226] hover:underline"
                          >
                            <Trash2 size={12} /> Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <label className="text-xs font-medium text-[#231518] sm:col-span-2">
              Full Description *
              <textarea
                rows={3}
                required
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Highlights (one per line)
              <textarea
                rows={3}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Specifications (`Label: Value`, one per line)
              <textarea
                rows={3}
                value={specsText}
                onChange={(e) => setSpecsText(e.target.value)}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>
          </div>

          <div className="border-t border-[#efe7dd] pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#3b0a16]">
                Pricing &amp; Variants
              </p>
              <button
                type="button"
                onClick={() =>
                  setEditing({
                    ...editing,
                    variants: [
                      ...editing.variants,
                      {
                        id: `v-${Date.now()}`,
                        title: 'New Option',
                        sku: `MP-${Math.floor(100 + Math.random() * 899)}`,
                        price: 2500,
                        stock: 10,
                        availableForSale: true,
                      },
                    ],
                  })
                }
                className="text-xs font-medium text-[#3b0a16] underline"
              >
                + Add Variant
              </button>
            </div>

            <div className="mb-4 space-y-2.5 border border-[#ead4d4] bg-[#fdf7f7] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#9b2226]">
                    <Tag size={12} /> Deal Discount (% OFF)
                  </p>
                  <p className="text-[11px] text-[#6f5e5b]">
                    Set a percentage off to update every variant price automatically (0% restores original price).
                  </p>
                </div>
                <div className="flex items-center border border-[#d8a9a9] bg-white">
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={editing.dealDiscountPercent ?? 0}
                    onChange={(e) => handleEditorDiscountChange(Number(e.target.value) || 0)}
                    aria-label="Product deal discount percentage"
                    className="tabular-nums w-16 px-2.5 py-1.5 text-xs font-semibold text-[#9b2226] focus:outline-none"
                  />
                  <span className="border-l border-[#ead4d4] bg-[#fdf7f7] px-2 py-1.5 text-xs font-semibold text-[#9b2226]">
                    % OFF
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {DISCOUNT_PRESETS.map((pct) => {
                  const activePct = (editing.dealDiscountPercent ?? 0) === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleEditorDiscountChange(pct)}
                      className={`tabular-nums border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        activePct
                          ? 'border-[#9b2226] bg-[#9b2226] text-white'
                          : 'border-[#e0c7c7] bg-white text-[#6f5e5b] hover:border-[#9b2226] hover:text-[#9b2226]'
                      }`}
                    >
                      {pct === 0 ? 'No Discount' : `${pct}%`}
                    </button>
                  );
                })}
              </div>

              {editing.variants[0] &&
                editing.variants[0].compareAtPrice !== undefined &&
                editing.variants[0].compareAtPrice > editing.variants[0].price && (
                  <p className="text-[11px] font-medium text-[#3b0a16]">
                    Preview ({editing.variants[0].title}):{' '}
                    <span className="tabular-nums text-[#8a7571] line-through">
                      {formatMoney(editing.variants[0].compareAtPrice, state.settings.currency)}
                    </span>{' '}
                    →{' '}
                    <span className="tabular-nums font-semibold text-[#9b2226]">
                      {formatMoney(editing.variants[0].price, state.settings.currency)}
                    </span>{' '}
                    <span className="tabular-nums ml-1 bg-[#9b2226] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      -{deriveVariantDiscountPct(editing.variants[0])}%
                    </span>
                  </p>
                )}
            </div>

            <div className="space-y-2.5">
              {editing.variants.map((v, idx) => {
                const variantDiscount = deriveVariantDiscountPct(v);
                return (
                  <div
                    key={v.id}
                    className="grid grid-cols-2 gap-2.5 border border-[#efe7dd] bg-[#faf7f3] p-3 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      value={v.title}
                      onChange={(e) => updateVariant(idx, { title: e.target.value })}
                      placeholder="Option (e.g. 30 ml)"
                      className="col-span-2 border border-[#d8cbbd] bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
                    />
                    <input
                      type="text"
                      value={v.sku}
                      onChange={(e) => updateVariant(idx, { sku: e.target.value })}
                      placeholder="SKU"
                      className="border border-[#d8cbbd] bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                    />
                    <div className="relative sm:col-span-2">
                      <input
                        type="number"
                        value={v.price}
                        onChange={(e) => updateVariant(idx, { price: Number(e.target.value) || 0 })}
                        placeholder="Price"
                        className="tabular-nums w-full border border-[#d8cbbd] bg-white px-2.5 py-1.5 text-xs"
                      />
                      {variantDiscount > 0 && (
                        <span className="tabular-nums pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 bg-[#9b2226] px-1 py-0.5 text-[9px] font-semibold text-white">
                          -{variantDiscount}%
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      value={v.compareAtPrice ?? ''}
                      onChange={(e) =>
                        updateVariant(idx, {
                          compareAtPrice: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      placeholder="Was Price"
                      className="tabular-nums border border-[#d8cbbd] bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                    />
                    <input
                      type="number"
                      value={v.stock}
                      onChange={(e) => updateVariant(idx, { stock: Number(e.target.value) || 0 })}
                      placeholder="Qty"
                      className="tabular-nums border border-[#d8cbbd] bg-white px-2.5 py-1.5 text-xs sm:col-span-1"
                    />
                    <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-2">
                      <label className="flex items-center gap-1 text-[11px]">
                        <input
                          type="checkbox"
                          checked={v.availableForSale}
                          onChange={(e) =>
                            updateVariant(idx, { availableForSale: e.target.checked })
                          }
                          className="accent-[#3b0a16]"
                        />
                        Live
                      </label>
                      {editing.variants.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              variants: editing.variants.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-[#9b2226]"
                          aria-label="Remove variant"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#efe7dd] pt-4">
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#231518]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="accent-[#3b0a16]"
                />
                Visible
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.featured}
                  onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                  className="accent-[#3b0a16]"
                />
                Best Sellers
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-[#9b2226]">
                <input
                  type="checkbox"
                  checked={Boolean(editing.specialDeal)}
                  onChange={(e) => setEditing({ ...editing, specialDeal: e.target.checked })}
                  className="accent-[#9b2226]"
                />
                Special Deals &amp; Savings
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-[#8a6b48]">
                <input
                  type="checkbox"
                  checked={Boolean(editing.popularPick)}
                  onChange={(e) => setEditing({ ...editing, popularPick: e.target.checked })}
                  className="accent-[#8a6b48]"
                />
                Popular Picks
              </label>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="border border-[#d8cbbd] px-4 py-2 text-xs font-medium text-[#231518]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-[#3b0a16] px-6 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#541222]"
              >
                Save Product
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="divide-y divide-[#e5dbd0] border border-[#e5dbd0] bg-white">
        {state.localProducts.length === 0 ? (
          <p className="p-10 text-center text-sm text-[#6f5e5b]">
            No local products yet. Click &ldquo;Add Product&rdquo; above.
          </p>
        ) : (
          state.localProducts.map((product) => {
            const firstVariant = product.variants[0];
            const rowDiscountPct = getProductDiscountPct(product);
            const hasDiscount =
              firstVariant?.compareAtPrice !== undefined &&
              firstVariant.compareAtPrice > firstVariant.price;
            const draftVal =
              rowDealDrafts[product.id] !== undefined
                ? rowDealDrafts[product.id]
                : rowDiscountPct > 0
                  ? String(rowDiscountPct)
                  : '';

            return (
              <div key={product.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                  <div className="relative h-16 w-14 shrink-0 overflow-hidden border border-[#e5dbd0] bg-[#f3ede5]">
                    <ProductArtwork
                      imageUrl={product.images[0]}
                      title={product.title}
                      style={product.artworkStyle}
                      tone={product.artworkTone}
                    />
                    {product.images.length > 1 && (
                      <span className="tabular-nums absolute bottom-0.5 right-0.5 bg-[#2d0711]/80 px-1 text-[9px] font-medium text-[#faf7f3]">
                        {product.images.length}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-semibold text-[#231518] sm:text-xl">
                      {product.title}
                    </p>
                    <p className="text-xs text-[#6f5e5b]">
                      {product.productType} · {product.variants.length} variant
                      {product.variants.length === 1 ? '' : 's'}
                      {product.images.length > 0 &&
                        ` · ${product.images.length} photo${product.images.length === 1 ? '' : 's'}`}
                      {(product.videos?.length ?? 0) > 0 &&
                        ` · ${product.videos!.length} video${product.videos!.length === 1 ? '' : 's'}`}
                      {!product.active && ' · Hidden'}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="tabular-nums text-xs font-semibold text-[#3b0a16]">
                        {formatMoney(firstVariant?.price ?? 0, state.settings.currency)}
                      </span>
                      {hasDiscount && (
                        <>
                          <span className="tabular-nums text-[11px] text-[#8a7571] line-through">
                            {formatMoney(firstVariant!.compareAtPrice!, state.settings.currency)}
                          </span>
                          <span className="tabular-nums bg-[#fdf2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b2226]">
                            -{deriveVariantDiscountPct(firstVariant)}%
                          </span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleQuickToggle(product, 'specialDeal')}
                        className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          product.specialDeal
                            ? 'border-[#9b2226] bg-[#9b2226] text-white'
                            : 'border-[#d8cbbd] bg-[#faf7f3] text-[#6f5e5b] hover:border-[#9b2226] hover:text-[#9b2226]'
                        }`}
                      >
                        <Tag size={10} /> Deal
                      </button>

                      {product.specialDeal && (
                        <div className="inline-flex items-center border border-[#d8a9a9] bg-white">
                          <input
                            type="number"
                            min={0}
                            max={90}
                            value={draftVal}
                            placeholder="%"
                            aria-label={`Discount percent for ${product.title}`}
                            onChange={(e) =>
                              setRowDealDrafts((prev) => ({
                                ...prev,
                                [product.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleApplyRowDiscount(product, draftVal);
                              }
                            }}
                            className="tabular-nums w-11 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#9b2226] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleApplyRowDiscount(product, draftVal)}
                            className="border-l border-[#ead4d4] bg-[#fdf7f7] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#9b2226] hover:bg-[#9b2226] hover:text-white"
                          >
                            % Set
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleQuickToggle(product, 'popularPick')}
                        className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          product.popularPick
                            ? 'border-[#8a6b48] bg-[#8a6b48] text-white'
                            : 'border-[#d8cbbd] bg-[#faf7f3] text-[#6f5e5b] hover:border-[#8a6b48] hover:text-[#8a6b48]'
                        }`}
                      >
                        <Sparkles size={10} /> Popular
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickToggle(product, 'featured')}
                        className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          product.featured
                            ? 'border-[#3b0a16] bg-[#3b0a16] text-white'
                            : 'border-[#d8cbbd] bg-[#faf7f3] text-[#6f5e5b] hover:border-[#3b0a16] hover:text-[#3b0a16]'
                        }`}
                      >
                        <Star size={10} /> Best Seller
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditor(product)}
                    className="border border-[#e5dbd0] p-2 text-[#3b0a16] hover:border-[#3b0a16]"
                    aria-label={`Edit ${product.title}`}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(product)}
                    className="border border-[#e5dbd0] p-2 text-[#9b2226] hover:border-[#9b2226]"
                    aria-label={`Delete ${product.title}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete product?"
        description={`Remove "${deleting?.title}" from your store catalog?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            deleteProduct(deleting.id);
            toast.success('Product deleted');
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
