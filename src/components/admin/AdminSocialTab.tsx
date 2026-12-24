import { useState } from 'react';
import { ExternalLink, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import type { SocialLink, SocialPlatform } from '@/types/store';
import { useStore } from '@/context/StoreContext';
import { readFileAsCompressedDataUrl, sanitizeHttpsUrl } from '@/lib/shopify';
import { SocialIcon } from '@/components/BrandVisuals';
import { ConfirmDialog } from '@/components/ConfirmDialog';

const PLATFORM_OPTIONS: { value: SocialPlatform; label: string; placeholder: string }[] = [
  { value: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/yourhandle' },
  { value: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/yourpage' },
  { value: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@yourhandle' },
  { value: 'whatsapp', label: 'WhatsApp', placeholder: 'https://wa.me/923124183183' },
  { value: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@yourchannel' },
  { value: 'pinterest', label: 'Pinterest', placeholder: 'https://pinterest.com/yourbrand' },
  { value: 'twitter', label: 'X / Twitter', placeholder: 'https://x.com/yourhandle' },
  { value: 'snapchat', label: 'Snapchat', placeholder: 'https://snapchat.com/add/yourhandle' },
  { value: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/company/yourbrand' },
  { value: 'custom', label: 'Custom Platform', placeholder: 'https://yourlink.com' },
];

function emptySocial(order: number): SocialLink {
  return {
    id: '',
    platform: 'instagram',
    name: 'Instagram',
    displayName: '',
    handle: '',
    url: '',
    iconUrl: '',
    active: true,
    displayOrder: order,
  };
}

export function AdminSocialTab() {
  const { state, upsertSocialLink, deleteSocialLink } = useStore();
  const [editing, setEditing] = useState<SocialLink | null>(null);
  const [deleting, setDeleting] = useState<SocialLink | null>(null);

  const sorted = [...state.socialLinks].sort((a, b) => a.displayOrder - b.displayOrder);

  const handlePlatformChange = (platform: SocialPlatform) => {
    if (!editing) return;
    const match = PLATFORM_OPTIONS.find((p) => p.value === platform);
    setEditing({
      ...editing,
      platform,
      name: platform === 'custom' ? editing.name : match?.label ?? platform,
      displayName: editing.displayName || (platform === 'custom' ? '' : match?.label ?? ''),
    });
  };

  const handleIconUpload = async (file: File | undefined) => {
    if (!file || !editing) return;
    try {
      const dataUrl = await readFileAsCompressedDataUrl(file, 160, 0.85);
      setEditing({ ...editing, iconUrl: dataUrl });
      toast.success('Custom icon uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Icon upload failed');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const cleanUrl = sanitizeHttpsUrl(editing.url);
    if (!cleanUrl || !cleanUrl.startsWith('http')) {
      toast.error('Please enter a valid https:// social media URL.');
      return;
    }

    const record: SocialLink = {
      ...editing,
      id: editing.id || `soc-${Date.now()}`,
      name: editing.name.trim() || editing.platform,
      displayName: editing.displayName.trim() || editing.name.trim() || editing.platform,
      handle: editing.handle.trim(),
      url: cleanUrl,
      displayOrder: Number(editing.displayOrder) || sorted.length + 1,
    };

    upsertSocialLink(record);
    toast.success(`${record.displayName} saved`);
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5dbd0] pb-4">
        <div className="min-w-0">
          <h2 className="font-display text-3xl font-semibold text-[#3b0a16]">Social Media Links</h2>
          <p className="mt-1 text-sm text-[#6f5e5b]">
            Add Instagram, Facebook, TikTok, YouTube, WhatsApp, or any custom social platform to
            your storefront footer.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEditing(emptySocial(sorted.length + 1))}
          className="inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] hover:bg-[#541222]"
        >
          <Plus size={14} /> Add Social Platform
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="border border-[#c89b5b] bg-white p-4 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#efe7dd] pb-3">
            <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">
              {editing.id ? 'Edit Social Link' : 'Add New Social Platform'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1 text-[#6f5e5b] hover:text-[#231518]"
              aria-label="Close form"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium text-[#231518]">
              Platform
              <select
                value={editing.platform}
                onChange={(e) => handlePlatformChange(e.target.value as SocialPlatform)}
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              >
                {PLATFORM_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Display Label *
              <input
                type="text"
                required
                value={editing.displayName}
                onChange={(e) => setEditing({ ...editing, displayName: e.target.value })}
                placeholder="e.g. Instagram, TikTok Official"
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518] sm:col-span-2">
              Profile URL (https://) *
              <input
                type="text"
                required
                value={editing.url}
                onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                placeholder={
                  PLATFORM_OPTIONS.find((p) => p.value === editing.platform)?.placeholder ??
                  'https://...'
                }
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Username / Handle (optional)
              <input
                type="text"
                value={editing.handle}
                onChange={(e) => setEditing({ ...editing, handle: e.target.value })}
                placeholder="e.g. @mightyproduct.pk"
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Display Order
              <input
                type="number"
                min="1"
                value={editing.displayOrder}
                onChange={(e) =>
                  setEditing({ ...editing, displayOrder: Number(e.target.value) || 1 })
                }
                className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <div className="sm:col-span-2">
              <p className="mb-1.5 text-xs font-medium text-[#231518]">
                Custom Icon Image (optional — leave blank to use built-in icon)
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 border border-dashed border-[#c8b9a9] bg-[#faf7f3] px-4 py-2 text-xs text-[#5c4c49] hover:border-[#3b0a16]">
                  <Upload size={14} /> Upload Icon
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleIconUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
                {editing.iconUrl && (
                  <>
                    <img src={editing.iconUrl} alt="Custom icon" className="h-8 w-8 rounded border border-[#e5dbd0] object-cover" />
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, iconUrl: '' })}
                      className="text-xs text-[#9b2226] hover:underline"
                    >
                      Use default icon
                    </button>
                  </>
                )}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#231518]">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                className="accent-[#3b0a16]"
              />
              Visible on storefront
            </label>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-3">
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
              Save Social Link
            </button>
          </div>
        </form>
      )}

      <div className="divide-y divide-[#e5dbd0] border border-[#e5dbd0] bg-white">
        {sorted.length === 0 ? (
          <p className="p-10 text-center text-sm text-[#6f5e5b]">
            No social media links yet. Click &ldquo;Add Social Platform&rdquo; above.
          </p>
        ) : (
          sorted.map((link) => (
            <div
              key={link.id}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#f3ede5] text-[#3b0a16]">
                  <SocialIcon platform={link.platform} iconUrl={link.iconUrl} size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#231518]">
                    <span>{link.displayName || link.name}</span>
                    {!link.active && (
                      <span className="text-[11px] font-normal text-[#8f7f7a]">(Hidden)</span>
                    )}
                  </p>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1 truncate text-xs text-[#6f5e5b] hover:text-[#3b0a16] hover:underline"
                  >
                    <span className="truncate">
                      {link.handle ? `${link.handle} · ` : ''}
                      {link.url}
                    </span>
                    <ExternalLink size={11} className="shrink-0" />
                  </a>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => upsertSocialLink({ ...link, active: !link.active })}
                  className="border border-[#e5dbd0] px-3 py-1.5 text-[11px] font-medium text-[#231518] hover:border-[#3b0a16]"
                >
                  {link.active ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(link)}
                  aria-label={`Edit ${link.displayName}`}
                  className="border border-[#e5dbd0] p-2 text-[#3b0a16] hover:border-[#3b0a16]"
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(link)}
                  aria-label={`Delete ${link.displayName}`}
                  className="border border-[#e5dbd0] p-2 text-[#9b2226] hover:border-[#9b2226]"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete social link?"
        description={`Remove "${deleting?.displayName || deleting?.name}" from your storefront footer?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            deleteSocialLink(deleting.id);
            toast.success('Social link removed');
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
