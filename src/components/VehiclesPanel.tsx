import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '../services/api';
import { StatusText } from './StatusText';
import type { HeavyVehicle, VehicleStatus } from '../types/mine';

interface VehiclesPanelProps {
  vehicles: HeavyVehicle[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const STATUS_FILTERS: Array<'All' | VehicleStatus> = [
  'All',
  'Available',
  'Assigned',
  'In Transit',
  'Maintenance',
  'Inactive',
];

const VEHICLE_TYPES = [
  'Ultra Haul Truck',
  'Dump Truck',
  'Electric Dump Truck',
  'Articulated Hauler',
  'Ore Hauler',
  'Rigid Haul Truck',
  'Heavy Dumper',
  'Support Tipper',
];

export function VehiclesPanel({
  vehicles,
  onRefresh,
  onToast,
}: VehiclesPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | VehicleStatus>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HeavyVehicle | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [registrationNumber, setRegistrationNumber] = useState('');
  const [vehicleType, setVehicleType] = useState(VEHICLE_TYPES[0]);
  const [loadCapacityTons, setLoadCapacityTons] = useState('180');
  const [driverName, setDriverName] = useState('');
  const [driverContact, setDriverContact] = useState('');
  const [status, setStatus] = useState<VehicleStatus>('Available');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (statusFilter !== 'All' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.registrationNumber.toLowerCase().includes(q) ||
        v.vehicleCode.toLowerCase().includes(q) ||
        v.driverName.toLowerCase().includes(q) ||
        v.vehicleType.toLowerCase().includes(q)
      );
    });
  }, [vehicles, search, statusFilter]);

  function openCreateModal() {
    setEditing(null);
    setRegistrationNumber('');
    setVehicleType(VEHICLE_TYPES[0]);
    setLoadCapacityTons('180');
    setDriverName('');
    setDriverContact('');
    setStatus('Available');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(v: HeavyVehicle) {
    setEditing(v);
    setRegistrationNumber(v.registrationNumber);
    setVehicleType(v.vehicleType);
    setLoadCapacityTons(String(v.loadCapacityTons));
    setDriverName(v.driverName);
    setDriverContact(v.driverContact);
    setStatus(v.status);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const cap = Number(loadCapacityTons);
    if (!registrationNumber.trim()) {
      setFormError('Registration number is required.');
      return;
    }
    if (!Number.isFinite(cap) || cap <= 0) {
      setFormError('Load capacity must be greater than 0 tons.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        registrationNumber: registrationNumber.trim().toUpperCase(),
        vehicleType,
        loadCapacityTons: cap,
        driverName: driverName.trim(),
        driverContact: driverContact.trim(),
        status,
      };

      if (editing) {
        await apiFetch(`/api/vehicles/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onToast('success', `Vehicle ${payload.registrationNumber} updated.`);
      } else {
        await apiFetch('/api/vehicles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onToast('success', `Vehicle ${payload.registrationNumber} registered.`);
      }

      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save vehicle.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(v: HeavyVehicle) {
    try {
      await apiFetch(`/api/vehicles/${v.id}`, { method: 'DELETE' });
      onToast('success', `Vehicle ${v.registrationNumber} removed from fleet.`);
      await onRefresh();
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to delete vehicle.'
      );
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#131C2E] border border-[#263349] rounded-lg p-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search vehicles by registration number"
              placeholder="Search registration, ID, or driver..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md pl-9 pr-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0B111E] border border-[#263349] rounded-md"
            role="group"
            aria-label="Filter vehicles by status"
          >
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Heavy Vehicle</span>
        </button>
      </div>

      {/* Table */}
      <div className="bg-[#131C2E] border border-[#263349] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#263349] bg-[#0F172A] text-xs font-medium text-slate-400">
                <th className="py-3 px-4">Vehicle ID</th>
                <th className="py-3 px-4">Registration No.</th>
                <th className="py-3 px-4">Vehicle Type</th>
                <th className="py-3 px-4 text-right">Capacity (t)</th>
                <th className="py-3 px-4">Driver</th>
                <th className="py-3 px-4">Driver Contact</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Last Updated</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263349] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No vehicles match your search or status filter.
                  </td>
                </tr>
              ) : (
                filtered.map((v) => (
                  <tr
                    key={v.id}
                    className="hover:bg-[#19243A] transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                      {v.vehicleCode}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-white">
                      {v.registrationNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-300">{v.vehicleType}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-300 font-medium">
                      {v.loadCapacityTons} t
                    </td>
                    <td className="py-3 px-4 text-slate-200">{v.driverName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">
                      {v.driverContact}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={v.status} />
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                      {new Date(v.lastUpdated).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          aria-label={`Edit vehicle ${v.registrationNumber}`}
                          className="p-1.5 rounded border border-[#2C3B54] text-slate-300 hover:text-amber-400 hover:border-amber-500/50 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(v)}
                          aria-label={`Delete vehicle ${v.registrationNumber}`}
                          className="p-1.5 rounded border border-[#2C3B54] text-slate-300 hover:text-red-400 hover:border-red-500/50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Vehicle Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vehicle-modal-title"
        >
          <div className="w-full max-w-lg bg-[#131C2E] border border-[#2C3B54] rounded-lg shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#263349] bg-[#0F172A]">
              <h2 id="vehicle-modal-title" className="text-base font-semibold text-white">
                {editing
                  ? `Update Vehicle · ${editing.registrationNumber}`
                  : 'Register New Heavy Vehicle'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close vehicle modal"
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded bg-red-950/60 border border-red-700/60 text-xs text-red-200"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="veh-reg"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Registration Number
                  </label>
                  <input
                    id="veh-reg"
                    type="text"
                    required
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                    placeholder="MINE-CAT-909"
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="veh-type"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Vehicle Type
                  </label>
                  <select
                    id="veh-type"
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {VEHICLE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="veh-cap"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Load Capacity (Tons)
                  </label>
                  <input
                    id="veh-cap"
                    type="number"
                    min="1"
                    max="1000"
                    required
                    value={loadCapacityTons}
                    onChange={(e) => setLoadCapacityTons(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="veh-status"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Operational Status
                  </label>
                  <select
                    id="veh-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as VehicleStatus)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {STATUS_FILTERS.filter((s) => s !== 'All').map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="veh-driver"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Assigned Driver Name
                  </label>
                  <input
                    id="veh-driver"
                    type="text"
                    required
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="Jordan Mercer"
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="veh-contact"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Driver Contact
                  </label>
                  <input
                    id="veh-contact"
                    type="text"
                    required
                    value={driverContact}
                    onChange={(e) => setDriverContact(e.target.value)}
                    placeholder="+1-555-0199"
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#263349]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-md border border-[#2C3B54] text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  {saving
                    ? 'Saving...'
                    : editing
                      ? 'Save Changes'
                      : 'Register Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
