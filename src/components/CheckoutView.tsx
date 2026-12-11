import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Copy, Lock, ShieldCheck, Smartphone, Truck } from 'lucide-react';
import {
  BD_DISTRICTS,
  calculateDeliveryFee,
  formatBdt,
  validateBdPhone,
  validatePaymentInput,
} from '../lib/commerce';
import type { CartItem, Order, PaymentMethod, StoreConfig } from '../types';

interface CheckoutViewProps {
  items: CartItem[];
  storeConfig: StoreConfig;
  onBackToStore: () => void;
  onOrderSuccess: (order: Order) => void;
  onTrackOrder: (orderCode: string, phone: string) => void;
}

export function CheckoutView({
  items,
  storeConfig,
  onBackToStore,
  onOrderSuccess,
  onTrackOrder,
}: CheckoutViewProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [district, setDistrict] = useState('Dhaka');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bKash');
  const [paymentSender, setPaymentSender] = useState('');
  const [paymentTrxId, setPaymentTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const subtotal = items.reduce((sum, item) => sum + item.product.priceBdt * item.quantity, 0);
  const deliveryFee = calculateDeliveryFee(district, subtotal);
  const totalPayable = subtotal + deliveryFee;

  if (confirmedOrder) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-10">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#16A34A] shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <p className="text-xs font-medium text-[#16A34A]">Order Confirmed</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
                Order {confirmedOrder.orderCode} Received
              </h1>
              <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                {confirmedOrder.paymentMethod === 'COD'
                  ? `Your Cash on Delivery order is scheduled for dispatch to ${confirmedOrder.district}. Keep ${formatBdt(confirmedOrder.totalBdt)} ready upon courier arrival.`
                  : `Your ${confirmedOrder.paymentMethod} transaction (${confirmedOrder.paymentTrxId}) has been logged for verification and supplier dispatch.`}
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
            <div>
              <p className="text-[#64748B]">Order Reference</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-mono font-semibold text-sm text-[#0F172A]">
                  {confirmedOrder.orderCode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(confirmedOrder.orderCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  aria-label="Copy order code"
                  className="text-[#475569] hover:text-[#0F172A]"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                {copiedCode && <span className="text-[#16A34A]">Copied</span>}
              </div>
            </div>

            <div>
              <p className="text-[#64748B]">Payment Method</p>
              <p className="mt-1 font-semibold text-sm text-[#0F172A]">
                {confirmedOrder.paymentMethod} ·{' '}
                {confirmedOrder.paymentStatus === 'pending_verification'
                  ? 'Verifying TrxID'
                  : 'Pay on Delivery'}
              </p>
            </div>

            <div>
              <p className="text-[#64748B]">Total Payable</p>
              <p className="mt-1 font-semibold text-sm text-[#0F172A] tabular-nums">
                {formatBdt(confirmedOrder.totalBdt)}
              </p>
            </div>
          </div>

          <div className="mt-6 border-t border-[#E2E8F0] pt-6">
            <h2 className="text-xs font-semibold text-[#0F172A] mb-3">Items Ordered</h2>
            <ul className="divide-y divide-[#F1F5F9] text-sm">
              {confirmedOrder.items.map((item, idx) => (
                <li key={idx} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-medium text-[#0F172A]">{item.productName}</span>
                    <span className="text-xs text-[#64748B] ml-2">
                      {item.variant} × {item.quantity}
                    </span>
                  </div>
                  <span className="font-medium text-[#0F172A] tabular-nums">
                    {formatBdt(item.unitPriceBdt * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onTrackOrder(confirmedOrder.orderCode, confirmedOrder.customerPhone)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B]"
            >
              Track Order Status
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="px-5 py-2.5 text-sm font-medium text-[#0F172A] border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC]"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Your shopping bag is empty</h1>
        <p className="text-sm text-[#475569] mt-2">
          Add hardware items from the catalog before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={onBackToStore}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B]"
        >
          Return to Catalog
        </button>
      </main>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (customerName.trim().length < 2) {
      setError('Please enter your full recipient name.');
      return;
    }
    if (!validateBdPhone(customerPhone)) {
      setError('Please enter a valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX).');
      return;
    }
    if (deliveryAddress.trim().length < 8) {
      setError('Please enter your complete house, road, and area address.');
      return;
    }
    const payCheck = validatePaymentInput(paymentMethod, paymentSender, paymentTrxId);
    if (!payCheck.valid) {
      setError(payCheck.error || 'Please check your payment details.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          district,
          deliveryAddress: deliveryAddress.trim(),
          orderNotes: orderNotes.trim(),
          paymentMethod,
          paymentSender: paymentMethod === 'COD' ? '' : paymentSender.trim(),
          paymentTrxId: paymentMethod === 'COD' ? '' : paymentTrxId.trim().toUpperCase(),
          items: items.map((item) => ({
            productId: item.product.id,
            variant: item.variant,
            quantity: item.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not place order. Please review your details.');
        return;
      }
      setConfirmedOrder(data.order);
      onOrderSuccess(data.order);
    } catch {
      setError('Network error while submitting your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeMerchantWallet =
    paymentMethod === 'bKash' ? storeConfig.bkashMerchant : storeConfig.nagadMerchant;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <button
        type="button"
        onClick={onBackToStore}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] mb-6"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Storefront</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Customer & Bangladesh Payment Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7">
            <h1 className="font-display text-xl font-bold text-[#0F172A]">
              Delivery Details (Bangladesh)
            </h1>
            <p className="text-xs text-[#64748B] mt-1">
              Courier confirmation calls are sent to your 11-digit mobile number prior to delivery.
            </p>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="checkout-name" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  Full Name
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Arifur Rahman"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label htmlFor="checkout-phone" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  Mobile Number (BD)
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="checkout-district" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  District / Delivery Zone
                </label>
                <select
                  id="checkout-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                >
                  {BD_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d} {d === 'Dhaka' ? '(৳60)' : '(৳120)'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="checkout-notes" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  Courier Note (Optional)
                </label>
                <input
                  id="checkout-notes"
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="e.g. Call before arrival"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="checkout-address" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                Full Street / House / Flat Address
              </label>
              <textarea
                id="checkout-address"
                required
                rows={2}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="House #, Road #, Sector / Area, Thana"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          {/* Payment Method Card */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7">
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Payment Method
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              Select bKash, Nagad, or Cash on Delivery across Bangladesh.
            </p>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Payment method">
              {(['bKash', 'Nagad', 'COD'] as PaymentMethod[]).map((method) => {
                const active = paymentMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setPaymentMethod(method);
                      setError(null);
                    }}
                    className={`p-3.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-[#0F172A] bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {method === 'COD' ? 'Cash on Delivery' : method}
                      </span>
                      {method === 'COD' ? (
                        <Truck className="w-4 h-4 text-[#475569]" />
                      ) : (
                        <Smartphone
                          className="w-4 h-4"
                          style={{ color: method === 'bKash' ? '#D12053' : '#E35B2B' }}
                        />
                      )}
                    </div>
                    <p className="text-xs text-[#64748B] mt-1">
                      {method === 'COD'
                        ? 'Pay cash on arrival'
                        : `Instant ${method} wallet transfer`}
                    </p>
                  </button>
                );
              })}
            </div>

            {paymentMethod !== 'COD' ? (
              <div className="mt-5 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-4">
                <div className="text-xs text-[#334155] leading-relaxed">
                  <p className="font-semibold text-[#0F172A]">
                    {paymentMethod} Payment Instructions
                  </p>
                  <p className="mt-1">
                    Send <strong className="font-semibold text-[#0F172A] tabular-nums">{formatBdt(totalPayable)}</strong> via{' '}
                    <span className="font-medium">{paymentMethod} Send Money / Payment</span> to Merchant Wallet:{' '}
                    <span className="font-mono font-semibold text-[#0F172A] select-all">
                      {activeMerchantWallet}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="payment-sender" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                      Your {paymentMethod} Number
                    </label>
                    <input
                      id="payment-sender"
                      type="tel"
                      required
                      value={paymentSender}
                      onChange={(e) => setPaymentSender(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="payment-trx" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                      Transaction ID (TrxID)
                    </label>
                    <input
                      id="payment-trx"
                      type="text"
                      required
                      value={paymentTrxId}
                      onChange={(e) => setPaymentTrxId(e.target.value.toUpperCase())}
                      placeholder="e.g. BL94K82MX1"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono uppercase focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] leading-relaxed">
                <p className="font-semibold text-[#0F172A]">Cash on Delivery Terms</p>
                <p className="mt-1">
                  Pay <strong className="text-[#0F172A] tabular-nums">{formatBdt(totalPayable)}</strong> directly to the courier agent after inspecting the sealed outer package. No advance deposit required.
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#DC2626]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 w-full py-3.5 px-6 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Confirming Order...'
                  : `Place Order · ${formatBdt(totalPayable)}`}
              </span>
            </button>
          </div>
        </form>

        {/* Right: Sticky Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 sticky top-24">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Order Summary
          </h2>

          <ul className="mt-4 divide-y divide-[#F1F5F9] text-sm">
            {items.map((item) => (
              <li key={`${item.product.id}-${item.variant}`} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-[#0F172A] truncate">{item.product.name}</p>
                  <p className="text-xs text-[#64748B]">
                    {item.variant} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-semibold text-[#0F172A] tabular-nums shrink-0">
                  {formatBdt(item.product.priceBdt * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-2 text-sm">
            <div className="flex items-center justify-between text-[#475569]">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium text-[#0F172A]">{formatBdt(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-[#475569]">
              <span>Delivery ({district})</span>
              <span className="tabular-nums font-medium text-[#0F172A]">
                {deliveryFee === 0 ? 'Free' : formatBdt(deliveryFee)}
              </span>
            </div>
            <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-base font-bold text-[#0F172A]">
              <span>Total Payable</span>
              <span className="tabular-nums">{formatBdt(totalPayable)}</span>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex items-center gap-2 text-xs text-[#64748B]">
            <ShieldCheck className="w-4 h-4 text-[#0F172A] shrink-0" />
            <span>7-day hardware replacement warranty included.</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
