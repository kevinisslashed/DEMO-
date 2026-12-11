import { useEffect, useState, type FormEvent } from 'react';
import { Check, PackageCheck, Search } from 'lucide-react';
import { formatBdt } from '../lib/commerce';
import type { Order, OrderStatus } from '../types';

interface OrderTrackViewProps {
  initialOrderCode?: string;
  initialPhone?: string;
}

const TRACK_STAGES: { status: OrderStatus; label: string }[] = [
  { status: 'pending', label: 'Order Placed' },
  { status: 'confirmed', label: 'Confirmed' },
  { status: 'dispatched', label: 'Supplier Dispatched' },
  { status: 'shipped', label: 'Out for Delivery' },
  { status: 'delivered', label: 'Delivered' },
];

export function OrderTrackView({ initialOrderCode = '', initialPhone = '' }: OrderTrackViewProps) {
  const [orderCode, setOrderCode] = useState(initialOrderCode);
  const [phone, setPhone] = useState(initialPhone);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLookup = async (code: string, phoneNum: string) => {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({
        orderCode: code.trim().toUpperCase(),
        phone: phoneNum.trim(),
      });
      const res = await fetch(`/api/orders/track?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setOrder(null);
        setError(data.error || 'Order not found.');
        return;
      }
      setOrder(data.order);
    } catch {
      setError('Unable to look up order right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderCode && initialPhone) {
      setOrderCode(initialOrderCode);
      setPhone(initialPhone);
      performLookup(initialOrderCode, initialPhone);
    }
  }, [initialOrderCode, initialPhone]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    performLookup(orderCode, phone);
  };

  const currentStageIdx = order
    ? TRACK_STAGES.findIndex((s) => s.status === order.orderStatus)
    : -1;

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-2">
          <PackageCheck className="w-5 h-5 text-[#0F172A]" />
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Track Your Order</h1>
        </div>
        <p className="text-sm text-[#475569]">
          Enter your Vektor BD order code and mobile number to inspect payment verification and dispatch progress.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label htmlFor="track-code" className="block text-xs font-medium text-[#0F172A] mb-1">
              Order Code
            </label>
            <input
              id="track-code"
              type="text"
              required
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
              placeholder="VKT-1041"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono uppercase focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="track-phone" className="block text-xs font-medium text-[#0F172A] mb-1">
              Mobile Number
            </label>
            <input
              id="track-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01678221190"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              <span>{loading ? '...' : 'Track'}</span>
            </button>
          </div>
        </form>

        <p className="mt-3 text-xs text-[#64748B]">
          Sample tracking ID: <span className="font-mono text-[#0F172A]">VKT-1041</span> ·{' '}
          <span className="font-mono text-[#0F172A]">01678221190</span>
        </p>

        {error && (
          <div role="alert" className="mt-6 p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#DC2626]">
            {error}
          </div>
        )}

        {order && (
          <div className="mt-8 pt-6 border-t border-[#E2E8F0] space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#64748B]">
                  Order <span className="font-mono font-semibold text-[#0F172A]">{order.orderCode}</span> ·{' '}
                  {order.district}
                </p>
                <h2 className="font-display text-lg font-bold text-[#0F172A] mt-0.5">
                  {order.orderStatus === 'cancelled'
                    ? 'Order Cancelled'
                    : `Status: ${order.orderStatus.charAt(0).toUpperCase() + order.orderStatus.slice(1)}`}
                </h2>
              </div>

              <div className="text-right">
                <p className="text-xs text-[#64748B]">
                  {order.paymentMethod} ·{' '}
                  {order.paymentStatus === 'verified'
                    ? 'Payment Verified'
                    : order.paymentStatus === 'pending_verification'
                      ? 'Pending Verification'
                      : 'Pay on Delivery'}
                </p>
                <p className="text-base font-bold text-[#0F172A] tabular-nums">
                  {formatBdt(order.totalBdt)}
                </p>
              </div>
            </div>

            {order.orderStatus !== 'cancelled' && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {TRACK_STAGES.map((stage, idx) => {
                  const completed = idx <= currentStageIdx;
                  return (
                    <div
                      key={stage.status}
                      className={`p-3 rounded-lg border text-xs ${
                        completed
                          ? 'border-[#0F172A] bg-[#F8FAFC] text-[#0F172A]'
                          : 'border-[#E2E8F0] bg-white text-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono">0{idx + 1}</span>
                        {completed && <Check className="w-3.5 h-3.5 text-[#16A34A]" />}
                      </div>
                      <p className="font-medium">{stage.label}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {order.supplierDispatchRef && (
              <p className="text-xs text-[#475569]">
                Courier / Supplier Tracking Ref:{' '}
                <span className="font-mono font-semibold text-[#0F172A]">
                  {order.supplierDispatchRef}
                </span>
              </p>
            )}

            <div className="border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9] text-sm">
              {order.items.map((item, idx) => (
                <div key={idx} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-[#0F172A]">{item.productName}</p>
                    <p className="text-xs text-[#64748B]">
                      {item.variant} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold text-[#0F172A] tabular-nums">
                    {formatBdt(item.unitPriceBdt * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
