import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiFetch } from '../services/api';
import { StatusText } from './StatusText';
import type { MineRoute, RouteStatus } from '../types/mine';

interface RoutesPanelProps {
  routes: MineRoute[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function RoutesPanel({
  routes,
  onRefresh,
  onToast,
}: RoutesPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [routeCode, setRouteCode] = useState('');
  const [name, setName] = useState('');
  const [sourceLocation, setSourceLocation] = useState('Pit Sector North');
  const [destinationLocation, setDestinationLocation] = useState('Primary Crusher A');
  const [distanceKm, setDistanceKm] = useState('6.5');
  const [maxLoadLimitTons, setMaxLoadLimitTons] = useState('250');
  const [maxConcurrentVehicles, setMaxConcurrentVehicles] = useState('2');
  const [isRestricted, setIsRestricted] = useState(false);

  async function handleStatusChange(routeId: number, status: RouteStatus) {
    try {
      await apiFetch(`/api/routes/${routeId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      onToast('success', `Route status updated to ${status}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update route.');
    }
  }

  async function handleCreateRoute(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/api/routes', {
        method: 'POST',
        body: JSON.stringify({
          routeCode: routeCode.trim().toUpperCase(),
          name: name.trim(),
          sourceLocation: sourceLocation.trim(),
          destinationLocation: destinationLocation.trim(),
          distanceKm: Number(distanceKm),
          maxLoadLimitTons: Number(maxLoadLimitTons),
          maxConcurrentVehicles: isRestricted ? 1 : Number(maxConcurrentVehicles),
          isRestricted,
          status: isRestricted ? 'Restricted' : 'Open',
          estimatedDurationMin: Math.max(10, Math.round(Number(distanceKm) * 3.5)),
        }),
      });
      setModalOpen(false);
      setRouteCode('');
      setName('');
      await onRefresh();
      onToast('success', 'Haul route created.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create route.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#131C2E] border border-[#263349] rounded-lg p-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Mine Haul Corridors & Structural Limits
          </h2>
          <p className="text-xs text-slate-400">
            Configure haul road capacity, single-lane restrictions, and active corridor availability.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setModalOpen(true);
          }}
          className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Haul Route</span>
        </button>
      </div>

      <div className="bg-[#131C2E] border border-[#263349] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#263349] bg-[#0F172A] text-xs font-medium text-slate-400">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Corridor Name</th>
                <th className="py-3 px-4">Origin → Destination</th>
                <th className="py-3 px-4 text-right">Distance</th>
                <th className="py-3 px-4 text-right">Max Load</th>
                <th className="py-3 px-4 text-right">Concurrency</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Change Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263349] text-sm">
              {routes.map((r) => (
                <tr key={r.id} className="hover:bg-[#19243A] transition-colors">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-amber-300">
                    {r.routeCode}
                  </td>
                  <td className="py-3 px-4 text-slate-200 font-medium">
                    {r.name}
                    {r.isRestricted && (
                      <span className="ml-2 text-xs text-orange-400">
                        · Single-Lane
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-300">
                    {r.sourceLocation} → {r.destinationLocation}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                    {r.distanceKm.toFixed(1)} km
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                    {r.maxLoadLimitTons} t
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                    {r.isRestricted ? 1 : r.maxConcurrentVehicles} unit(s)
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={r.status} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <select
                      aria-label={`Set status for route ${r.routeCode}`}
                      value={r.status}
                      onChange={(e) =>
                        handleStatusChange(r.id, e.target.value as RouteStatus)
                      }
                      className="bg-[#0B111E] border border-[#2C3B54] rounded px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value="Open">Open</option>
                      <option value="Restricted">Restricted</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="route-modal-title"
        >
          <div className="w-full max-w-lg bg-[#131C2E] border border-[#2C3B54] rounded-lg shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#263349] bg-[#0F172A]">
              <h2 id="route-modal-title" className="text-base font-semibold text-white">
                Add Mine Haul Route
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close route modal"
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateRoute} className="p-6 space-y-4">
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
                    htmlFor="rt-code"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Route Code
                  </label>
                  <input
                    id="rt-code"
                    type="text"
                    required
                    value={routeCode}
                    onChange={(e) => setRouteCode(e.target.value)}
                    placeholder="RT-N109"
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rt-name"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Corridor Name
                  </label>
                  <input
                    id="rt-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="North Bench West Ramp"
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rt-source"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Source Location
                  </label>
                  <input
                    id="rt-source"
                    type="text"
                    required
                    value={sourceLocation}
                    onChange={(e) => setSourceLocation(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rt-dest"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Destination Location
                  </label>
                  <input
                    id="rt-dest"
                    type="text"
                    required
                    value={destinationLocation}
                    onChange={(e) => setDestinationLocation(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rt-dist"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Distance (km)
                  </label>
                  <input
                    id="rt-dist"
                    type="number"
                    step="0.1"
                    min="0.5"
                    required
                    value={distanceKm}
                    onChange={(e) => setDistanceKm(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rt-limit"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Max Load Limit (Tons)
                  </label>
                  <input
                    id="rt-limit"
                    type="number"
                    min="10"
                    required
                    value={maxLoadLimitTons}
                    onChange={(e) => setMaxLoadLimitTons(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rt-conc"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Max Concurrent Vehicles
                  </label>
                  <input
                    id="rt-conc"
                    type="number"
                    min="1"
                    max="10"
                    disabled={isRestricted}
                    value={isRestricted ? '1' : maxConcurrentVehicles}
                    onChange={(e) => setMaxConcurrentVehicles(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm font-mono text-white disabled:opacity-50 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRestricted}
                      onChange={(e) => setIsRestricted(e.target.checked)}
                      className="rounded border-[#2C3B54] bg-[#0B111E] text-amber-500"
                    />
                    <span>Restricted Single-Lane Corridor</span>
                  </label>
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
                  {saving ? 'Saving...' : 'Create Route'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
