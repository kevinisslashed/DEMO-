import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';

export type ActiveRoute = 'store' | 'track' | 'checkout' | 'admin';

interface NavbarProps {
  activeRoute: ActiveRoute;
  cartCount: number;
  onNavigate: (route: ActiveRoute, sectionId?: string) => void;
  onOpenCart: () => void;
}

export function Navbar({
  activeRoute,
  cartCount,
  onNavigate,
  onOpenCart,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (route: ActiveRoute, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(route, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAFAFA]/95 backdrop-blur-sm border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNav('store');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
        >
          Vektor BD
        </a>

        {/* Zone 2: 4 Clean Single-Line Navigation Links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]">
          <a
            href="#catalog"
            onClick={(e) => {
              e.preventDefault();
              handleNav('store', 'catalog');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A] ${
              activeRoute === 'store' ? 'text-[#0F172A] underline underline-offset-8 decoration-[#0F172A]' : ''
            }`}
          >
            Catalog
          </a>
          <a
            href="#fulfillment"
            onClick={(e) => {
              e.preventDefault();
              handleNav('store', 'fulfillment');
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A]"
          >
            Delivery
          </a>
          <button
            type="button"
            onClick={() => handleNav('track')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A] ${
              activeRoute === 'track' ? 'text-[#0F172A] underline underline-offset-8 decoration-[#0F172A]' : ''
            }`}
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={() => handleNav('admin')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A] ${
              activeRoute === 'admin' ? 'text-[#0F172A] underline underline-offset-8 decoration-[#0F172A]' : ''
            }`}
          >
            Admin Console
          </button>
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open shopping bag with ${cartCount} items`}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Compact Mobile Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#E2E8F0] bg-[#FAFAFA] px-4 py-3 flex flex-col gap-1"
        >
          <button
            type="button"
            onClick={() => handleNav('store', 'catalog')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#0F172A] rounded-lg hover:bg-[#F1F5F9]"
          >
            Catalog
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'fulfillment')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#0F172A] rounded-lg hover:bg-[#F1F5F9]"
          >
            Delivery &amp; Warranty
          </button>
          <button
            type="button"
            onClick={() => handleNav('track')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#0F172A] rounded-lg hover:bg-[#F1F5F9]"
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={() => handleNav('admin')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#0F172A] rounded-lg hover:bg-[#F1F5F9]"
          >
            Admin Console
          </button>
        </nav>
      )}
    </header>
  );
}
