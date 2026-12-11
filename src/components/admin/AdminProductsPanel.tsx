import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { calculateMarginPercent, formatBdt } from '../../lib/commerce';
import type { AdminProduct, ProductCategory, Supplier } from '../../types';

interface AdminProductsPanelProps {
  products: AdminProduct[];
  suppliers: Supplier[];
  onCreateProduct: (payload: {
    name: string;
    sku: string;
    category: ProductCategory;
    shortDescription: string;
    priceBdt: number;
    costBdt: number;
    stock: number;
    supplierId: number | null;
    variants: string[];
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateProduct: (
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
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteProduct: (id: number) => Promise<void>;
}

const CATEGORIES: ProductCategory[] = ['Audio', 'Keyboards', 'Power', 'Accessories'];

export function AdminProductsPanel({
  products,
  suppliers,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProduct,
}: AdminProductsPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Accessories');
  const [shortDescription, setShortDescription] = useState('');
  const [priceBdt, setPriceBdt] = useState('2500');
  const [costBdt, setCostBdt] = useState('1450');
  const [stock, setStock] = useState('20');
  const [supplierId, setSupplierId] = useState<string>('');
  const [variantsText, setVariantsText] = useState('Matte Black, Brushed Silver');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setSku('');
    setCategory('Accessories');
    setShortDescription('');
    setPriceBdt('2900');
    setCostBdt('1750');
    setStock('15');
    setSupplierId(suppliers[0]?.id ? String(suppliers[0].id) : '');
    setVariantsText('Matte Black, Titanium Gray');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (p: AdminProduct) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku);
    setCategory(p.category);
    setShortDescription(p.shortDescription);
    setPriceBdt(String(p.priceBdt));
    setCostBdt(String(p.costBdt));
    setStock(String(p.stock));
    setSupplierId(p.supplierId ? String(p.supplierId) : '');
    setVariantsText(p.variants.join(', '));
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const payload = {
      name: name.trim(),
      sku: sku.trim().toUpperCase(),
      category,
      shortDescription: shortDescription.trim(),
      priceBdt: Math.round(Number(priceBdt)),
      costBdt: Math.round(Number(costBdt)),
      stock: Math.max(0, Math.round(Number(stock))),
      supplierId: supplierId ? Number(supplierId) : null,
      variants: variantsText
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    };

    const res = editing
      ? await onUpdateProduct(editing.id, payload)
      : await onCreateProduct(payload);

    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Could not save product.');
      return;
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">Catalog &amp; Margin Control</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Manage retail BDT pricing, landed supplier cost, stock counts, and supplier assignments.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] self-start whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Product</span>
        </button>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] font-medium">
                <th className="py-3 px-4">SKU &amp; Product</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4 text-right">Landed Cost</th>
                <th className="py-3 px-4 text-right">Retail Price</th>
                <th className="py-3 px-4 text-right">Margin</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {products.map((p) => {
                const margin = calculateMarginPercent(p.priceBdt, p.costBdt);
                return (
                  <tr key={p.id} className="hover:bg-[#F8FAFC]/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0F172A]">{p.name}</div>
                      <div className="text-[#64748B] font-mono mt-0.5">
                        {p.sku} · {p.category}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-[#475569]">
                      {p.supplierName || 'Unassigned'}
                    </td>

                    <td className="py-3 px-4 text-right tabular-nums text-[#475569]">
                      {formatBdt(p.costBdt)}
                    </td>

                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#0F172A]">
                      {formatBdt(p.priceBdt)}
                    </td>

                    <td className="py-3 px-4 text-right tabular-nums font-medium text-[#16A34A]">
                      {margin}%
                    </td>

                    <td
                      className={`py-3 px-4 text-right tabular-nums font-medium ${
                        p.stock <= 10 ? 'text-[#D97706]' : 'text-[#0F172A]'
                      }`}
                    >
                      {p.stock}
                    </td>

                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onUpdateProduct(p.id, { active: !p.active })}
                        className={`font-medium ${
                          p.active ? 'text-[#16A34A]' : 'text-[#64748B]'
                        }`}
                      >
                        {p.active ? 'Active' : 'Archived'}
                      </button>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Edit ${p.name}`}
                          onClick={() => openEditModal(p)}
                          className="p-1.5 rounded border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${p.name}`}
                          onClick={() => onDeleteProduct(p.id)}
                          className="p-1.5 rounded border border-[#E2E8F0] text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editing ? `Edit ${editing.name}` : 'Add New Product'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                {editing ? 'Edit Hardware Product' : 'Add Hardware Product'}
              </h3>
              <button
                type="button"
                aria-label="Close product modal"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-[#E2E8F0] flex items-center justify-center text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-name" className="block font-medium text-[#0F172A] mb-1">
                    Product Name
                  </label>
                  <input
                    id="prod-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. DeskMat Wool Felt Pro"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="prod-sku" className="block font-medium text-[#0F172A] mb-1">
                    SKU
                  </label>
                  <input
                    id="prod-sku"
                    type="text"
                    required
                    disabled={Boolean(editing)}
                    value={sku}
                    onChange={(e) => setSku(e.target.value.toUpperCase())}
                    placeholder="VKT-ACC-006"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono uppercase disabled:bg-[#F8FAFC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-cat" className="block font-medium text-[#0F172A] mb-1">
                    Category
                  </label>
                  <select
                    id="prod-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProductCategory)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-sup" className="block font-medium text-[#0F172A] mb-1">
                    Linked Supplier
                  </label>
                  <select
                    id="prod-sup"
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                  >
                    <option value="">Unassigned</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.leadTimeDays}d)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="prod-desc" className="block font-medium text-[#0F172A] mb-1">
                  Short Description
                </label>
                <input
                  id="prod-desc"
                  type="text"
                  required
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Precision machined accessory for studio setups"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="prod-cost" className="block font-medium text-[#0F172A] mb-1">
                    Cost (৳)
                  </label>
                  <input
                    id="prod-cost"
                    type="number"
                    required
                    min={0}
                    value={costBdt}
                    onChange={(e) => setCostBdt(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="prod-price" className="block font-medium text-[#0F172A] mb-1">
                    Retail (৳)
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    required
                    min={1}
                    value={priceBdt}
                    onChange={(e) => setPriceBdt(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="prod-stock" className="block font-medium text-[#0F172A] mb-1">
                    Stock
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    required
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono"
                  />
                </div>
              </div>

              {!editing && (
                <div>
                  <label htmlFor="prod-variants" className="block font-medium text-[#0F172A] mb-1">
                    Variants (comma-separated)
                  </label>
                  <input
                    id="prod-variants"
                    type="text"
                    value={variantsText}
                    onChange={(e) => setVariantsText(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                  />
                </div>
              )}

              {error && (
                <div role="alert" className="p-2.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626]">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#E2E8F0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B]"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
