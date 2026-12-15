import { CheckCircle2, GitBranch } from 'lucide-react';
import { apiFetch } from '../services/api';
import { StatusText } from './StatusText';
import type { NotificationItem, RouteConflict } from '../types/mine';

interface ConflictsPanelProps {
  conflicts: RouteConflict[];
  notifications: NotificationItem[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function ConflictsPanel({
  conflicts,
  notifications,
  onRefresh,
  onToast,
}: ConflictsPanelProps) {
  async function handleResolve(id: number) {
    try {
      await apiFetch(`/api/conflicts/${id}/resolve`, { method: 'POST' });
      await onRefresh();
      onToast('success', 'Conflict marked as resolved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to resolve.');
    }
  }

  async function handleApplyAlternative(id: number) {
    try {
      const res = await apiFetch<{ allocated: boolean; scheduleCode?: string }>(
        `/api/conflicts/${id}/apply-alternative`,
        { method: 'POST' }
      );
      await onRefresh();
      if (res.allocated) {
        onToast(
          'success',
          `Alternative route applied and dispatched (${res.scheduleCode}).`
        );
      } else {
        onToast('error', 'Alternative route is also unavailable for this window.');
      }
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to apply alternative route.'
      );
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      await onRefresh();
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      {/* Route Conflicts Table */}
      <div className="bg-[#131C2E] border border-[#263349] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#263349] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Route & Scheduling Conflict Registry
            </h2>
            <p className="text-xs text-slate-400">
              Review overlapping vehicle slots, restricted single-lane breaches, and capacity conflicts.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {conflicts.filter((c) => c.status === 'Active').length} active
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#263349] bg-[#0F172A] text-xs font-medium text-slate-400">
                <th className="py-3 px-4">Conflict ID</th>
                <th className="py-3 px-4">Type & Severity</th>
                <th className="py-3 px-4">Vehicle / Route</th>
                <th className="py-3 px-4">Scheduled Time</th>
                <th className="py-3 px-4">Description & Suggested Solution</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Resolution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263349] text-sm">
              {conflicts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No route conflicts recorded.
                  </td>
                </tr>
              ) : (
                conflicts.map((c) => (
                  <tr key={c.id} className="hover:bg-[#19243A] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-white">
                      <div>{c.conflictCode}</div>
                      {c.requestCode && (
                        <div className="text-[11px] text-slate-500">
                          {c.requestCode}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs text-slate-200">
                        {c.conflictType}
                      </div>
                      <div className="mt-1">
                        <StatusText status={c.severity} />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-mono text-amber-300">
                        {c.registrationNumber || 'Unassigned'}
                      </div>
                      <div className="text-slate-400">
                        {c.routeCode ? `${c.routeCode} (${c.routeName})` : 'No corridor'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                      {new Date(c.scheduledTime).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 max-w-md space-y-1">
                      <p className="text-xs text-slate-200 leading-relaxed">
                        {c.description}
                      </p>
                      <p className="text-xs text-amber-300/90 leading-relaxed">
                        Solution: {c.suggestedSolution}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={c.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {c.status === 'Active' && (
                        <div className="inline-flex flex-col sm:flex-row items-end sm:items-center gap-1.5">
                          {c.alternativeRouteId && c.requestId && (
                            <button
                              type="button"
                              onClick={() => handleApplyAlternative(c.id)}
                              className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Use {c.alternativeRouteCode}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleResolve(c.id)}
                            className="px-2.5 py-1.5 rounded border border-[#2C3B54] text-slate-300 hover:text-emerald-300 hover:border-emerald-500/50 text-xs inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Resolve</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* System Notifications Feed */}
      <div className="bg-[#131C2E] border border-[#263349] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#263349] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Real-Time Dispatch Notifications
          </h3>
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="text-xs text-amber-400 hover:text-amber-300 cursor-pointer"
          >
            Mark all as read
          </button>
        </div>

        <div className="divide-y divide-[#263349]">
          {notifications.slice(0, 15).map((n) => (
            <div
              key={n.id}
              className={`px-5 py-3 flex items-start justify-between gap-4 ${
                n.isRead ? 'opacity-70' : 'bg-[#172236]'
              }`}
            >
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-white">
                  {n.title}{' '}
                  <span className="text-slate-500 font-normal ml-1">
                    · {n.type}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{n.message}</p>
              </div>
              <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                {new Date(n.createdAt).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
