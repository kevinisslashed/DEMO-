import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Settings,
  Truck,
} from 'lucide-react';
import { formatBdt } from '../../lib/commerce';
import type {
  AdminOverview,
  AdminProduct,
  Order,
  OrderStatus,
  PaymentStatus,
  ProductCategory,
  StoreConfig,
  Supplier,
} from '../../types';
import { AdminOrdersPanel } from './AdminOrdersPanel';
import { AdminProductsPanel } from './AdminProductsPanel';
import { AdminSuppliersPanel } from './AdminSuppliersPanel';

type AdminTab = 'overview' | 'orders' | 'products' | 'suppliers' | 'settings';

interface AdminDashboardProps {
  token: string;
  storeConfig: StoreConfig;
  onRefreshStore: () => Promise<void>;
  onSignOut: () => void;
  onBackToStore: () => void;
}

export function AdminDashboard({
  token,
  storeConfig,
  onRefreshStore,
  onSignOut,
  onBackToStore,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bkashInput, setBkashInput] = useState(storeConfig.bkashMerchant);
  const [nagadInput, setNagadInput] = useState(storeConfig.nagadMerchant);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [ovRes, ordRes, prodRes, supRes] = await Promise.all([
        fetch('/api/admin/overview', { headers }),
        fetch('/api/admin/orders', { headers }),
        fetch('/api/admin/products', { headers }),
        fetch('/api/admin/suppliers', { headers }),
      ]);

      if (ovRes.status === 401 || ordRes.status === 401) {
        onSignOut();
        return;
      }
      if (!ovRes.ok || !ordRes.ok || !prodRes.ok || !supRes.ok) {
        throw new Error('Failed to load operations data.');
      }

      const [ovData, ordData, prodData, supData] = await Promise.all([
        ovRes.json(),
        ordRes.json(),
        prodRes.json(),
        supRes.json(),
      ]);

      setOverview(ovData.overview);
      setOrders(ordData.orders);
      setProducts(prodData.products);
      setSuppliers(supData.suppliers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load console data.');
    } finally {
      setLoading(false);
    }
  }, [token, onSignOut]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setBkashInput(storeConfig.bkashMerchant);
    setNagadInput(storeConfig.nagadMerchant);
  }, [storeConfig]);

  const handleUpdateOrder = async (
    orderId: number,
    updates: {
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
      supplierDispatchRef?: string;
    },
  ) => {
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      await loadAll();
    }
  };

  const handleCreateProduct = async (payload: {
    name: string;
    sku: string;
    category: ProductCategory;
    shortDescription: string;
    priceBdt: number;
    costBdt: number;
    stock: number;
    supplierId: number | null;
    variants: string[];
  }) => {
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await Promise.all([loadAll(), onRefreshStore()]);
    return { ok: true };
  };

  const handleUpdateProduct = async (
    id: number,
    updates: Partial<{
      name: string;
      category: ProductCategory;
      shortDescription: string;
      priceBdt: number;
      costBdt: number;
      stock: number;
      supplierId: number | null;
      active: boolean;
    }>,
  ) => {
    const res = await fetch(`/api/admin/products/${id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await Promise.all([loadAll(), onRefreshStore()]);
    return { ok: true };
  };

  const handleDeleteProduct = async (id: number) => {
    await fetch(`/api/admin/products/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    await Promise.all([loadAll(), onRefreshStore()]);
  };

  const handleCreateSupplier = async (payload: {
    name: string;
    code: string;
    region: string;
    contactName: string;
    contactChannel: string;
    leadTimeDays: number;
    fulfillmentRate: number;
    notes: string;
  }) => {
    const res = await fetch('/api/admin/suppliers', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await loadAll();
    return { ok: true };
  };

  const handleUpdateSupplier = async (
    id: number,
    updates: Partial<{
      name: string;
      region: string;
      contactName: string;
      contactChannel: string;
      leadTimeDays: number;
      fulfillmentRate: number;
      status: 'active' | 'paused';
      notes: string;
    }>,
  ) => {
    const res = await fetch(`/api/admin/suppliers/${id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await Promise.all([loadAll(), onRefreshStore()]);
    return { ok: true };
  };

  const handleDeleteSupplier = async (id: number) => {
    await fetch(`/api/admin/suppliers/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    await Promise.all([loadAll(), onRefreshStore()]);
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsSaved(false);
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        bkashMerchant: bkashInput.trim(),
        nagadMerchant: nagadInput.trim(),
      }),
    });
    if (res.ok) {
      await onRefreshStore();
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ClipboardList },
    { id: 'products', label: 'Products', icon: Boxes },
    { id: 'suppliers', label: 'Suppliers', icon: Truck },
    { id: 'settings', label: 'Payments', icon: Settings },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* 240px Sidebar on Desktop, Clean Horizontal Nav on Mobile */}
      <aside className="lg:w-60 bg-white border-b lg:border-b-0 lg:border-r border-[#E2E8F0] shrink-0 flex flex-col justify-between">
        <div className="p-4 lg:p-5">
          <div className="hidden lg:block pb-4 mb-4 border-b border-[#E2E8F0]">
            <p className="text-xs font-medium text-[#64748B]">Operations</p>
            <p className="font-display text-base font-bold text-[#0F172A] mt-0.5">
              Vektor BD Console
            </p>
          </div>

          <nav aria-label="Admin sections" className="flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-1 p-4 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onBackToStore}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F1F5F9]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>View Storefront</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#DC2626] rounded-lg hover:bg-[#FEF2F2]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl">
        {/* Mobile Quick Actions */}
        <div className="flex lg:hidden items-center justify-between mb-4 pb-3 border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Storefront</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2626]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        {loading && !overview ? (
          <div className="py-16 text-center text-sm text-[#64748B]">
            Loading operations telemetry...
          </div>
        ) : error ? (
          <div className="p-6 bg-white border border-[#FECACA] rounded-xl text-center">
            <p className="text-sm text-[#DC2626] font-medium">{error}</p>
            <button
              type="button"
              onClick={loadAll}
              className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && overview && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-xl font-bold text-[#0F172A]">
                    Business Overview
                  </h1>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Real-time Bangladesh revenue, landed margin, and supplier fulfillment summary.
                  </p>
                </div>

                {/* 4 KPI Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                    <p className="text-xs text-[#64748B]">Gross Revenue</p>
                    <p className="mt-2 font-display text-2xl font-bold text-[#0F172A] tabular-nums">
                      {formatBdt(overview.grossRevenueBdt)}
                    </p>
                    <p className="mt-1 text-xs text-[#475569] tabular-nums">
                      Across {overview.totalOrders} total orders
                    </p>
                  </div>

                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                    <p className="text-xs text-[#64748B]">Net Product Margin</p>
                    <p className="mt-2 font-display text-2xl font-bold text-[#16A34A] tabular-nums">
                      {formatBdt(overview.netProfitBdt)}
                    </p>
                    <p className="mt-1 text-xs text-[#475569]">After landed supplier costs</p>
                  </div>

                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                    <p className="text-xs text-[#64748B]">Pending Action</p>
                    <p className="mt-2 font-display text-2xl font-bold text-[#D97706] tabular-nums">
                      {overview.pendingOrders}
                    </p>
                    <p className="mt-1 text-xs text-[#475569] tabular-nums">
                      {overview.pendingVerifications} awaiting TrxID check
                    </p>
                  </div>

                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                    <p className="text-xs text-[#64748B]">Active Suppliers</p>
                    <p className="mt-2 font-display text-2xl font-bold text-[#0F172A] tabular-nums">
                      {overview.activeSuppliers}
                    </p>
                    <p className="mt-1 text-xs text-[#475569] tabular-nums">
                      {overview.lowStockProducts} SKUs low stock
                    </p>
                  </div>
                </div>

                {/* Payment Method Breakdown + Recent Orders */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5">
                    <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                      Payment Channel Split
                    </h2>
                    <div className="mt-4 divide-y divide-[#F1F5F9] text-xs">
                      {overview.paymentBreakdown.map((item) => (
                        <div key={item.method} className="py-3 flex items-center justify-between">
                          <div>
                            <p className="font-semibold text-[#0F172A]">
                              {item.method === 'COD' ? 'Cash on Delivery' : item.method}
                            </p>
                            <p className="text-[#64748B] tabular-nums">
                              {item.count} {item.count === 1 ? 'order' : 'orders'}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                            {formatBdt(item.revenueBdt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                        Recent Orders
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('orders')}
                        className="text-xs font-medium text-[#1D4ED8] hover:underline"
                      >
                        Manage All
                      </button>
                    </div>
                    <div className="divide-y divide-[#F1F5F9] text-xs">
                      {overview.recentOrders.map((o) => (
                        <div key={o.id} className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <span className="font-mono font-semibold text-[#0F172A]">
                              {o.orderCode}
                            </span>
                            <span className="text-[#475569] ml-2">
                              {o.customerName} · {o.district}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-[#64748B]">{o.paymentMethod}</span>
                            <span className="font-semibold text-[#0F172A] tabular-nums">
                              {formatBdt(o.totalBdt)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'orders' && (
              <AdminOrdersPanel orders={orders} onUpdateOrder={handleUpdateOrder} />
            )}

            {activeTab === 'products' && (
              <AdminProductsPanel
                products={products}
                suppliers={suppliers}
                onCreateProduct={handleCreateProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
              />
            )}

            {activeTab === 'suppliers' && (
              <AdminSuppliersPanel
                suppliers={suppliers}
                onCreateSupplier={handleCreateSupplier}
                onUpdateSupplier={handleUpdateSupplier}
                onDeleteSupplier={handleDeleteSupplier}
              />
            )}

            {activeTab === 'settings' && (
              <div className="max-w-lg bg-white border border-[#E2E8F0] rounded-xl p-6">
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  bKash &amp; Nagad Merchant Wallets
                </h2>
                <p className="text-xs text-[#64748B] mt-1">
                  Wallet numbers displayed to Bangladesh customers during mobile wallet checkout.
                </p>

                <form onSubmit={handleSaveSettings} className="mt-5 space-y-4 text-xs">
                  <div>
                    <label htmlFor="cfg-bkash" className="block font-medium text-[#0F172A] mb-1.5">
                      bKash Merchant / Personal Number
                    </label>
                    <input
                      id="cfg-bkash"
                      type="text"
                      required
                      value={bkashInput}
                      onChange={(e) => setBkashInput(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono"
                    />
                  </div>

                  <div>
                    <label htmlFor="cfg-nagad" className="block font-medium text-[#0F172A] mb-1.5">
                      Nagad Merchant / Personal Number
                    </label>
                    <input
                      id="cfg-nagad"
                      type="text"
                      required
                      value={nagadInput}
                      onChange={(e) => setNagadInput(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B]"
                    >
                      Save Wallet Settings
                    </button>
                    {settingsSaved && (
                      <span className="text-xs font-medium text-[#16A34A]">Settings updated</span>
                    )}
                  </div>
                </form>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
