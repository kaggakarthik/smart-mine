import { Download, FileCode2, FileSpreadsheet } from 'lucide-react';
import {
  DailyActivityChart,
  FleetUtilizationChart,
  TripCompletionChart,
  VehicleStatusChart,
} from './AnalyticsCharts';
import { getAuthToken } from '../services/api';
import type {
  FleetAnalytics,
  HeavyVehicle,
  RouteConflict,
  TransportationSchedule,
} from '../types/mine';

interface ReportsPanelProps {
  analytics: FleetAnalytics;
  vehicles: HeavyVehicle[];
  schedules: TransportationSchedule[];
  conflicts: RouteConflict[];
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ReportsPanel({
  analytics,
  vehicles,
  schedules,
  conflicts,
}: ReportsPanelProps) {
  async function downloadDeliverable(artifact: string, filename: string) {
    const token = getAuthToken();
    const res = await fetch(`/api/deliverables/${artifact}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* 4 Interactive Chart.js Analytics Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5">
          <h2 className="text-sm font-semibold text-white mb-1">
            Vehicle Status Distribution
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Operational fleet readiness across all heavy vehicle classes
          </p>
          <VehicleStatusChart analytics={analytics} />
        </div>

        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5">
          <h2 className="text-sm font-semibold text-white mb-1">
            Daily Transportation Activities
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Scheduled vs completed haul dispatches per day
          </p>
          <DailyActivityChart analytics={analytics} />
        </div>

        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5">
          <h2 className="text-sm font-semibold text-white mb-1">
            Fleet Haulage Utilization (Tons)
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Daily ore and overburden tonnage scheduled ({analytics.utilizationPercent}% active utilization)
          </p>
          <FleetUtilizationChart analytics={analytics} />
        </div>

        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5">
          <h2 className="text-sm font-semibold text-white mb-1">
            Trip Completion & Queue Statistics
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            End-to-end throughput across completed, active, pending, and conflicted operations
          </p>
          <TripCompletionChart analytics={analytics} />
        </div>
      </div>

      {/* Operational CSV Reports + Spring Boot / MySQL Deliverables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Operational CSV Reports
            </h2>
            <p className="text-xs text-slate-400">
              Export live database records for audit, shift handover, and compliance reporting.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'minefleet-vehicles-report.csv',
                  [
                    'Vehicle ID',
                    'Registration',
                    'Type',
                    'Capacity (t)',
                    'Driver',
                    'Contact',
                    'Status',
                    'Last Updated',
                  ],
                  vehicles.map((v) => [
                    v.vehicleCode,
                    v.registrationNumber,
                    v.vehicleType,
                    v.loadCapacityTons,
                    v.driverName,
                    v.driverContact,
                    v.status,
                    v.lastUpdated,
                  ])
                )
              }
              className="w-full px-4 py-2.5 rounded-md border border-[#2C3B54] bg-[#0B111E] hover:border-amber-500/60 text-xs font-medium text-slate-200 flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>Heavy Vehicles Fleet Register ({vehicles.length} records)</span>
              </span>
              <Download className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'minefleet-schedules-report.csv',
                  [
                    'Schedule Code',
                    'Request Code',
                    'Vehicle',
                    'Route',
                    'Payload (t)',
                    'Priority',
                    'Status',
                    'Score',
                    'Start',
                    'End',
                  ],
                  schedules.map((s) => [
                    s.scheduleCode,
                    s.requestCode || '',
                    s.registrationNumber || '',
                    s.routeCode || '',
                    s.requiredLoadTons || 0,
                    s.priority || '',
                    s.status,
                    s.allocationScore,
                    s.scheduledStart,
                    s.scheduledEnd,
                  ])
                )
              }
              className="w-full px-4 py-2.5 rounded-md border border-[#2C3B54] bg-[#0B111E] hover:border-amber-500/60 text-xs font-medium text-slate-200 flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-sky-400" aria-hidden="true" />
                <span>Transportation Schedules Ledger ({schedules.length} records)</span>
              </span>
              <Download className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'minefleet-conflicts-report.csv',
                  [
                    'Conflict Code',
                    'Type',
                    'Severity',
                    'Vehicle',
                    'Route',
                    'Status',
                    'Description',
                    'Suggested Solution',
                  ],
                  conflicts.map((c) => [
                    c.conflictCode,
                    c.conflictType,
                    c.severity,
                    c.registrationNumber || '',
                    c.routeCode || '',
                    c.status,
                    c.description,
                    c.suggestedSolution,
                  ])
                )
              }
              className="w-full px-4 py-2.5 rounded-md border border-[#2C3B54] bg-[#0B111E] hover:border-amber-500/60 text-xs font-medium text-slate-200 flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-red-400" aria-hidden="true" />
                <span>Route Conflicts & Resolutions ({conflicts.length} records)</span>
              </span>
              <Download className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="bg-[#131C2E] border border-[#263349] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Enterprise Java Spring Boot & MySQL Artifacts
            </h2>
            <p className="text-xs text-slate-400">
              Download the standalone MySQL schema (smart_mine_db), Postman API test collection, and Spring Boot deployment guide generated in the project deliverables folder.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() =>
                downloadDeliverable('mysql-schema', 'smart_mine_db.sql')
              }
              className="w-full px-4 py-2.5 rounded-md border border-[#2C3B54] bg-[#0B111E] hover:border-amber-500/60 text-xs font-medium text-slate-200 flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>MySQL 8 Database Schema & Seed Script (smart_mine_db.sql)</span>
              </span>
              <Download className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() =>
                downloadDeliverable(
                  'postman-collection',
                  'smart_mine_postman_collection.json'
                )
              }
              className="w-full px-4 py-2.5 rounded-md border border-[#2C3B54] bg-[#0B111E] hover:border-amber-500/60 text-xs font-medium text-slate-200 flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-orange-400" aria-hidden="true" />
                <span>Postman REST API Collection (smart_mine_postman_collection.json)</span>
              </span>
              <Download className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() =>
                downloadDeliverable('spring-boot-readme', 'SPRING_BOOT_GUIDE.md')
              }
              className="w-full px-4 py-2.5 rounded-md border border-[#2C3B54] bg-[#0B111E] hover:border-amber-500/60 text-xs font-medium text-slate-200 flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span>Spring Boot Architecture & Installation Guide (README.md)</span>
              </span>
              <Download className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
