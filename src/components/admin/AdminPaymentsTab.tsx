import { useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  Check,
  Copy,
  Eye,
  EyeOff,
  Smartphone,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PaymentKind, PaymentMethod } from '@/types/store';
import { useStore } from '@/context/StoreContext';
import { formatMoney, readFileAsCompressedDataUrl } from '@/lib/shopify';

const PAYMENT_META: Record<
  PaymentKind,
  { label: string; desc: string; accountLabel: string; numberPlaceholder: string }
> = {
  cod: {
    label: 'Cash on Delivery (COD)',
    desc: 'Customers pay cash to the courier when receiving their parcel',
    accountLabel: '',
    numberPlaceholder: '',
  },
  jazzcash: {
    label: 'JazzCash Wallet',
    desc: 'Customers send funds to your JazzCash wallet and enter TID',
    accountLabel: 'JazzCash Mobile Number *',
    numberPlaceholder: 'e.g. 03124183183',
  },
  easypaisa: {
    label: 'EasyPaisa Wallet',
    desc: 'Customers send funds to your EasyPaisa wallet and enter TID',
    accountLabel: 'EasyPaisa Mobile Number *',
    numberPlaceholder: 'e.g. 03124183183',
  },
  sadapay: {
    label: 'SadaPay Wallet',
    desc: 'Customers send funds to your SadaPay wallet and enter Reference ID',
    accountLabel: 'SadaPay Mobile / Account Number *',
    numberPlaceholder: 'e.g. 03124183183',
  },
  bank: {
    label: 'Bank Account Transfer',
    desc: 'Direct bank / IBFT / Raast transfer with Account Title, Number & IBAN',
    accountLabel: 'Bank Account Number *',
    numberPlaceholder: 'e.g. 0123-0101234567',
  },
};

function PaymentIcon({ kind, size = 21 }: { kind: PaymentKind; size?: number }) {
  if (kind === 'cod') return <Banknote size={size} />;
  if (kind === 'bank') return <Building2 size={size} />;
  return <Smartphone size={size} />;
}

function PaymentEditorCard({ method }: { method: PaymentMethod }) {
  const { state, updatePaymentMethod } = useStore();
  const [draft, setDraft] = useState<PaymentMethod>(method);
  const [uploadingQr, setUploadingQr] = useState(false);

  useEffect(() => {
    setDraft(method);
  }, [method]);

  const isCod = method.kind === 'cod';
  const isBank = method.kind === 'bank';
  const meta = PAYMENT_META[method.kind] ?? PAYMENT_META.cod;

  const handleInstantVisibilityToggle = () => {
    const nextEnabled = !method.enabled;
    setDraft((prev) => ({ ...prev, enabled: nextEnabled }));
    updatePaymentMethod(method.id, { enabled: nextEnabled });
    toast.success(
      nextEnabled
        ? `${method.name} is now visible on checkout`
        : `${method.name} is now hidden from checkout`,
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCod && draft.enabled && (!draft.accountTitle.trim() || !draft.accountNumber.trim())) {
      toast.error(`Active ${draft.name} requires an Account Title and Number (or hide it first).`);
      return;
    }
    if (isBank && draft.enabled && !draft.bankName?.trim()) {
      toast.error('Please enter your Bank Name before showing Bank Transfer on checkout.');
      return;
    }
    updatePaymentMethod(method.id, {
      ...draft,
      name: draft.name.trim() || meta.label,
      bankName: draft.bankName?.trim() || '',
      iban: draft.iban?.trim() || '',
      extraFee: Math.max(0, Number(draft.extraFee) || 0),
      minOrderAmount: Math.max(0, Number(draft.minOrderAmount) || 0),
      maxOrderAmount: Math.max(0, Number(draft.maxOrderAmount) || 0),
    });
    toast.success(`${draft.name} settings saved`);
  };

  const handleQrUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingQr(true);
    try {
      const url = await readFileAsCompressedDataUrl(file, 640, 0.85);
      setDraft((prev) => ({ ...prev, qrCodeUrl: url }));
      toast.success('QR code attached — click Save Changes to publish');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not upload QR code');
    } finally {
      setUploadingQr(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className={`border bg-white p-4 transition-colors sm:p-6 ${
        method.enabled ? 'border-[#e5dbd0]' : 'border-dashed border-[#d8cbbd] bg-[#fcfaf7]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efe7dd] pb-5">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center ${
              method.enabled ? 'bg-[#f3ede5] text-[#3b0a16]' : 'bg-[#ede5dc] text-[#8a7571]'
            }`}
          >
            <PaymentIcon kind={method.kind} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-2xl font-semibold text-[#3b0a16]">{meta.label}</h3>
              <span
                className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${
                  method.enabled
                    ? 'bg-[#eaf3e8] text-[#2f5d29]'
                    : 'bg-[#f2e8e8] text-[#8a5252]'
                }`}
              >
                {method.enabled ? 'Showing' : 'Hidden'}
              </span>
            </div>
            <p className="text-xs text-[#6f5e5b]">{meta.desc}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstantVisibilityToggle}
          className={`inline-flex shrink-0 items-center gap-2 border px-4 py-2 text-xs font-semibold transition-colors ${
            method.enabled
              ? 'border-[#3b0a16] bg-[#3b0a16] text-white hover:bg-[#541222]'
              : 'border-[#c8b9a9] bg-white text-[#5c4c49] hover:border-[#3b0a16] hover:text-[#3b0a16]'
          }`}
        >
          {method.enabled ? (
            <>
              <Eye size={14} /> Visible (Tap to Hide)
            </>
          ) : (
            <>
              <EyeOff size={14} /> Hidden (Tap to Show)
            </>
          )}
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="text-xs font-medium text-[#231518]">
          Display Title
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
            className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
          />
        </label>

        <label className="text-xs font-medium text-[#231518]">
          Short Subtitle
          <input
            type="text"
            value={draft.subtitle}
            onChange={(e) => setDraft((prev) => ({ ...prev, subtitle: e.target.value }))}
            className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
          />
        </label>

        {isCod ? (
          <>
            <label className="text-xs font-medium text-[#231518]">
              Extra COD Fee ({state.settings.currency})
              <input
                type="number"
                min="0"
                value={draft.extraFee}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, extraFee: Number(e.target.value) || 0 }))
                }
                className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              Minimum Order ({state.settings.currency})
              <input
                type="number"
                min="0"
                value={draft.minOrderAmount}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, minOrderAmount: Number(e.target.value) || 0 }))
                }
                className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518] sm:col-span-2">
              Maximum Order Limit ({state.settings.currency}, 0 = no limit)
              <input
                type="number"
                min="0"
                value={draft.maxOrderAmount}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, maxOrderAmount: Number(e.target.value) || 0 }))
                }
                className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>
          </>
        ) : (
          <>
            {isBank && (
              <label className="text-xs font-medium text-[#231518]">
                Bank Name *
                <input
                  type="text"
                  value={draft.bankName ?? ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, bankName: e.target.value }))}
                  placeholder="e.g. Meezan Bank, HBL, Bank Alfalah"
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>
            )}

            <label className="text-xs font-medium text-[#231518]">
              Account Title *
              <input
                type="text"
                value={draft.accountTitle}
                onChange={(e) => setDraft((prev) => ({ ...prev, accountTitle: e.target.value }))}
                placeholder="e.g. Mighty Product Official"
                className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <label className="text-xs font-medium text-[#231518]">
              {meta.accountLabel}
              <input
                type="text"
                value={draft.accountNumber}
                onChange={(e) => setDraft((prev) => ({ ...prev, accountNumber: e.target.value }))}
                placeholder={meta.numberPlaceholder}
                className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            {isBank ? (
              <label className="text-xs font-medium text-[#231518]">
                IBAN (optional)
                <input
                  type="text"
                  value={draft.iban ?? ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, iban: e.target.value }))}
                  placeholder="e.g. PK00MEZN0001234567890123"
                  className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>
            ) : (
              <label className="text-xs font-medium text-[#231518]">
                Merchant / Till ID (optional)
                <input
                  type="text"
                  value={draft.merchantId}
                  onChange={(e) => setDraft((prev) => ({ ...prev, merchantId: e.target.value }))}
                  placeholder="e.g. 00123456"
                  className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>
            )}

            <div className={isBank ? 'sm:col-span-2' : ''}>
              <p className="mb-1.5 text-xs font-medium text-[#231518]">
                {draft.name} QR Code (optional)
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 border border-dashed border-[#c8b9a9] bg-[#faf7f3] px-3 py-2.5 text-xs text-[#5c4c49] hover:border-[#3b0a16]">
                  <Upload size={14} />
                  {uploadingQr ? 'Uploading...' : draft.qrCodeUrl ? 'Replace QR Image' : 'Upload QR'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleQrUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
                {draft.qrCodeUrl && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, qrCodeUrl: '' }))}
                    className="text-xs text-[#9b2226] hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#231518]">
              <input
                type="checkbox"
                checked={draft.requireTransactionId}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, requireTransactionId: e.target.checked }))
                }
                className="accent-[#3b0a16]"
              />
              Require Transaction / Reference ID at checkout
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#231518]">
              <input
                type="checkbox"
                checked={draft.requirePaymentProof}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, requirePaymentProof: e.target.checked }))
                }
                className="accent-[#3b0a16]"
              />
              Require payment screenshot upload
            </label>
          </>
        )}

        <label className="text-xs font-medium text-[#231518] sm:col-span-2">
          Customer Instructions
          <textarea
            rows={2}
            value={draft.instructions}
            onChange={(e) => setDraft((prev) => ({ ...prev, instructions: e.target.value }))}
            className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-5 border border-[#e5dbd0] bg-[#faf7f3] p-4">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a6b48]">
          Live Checkout Preview
        </p>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#231518]">{draft.name}</p>
            <p className="text-xs text-[#6f5e5b]">{draft.subtitle}</p>
            {!isCod && (draft.accountNumber || draft.bankName) && (
              <div className="mt-2 space-y-0.5 text-xs text-[#3b0a16]">
                {isBank && draft.bankName && (
                  <p className="font-semibold">{draft.bankName}</p>
                )}
                {draft.accountNumber && (
                  <p className="tabular-nums inline-flex flex-wrap items-center gap-1.5 break-all font-semibold">
                    {draft.accountTitle} · {draft.accountNumber} <Copy size={11} />
                  </p>
                )}
                {isBank && draft.iban && (
                  <p className="tabular-nums break-all text-[11px] text-[#5c4c49]">IBAN: {draft.iban}</p>
                )}
              </div>
            )}
            {isCod && (
              <p className="tabular-nums mt-2 text-xs text-[#3b0a16]">
                {draft.extraFee > 0
                  ? `Extra COD fee: ${formatMoney(draft.extraFee, state.settings.currency)}`
                  : 'Zero extra fee on delivery'}
              </p>
            )}
          </div>
          {!isCod && draft.qrCodeUrl && (
            <img
              src={draft.qrCodeUrl}
              alt="QR preview"
              className="h-16 w-16 shrink-0 border border-[#e5dbd0] bg-white object-contain p-1"
            />
          )}
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          className="inline-flex items-center gap-2 bg-[#3b0a16] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] hover:bg-[#541222]"
        >
          <Check size={14} /> Save {draft.name}
        </button>
      </div>
    </form>
  );
}

export function AdminPaymentsTab() {
  const { state } = useStore();
  const ordered = [...state.paymentMethods].sort((a, b) => a.displayOrder - b.displayOrder);
  const visibleCount = ordered.filter((m) => m.enabled).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e5dbd0] pb-4">
        <div className="min-w-0">
          <h2 className="font-display text-3xl font-semibold text-[#3b0a16]">
            Payment Accounts Manager
          </h2>
          <p className="mt-1 text-sm text-[#6f5e5b]">
            Manage Cash on Delivery, JazzCash, EasyPaisa, SadaPay, and Bank Account details. Use
            the <strong>Show / Hide</strong> toggle on any card to display or hide it instantly on
            your store.
          </p>
        </div>
        <span className="shrink-0 border border-[#e5dbd0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3b0a16]">
          {visibleCount} of {ordered.length} Visible
        </span>
      </div>

      <div className="space-y-6">
        {ordered.map((method) => (
          <PaymentEditorCard key={method.id} method={method} />
        ))}
      </div>
    </div>
  );
}
