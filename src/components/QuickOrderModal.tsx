import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Copy,
  Download,
  MessageCircle,
  Minus,
  Plus,
  Smartphone,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Order, PaymentKind, Product, ProductVariant } from '@/types/store';
import { useStore } from '@/context/StoreContext';
import { createIdempotencyKey } from '@/lib/api';
import { downloadOrderReceipt } from '@/lib/receipt';
import { formatMoney, getWhatsAppUrl } from '@/lib/shopify';
import { ProductArtwork } from '@/components/BrandVisuals';

interface QuickOrderModalProps {
  open: boolean;
  onClose: () => void;
  product: Product;
  variant: ProductVariant;
  initialQuantity?: number;
}

export function QuickOrderModal({
  open,
  onClose,
  product,
  variant,
  initialQuantity = 1,
}: QuickOrderModalProps) {
  const { state, enabledPaymentMethods, calculateShipping, placeOrder } = useStore();
  const [quantity, setQuantity] = useState(initialQuantity);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('Punjab');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentKind, setPaymentKind] = useState<PaymentKind>(() =>
    enabledPaymentMethods[0]?.kind ?? 'cod',
  );
  const [jazzCashTid, setJazzCashTid] = useState('');
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());

  useEffect(() => {
    if (open) {
      setQuantity(initialQuantity);
      setPlacedOrder(null);
      setSubmitting(false);
      setPaymentKind(enabledPaymentMethods[0]?.kind ?? 'cod');
      idempotencyKeyRef.current = createIdempotencyKey();
    }
  }, [open, initialQuantity, enabledPaymentMethods]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  const subtotal = variant.price * quantity;
  const shippingFee = calculateShipping(subtotal);
  const selectedMethod = enabledPaymentMethods.find((m) => m.kind === paymentKind);
  const codFee = paymentKind === 'cod' ? Number(selectedMethod?.extraFee ?? 0) : 0;
  const total = subtotal + shippingFee + codFee;

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Could not copy automatically');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!fullName.trim() || !phone.trim() || !city.trim() || !address.trim()) {
      toast.error('Please fill in your name, phone, city, and address.');
      return;
    }
    const isOnline = paymentKind !== 'cod';
    if (isOnline && selectedMethod?.requireTransactionId && !jazzCashTid.trim()) {
      toast.error(`Please enter your ${selectedMethod.name} Transaction / Reference ID.`);
      return;
    }

    setSubmitting(true);
    try {
      const order = await placeOrder({
        customer: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: '',
          province,
          city: city.trim(),
          address: address.trim(),
          postalCode: '',
          notes: notes.trim(),
        },
        paymentKind,
        jazzCashTid: isOnline ? jazzCashTid.trim() : undefined,
        idempotencyKey: idempotencyKeyRef.current,
        itemsOverride: [
          {
            key: `${product.id}::${variant.id}`,
            productId: product.id,
            productHandle: product.handle,
            title: product.title,
            variantId: variant.id,
            variantTitle: variant.title,
            price: variant.price,
            quantity,
            imageUrl: product.images[0] ?? '',
            artworkStyle: product.artworkStyle,
            artworkTone: product.artworkTone,
          },
        ],
      });

      setPlacedOrder(order);
      idempotencyKeyRef.current = createIdempotencyKey();
      toast.success(`Order ${order.orderNumber} placed successfully!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not place your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const waHref = placedOrder && state.settings.whatsapp
    ? getWhatsAppUrl(
        state.settings.whatsapp,
        `Assalam-o-Alaikum! I placed a quick order:\n• Order #: ${placedOrder.orderNumber}\n• Product: ${product.title} (${variant.title}) × ${quantity}\n• Payment: ${placedOrder.paymentMethodName}${placedOrder.jazzCashTid ? ` (TID: ${placedOrder.jazzCashTid})` : ''}\n• Total: ${formatMoney(placedOrder.total, state.settings.currency)}\n• Name: ${placedOrder.customer.fullName}\n• Phone: ${placedOrder.customer.phone}\n• City: ${placedOrder.customer.city}`,
      )
    : '';

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-[#1c080d]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Fast order checkout"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in max-h-[92dvh] w-full max-w-lg overflow-y-auto border border-[#e5dbd0] bg-[#faf7f3] pb-[env(safe-area-inset-bottom)] shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#e5dbd0] bg-[#3b0a16] px-4 py-3.5 text-[#faf7f3] sm:px-5 sm:py-4">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#e2be84]">
              Express Checkout
            </p>
            <h2 className="truncate font-display text-xl font-semibold leading-tight">
              {placedOrder ? 'Order Confirmed' : 'Fast Order — Choose Payment'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fast order form"
            className="shrink-0 rounded-full p-1.5 text-[#e2be84] transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        {placedOrder ? (
          <div className="p-5 text-center sm:p-6">
            <CheckCircle2 size={46} className="mx-auto text-[#46693e]" strokeWidth={1.6} />
            <h3 className="mt-3 font-display text-2xl font-semibold text-[#3b0a16]">
              Thank you, {placedOrder.customer.fullName}!
            </h3>
            <p className="mt-1.5 text-sm text-[#6f5e5b]">
              Your order has been received and is being prepared for dispatch.
            </p>

            <div className="mt-5 border border-[#e5dbd0] bg-white p-4 text-left text-xs">
              <div className="flex justify-between gap-2 py-1">
                <span className="text-[#6f5e5b]">Order Number</span>
                <span className="tabular-nums font-semibold text-[#3b0a16]">
                  {placedOrder.orderNumber}
                </span>
              </div>
              <div className="flex justify-between gap-2 py-1">
                <span className="text-[#6f5e5b]">Payment Method</span>
                <span className="font-medium text-[#231518]">{placedOrder.paymentMethodName}</span>
              </div>
              {placedOrder.jazzCashTid && (
                <div className="flex justify-between gap-2 py-1">
                  <span className="text-[#6f5e5b]">TID / Ref ID</span>
                  <span className="tabular-nums font-medium text-[#231518]">
                    {placedOrder.jazzCashTid}
                  </span>
                </div>
              )}
              <div className="mt-1 flex justify-between gap-2 border-t border-[#efe7dd] pt-2 text-sm font-semibold text-[#3b0a16]">
                <span>Total Amount</span>
                <span className="tabular-nums">
                  {formatMoney(placedOrder.total, state.settings.currency)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void downloadOrderReceipt(placedOrder, state.settings).then(() => {
                    toast.success('Receipt downloaded');
                  });
                }}
                className="inline-flex w-full items-center justify-center gap-2 border border-[#d8cbbd] bg-white px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-[#231518] hover:border-[#3b0a16]"
              >
                <Download size={15} /> Download Receipt
              </button>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-2 bg-[#256948] px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#1e553b]"
                  >
                    <MessageCircle size={15} /> Confirm on WhatsApp
                  </a>
                )}
                <Link
                  to={`/track-order?order=${encodeURIComponent(placedOrder.orderNumber)}`}
                  onClick={onClose}
                  className="inline-flex flex-1 items-center justify-center border border-[#3b0a16] bg-white px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-[#3b0a16] hover:bg-[#f3ede5]"
                >
                  Track Order
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center gap-3 border border-[#e5dbd0] bg-white p-3">
              <div className="h-16 w-16 shrink-0 overflow-hidden bg-[#f3ede5]">
                <ProductArtwork
                  imageUrl={product.images[0]}
                  title={product.title}
                  style={product.artworkStyle}
                  tone={product.artworkTone}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-semibold leading-tight text-[#231518]">
                  {product.title}
                </p>
                <p className="text-[11px] text-[#6f5e5b]">{variant.title}</p>
                <p className="tabular-nums mt-0.5 text-sm font-semibold text-[#3b0a16]">
                  {formatMoney(variant.price, state.settings.currency)}
                </p>
              </div>
              <div className="inline-flex shrink-0 items-center border border-[#d8cbbd] bg-[#faf7f3]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-8 w-7 items-center justify-center text-[#231518] hover:bg-[#f3ede5]"
                >
                  <Minus size={13} />
                </button>
                <span className="tabular-nums w-7 text-center text-xs font-semibold">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                  aria-label="Increase quantity"
                  className="flex h-8 w-7 items-center justify-center text-[#231518] hover:bg-[#f3ede5]"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#3b0a16]">Full Name *</span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ali Raza"
                  className="w-full border border-[#d8cbbd] bg-white px-3 py-2.5 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#3b0a16]">
                  WhatsApp / Phone *
                </span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                  className="w-full border border-[#d8cbbd] bg-white px-3 py-2.5 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#3b0a16]">City *</span>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lahore, Karachi, Islamabad..."
                  className="w-full border border-[#d8cbbd] bg-white px-3 py-2.5 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#3b0a16]">Province</span>
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full border border-[#d8cbbd] bg-white px-3 py-2.5 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
                >
                  <option>Punjab</option>
                  <option>Sindh</option>
                  <option>Khyber Pakhtunkhwa</option>
                  <option>Islamabad (ICT)</option>
                  <option>Balochistan</option>
                  <option>Azad Kashmir / GB</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#3b0a16]">
                Complete Delivery Address *
              </span>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House / Street / Block / Sector / Landmark"
                className="w-full border border-[#d8cbbd] bg-white px-3 py-2 text-sm text-[#231518] focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#8a6b48]">
                Payment Method
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {enabledPaymentMethods.map((method) => {
                  const active = paymentKind === method.kind;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentKind(method.kind)}
                      className={`flex items-center gap-2.5 border p-3 text-left transition-colors ${
                        active
                          ? 'border-[#3b0a16] bg-[#3b0a16] text-[#faf7f3]'
                          : 'border-[#d8cbbd] bg-white text-[#231518] hover:border-[#3b0a16]'
                      }`}
                    >
                      {method.kind === 'cod' ? (
                        <Banknote size={18} className={active ? 'text-[#e2be84]' : 'text-[#3b0a16]'} />
                      ) : method.kind === 'bank' ? (
                        <Building2 size={18} className={active ? 'text-[#e2be84]' : 'text-[#3b0a16]'} />
                      ) : (
                        <Smartphone size={18} className={active ? 'text-[#e2be84]' : 'text-[#3b0a16]'} />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{method.name}</p>
                        <p className={`truncate text-[10px] ${active ? 'text-[#e2be84]' : 'text-[#6f5e5b]'}`}>
                          {method.kind === 'cod'
                            ? 'Pay at doorstep'
                            : method.kind === 'bank'
                              ? 'Bank / IBFT / Raast'
                              : 'Wallet transfer'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {paymentKind !== 'cod' && selectedMethod && (
                <div className="mt-2.5 space-y-2 border border-[#d8cbbd] bg-white p-3 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      {selectedMethod.kind === 'bank' && selectedMethod.bankName && (
                        <p className="font-semibold text-[#8a6b48]">{selectedMethod.bankName}</p>
                      )}
                      <p className="font-semibold text-[#3b0a16]">
                        {selectedMethod.accountTitle || `${selectedMethod.name} Account`}
                      </p>
                      <p className="tabular-nums break-all font-medium text-[#231518]">
                        {selectedMethod.accountNumber || 'Contact WhatsApp for number'}
                      </p>
                      {selectedMethod.kind === 'bank' && selectedMethod.iban && (
                        <p className="tabular-nums mt-0.5 break-all text-[11px] text-[#5c4c49]">
                          IBAN: {selectedMethod.iban}
                        </p>
                      )}
                    </div>
                    {selectedMethod.accountNumber && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(selectedMethod.accountNumber)}
                        className="inline-flex shrink-0 items-center gap-1 border border-[#d8cbbd] px-2.5 py-1 text-[11px] font-medium text-[#3b0a16] hover:bg-[#f3ede5]"
                      >
                        <Copy size={12} /> Copy
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={jazzCashTid}
                    onChange={(e) => setJazzCashTid(e.target.value)}
                    placeholder={`Enter ${selectedMethod.name} TID / Ref ID${selectedMethod.requireTransactionId ? ' *' : ' (optional)'}`}
                    className="w-full border border-[#d8cbbd] bg-[#faf7f3] px-3 py-2 text-xs text-[#231518] focus:border-[#3b0a16] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6f5e5b]">
                Order Notes (Optional)
              </span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred delivery time or gift note"
                className="w-full border border-[#d8cbbd] bg-white px-3 py-2 text-xs text-[#231518] focus:border-[#3b0a16] focus:outline-none"
              />
            </label>

            <div className="space-y-1 border-t border-[#e5dbd0] pt-3 text-xs">
              <div className="flex justify-between text-[#6f5e5b]">
                <span>Subtotal ({quantity} item{quantity === 1 ? '' : 's'})</span>
                <span className="tabular-nums">{formatMoney(subtotal, state.settings.currency)}</span>
              </div>
              <div className="flex justify-between text-[#6f5e5b]">
                <span>Delivery</span>
                <span className="tabular-nums">
                  {shippingFee === 0 ? 'Free' : formatMoney(shippingFee, state.settings.currency)}
                </span>
              </div>
              {codFee > 0 && (
                <div className="flex justify-between text-[#6f5e5b]">
                  <span>COD Fee</span>
                  <span className="tabular-nums">{formatMoney(codFee, state.settings.currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#efe7dd] pt-2 text-sm font-semibold text-[#3b0a16]">
                <span>Total Payable</span>
                <span className="tabular-nums">{formatMoney(total, state.settings.currency)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedMethod}
              className="w-full bg-[#3b0a16] py-3.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#faf7f3] transition-colors hover:bg-[#541222] disabled:opacity-60"
            >
              {submitting
                ? 'Placing Order...'
                : `Confirm Order — ${formatMoney(total, state.settings.currency)}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
