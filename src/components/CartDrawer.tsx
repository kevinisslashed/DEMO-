import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatBdt, FREE_SHIPPING_THRESHOLD_BDT } from '../lib/commerce';
import type { CartItem } from '../types';
import { ProductImage } from './ProductImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: number, variant: string, delta: number) => void;
  onRemoveItem: (productId: number, variant: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.priceBdt * item.quantity, 0);
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD_BDT - subtotal);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#E2E8F0] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">Shopping Bag</h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {(() => {
                const count = items.reduce((sum, i) => sum + i.quantity, 0);
                return `${count} ${count === 1 ? 'item' : 'items'} selected`;
              })()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-9 h-9 rounded-lg border border-[#E2E8F0] flex items-center justify-center text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Free Delivery Progress Note */}
        {items.length > 0 && (
          <div className="px-6 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#475569]">
            {remainingForFreeShipping === 0 ? (
              <span className="font-medium text-[#0F172A]">
                Complimentary nationwide delivery unlocked.
              </span>
            ) : (
              <span>
                Add <strong className="font-semibold text-[#0F172A] tabular-nums">{formatBdt(remainingForFreeShipping)}</strong> more for free nationwide delivery.
              </span>
            )}
          </div>
        )}

        {/* Itemized List */}
        <div className="flex-1 overflow-y-auto px-6 py-5 divide-y divide-[#F1F5F9]">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-12 h-12 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-center text-[#64748B] mb-3">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-[#0F172A]">Your bag is empty</p>
              <p className="text-xs text-[#64748B] mt-1 max-w-xs">
                Browse studio headphones, mechanical keyboards, or GaN chargers to get started.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div key={`${item.product.id}-${item.variant}`} className="py-4 first:pt-0 flex gap-4">
                <div className="w-20 h-20 rounded-lg bg-[#F1F3F5] border border-[#E2E8F0] overflow-hidden shrink-0">
                  <ProductImage
                    src={item.product.imageUrl}
                    alt={item.product.name}
                    title={item.product.name}
                    category={item.product.category}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0F172A] truncate">
                        {item.product.name}
                      </h3>
                      <p className="text-xs text-[#64748B] mt-0.5">{item.variant}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product.id, item.variant)}
                      aria-label={`Remove ${item.product.name} (${item.variant})`}
                      className="text-[#94A3B8] hover:text-[#DC2626] p-1 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center border border-[#E2E8F0] rounded-md">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.product.name}`}
                        onClick={() => onUpdateQty(item.product.id, item.variant, -1)}
                        className="w-7 h-7 flex items-center justify-center text-[#0F172A] hover:bg-[#F8FAFC]"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${item.product.name}`}
                        disabled={item.quantity >= Math.min(10, item.product.stock)}
                        onClick={() => onUpdateQty(item.product.id, item.variant, 1)}
                        className="w-7 h-7 flex items-center justify-center text-[#0F172A] disabled:opacity-40 hover:bg-[#F8FAFC]"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="text-sm font-semibold text-[#0F172A] tabular-nums">
                      {formatBdt(item.product.priceBdt * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Subtotal & Checkout CTA */}
        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E2E8F0] bg-[#FAFAFA]">
            <div className="flex items-center justify-between text-sm mb-1">
              <span className="text-[#475569]">Subtotal</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatBdt(subtotal)}
              </span>
            </div>
            <p className="text-xs text-[#64748B] mb-4">
              Delivery calculated at checkout (৳60 Dhaka · ৳120 Nationwide).
            </p>
            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
