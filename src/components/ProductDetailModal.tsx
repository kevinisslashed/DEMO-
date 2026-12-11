import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { formatBdt } from '../lib/commerce';
import type { Product } from '../types';
import { ProductImage } from './ProductImage';

interface ProductDetailModalProps {
  product: Product;
  onClose: () => void;
  onAddToCart: (product: Product, variant: string, quantity: number) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [selectedVariant, setSelectedVariant] = useState(product.variants[0] || 'Standard');
  const [quantity, setQuantity] = useState(1);
  const maxQty = Math.min(10, Math.max(1, product.stock));
  const outOfStock = product.stock <= 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-xl shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#0F172A] hover:bg-[#F1F5F9]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left: Product Image */}
          <div className="md:col-span-6 bg-[#F1F3F5] flex items-center justify-center">
            <ProductImage
              src={product.imageUrl}
              alt={product.name}
              title={product.name}
              category={product.category}
              className="w-full aspect-[4/3] md:aspect-auto md:h-full object-cover"
            />
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <span className="font-medium text-[#475569]">{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{product.sku}</span>
                <span aria-hidden="true">·</span>
                <span>{product.leadTimeDays}d dispatch</span>
              </div>

              <h2 className="mt-2 font-display text-2xl font-bold text-[#0F172A] tracking-tight">
                {product.name}
              </h2>

              <div className="mt-3 flex items-baseline gap-3">
                <span className="text-2xl font-bold text-[#0F172A] tabular-nums">
                  {formatBdt(product.priceBdt)}
                </span>
                {product.compareAtBdt && product.compareAtBdt > product.priceBdt && (
                  <span className="text-sm text-[#94A3B8] line-through tabular-nums">
                    {formatBdt(product.compareAtBdt)}
                  </span>
                )}
              </div>

              <p className="mt-4 text-sm text-[#475569] leading-relaxed">
                {product.description}
              </p>

              {/* Variant Selector */}
              {product.variants.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-medium text-[#475569] mb-2">Finish / Edition</p>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((variant) => {
                      const active = selectedVariant === variant;
                      return (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#0F172A] bg-[#0F172A] text-white'
                              : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#94A3B8]'
                          }`}
                        >
                          {variant}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity & Add CTA */}
              <div className="mt-6 flex items-center gap-3">
                <div className="inline-flex items-center border border-[#E2E8F0] rounded-lg">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-10 h-10 flex items-center justify-center text-[#0F172A] disabled:opacity-40 hover:bg-[#F8FAFC]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= maxQty || outOfStock}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="w-10 h-10 flex items-center justify-center text-[#0F172A] disabled:opacity-40 hover:bg-[#F8FAFC]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    onAddToCart(product, selectedVariant, quantity);
                    onClose();
                  }}
                  className="flex-1 py-2.5 px-5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  {outOfStock ? 'Out of Stock' : `Add to Bag · ${formatBdt(product.priceBdt * quantity)}`}
                </button>
              </div>

              <p className="mt-3 text-xs text-[#64748B]">
                Fulfilled via {product.supplierRegion} · {product.stock} units available
              </p>

              {/* Technical Specs */}
              {product.specs.length > 0 && (
                <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
                  <h3 className="text-xs font-semibold text-[#0F172A] mb-3">
                    Technical Specifications
                  </h3>
                  <dl className="divide-y divide-[#F1F5F9] text-xs">
                    {product.specs.map((spec) => (
                      <div key={spec.label} className="py-2 flex items-center justify-between gap-4">
                        <dt className="text-[#64748B]">{spec.label}</dt>
                        <dd className="font-medium text-[#0F172A] text-right">{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
