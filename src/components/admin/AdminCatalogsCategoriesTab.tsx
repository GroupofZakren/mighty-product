import { useState } from 'react';
import { Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import type { CatalogItem, Category } from '@/types/store';
import { useStore } from '@/context/StoreContext';
import { readFileAsCompressedDataUrl, slugify } from '@/lib/shopify';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export function AdminCatalogsTab() {
  const { state, upsertCatalog, deleteCatalog } = useStore();
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [highlightsText, setHighlightsText] = useState('');
  const [deleting, setDeleting] = useState<CatalogItem | null>(null);

  const openEditor = (cat: CatalogItem) => {
    setEditing({ ...cat });
    setHighlightsText(cat.highlights.join('\n'));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    upsertCatalog({
      ...editing,
      id: editing.id || `catalog-${Date.now()}`,
      title: editing.title.trim(),
      highlights: highlightsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    });
    toast.success('Catalog saved');
    setEditing(null);
  };

  const handleUpload = async (file: File | undefined, field: 'coverUrl' | 'fileUrl') => {
    if (!file || !editing) return;
    try {
      const dataUrl = await readFileAsCompressedDataUrl(file, 960, 0.82);
      setEditing({ ...editing, [field]: dataUrl });
      toast.success(field === 'coverUrl' ? 'Cover image uploaded' : 'PDF catalog attached');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5dbd0] pb-4">
        <div className="min-w-0">
          <h2 className="font-display text-3xl font-semibold text-[#3b0a16]">Digital Catalogs</h2>
          <p className="mt-1 text-sm text-[#6f5e5b]">
            Publish lookbooks and downloadable PDF catalogs shown directly from the top menu.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            openEditor({
              id: '',
              title: '',
              edition: 'Season 2026',
              description: '',
              category: 'Full Catalog',
              publishedOn: new Date().toISOString().slice(0, 10),
              pageCount: 16,
              coverUrl: '',
              coverTone: 'burgundy',
              fileUrl: '',
              highlights: [],
              featured: false,
              active: true,
              displayOrder: state.catalogs.length + 1,
            })
          }
          className="inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3]"
        >
          <Plus size={14} /> Add Catalog
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="space-y-4 border border-[#c89b5b] bg-white p-4 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#efe7dd] pb-3">
            <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">
              {editing.id ? 'Edit Catalog' : 'New Catalog'}
            </h3>
            <button type="button" onClick={() => setEditing(null)} aria-label="Close catalog editor">
              <X size={18} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium text-[#231518]">
              Catalog Title *
              <input
                type="text"
                required
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[#231518]">
              Edition Label
              <input
                type="text"
                value={editing.edition}
                onChange={(e) => setEditing({ ...editing, edition: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[#231518]">
              Category
              <input
                type="text"
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[#231518]">
              Published Date
              <input
                type="date"
                value={editing.publishedOn}
                onChange={(e) => setEditing({ ...editing, publishedOn: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[#231518]">
              Page Count
              <input
                type="number"
                min="1"
                value={editing.pageCount}
                onChange={(e) => setEditing({ ...editing, pageCount: Number(e.target.value) || 1 })}
                className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[#231518]">
              Cover Tone (fallback)
              <select
                value={editing.coverTone}
                onChange={(e) =>
                  setEditing({ ...editing, coverTone: e.target.value as CatalogItem['coverTone'] })
                }
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              >
                <option value="burgundy">Deep Burgundy</option>
                <option value="amber">Warm Amber</option>
                <option value="emerald">Emerald Leaf</option>
                <option value="rose">Antique Rose</option>
              </select>
            </label>
            <div>
              <p className="mb-1.5 text-xs font-medium text-[#231518]">Cover Image</p>
              <label className="inline-flex cursor-pointer items-center gap-2 border border-dashed border-[#c8b9a9] bg-[#faf7f3] px-4 py-2 text-xs">
                <Upload size={14} /> {editing.coverUrl ? 'Replace Cover' : 'Upload Cover'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleUpload(e.target.files?.[0], 'coverUrl')}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-[#231518]">PDF File (optional)</p>
              <label className="inline-flex cursor-pointer items-center gap-2 border border-dashed border-[#c8b9a9] bg-[#faf7f3] px-4 py-2 text-xs">
                <Upload size={14} /> {editing.fileUrl ? 'Replace PDF' : 'Upload PDF (<3MB)'}
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => void handleUpload(e.target.files?.[0], 'fileUrl')}
                  className="hidden"
                />
              </label>
            </div>
            <label className="text-xs font-medium text-[#231518] sm:col-span-2">
              Description
              <textarea
                rows={2}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-[#231518] sm:col-span-2">
              Highlights (one per line)
              <textarea
                rows={3}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#efe7dd] pt-4">
            <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="accent-[#3b0a16]"
                />
                Active
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.featured}
                  onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                  className="accent-[#3b0a16]"
                />
                Featured Spotlight
              </label>
            </div>
            <button type="submit" className="bg-[#3b0a16] px-6 py-2 text-xs font-semibold text-white">
              Save Catalog
            </button>
          </div>
        </form>
      )}

      <div className="divide-y divide-[#e5dbd0] border border-[#e5dbd0] bg-white">
        {state.catalogs.map((cat) => (
          <div key={cat.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-semibold text-[#231518]">{cat.title}</p>
              <p className="text-xs text-[#6f5e5b]">
                {cat.edition} · {cat.category} · {cat.pageCount} pages
                {cat.featured && ' · Featured'}
                {!cat.active && ' · Hidden'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => openEditor(cat)}
                className="border border-[#e5dbd0] p-2 text-[#3b0a16]"
                aria-label={`Edit ${cat.title}`}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={() => setDeleting(cat)}
                className="border border-[#e5dbd0] p-2 text-[#9b2226]"
                aria-label={`Delete ${cat.title}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete catalog?"
        description={`Remove "${deleting?.title}" from your published catalogs?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            deleteCatalog(deleting.id);
            toast.success('Catalog deleted');
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}

export function AdminCategoriesTab() {
  const { state, upsertCategory, deleteCategory } = useStore();
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    upsertCategory({
      ...editing,
      id: editing.id || `cat-${Date.now()}`,
      name: editing.name.trim(),
      slug: editing.slug.trim() || slugify(editing.name),
    });
    toast.success('Category saved');
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5dbd0] pb-4">
        <div className="min-w-0">
          <h2 className="font-display text-3xl font-semibold text-[#3b0a16]">Categories</h2>
          <p className="mt-1 text-sm text-[#6f5e5b]">Organize your shop filters and collections page.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              id: '',
              name: '',
              slug: '',
              description: '',
              imageUrl: '',
              accentTone: 'burgundy',
              active: true,
              displayOrder: state.categories.length + 1,
            })
          }
          className="inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3]"
        >
          <Plus size={14} /> Add Category
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="space-y-4 border border-[#c89b5b] bg-white p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium">
              Name *
              <input
                type="text"
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium">
              URL Slug
              <input
                type="text"
                value={editing.slug}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                placeholder="auto-generated from name"
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium sm:col-span-2">
              Description
              <textarea
                rows={2}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                className="accent-[#3b0a16]"
              />
              Active
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditing(null)} className="border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="bg-[#3b0a16] px-5 py-2 text-xs font-semibold text-white">
                Save Category
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="divide-y divide-[#e5dbd0] border border-[#e5dbd0] bg-white">
        {state.categories.map((cat) => (
          <div key={cat.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-semibold text-[#231518]">{cat.name}</p>
              <p className="text-xs text-[#6f5e5b]">/{cat.slug} · {cat.active ? 'Visible' : 'Hidden'}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(cat)}
                className="border p-2 text-[#3b0a16]"
                aria-label={`Edit ${cat.name}`}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={() => setDeleting(cat)}
                className="border p-2 text-[#9b2226]"
                aria-label={`Delete ${cat.name}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete category?"
        description={`Remove "${deleting?.name}"? Products inside it remain in Shop.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            deleteCategory(deleting.id);
            toast.success('Category deleted');
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
