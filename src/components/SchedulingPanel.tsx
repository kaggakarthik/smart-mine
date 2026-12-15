import React, { useMemo, useState } from 'react';
import { CalendarPlus, Check, Play, X, Zap } from 'lucide-react';
import { apiFetch } from '../services/api';
import { StatusText } from './StatusText';
import type {
  MineRoute,
  RequestPriority,
  ScheduleStatus,
  TransportationRequest,
  TransportationSchedule,
} from '../types/mine';

interface SchedulingPanelProps {
  requests: TransportationRequest[];
  schedules: TransportationSchedule[];
  routes: MineRoute[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
  onNavigate: (tab: string) => void;
}

const PRIORITIES: RequestPriority[] = ['Urgent', 'High', 'Normal', 'Low'];

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function SchedulingPanel({
  requests,
  schedules,
  routes,
  onRefresh,
  onToast,
  onNavigate,
}: SchedulingPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const locations = useMemo(() => {
    const set = new Set<string>([
      'Pit Sector North',
      'Pit Sector South',
      'Pit Sector West',
      'Primary Crusher A',
      'Waste Dump Ridge',
      'Rail Loadout Terminal',
      'Processing Mill',
      'Tailings Basin East',
    ]);
    routes.forEach((r) => {
      set.add(r.sourceLocation);
      set.add(r.destinationLocation);
    });
    return Array.from(set);
  }, [routes]);

  const [sourceLocation, setSourceLocation] = useState('Pit Sector North');
  const [destinationLocation, setDestinationLocation] = useState('Primary Crusher A');
  const [requiredLoadTons, setRequiredLoadTons] = useState('160');
  const [priority, setPriority] = useState<RequestPriority>('High');
  const [requestedStart, setRequestedStart] = useState(() =>
    toLocalDateTimeInput(new Date())
  );
  const [requestedEnd, setRequestedEnd] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 45 * 60_000))
  );
  const [notes, setNotes] = useState('');
  const [lastOutcomeNote, setLastOutcomeNote] = useState<{
    allocated: boolean;
    message: string;
  } | null>(null);

  function openNewRequest() {
    const now = new Date();
    setRequestedStart(toLocalDateTimeInput(now));
    setRequestedEnd(toLocalDateTimeInput(new Date(now.getTime() + 45 * 60_000)));
    setFormError(null);
    setModalOpen(true);
  }

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const tons = Number(requiredLoadTons);
    if (!Number.isFinite(tons) || tons <= 0) {
      setFormError('Required load must be greater than 0 tons.');
      return;
    }
    if (sourceLocation === destinationLocation) {
      setFormError('Source and destination locations cannot be identical.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        request: TransportationRequest;
        allocated: boolean;
        scheduleCode?: string;
        conflicts?: Array<{ description: string; suggestedSolution: string }>;
      }>('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          sourceLocation,
          destinationLocation,
          requiredLoadTons: tons,
          priority,
          requestedStart: new Date(requestedStart).toISOString(),
          requestedEnd: new Date(requestedEnd).toISOString(),
          notes: notes.trim(),
          autoAllocate: true,
        }),
      });

      setModalOpen(false);
      await onRefresh();

      if (res.allocated) {
        const msg = `Request ${res.request.requestCode} auto-allocated to schedule ${res.scheduleCode}.`;
        setLastOutcomeNote({ allocated: true, message: msg });
        onToast('success', msg);
      } else {
        const firstConflict = res.conflicts?.[0];
        const msg = firstConflict
          ? `Conflict detected for ${res.request.requestCode}: ${firstConflict.description}`
          : `Scheduling conflict logged for ${res.request.requestCode}.`;
        setLastOutcomeNote({ allocated: false, message: msg });
        onToast('error', msg);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to create transportation request.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAllocateExisting(reqId: number) {
    try {
      const res = await apiFetch<{
        allocated: boolean;
        scheduleCode?: string;
        conflicts?: Array<{ description: string }>;
      }>(`/api/requests/${reqId}/allocate`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await onRefresh();
      if (res.allocated) {
        onToast('success', `Dispatch allocated (${res.scheduleCode}).`);
      } else {
        onToast(
          'error',
          res.conflicts?.[0]?.description || 'Allocation blocked by conflict.'
        );
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Allocation failed.');
    }
  }

  async function handleUpdateScheduleStatus(
    scheduleId: number,
    status: ScheduleStatus
  ) {
    try {
      await apiFetch(`/api/schedules/${scheduleId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      onToast('success', `Trip status updated to ${status}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Status update failed.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#131C2E] border border-[#263349] rounded-lg p-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Rule-Based Intelligent Dispatch & Route Allocation
          </h2>
          <p className="text-xs text-slate-400">
            Matches vehicle capacity, availability, route limits, and overlap constraints inside ACID transactions.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewRequest}
          className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CalendarPlus className="w-4 h-4" aria-hidden="true" />
          <span>New Dispatch Request</span>
        </button>
      </div>

      {lastOutcomeNote && (
        <div
          role="status"
          className={`p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            lastOutcomeNote.allocated
              ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-200'
              : 'bg-red-950/40 border-red-700/60 text-red-200'
          }`}
        >
          <p className="text-xs leading-relaxed">{lastOutcomeNote.message}</p>
          {!lastOutcomeNote.allocated && (
            <button
              type="button"
              onClick={() => onNavigate('conflicts')}
              className="px-3 py-1.5 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-500/50 text-xs font-medium text-red-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect Conflict & Alternatives
            </button>
          )}
        </div>
      )}

      {/* Active & Recent Schedules Table */}
      <div className="bg-[#131C2E] border border-[#263349] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#263349] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Allocated Transportation Schedules
          </h3>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {schedules.length} total records
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#263349] bg-[#0F172A] text-xs font-medium text-slate-400">
                <th className="py-3 px-4">Schedule ID</th>
                <th className="py-3 px-4">Vehicle</th>
                <th className="py-3 px-4">Corridor / Route</th>
                <th className="py-3 px-4 text-right">Payload</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Window</th>
                <th className="py-3 px-4 text-right">Score</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Trip Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263349] text-sm">
              {schedules.map((s) => (
                <tr key={s.id} className="hover:bg-[#19243A] transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs font-semibold text-white">
                      {s.scheduleCode}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {s.requestCode}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs font-semibold text-amber-300">
                      {s.registrationNumber}
                    </div>
                    <div className="text-xs text-slate-400">{s.driverName}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-xs font-medium text-slate-200">
                      {s.routeCode} · {s.routeName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.sourceLocation} → {s.destinationLocation}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                    {s.requiredLoadTons} t
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={s.priority || 'Normal'} />
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                    {new Date(s.scheduledStart).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    –{' '}
                    {new Date(s.scheduledEnd).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-300">
                    {s.allocationScore.toFixed(1)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={s.status} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {s.status === 'Scheduled' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateScheduleStatus(s.id, 'In Progress')
                          }
                          aria-label={`Start trip ${s.scheduleCode}`}
                          className="px-2.5 py-1 rounded border border-sky-500/50 text-sky-300 hover:bg-sky-500/15 text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" aria-hidden="true" />
                          <span>Start</span>
                        </button>
                      )}
                      {(s.status === 'Scheduled' || s.status === 'In Progress') && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateScheduleStatus(s.id, 'Completed')
                            }
                            aria-label={`Complete trip ${s.scheduleCode}`}
                            className="px-2.5 py-1 rounded border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/15 text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            <span>Complete</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateScheduleStatus(s.id, 'Cancelled')
                            }
                            aria-label={`Cancel trip ${s.scheduleCode}`}
                            className="px-2 py-1 rounded border border-slate-600 text-slate-400 hover:text-red-300 hover:border-red-500/50 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transportation Requests Queue */}
      <div className="bg-[#131C2E] border border-[#263349] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#263349] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Transportation Requests Log
          </h3>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {requests.filter((r) => r.status === 'Pending' || r.status === 'Conflict').length} awaiting dispatch
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#263349] bg-[#0F172A] text-xs font-medium text-slate-400">
                <th className="py-3 px-4">Request ID</th>
                <th className="py-3 px-4">Origin → Destination</th>
                <th className="py-3 px-4 text-right">Load (t)</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263349] text-sm">
              {requests.map((req) => (
                <tr key={req.id} className="hover:bg-[#19243A] transition-colors">
                  <td className="py-3 px-4 font-mono text-xs text-white">
                    {req.requestCode}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-200">
                    {req.sourceLocation} → {req.destinationLocation}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-300">
                    {req.requiredLoadTons} t
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={req.priority} />
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={req.status} />
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-400 max-w-xs truncate">
                    {req.notes || '—'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {(req.status === 'Pending' || req.status === 'Conflict') && (
                      <button
                        type="button"
                        onClick={() => handleAllocateExisting(req.id)}
                        aria-label={`Auto-allocate request ${req.requestCode}`}
                        className="px-3 py-1.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Auto-Allocate</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Request Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="request-modal-title"
        >
          <div className="w-full max-w-lg bg-[#131C2E] border border-[#2C3B54] rounded-lg shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#263349] bg-[#0F172A]">
              <h2 id="request-modal-title" className="text-base font-semibold text-white">
                Create Transportation Request & Auto-Allocate
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close request modal"
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="p-6 space-y-4">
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
                    htmlFor="req-source"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Source Location
                  </label>
                  <select
                    id="req-source"
                    value={sourceLocation}
                    onChange={(e) => setSourceLocation(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="req-dest"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Destination Location
                  </label>
                  <select
                    id="req-dest"
                    value={destinationLocation}
                    onChange={(e) => setDestinationLocation(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="req-load"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Required Load (Tons)
                  </label>
                  <input
                    id="req-load"
                    type="number"
                    min="1"
                    max="2000"
                    required
                    value={requiredLoadTons}
                    onChange={(e) => setRequiredLoadTons(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="req-priority"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Dispatch Priority
                  </label>
                  <select
                    id="req-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as RequestPriority)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="req-start"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Requested Start
                  </label>
                  <input
                    id="req-start"
                    type="datetime-local"
                    required
                    value={requestedStart}
                    onChange={(e) => setRequestedStart(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="req-end"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Requested End
                  </label>
                  <input
                    id="req-end"
                    type="datetime-local"
                    required
                    value={requestedEnd}
                    onChange={(e) => setRequestedEnd(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="req-notes"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Operational Notes
                </label>
                <input
                  id="req-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional ore grade or shift dispatch remarks"
                  className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                />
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
                  disabled={submitting}
                  className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  {submitting ? 'Evaluating...' : 'Submit & Auto-Allocate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
