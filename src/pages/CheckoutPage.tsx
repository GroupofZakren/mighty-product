import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Order, PaymentKind } from '@/types/store';
import { useStore } from '@/context/StoreContext';
import { createIdempotencyKey } from '@/lib/api';
import { downloadOrderReceipt } from '@/lib/receipt';
import { formatMoney, getWhatsAppUrl, readFileAsCompressedDataUrl } from '@/lib/shopify';
import { ProductArtwork } from '@/components/BrandVisuals';

const PROVINCES = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad Capital Territory',
  'Azad Jammu & Kashmir',
  'Gilgit-Baltistan',
];

export function CheckoutPage() {
  const { state, enabledPaymentMethods, cartSubtotal, calculateShipping, placeOrder } = useStore();

  const [selectedKind, setSelectedKind] = useState<PaymentKind>(
    enabledPaymentMethods[0]?.kind ?? 'cod',
  );
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [province, setProvince] = useState('Punjab');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [notes, setNotes] = useState('');
  const [jazzCashTid, setJazzCashTid] = useState('');
  const [paymentProofUrl, setPaymentProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());

  useEffect(() => {
    if (
      enabledPaymentMethods.length > 0 &&
      !enabledPaymentMethods.some((m) => m.kind === selectedKind)
    ) {
      setSelectedKind(enabledPaymentMethods[0]!.kind);
    }
  }, [enabledPaymentMethods, selectedKind]);

  const activeMethod =
    enabledPaymentMethods.find((m) => m.kind === selectedKind) ?? enabledPaymentMethods[0];
  const shippingFee = calculateShipping(cartSubtotal);
  const codFee =
    activeMethod?.kind === 'cod' ? Math.max(0, Number(activeMethod.extraFee) || 0) : 0;
  const grandTotal = cartSubtotal + shippingFee + codFee;

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Please copy the number manually.');
    }
  };

  const handleProofUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingProof(true);
    try {
      const dataUrl = await readFileAsCompressedDataUrl(file, 900, 0.8);
      setPaymentProofUrl(dataUrl);
      toast.success('Payment screenshot attached');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not attach screenshot.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    if (!activeMethod) {
      const msg = 'No payment method is currently enabled in Admin Studio.';
      setSubmitError(msg);
      toast.error(msg);
      return;
    }
    if (state.cart.length === 0) {
      const msg = 'Your shopping bag is empty.';
      setSubmitError(msg);
      toast.error(msg);
      return;
    }
    if (!fullName.trim() || !phone.trim() || !city.trim() || !address.trim()) {
      const msg = 'Please complete all required delivery details.';
      setSubmitError(msg);
      toast.error(msg);
      return;
    }
    if (
      activeMethod.kind === 'cod' &&
      activeMethod.maxOrderAmount > 0 &&
      grandTotal > activeMethod.maxOrderAmount
    ) {
      const msg = `Cash on Delivery is limited to ${formatMoney(activeMethod.maxOrderAmount, state.settings.currency)}. Please choose an online payment option for this order.`;
      setSubmitError(msg);
      toast.error(msg);
      return;
    }
    if (
      activeMethod.kind === 'cod' &&
      activeMethod.minOrderAmount > 0 &&
      grandTotal < activeMethod.minOrderAmount
    ) {
      const msg = `Minimum order for Cash on Delivery is ${formatMoney(activeMethod.minOrderAmount, state.settings.currency)}.`;
      setSubmitError(msg);
      toast.error(msg);
      return;
    }
    const isOnline = activeMethod.kind !== 'cod';
    if (isOnline && activeMethod.requireTransactionId && !jazzCashTid.trim()) {
      const msg = `Please enter your ${activeMethod.name} Transaction / Reference ID to submit your payment proof.`;
      setSubmitError(msg);
      toast.error(msg);
      return;
    }
    if (isOnline && activeMethod.requirePaymentProof && !paymentProofUrl) {
      const msg = `Please upload your ${activeMethod.name} payment screenshot.`;
      setSubmitError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    try {
      const order = await placeOrder({
        customer: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          province,
          city: city.trim(),
          address: address.trim(),
          postalCode: postalCode.trim(),
          notes: notes.trim(),
        },
        paymentKind: activeMethod.kind,
        jazzCashTid: isOnline ? jazzCashTid.trim() : undefined,
        paymentProofUrl: isOnline ? paymentProofUrl : undefined,
        idempotencyKey: idempotencyKeyRef.current,
      });

      idempotencyKeyRef.current = createIdempotencyKey();
      setConfirmedOrder(order);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast.success(`Order ${order.orderNumber} placed successfully`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not place your order. Please try again.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    const waText = [
      `Assalam-o-Alaikum ${state.settings.brandName}!`,
      `Order Received: ${confirmedOrder.orderNumber}`,
      `Name: ${confirmedOrder.customer.fullName}`,
      `Phone: ${confirmedOrder.customer.phone}`,
      `City: ${confirmedOrder.customer.city}`,
      `Payment: ${confirmedOrder.paymentMethodName}`,
      confirmedOrder.jazzCashTid ? `TID / Ref ID: ${confirmedOrder.jazzCashTid}` : '',
      `Total: ${formatMoney(confirmedOrder.total, confirmedOrder.currency)}`,
    ]
      .filter(Boolean)
      .join('\n');

    const waUrl = state.settings.whatsapp ? getWhatsAppUrl(state.settings.whatsapp, waText) : '';

    return (
      <main className="mx-auto min-h-[75vh] max-w-3xl px-4 py-10 sm:px-5 sm:py-12 lg:py-16">
        <div className="print-area border border-[#e5dbd0] bg-white p-6 sm:p-10">
          <div className="text-center">
            <CheckCircle2 size={44} strokeWidth={1.5} className="mx-auto text-[#46693e]" />
            <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.2em] text-[#8a6b48]">
              Order Received
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-[#3b0a16] sm:text-4xl">
              Thank you, {confirmedOrder.customer.fullName.split(' ')[0]}
            </h1>
            <p className="mt-2 text-sm text-[#6f5e5b]">
              Your order <strong className="tabular-nums font-semibold text-[#231518]">{confirmedOrder.orderNumber}</strong> is{' '}
              {confirmedOrder.paymentKind !== 'cod'
                ? `pending manual ${confirmedOrder.paymentMethodName} verification.`
                : 'confirmed for Cash on Delivery.'}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 border-y border-[#e5dbd0] py-6 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a6b48]">
                Delivery Details
              </p>
              <p className="mt-2 text-sm font-medium text-[#231518]">{confirmedOrder.customer.fullName}</p>
              <p className="text-sm text-[#5c4c49]">{confirmedOrder.customer.phone}</p>
              <p className="mt-1 break-words text-sm text-[#5c4c49]">{confirmedOrder.customer.address}</p>
              <p className="text-sm text-[#5c4c49]">
                {confirmedOrder.customer.city}, {confirmedOrder.customer.province}
                {confirmedOrder.customer.postalCode ? ` ${confirmedOrder.customer.postalCode}` : ''}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a6b48]">
                Payment Summary
              </p>
              <p className="mt-2 text-sm font-medium text-[#231518]">{confirmedOrder.paymentMethodName}</p>
              {confirmedOrder.jazzCashTid && (
                <p className="tabular-nums mt-1 break-all text-xs text-[#5c4c49]">
                  Transaction ID: {confirmedOrder.jazzCashTid}
                </p>
              )}
              {confirmedOrder.paymentKind !== 'cod' && (
                <p className="mt-1 text-xs font-medium text-[#8a6b48]">
                  Payment Verification: Pending Review
                </p>
              )}
              <p className="mt-1 text-xs text-[#6f5e5b]">
                Estimated Delivery: {state.settings.deliveryEstimate}
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            {confirmedOrder.items.map((item) => (
              <div key={item.key} className="flex items-start justify-between gap-3 text-sm">
                <span className="min-w-0 text-[#231518]">
                  {item.title} <span className="text-[#6f5e5b]">({item.variantTitle}) × {item.quantity}</span>
                </span>
                <span className="tabular-nums shrink-0 font-medium text-[#231518]">
                  {formatMoney(item.price * item.quantity, confirmedOrder.currency)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-6 space-y-1.5 border-t border-[#e5dbd0] pt-4 text-sm">
            <div className="flex justify-between text-[#6f5e5b]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatMoney(confirmedOrder.subtotal, confirmedOrder.currency)}</span>
            </div>
            <div className="flex justify-between text-[#6f5e5b]">
              <span>Shipping</span>
              <span className="tabular-nums">
                {confirmedOrder.shippingFee === 0 ? 'Free' : formatMoney(confirmedOrder.shippingFee, confirmedOrder.currency)}
              </span>
            </div>
            {confirmedOrder.codFee > 0 && (
              <div className="flex justify-between text-[#6f5e5b]">
                <span>Cash on Delivery Fee</span>
                <span className="tabular-nums">{formatMoney(confirmedOrder.codFee, confirmedOrder.currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#efe7dd] pt-2.5 text-lg font-semibold text-[#3b0a16]">
              <span>Total Amount</span>
              <span className="tabular-nums">{formatMoney(confirmedOrder.total, confirmedOrder.currency)}</span>
            </div>
          </div>

          <div className="no-print mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                void downloadOrderReceipt(confirmedOrder, state.settings).then(() => {
                  toast.success('Receipt downloaded');
                });
              }}
              className="inline-flex items-center gap-2 border border-[#d8cbbd] bg-white px-5 py-2.5 text-xs font-medium text-[#231518] hover:border-[#3b0a16]"
            >
              <Download size={14} /> Download Receipt
            </button>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-[#256948] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1e553b]"
              >
                <MessageCircle size={14} /> Send on WhatsApp
              </a>
            )}
            <Link
              to={`/track-order?order=${encodeURIComponent(confirmedOrder.orderNumber)}`}
              className="inline-flex items-center gap-2 bg-[#3b0a16] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#541222]"
            >
              Track Order <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (state.cart.length === 0) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 py-20 text-center">
        <h1 className="font-display text-4xl text-[#3b0a16]">Your bag is empty</h1>
        <p className="mt-3 text-sm text-[#6f5e5b]">
          Add items from our collection before proceeding to checkout.
        </p>
        <Link
          to="/shop"
          className="mt-7 inline-flex items-center gap-2 bg-[#3b0a16] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3]"
        >
          Browse Products <ArrowRight size={14} />
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1380px] px-4 py-8 sm:px-5 sm:py-10 lg:px-8 lg:py-14">
      <Link
        to="/shop"
        className="inline-flex items-center gap-2 text-xs font-medium text-[#6f5e5b] hover:text-[#3b0a16]"
      >
        <ArrowLeft size={14} /> Continue Shopping
      </Link>

      <div className="mt-4 border-b border-[#e5dbd0] pb-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8a6b48]">
          Secure Checkout
        </p>
        <h1 className="mt-1 font-display text-3xl font-medium text-[#3b0a16] sm:text-4xl">
          Complete Your Order
        </h1>
      </div>

      <form onSubmit={(e) => void handleSubmitOrder(e)} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Shipping + Payment */}
        <div className="min-w-0 space-y-6 sm:space-y-8 lg:col-span-7">
          {/* Step 1: Delivery Information */}
          <section className="border border-[#e5dbd0] bg-white p-5 sm:p-8">
            <h2 className="font-display text-2xl font-semibold text-[#3b0a16]">
              01. Delivery Details
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="text-xs font-medium text-[#231518]">
                Full Name *
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ali Hassan"
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="text-xs font-medium text-[#231518]">
                Mobile / WhatsApp Number *
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="text-xs font-medium text-[#231518]">
                Email Address (optional)
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="text-xs font-medium text-[#231518]">
                Province *
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                >
                  {PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-medium text-[#231518]">
                City *
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lahore, Karachi, Islamabad..."
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="text-xs font-medium text-[#231518]">
                Postal Code (optional)
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="e.g. 54000"
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="text-xs font-medium text-[#231518] sm:col-span-2">
                Full Street Address *
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House #, Street #, Block / Sector / Landmark"
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>

              <label className="text-xs font-medium text-[#231518] sm:col-span-2">
                Delivery Notes (optional)
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any special instruction or gift card message..."
                  className="mt-1.5 w-full border border-[#d8cbbd] bg-[#faf7f3] px-3.5 py-2 text-sm focus:border-[#3b0a16] focus:outline-none"
                />
              </label>
            </div>
          </section>

          {/* Step 2: Payment Method */}
          <section className="border border-[#e5dbd0] bg-white p-5 sm:p-8">
            <h2 className="font-display text-2xl font-semibold text-[#3b0a16]">
              02. Payment Method
            </h2>
            <p className="mt-1 text-xs text-[#6f5e5b]">
              Choose your preferred payment method below. Managed live by {state.settings.brandName}.
            </p>

            {enabledPaymentMethods.length === 0 ? (
              <p className="mt-4 border border-[#e5dbd0] bg-[#faf7f3] p-4 text-sm text-[#9b2226]">
                No payment method is currently enabled. Please enable a payment account in Admin
                Studio.
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                {enabledPaymentMethods.map((method) => {
                  const active = activeMethod?.id === method.id;
                  const isOnline = method.kind !== 'cod';
                  const isBank = method.kind === 'bank';

                  return (
                    <div
                      key={method.id}
                      className={`border transition-colors ${
                        active ? 'border-[#3b0a16] bg-[#faf7f3]' : 'border-[#e5dbd0] bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedKind(method.kind);
                          setSubmitError(null);
                        }}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              active ? 'border-[#3b0a16]' : 'border-[#b9aba0]'
                            }`}
                          >
                            {active && <span className="h-2 w-2 rounded-full bg-[#3b0a16]" />}
                          </span>
                          {method.kind === 'bank' ? (
                            <Building2 size={20} className="shrink-0 text-[#3b0a16]" />
                          ) : isOnline ? (
                            <Smartphone size={20} className="shrink-0 text-[#3b0a16]" />
                          ) : (
                            <Banknote size={20} className="shrink-0 text-[#3b0a16]" />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#231518]">{method.name}</p>
                            <p className="text-xs text-[#6f5e5b]">{method.subtitle}</p>
                          </div>
                        </div>

                        {method.kind === 'cod' && (
                          <span className="tabular-nums shrink-0 text-xs font-medium text-[#6f5e5b]">
                            {method.extraFee > 0
                              ? `+${formatMoney(method.extraFee, state.settings.currency)}`
                              : 'No fee'}
                          </span>
                        )}
                      </button>

                      {active && (
                        <div className="border-t border-[#e5dbd0] px-4 py-4 text-sm sm:px-5">
                          <p className="text-xs leading-relaxed text-[#5c4c49]">{method.instructions}</p>

                          {isOnline && (
                            <div className="mt-4 space-y-4">
                              <div className="grid grid-cols-1 gap-3 border border-[#e5dbd0] bg-white p-4 sm:grid-cols-2">
                                {isBank && method.bankName && (
                                  <div className="sm:col-span-2">
                                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#8a6b48]">
                                      Bank Name
                                    </p>
                                    <p className="mt-1 font-semibold text-[#3b0a16]">
                                      {method.bankName}
                                    </p>
                                  </div>
                                )}
                                <div>
                                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#8a6b48]">
                                    Account Title
                                  </p>
                                  <p className="mt-1 break-words font-semibold text-[#231518]">
                                    {method.accountTitle || 'Not set'}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#8a6b48]">
                                    {isBank ? 'Account Number' : `${method.name} Number`}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-2">
                                    <span className="tabular-nums break-all font-semibold text-[#3b0a16]">
                                      {method.accountNumber || 'Not set'}
                                    </span>
                                    {method.accountNumber && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopy(method.accountNumber, `${method.name} number`)
                                        }
                                        className="inline-flex shrink-0 items-center gap-1 border border-[#e5dbd0] px-2 py-0.5 text-[10px] font-medium text-[#3b0a16] hover:border-[#3b0a16]"
                                      >
                                        <Copy size={11} /> Copy
                                      </button>
                                    )}
                                  </div>
                                </div>
                                {isBank && method.iban && (
                                  <div className="sm:col-span-2">
                                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#8a6b48]">
                                      IBAN
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                      <span className="tabular-nums break-all font-medium text-[#231518]">
                                        {method.iban}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopy(method.iban!, 'IBAN')}
                                        className="inline-flex shrink-0 items-center gap-1 border border-[#e5dbd0] px-2 py-0.5 text-[10px] font-medium text-[#3b0a16] hover:border-[#3b0a16]"
                                      >
                                        <Copy size={11} /> Copy
                                      </button>
                                    </div>
                                  </div>
                                )}
                                {!isBank && method.merchantId && (
                                  <div>
                                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#8a6b48]">
                                      Merchant / Till ID
                                    </p>
                                    <p className="tabular-nums mt-1 break-all font-medium text-[#231518]">
                                      {method.merchantId}
                                    </p>
                                  </div>
                                )}
                                {method.qrCodeUrl && (
                                  <div className="sm:col-span-2">
                                    <p className="mb-2 text-[10px] uppercase tracking-[0.14em] text-[#8a6b48]">
                                      Scan QR to Pay
                                    </p>
                                    <img
                                      src={method.qrCodeUrl}
                                      alt={`${method.name} QR code`}
                                      className="h-36 w-36 border border-[#e5dbd0] object-contain p-1"
                                    />
                                  </div>
                                )}
                              </div>

                              <label className="block text-xs font-medium text-[#231518]">
                                {method.name} Transaction / Reference ID{' '}
                                {method.requireTransactionId ? '*' : '(optional)'}
                                <input
                                  type="text"
                                  required={method.requireTransactionId}
                                  value={jazzCashTid}
                                  onChange={(e) => setJazzCashTid(e.target.value)}
                                  placeholder="e.g. 012345678901"
                                  className="tabular-nums mt-1.5 w-full border border-[#d8cbbd] bg-white px-3.5 py-2.5 text-sm focus:border-[#3b0a16] focus:outline-none"
                                />
                              </label>

                              <div>
                                <p className="mb-1.5 text-xs font-medium text-[#231518]">
                                  Payment Screenshot{' '}
                                  {method.requirePaymentProof ? '*' : '(optional)'}
                                </p>
                                <label className="flex cursor-pointer items-center gap-2 border border-dashed border-[#c8b9a9] bg-white px-4 py-3 text-xs text-[#5c4c49] hover:border-[#3b0a16]">
                                  <Upload size={15} className="shrink-0 text-[#3b0a16]" />
                                  <span className="min-w-0 truncate">
                                    {uploadingProof
                                      ? 'Attaching screenshot...'
                                      : paymentProofUrl
                                        ? 'Screenshot attached — click to replace'
                                        : 'Upload payment screenshot (JPG, PNG, WebP)'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={(e) => void handleProofUpload(e.target.files?.[0])}
                                    className="hidden"
                                  />
                                </label>
                                {paymentProofUrl && (
                                  <img
                                    src={paymentProofUrl}
                                    alt="Uploaded payment proof"
                                    className="mt-2 h-24 w-auto border border-[#e5dbd0] object-contain"
                                  />
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right: Sticky Order Summary */}
        <aside className="min-w-0 lg:col-span-5">
          <div className="border border-[#e5dbd0] bg-white p-5 sm:p-7 lg:sticky lg:top-24">
            <h2 className="font-display text-2xl font-semibold text-[#3b0a16]">Order Summary</h2>
            <div className="mt-5 max-h-[340px] divide-y divide-[#efe7dd] overflow-y-auto pr-1">
              {state.cart.map((item) => (
                <div key={item.key} className="flex gap-3.5 py-3.5">
                  <div className="relative h-16 w-14 shrink-0 overflow-hidden border border-[#e5dbd0] bg-[#f3ede5]">
                    <ProductArtwork
                      imageUrl={item.imageUrl}
                      title={item.title}
                      style={item.artworkStyle}
                      tone={item.artworkTone}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-semibold text-[#231518]">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[#6f5e5b]">
                      {item.variantTitle} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="tabular-nums shrink-0 text-sm font-medium text-[#231518]">
                    {formatMoney(item.price * item.quantity, state.settings.currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-2 border-t border-[#e5dbd0] pt-4 text-sm">
              <div className="flex justify-between text-[#6f5e5b]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#231518]">
                  {formatMoney(cartSubtotal, state.settings.currency)}
                </span>
              </div>
              <div className="flex justify-between text-[#6f5e5b]">
                <span>Nationwide Shipping</span>
                <span className="tabular-nums">
                  {shippingFee === 0 ? 'Free' : formatMoney(shippingFee, state.settings.currency)}
                </span>
              </div>
              {codFee > 0 && (
                <div className="flex justify-between text-[#6f5e5b]">
                  <span>Cash on Delivery Fee</span>
                  <span className="tabular-nums">{formatMoney(codFee, state.settings.currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#e5dbd0] pt-3 text-lg font-semibold text-[#3b0a16]">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(grandTotal, state.settings.currency)}</span>
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-4 border border-[#9b2226]/30 bg-[#fdf3f3] px-3.5 py-2.5 text-xs text-[#9b2226]"
              >
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={!activeMethod || submitting}
              className="mt-6 flex w-full items-center justify-center gap-2 bg-[#3b0a16] px-4 py-3.5 text-xs font-semibold uppercase tracking-[0.09em] text-[#faf7f3] transition-colors hover:bg-[#541222] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Placing Order...
                </>
              ) : (
                <>
                  Place Order ({activeMethod?.name ?? 'Unavailable'}) <ArrowRight size={15} />
                </>
              )}
            </button>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11px] text-[#6f5e5b]">
              <ShieldCheck size={14} className="shrink-0 text-[#46693e]" />
              Order totals and details are verified securely on the server
            </p>
          </div>
        </aside>
      </form>
    </main>
  );
}
