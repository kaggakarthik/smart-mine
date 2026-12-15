import { ArrowRight } from 'lucide-react';
import { DailyActivityChart, VehicleStatusChart } from './AnalyticsCharts';
import { StatusText } from './StatusText';
import type {
  FleetAnalytics,
  RouteConflict,
  TripTracking,
} from '../types/mine';

interface OverviewPanelProps {
  analytics: FleetAnalytics;
  tracking: TripTracking[];
  conflicts: RouteConflict[];
  onNavigate: (tab: string) => void;
}

export function OverviewPanel({
  analytics,
  tracking,
  conflicts,
  onNavigate,
}: OverviewPanelProps) {
  const activeTrips = tracking.filter(
    (t) => t.scheduleStatus === 'In Progress' || t.scheduleStatus === 'Scheduled'
  );
  const activeConflicts = conflicts.filter((c) => c.status === 'Active');

  const kpis = [
    {
      label: 'Total Registered Fleet',
      value: analytics.totalVehicles,
      sub: `${analytics.availableVehicles} available for dispatch`,
    },
    {
      label: 'Active In-Transit',
      value: analytics.inTransitVehicles + analytics.assignedVehicles,
      sub: `${analytics.inTransitVehicles} rolling · ${analytics.assignedVehicles} staged`,
    },
    {
      label: 'Fleet Utilization',
      value: `${analytics.utilizationPercent}%`,
      sub: `${analytics.totalTonsScheduled.toLocaleString()} t scheduled`,
    },
    {
      label: 'Completed Trips',
      value: analytics.completedTrips,
      sub: `${analytics.activeTrips} active · ${analytics.pendingRequests} queued`,
    },
    {
      label: 'Under Maintenance',
      value: analytics.maintenanceVehicles,
      sub: `${analytics.inactiveVehicles} inactive units`,
    },
    {
      label: 'Active Conflicts',
      value: analytics.activeConflicts,
      sub:
        analytics.activeConflicts > 0
          ? 'Needs review'
          : 'All corridors clear',
      alert: analytics.activeConflicts > 0,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section aria-label="Fleet Key Performance Indicators">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {kpis.map((kpi) => (
            <div
              key={kpi.label}
              className="bg-[#131C2E] border border-[#263349] rounded-lg p-4 flex flex-col justify-between"
            >
              <span className="text-xs font-medium text-slate-400">
                {kpi.label}
              </span>
              <span
                className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
                  kpi.alert ? 'text-red-400' : 'text-white'
                }`}
              >
                {kpi.value}
              </span>
              <span className="mt-1 text-xs text-slate-500 truncate">
                {kpi.sub}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Vehicle Status Distribution
              </h2>
              <p className="text-xs text-slate-400">
                Real-time operational breakdown across registered fleet
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('vehicles')}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Manage Fleet</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <VehicleStatusChart analytics={analytics} />
        </div>

        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Daily Transportation Activities
              </h2>
              <p className="text-xs text-slate-400">
                Dispatched vs completed haul trips over the last 5 days
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <DailyActivityChart analytics={analytics} />
        </div>
      </section>

      {/* Active Trips & Route Conflicts Split */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Active Haul Progress
              </h2>
              <p className="text-xs text-slate-400">
                Live WebSocket telemetry (simulated corridor updates)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Live Monitor</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {activeTrips.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-[#263349] rounded-md">
              <p className="text-sm text-slate-400 mb-3">
                No active haul trips in progress right now.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('scheduling')}
                className="px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Dispatch New Trip
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#263349]">
              {activeTrips.slice(0, 5).map((trip) => (
                <div key={trip.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-4 mb-1.5">
                    <div className="min-w-0">
                      <span className="text-sm font-mono font-semibold text-white">
                        {trip.registrationNumber}
                      </span>
                      <span className="text-slate-500 mx-2">·</span>
                      <span className="text-xs text-slate-300">
                        {trip.routeCode} ({trip.sourceLocation} to {trip.destinationLocation})
                      </span>
                    </div>
                    <StatusText status={trip.scheduleStatus || 'In Progress'} />
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-[#0B111E] rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-amber-500 transition-all duration-300"
                        style={{ width: `${trip.progressPercent}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-300 w-10 text-right">
                      {Math.round(trip.progressPercent)}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Driver: {trip.driverName} · {trip.currentCheckpoint}
                    </span>
                    <span className="font-mono tabular-nums">
                      ETA {trip.etaMinutes} min
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Route & Schedule Conflicts
              </h2>
              <p className="text-xs text-slate-400">
                Automated overlap and capacity conflict alerts
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('conflicts')}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Resolve Alerts</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {activeConflicts.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-[#263349] rounded-md">
              <p className="text-sm text-emerald-400 font-medium">
                Zero active scheduling or route conflicts.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                All haul corridors and heavy vehicles are operating cleanly.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#263349]">
              {activeConflicts.slice(0, 4).map((c) => (
                <div key={c.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-200">
                      {c.conflictCode} · {c.conflictType}
                    </span>
                    <StatusText status={c.severity} />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {c.description}
                  </p>
                  <p className="text-xs text-amber-300/90">
                    Suggested: {c.suggestedSolution}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
