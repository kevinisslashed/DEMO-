import { useCallback, useEffect, useState } from 'react';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutView } from './components/CheckoutView';
import { Navbar, type ActiveRoute } from './components/Navbar';
import { OrderTrackView } from './components/OrderTrackView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { StorefrontView } from './components/StorefrontView';
import { AdminAuthGate } from './components/admin/AdminAuthGate';
import { AdminDashboard } from './components/admin/AdminDashboard';
import {
  DHAKA_DELIVERY_FEE_BDT,
  FREE_SHIPPING_THRESHOLD_BDT,
  OUTSIDE_DHAKA_DELIVERY_FEE_BDT,
} from './lib/commerce';
import type { CartItem, Order, Product, ProductCategory, StoreConfig } from './types';

const CART_STORAGE_KEY = 'vektor_bd_cart_v1';

const DEFAULT_CONFIG: StoreConfig = {
  brandName: 'Vektor BD',
  bkashMerchant: '01711-004820',
  nagadMerchant: '01819-004820',
  freeShippingThresholdBdt: FREE_SHIPPING_THRESHOLD_BDT,
  dhakaDeliveryFeeBdt: DHAKA_DELIVERY_FEE_BDT,
  outsideDhakaDeliveryFeeBdt: OUTSIDE_DHAKA_DELIVERY_FEE_BDT,
};

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>('store');
  const [products, setProducts] = useState<Product[]>([]);
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(DEFAULT_CONFIG);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedProduct, setInspectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);

  const [trackPrefill, setTrackPrefill] = useState<{ code: string; phone: string }>({
    code: '',
    phone: '',
  });

  // Admin session token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  const fetchCatalogAndConfig = useCallback(async () => {
    setLoadingProducts(true);
    setProductsError(null);
    try {
      const [prodRes, cfgRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/store/config'),
      ]);
      if (!prodRes.ok) throw new Error('Unable to load hardware catalog.');
      const prodData = await prodRes.json();
      setProducts(prodData.products || []);
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json();
        setStoreConfig(cfgData);
      }
    } catch (err) {
      setProductsError(err instanceof Error ? err.message : 'Unable to load storefront.');
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalogAndConfig();
  }, [fetchCatalogAndConfig]);

  const filteredProducts = products.filter((p) => {
    if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
    const q = searchQuery.trim().toLowerCase();
    if (
      q &&
      !p.name.toLowerCase().includes(q) &&
      !p.shortDescription.toLowerCase().includes(q) &&
      !p.category.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const handleNavigate = (nextRoute: ActiveRoute, sectionId?: string) => {
    setRoute(nextRoute);
    if (sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAddToCart = (product: Product, variant: string, quantity = 1) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.product.id === product.id && i.variant === variant,
      );
      if (idx >= 0) {
        const updated = [...prev];
        const nextQty = Math.min(Math.min(10, product.stock), updated[idx].quantity + quantity);
        updated[idx] = { ...updated[idx], product, quantity: nextQty };
        return updated;
      }
      return [...prev, { product, variant, quantity: Math.min(quantity, product.stock) }];
    });
    setCartOpen(true);
  };

  const handleUpdateQty = (productId: number, variant: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId || item.variant !== variant) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return { ...item, quantity: Math.min(Math.min(10, item.product.stock), nextQty) };
        })
        .filter((item): item is CartItem => item !== null),
    );
  };

  const handleRemoveItem = (productId: number, variant: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.product.id === productId && item.variant === variant)),
    );
  };

  const handleOrderSuccess = (_order: Order) => {
    setCart([]);
    fetchCatalogAndConfig();
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#0F172A]">
      <Navbar
        activeRoute={route}
        cartCount={cartCount}
        onNavigate={handleNavigate}
        onOpenCart={() => setCartOpen(true)}
      />

      <div className="flex-1">
        {route === 'store' && (
          <StorefrontView
            products={filteredProducts}
            loading={loadingProducts}
            error={productsError}
            selectedCategory={selectedCategory}
            searchQuery={searchQuery}
            onCategoryChange={setSelectedCategory}
            onSearchChange={setSearchQuery}
            onSelectProduct={(p) => setInspectedProduct(p)}
            onQuickAdd={(p) => handleAddToCart(p, p.variants[0] || 'Standard', 1)}
            onRetry={fetchCatalogAndConfig}
          />
        )}

        {route === 'checkout' && (
          <CheckoutView
            items={cart}
            storeConfig={storeConfig}
            onBackToStore={() => handleNavigate('store')}
            onOrderSuccess={handleOrderSuccess}
            onTrackOrder={(code, phone) => {
              setTrackPrefill({ code, phone });
              handleNavigate('track');
            }}
          />
        )}

        {route === 'track' && (
          <OrderTrackView
            initialOrderCode={trackPrefill.code}
            initialPhone={trackPrefill.phone}
          />
        )}

        {route === 'admin' &&
          (!adminToken ? (
            <AdminAuthGate
              token={adminToken}
              onAuthenticated={(token) => setAdminToken(token)}
              onBackToStore={() => handleNavigate('store')}
            />
          ) : (
            <AdminDashboard
              token={adminToken}
              storeConfig={storeConfig}
              onRefreshStore={fetchCatalogAndConfig}
              onSignOut={() => setAdminToken(null)}
              onBackToStore={() => handleNavigate('store')}
            />
          ))}
      </div>

      {/* Minimal Footer */}
      {route !== 'admin' && (
        <footer className="border-t border-[#E2E8F0] bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#64748B]">
            <div>
              <span className="font-display font-semibold text-[#0F172A]">Vektor BD</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Banani, Dhaka 1213, Bangladesh · bKash / Nagad / COD</span>
            </div>

            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => handleNavigate('store', 'catalog')}
                className="hover:text-[#0F172A]"
              >
                Catalog
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('track')}
                className="hover:text-[#0F172A]"
              >
                Track Order
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className="hover:text-[#0F172A]"
              >
                Admin Console
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Product Detail Modal */}
      {inspectedProduct && (
        <ProductDetailModal
          product={inspectedProduct}
          onClose={() => setInspectedProduct(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {/* Slide-over Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onCheckout={() => {
          setCartOpen(false);
          handleNavigate('checkout');
        }}
      />
    </div>
  );
}
