import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Package, Search, Truck } from 'lucide-react';
import type { OrderStatus, PaymentKind, PaymentVerificationStatus } from '@/types/store';
import { apiRequest } from '@/lib/api';
import { formatMoney } from '@/lib/shopify';

const ORDER_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending_verification', label: 'Verification' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'delivered', label: 'Delivered' },
];

const PAYMENT_STATUS_LABELS: Record<PaymentVerificationStatus, string> = {
  not_required: 'Pay on Delivery',
  pending: 'Payment Verification Pending',
  verified: 'Payment Verified',
  rejected: 'Payment Needs Review',
};

interface TrackedOrder {
  id: string;
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  paymentKind: PaymentKind;
  paymentMethodName: string;
  paymentVerificationStatus?: PaymentVerificationStatus;
  customerFirstName: string;
  city: string;
  items: {
    key: string;
    title: string;
    variantTitle: string;
    quantity: number;
    price: number;
  }[];
  total: number;
  currency: string;
}

export function TrackOrderPage() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('order') ?? '';
  const [input, setInput] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [matchedOrders, setMatchedOrders] = useState<TrackedOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = submittedQuery.trim();
    if (!q) {
      setMatchedOrders([]);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    void apiRequest<{ orders?: TrackedOrder[]; error?: string }>(
      `/api/orders/track?q=${encodeURIComponent(q)}`,
    )
      .then((res) => {
        if (!active) return;
        if (!res.ok) {
          setError(res.error || 'Could not look up order right now.');
          setMatchedOrders([]);
        } else {
          setMatchedOrders(Array.isArray(res.data?.orders) ? res.data!.orders! : []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [submittedQuery]);

  return (
    <main className="mx-auto min-h-[70vh] max-w-4xl px-4 py-10 sm:px-5 sm:py-12 lg:py-16">
      <div className="border-b border-[#e5dbd0] pb-8 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8a6b48]">
          Order Status
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium text-[#3b0a16] sm:text-5xl">
          Track Your Order
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-[#6f5e5b]">
          Enter your Order Number (e.g. MP-1041) or full mobile phone number to check live
          fulfillment status securely.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSubmittedQuery(input.trim());
        }}
        className="mx-auto mt-8 flex max-w-xl flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8f7f7a]" />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Order number (MP-1041) or phone"
            aria-label="Order number or phone"
            className="w-full border border-[#d8cbbd] bg-white py-3 pl-10 pr-4 text-sm focus:border-[#3b0a16] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="shrink-0 bg-[#3b0a16] px-7 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#faf7f3] hover:bg-[#541222]"
        >
          Check Status
        </button>
      </form>

      <div className="mt-10 space-y-6">
        {!submittedQuery ? (
          <div className="border border-[#e5dbd0] bg-white p-8 text-center sm:p-10">
            <Truck size={32} strokeWidth={1.3} className="mx-auto text-[#c89b5b]" />
            <p className="mt-3 text-sm text-[#6f5e5b]">
              Enter your order ID to view verified status without exposing personal address details.
            </p>
          </div>
        ) : loading ? (
          <div className="border border-[#e5dbd0] bg-white p-10 text-center text-sm text-[#6f5e5b]">
            Checking order status...
          </div>
        ) : error ? (
          <div className="border border-[#e5dbd0] bg-white p-10 text-center text-sm text-[#9b2226]">
            {error}
          </div>
        ) : matchedOrders.length === 0 ? (
          <div className="border border-[#e5dbd0] bg-white p-8 text-center sm:p-10">
            <Package size={32} strokeWidth={1.3} className="mx-auto text-[#c89b5b]" />
            <h2 className="mt-3 font-display text-2xl text-[#3b0a16]">No matching order found</h2>
            <p className="mt-1 text-sm text-[#6f5e5b]">
              Double-check your order ID &ldquo;{submittedQuery}&rdquo; or reach out on WhatsApp for help.
            </p>
          </div>
        ) : (
          matchedOrders.map((order) => {
            const currentIndex = ORDER_STEPS.findIndex((s) => s.key === order.status);
            const payStatus =
              order.paymentVerificationStatus ??
              (order.paymentKind === 'cod' ? 'not_required' : 'pending');
            return (
              <section key={order.id} className="border border-[#e5dbd0] bg-white p-5 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efe7dd] pb-5">
                  <div className="min-w-0">
                    <p className="tabular-nums text-[11px] uppercase tracking-[0.14em] text-[#8a6b48]">
                      Order {order.orderNumber} · {new Date(order.createdAt).toLocaleDateString()} · {order.city}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-semibold text-[#3b0a16] sm:text-3xl">
                      {order.status === 'cancelled'
                        ? 'Order Cancelled'
                        : ORDER_STEPS[Math.max(0, currentIndex)]?.label}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6f5e5b]">
                      Recipient: {order.customerFirstName}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-[#6f5e5b]">{order.paymentMethodName}</p>
                    <p className="text-[11px] font-medium text-[#8a6b48]">
                      {PAYMENT_STATUS_LABELS[payStatus]}
                    </p>
                    <p className="tabular-nums mt-0.5 text-lg font-semibold text-[#3b0a16]">
                      {formatMoney(order.total, order.currency)}
                    </p>
                  </div>
                </div>

                {order.status !== 'cancelled' && (
                  <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-5">
                    {ORDER_STEPS.map((step, idx) => {
                      const done = idx <= currentIndex;
                      return (
                        <div key={step.key} className="flex flex-col items-center text-center">
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold ${
                              done
                                ? 'border-[#3b0a16] bg-[#3b0a16] text-white'
                                : 'border-[#d8cbbd] bg-[#faf7f3] text-[#8f7f7a]'
                            }`}
                          >
                            {done ? <Check size={14} /> : idx + 1}
                          </span>
                          <span className={`mt-2 text-[11px] font-medium ${done ? 'text-[#3b0a16]' : 'text-[#8f7f7a]'}`}>
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-6 border-t border-[#efe7dd] pt-5 text-sm">
                  <p className="font-medium text-[#231518]">Items</p>
                  <ul className="mt-2 space-y-1.5 text-[#5c4c49]">
                    {order.items.map((item) => (
                      <li key={item.key} className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          {item.title} ({item.variantTitle}) × {item.quantity}
                        </span>
                        <span className="tabular-nums shrink-0">
                          {formatMoney(item.price * item.quantity, order.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            );
          })
        )}
      </div>
    </main>
  );
}
