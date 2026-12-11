import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Supplier } from '../../types';

interface AdminSuppliersPanelProps {
  suppliers: Supplier[];
  onCreateSupplier: (payload: {
    name: string;
    code: string;
    region: string;
    contactName: string;
    contactChannel: string;
    leadTimeDays: number;
    fulfillmentRate: number;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSupplier: (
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
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteSupplier: (id: number) => Promise<void>;
}

export function AdminSuppliersPanel({
  suppliers,
  onCreateSupplier,
  onUpdateSupplier,
  onDeleteSupplier,
}: AdminSuppliersPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [region, setRegion] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactChannel, setContactChannel] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('3');
  const [fulfillmentRate, setFulfillmentRate] = useState('98.5');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCode('');
    setRegion('Shenzhen, CN -> Dhaka Air');
    setContactName('');
    setContactChannel('WhatsApp / Portal');
    setLeadTimeDays('3');
    setFulfillmentRate('98.5');
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setName(s.name);
    setCode(s.code);
    setRegion(s.region);
    setContactName(s.contactName);
    setContactChannel(s.contactChannel);
    setLeadTimeDays(String(s.leadTimeDays));
    setFulfillmentRate(String(s.fulfillmentRate));
    setNotes(s.notes);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const payload = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      region: region.trim(),
      contactName: contactName.trim(),
      contactChannel: contactChannel.trim(),
      leadTimeDays: Math.max(1, Math.round(Number(leadTimeDays))),
      fulfillmentRate: Number(fulfillmentRate),
      notes: notes.trim(),
    };

    const res = editing
      ? await onUpdateSupplier(editing.id, payload)
      : await onCreateSupplier(payload);

    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Unable to save supplier.');
      return;
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">Supplier Management</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Track sourcing hubs, dispatch lead times, fulfillment SLA rates, and linked SKUs.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] self-start whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Supplier</span>
        </button>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] font-medium">
                <th className="py-3 px-4">Partner &amp; Code</th>
                <th className="py-3 px-4">Corridor / Region</th>
                <th className="py-3 px-4">Contact &amp; Channel</th>
                <th className="py-3 px-4 text-right">Lead Time</th>
                <th className="py-3 px-4 text-right">SLA Rate</th>
                <th className="py-3 px-4 text-right">SKUs</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-[#F8FAFC]/70">
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#0F172A]">{s.name}</div>
                    <div className="text-[#64748B] font-mono mt-0.5">{s.code}</div>
                  </td>

                  <td className="py-3 px-4 text-[#475569]">{s.region}</td>

                  <td className="py-3 px-4">
                    <div className="font-medium text-[#0F172A]">{s.contactName}</div>
                    <div className="text-[#64748B] mt-0.5">{s.contactChannel}</div>
                  </td>

                  <td className="py-3 px-4 text-right tabular-nums text-[#0F172A]">
                    {s.leadTimeDays}d
                  </td>

                  <td className="py-3 px-4 text-right tabular-nums font-medium text-[#16A34A]">
                    {s.fulfillmentRate}%
                  </td>

                  <td className="py-3 px-4 text-right tabular-nums text-[#0F172A]">
                    {s.productCount}
                  </td>

                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSupplier(s.id, {
                          status: s.status === 'active' ? 'paused' : 'active',
                        })
                      }
                      className={`font-medium ${
                        s.status === 'active' ? 'text-[#16A34A]' : 'text-[#D97706]'
                      }`}
                    >
                      {s.status === 'active' ? 'Active' : 'Paused'}
                    </button>
                  </td>

                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Edit ${s.name}`}
                        onClick={() => openEdit(s)}
                        className="p-1.5 rounded border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${s.name}`}
                        onClick={() => onDeleteSupplier(s.id)}
                        className="p-1.5 rounded border border-[#E2E8F0] text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Supplier Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editing ? `Edit ${editing.name}` : 'Add New Supplier'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                {editing ? 'Edit Supplier Partner' : 'Add Dropshipping Supplier'}
              </h3>
              <button
                type="button"
                aria-label="Close supplier modal"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-[#E2E8F0] flex items-center justify-center text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sup-name" className="block font-medium text-[#0F172A] mb-1">
                    Supplier Name
                  </label>
                  <input
                    id="sup-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Chittagong Port Tech Depot"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="sup-code" className="block font-medium text-[#0F172A] mb-1">
                    Supplier Code
                  </label>
                  <input
                    id="sup-code"
                    type="text"
                    required
                    disabled={Boolean(editing)}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="SUP-CGP-04"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono uppercase disabled:bg-[#F8FAFC]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sup-region" className="block font-medium text-[#0F172A] mb-1">
                  Logistics Corridor / Region
                </label>
                <input
                  id="sup-region"
                  type="text"
                  required
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="Dhaka / Chattogram / Shenzhen"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sup-contact" className="block font-medium text-[#0F172A] mb-1">
                    Contact Name
                  </label>
                  <input
                    id="sup-contact"
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Kamrul Islam"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="sup-channel" className="block font-medium text-[#0F172A] mb-1">
                    Dispatch Channel
                  </label>
                  <input
                    id="sup-channel"
                    type="text"
                    required
                    value={contactChannel}
                    onChange={(e) => setContactChannel(e.target.value)}
                    placeholder="WhatsApp / API Webhook"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sup-lead" className="block font-medium text-[#0F172A] mb-1">
                    Lead Time (Days)
                  </label>
                  <input
                    id="sup-lead"
                    type="number"
                    required
                    min={1}
                    max={60}
                    value={leadTimeDays}
                    onChange={(e) => setLeadTimeDays(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="sup-sla" className="block font-medium text-[#0F172A] mb-1">
                    Fulfillment Rate (%)
                  </label>
                  <input
                    id="sup-sla"
                    type="number"
                    required
                    step="0.1"
                    min={50}
                    max={100}
                    value={fulfillmentRate}
                    onChange={(e) => setFulfillmentRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sup-notes" className="block font-medium text-[#0F172A] mb-1">
                  Operational Notes
                </label>
                <input
                  id="sup-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Air freight schedule or MOQ terms"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
                />
              </div>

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
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
