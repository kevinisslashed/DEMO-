import { ArrowRight, Plus, Search, ShieldCheck, Truck, Wallet } from 'lucide-react';
import { formatBdt } from '../lib/commerce';
import type { Product, ProductCategory } from '../types';
import { ProductImage } from './ProductImage';

interface StorefrontViewProps {
  products: Product[];
  loading: boolean;
  error: string | null;
  selectedCategory: 'All' | ProductCategory;
  searchQuery: string;
  onCategoryChange: (cat: 'All' | ProductCategory) => void;
  onSearchChange: (q: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onRetry: () => void;
}

const CATEGORIES: ('All' | ProductCategory)[] = ['All', 'Audio', 'Keyboards', 'Power'];

export function StorefrontView({
  products,
  loading,
  error,
  selectedCategory,
  searchQuery,
  onCategoryChange,
  onSearchChange,
  onSelectProduct,
  onQuickAdd,
  onRetry,
}: StorefrontViewProps) {
  return (
    <main id="top" className="pb-20">
      {/* Section 1: Minimalist Split Hero Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-14 border-b border-[#E2E8F0]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#475569] mb-4">
                Dhaka Hub · Direct Hardware Sourcing
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A] leading-[1.08] text-balance">
                Precision desk &amp; audio gear, delivered across Bangladesh.
              </h1>
              <p className="mt-5 text-base text-[#475569] leading-relaxed max-w-lg">
                Curated CNC keyboards, hybrid noise-canceling acoustics, and GaN power stations—quality-checked in Dhaka and fulfilled with bKash, Nagad, or Cash on Delivery.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center gap-4">
              <a
                href="#catalog"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Shop Collection</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <p className="text-xs text-[#475569] leading-relaxed">
                ৳60 Dhaka · ৳120 Nationwide · Free over ৳5,000
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[260px] sm:min-h-[360px] rounded-xl overflow-hidden bg-[#EEF1F4] border border-[#E2E8F0]">
              <img
                src="/src/assets/images/hero_desk_setup_1796979843395.jpg"
                alt="Minimalist aluminum mechanical keyboard, wireless studio headphones, and GaN charger on concrete desk"
                referrerPolicy="no-referrer"
                className="w-full h-full lg:h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-200">Flagship Series</p>
                  <p className="text-sm sm:text-base font-semibold text-white">
                    Anodized Aluminum Studio Hardware
                  </p>
                </div>
                <span className="text-xs font-mono text-white/90 whitespace-nowrap shrink-0 tabular-nums">
                  5 Curated Releases
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Featured Product Catalog */}
      <section id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
              Hardware Collection
            </h2>
            <p className="text-sm text-[#475569] mt-1">
              In-stock local inventory and bonded direct-dispatch releases.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Segmented Category Filter */}
            <div
              role="group"
              aria-label="Filter products by category"
              className="inline-flex items-center gap-1 p-1 bg-[#F1F3F5] rounded-lg border border-[#E2E8F0] overflow-x-auto"
            >
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategoryChange(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Live Search */}
            <div className="relative">
              <label htmlFor="catalog-search" className="sr-only">
                Search hardware catalog
              </label>
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="catalog-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search gear..."
                className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3].map((n) => (
              <div key={n} className="border border-[#E2E8F0] rounded-xl bg-white overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-[#EEF1F4]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 bg-[#E2E8F0] rounded" />
                  <div className="h-5 w-3/4 bg-[#E2E8F0] rounded" />
                  <div className="h-4 w-1/3 bg-[#E2E8F0] rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="border border-[#E2E8F0] rounded-xl bg-white p-8 text-center">
            <p className="text-sm font-medium text-[#0F172A]">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B]"
            >
              Retry Loading Catalog
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && products.length === 0 && (
          <div className="border border-[#E2E8F0] rounded-xl bg-white p-12 text-center">
            <p className="text-base font-medium text-[#0F172A]">No matching hardware found</p>
            <p className="text-sm text-[#475569] mt-1">
              Try clearing your search term or switching back to all categories.
            </p>
            <button
              type="button"
              onClick={() => {
                onCategoryChange('All');
                onSearchChange('');
              }}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B]"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* 3-Column Uniform Product Grid */}
        {!loading && !error && products.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {products.map((product) => {
              const outOfStock = product.stock <= 0;
              return (
                <article
                  key={product.id}
                  className="group flex flex-col bg-white border border-[#E2E8F0] rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    aria-label={`Inspect ${product.name}`}
                    className="block w-full aspect-[4/3] bg-[#F1F3F5] overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  >
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.name}
                      title={product.name}
                      category={product.category}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Unboxed Metadata with Typographic Separators */}
                      <div className="flex items-center gap-2 text-xs text-[#64748B]">
                        <span className="font-medium text-[#475569]">{product.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{outOfStock ? 'Out of stock' : `${product.stock} in stock`}</span>
                        <span aria-hidden="true">·</span>
                        <span>{product.leadTimeDays}d dispatch</span>
                      </div>

                      <h3 className="mt-2 font-display text-base font-semibold text-[#0F172A] leading-snug">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="text-left hover:text-[#1D4ED8] transition-colors"
                        >
                          {product.name}
                        </button>
                      </h3>

                      <p className="mt-1.5 text-sm text-[#475569] line-clamp-2 leading-relaxed">
                        {product.shortDescription}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-semibold text-[#0F172A] tabular-nums">
                          {formatBdt(product.priceBdt)}
                        </span>
                        {product.compareAtBdt && product.compareAtBdt > product.priceBdt && (
                          <span className="text-xs text-[#94A3B8] line-through tabular-nums">
                            {formatBdt(product.compareAtBdt)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
                        >
                          Specs
                        </button>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => onQuickAdd(product)}
                          aria-label={`Add ${product.name} to bag`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{outOfStock ? 'Sold Out' : 'Add'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Bangladesh Fulfillment & Payment Architecture */}
      <section id="fulfillment" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-4 border-t border-[#E2E8F0]">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="py-2">
            <div className="w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#0F172A] mb-3">
              <Wallet className="w-4 h-4" />
            </div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              bKash, Nagad &amp; Cash on Delivery
            </h3>
            <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
              Pay instantly via verified bKash or Nagad merchant wallets, or settle in cash at your doorstep anywhere in Bangladesh.
            </p>
          </div>

          <div className="py-2">
            <div className="w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#0F172A] mb-3">
              <Truck className="w-4 h-4" />
            </div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              24h Dhaka &amp; 48–72h Nationwide
            </h3>
            <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
              Flat ৳60 inside Dhaka Metro and ৳120 across all 64 districts. Orders above ৳5,000 qualify for complimentary delivery.
            </p>
          </div>

          <div className="py-2">
            <div className="w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#0F172A] mb-3">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Direct Partner Quality Inspection
            </h3>
            <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
              Every batch sourced from our Shenzhen and Hong Kong hardware partners undergoes local seal and voltage verification prior to dispatch.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
