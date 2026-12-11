import { useState } from 'react';
import { Check, Download, Search, X } from 'lucide-react';
import { formatBdt } from '../../lib/commerce';
import type { Order, OrderStatus, PaymentMethod, PaymentStatus } from '../../types';

interface AdminOrdersPanelProps {
  orders: Order[];
  onUpdateOrder: (
    orderId: number,
    updates: {
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
      supplierDispatchRef?: string;
    },
  ) => Promise<void>;
}

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'dispatched',
  'shipped',
  'delivered',
  'cancelled',
];

function getAllowedNextStatuses(current: OrderStatus): OrderStatus[] {
  const map: Record<OrderStatus, OrderStatus[]> = {
    pending: ['pending', 'confirmed', 'cancelled'],
    confirmed: ['confirmed', 'dispatched', 'shipped', 'cancelled'],
    dispatched: ['dispatched', 'shipped', 'delivered', 'cancelled'],
    shipped: ['shipped', 'delivered', 'cancelled'],
    delivered: ['delivered'],
    cancelled: ['cancelled'],
  };
  return map[current] || [current];
}

function getStatusTextColor(status: OrderStatus): string {
  switch (status) {
    case 'delivered':
      return 'text-[#16A34A]';
    case 'pending':
      return 'text-[#D97706]';
    case 'cancelled':
      return 'text-[#DC2626]';
    default:
      return 'text-[#0F172A]';
  }
}

export function AdminOrdersPanel({ orders, onUpdateOrder }: AdminOrdersPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all');
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [dispatchInput, setDispatchInput] = useState('');
  const [savingId, setSavingId] = useState<number | null>(null);

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
    if (paymentFilter !== 'all' && o.paymentMethod !== paymentFilter) return false;
    const q = search.trim().toLowerCase();
    if (
      q &&
      !o.orderCode.toLowerCase().includes(q) &&
      !o.customerName.toLowerCase().includes(q) &&
      !o.customerPhone.toLowerCase().includes(q) &&
      !o.paymentTrxId.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const exportCsv = () => {
    const header = [
      'OrderCode',
      'Customer',
      'Phone',
      'District',
      'PaymentMethod',
      'PaymentStatus',
      'TrxID',
      'TotalBDT',
      'OrderStatus',
      'DispatchRef',
      'CreatedAt',
    ];
    const rows = filtered.map((o) =>
      [
        o.orderCode,
        `"${o.customerName.replace(/"/g, '""')}"`,
        o.customerPhone,
        o.district,
        o.paymentMethod,
        o.paymentStatus,
        o.paymentTrxId,
        o.totalBdt,
        o.orderStatus,
        o.supplierDispatchRef,
        o.createdAt,
      ].join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vektor-bd-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">Order Management</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Verify bKash / Nagad TrxIDs, advance fulfillment stages, and assign supplier tracking refs.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] self-start whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download CSV</span>
        </button>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <label htmlFor="admin-order-search" className="sr-only">
            Search orders
          </label>
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="admin-order-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order #, customer, phone, or TrxID..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="filter-order-status" className="sr-only">
            Filter by order status
          </label>
          <select
            id="filter-order-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            className="px-3 py-2 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          >
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>

          <label htmlFor="filter-payment-method" className="sr-only">
            Filter by payment method
          </label>
          <select
            id="filter-payment-method"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentMethod)}
            className="px-3 py-2 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          >
            <option value="all">All Payments</option>
            <option value="bKash">bKash</option>
            <option value="Nagad">Nagad</option>
            <option value="COD">COD</option>
          </select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] font-medium">
                <th className="py-3 px-4">Order</th>
                <th className="py-3 px-4">Customer &amp; District</th>
                <th className="py-3 px-4">Payment &amp; TrxID</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4">Fulfillment</th>
                <th className="py-3 px-4">Dispatch Ref</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#64748B]">
                    No orders match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((order) => {
                  const allowedStatuses = getAllowedNextStatuses(order.orderStatus);
                  const isBusy = savingId === order.id;

                  return (
                    <tr key={order.id} className="hover:bg-[#F8FAFC]/70 transition-colors">
                      <td className="py-3 px-4 align-top">
                        <span className="font-mono font-semibold text-[#0F172A]">
                          {order.orderCode}
                        </span>
                        <div className="text-[#64748B] mt-0.5 tabular-nums">
                          {(() => {
                            const qty = order.items.reduce((sum, i) => sum + i.quantity, 0);
                            return `${qty} ${qty === 1 ? 'item' : 'items'}`;
                          })()}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-[#0F172A]">{order.customerName}</div>
                        <div className="text-[#64748B] font-mono mt-0.5">
                          {order.customerPhone} · {order.district}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-[#0F172A]">
                          {order.paymentMethod}
                          {order.paymentTrxId && (
                            <span className="ml-1.5 font-mono text-[#475569]">
                              {order.paymentTrxId}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <span
                            className={`font-medium ${
                              order.paymentStatus === 'verified'
                                ? 'text-[#16A34A]'
                                : order.paymentStatus === 'pending_verification'
                                  ? 'text-[#D97706]'
                                  : order.paymentStatus === 'failed'
                                    ? 'text-[#DC2626]'
                                    : 'text-[#64748B]'
                            }`}
                          >
                            {order.paymentStatus === 'pending_verification'
                              ? 'Pending Verification'
                              : order.paymentStatus === 'verified'
                                ? 'Verified'
                                : order.paymentStatus === 'failed'
                                  ? 'Failed'
                                  : 'Pay on Delivery'}
                          </span>
                          {order.paymentStatus === 'pending_verification' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setSavingId(order.id);
                                await onUpdateOrder(order.id, {
                                  paymentStatus: 'verified',
                                  orderStatus:
                                    order.orderStatus === 'pending' ? 'confirmed' : order.orderStatus,
                                });
                                setSavingId(null);
                              }}
                              aria-label={`Verify payment for ${order.orderCode}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0F172A] text-white hover:bg-[#1E293B]"
                            >
                              <Check className="w-3 h-3" />
                              <span>Verify</span>
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        <span className="font-semibold text-[#0F172A] tabular-nums">
                          {formatBdt(order.totalBdt)}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <select
                          aria-label={`Order status for ${order.orderCode}`}
                          disabled={isBusy || allowedStatuses.length <= 1}
                          value={order.orderStatus}
                          onChange={async (e) => {
                            setSavingId(order.id);
                            await onUpdateOrder(order.id, {
                              orderStatus: e.target.value as OrderStatus,
                            });
                            setSavingId(null);
                          }}
                          className={`px-2 py-1 rounded border border-[#E2E8F0] bg-white font-medium ${getStatusTextColor(
                            order.orderStatus,
                          )}`}
                        >
                          {allowedStatuses.map((st) => (
                            <option key={st} value={st}>
                              {st.charAt(0).toUpperCase() + st.slice(1)}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-4 align-top font-mono text-[#475569]">
                        {order.supplierDispatchRef || '—'}
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOrder(order);
                            setDispatchInput(order.supplierDispatchRef);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-[#0F172A] border border-[#E2E8F0] rounded hover:bg-[#F1F5F9] whitespace-nowrap"
                        >
                          Dispatch
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dispatch / Order Inspection Modal */}
      {editingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Manage order ${editingOrder.orderCode}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
          onClick={() => setEditingOrder(null)}
        >
          <div
            className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  Order {editingOrder.orderCode}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {editingOrder.customerName} · {editingOrder.customerPhone}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close order modal"
                onClick={() => setEditingOrder(null)}
                className="w-8 h-8 rounded-lg border border-[#E2E8F0] flex items-center justify-center text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <p className="font-medium text-[#64748B]">Delivery Address</p>
                <p className="text-[#0F172A] mt-0.5">
                  {editingOrder.deliveryAddress}, {editingOrder.district}
                </p>
                {editingOrder.orderNotes && (
                  <p className="text-[#475569] mt-1">Note: {editingOrder.orderNotes}</p>
                )}
              </div>

              <div>
                <p className="font-medium text-[#64748B] mb-1">Line Items</p>
                <div className="border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
                  {editingOrder.items.map((item, idx) => (
                    <div key={idx} className="px-3 py-2 flex items-center justify-between">
                      <span>
                        {item.productName} ({item.variant}) × {item.quantity}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatBdt(item.unitPriceBdt * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="dispatch-ref-input" className="block font-medium text-[#0F172A] mb-1.5">
                  Supplier / Courier Dispatch Reference
                </label>
                <input
                  id="dispatch-ref-input"
                  type="text"
                  value={dispatchInput}
                  onChange={(e) => setDispatchInput(e.target.value)}
                  placeholder="e.g. SZ-AIR-90412 or REDEX-7721"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateOrder(editingOrder.id, {
                      supplierDispatchRef: dispatchInput.trim(),
                      orderStatus:
                        editingOrder.orderStatus === 'confirmed' || editingOrder.orderStatus === 'pending'
                          ? editingOrder.orderStatus === 'pending'
                            ? 'confirmed'
                            : 'dispatched'
                          : editingOrder.orderStatus,
                    });
                    setEditingOrder(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B]"
                >
                  Save Dispatch Ref
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
