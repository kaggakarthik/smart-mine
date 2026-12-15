import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Truck,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { ConflictsPanel } from './components/ConflictsPanel';
import { LiveMonitoringPanel } from './components/LiveMonitoringPanel';
import { OverviewPanel } from './components/OverviewPanel';
import { ReportsPanel } from './components/ReportsPanel';
import { RoutesPanel } from './components/RoutesPanel';
import { SchedulingPanel } from './components/SchedulingPanel';
import { VehiclesPanel } from './components/VehiclesPanel';
import { apiFetch, getAuthToken, setAuthToken } from './services/api';
import type {
  AdminUser,
  FleetAnalytics,
  HeavyVehicle,
  MineRoute,
  NotificationItem,
  RouteConflict,
  SimulationState,
  TransportationRequest,
  TransportationSchedule,
  TripTracking,
  WsMessage,
} from './types/mine';

type NavTab =
  | 'overview'
  | 'vehicles'
  | 'scheduling'
  | 'routes'
  | 'monitoring'
  | 'conflicts'
  | 'analytics';

interface SnapshotResponse {
  vehicles: HeavyVehicle[];
  routes: MineRoute[];
  requests: TransportationRequest[];
  schedules: TransportationSchedule[];
  tracking: TripTracking[];
  conflicts: RouteConflict[];
  notifications: NotificationItem[];
  analytics: FleetAnalytics;
  simulation: SimulationState;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'vehicles', label: 'Heavy Vehicles', icon: Truck },
  { id: 'scheduling', label: 'Scheduling & Dispatch', icon: CalendarClock },
  { id: 'routes', label: 'Haul Routes', icon: MapPin },
  { id: 'monitoring', label: 'Live Monitoring', icon: Activity },
  { id: 'conflicts', label: 'Conflicts & Alerts', icon: AlertTriangle },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
];

const EMPTY_ANALYTICS: FleetAnalytics = {
  totalVehicles: 0,
  availableVehicles: 0,
  assignedVehicles: 0,
  inTransitVehicles: 0,
  maintenanceVehicles: 0,
  inactiveVehicles: 0,
  totalTrips: 0,
  completedTrips: 0,
  activeTrips: 0,
  pendingRequests: 0,
  activeConflicts: 0,
  utilizationPercent: 0,
  totalTonsScheduled: 0,
  dailyActivity: [],
};

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState(false);
  const [admin, setAdmin] = useState<AdminUser | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  const [vehicles, setVehicles] = useState<HeavyVehicle[]>([]);
  const [routes, setRoutes] = useState<MineRoute[]>([]);
  const [requests, setRequests] = useState<TransportationRequest[]>([]);
  const [schedules, setSchedules] = useState<TransportationSchedule[]>([]);
  const [tracking, setTracking] = useState<TripTracking[]>([]);
  const [conflicts, setConflicts] = useState<RouteConflict[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [analytics, setAnalytics] = useState<FleetAnalytics>(EMPTY_ANALYTICS);
  const [simulation, setSimulation] = useState<SimulationState>({
    running: true,
    intervalMs: 4000,
    tickCount: 0,
    lastTickAt: null,
  });

  const [wsConnected, setWsConnected] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 4500);
  }, []);

  const loadSnapshot = useCallback(async () => {
    setLoadingData(true);
    try {
      const snap = await apiFetch<SnapshotResponse>('/api/snapshot');
      setVehicles(snap.vehicles);
      setRoutes(snap.routes);
      setRequests(snap.requests);
      setSchedules(snap.schedules);
      setTracking(snap.tracking);
      setConflicts(snap.conflicts);
      setNotifications(snap.notifications);
      setAnalytics(snap.analytics);
      setSimulation(snap.simulation);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to load operational data.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  // Check authentication status on mount
  useEffect(() => {
    let active = true;
    async function checkAuth() {
      try {
        const status = await apiFetch<{
          needsSetup: boolean;
          envPasscodeConfigured: boolean;
          authenticated: boolean;
          admin: AdminUser | null;
        }>('/api/auth/status');
        if (!active) return;
        setNeedsSetup(status.needsSetup);
        setEnvPasscodeConfigured(status.envPasscodeConfigured);
        if (status.authenticated && status.admin) {
          setAdmin(status.admin);
        }
      } catch {
        // fallback to sign in screen
      } finally {
        if (active) setAuthLoading(false);
      }
    }
    checkAuth();
    return () => {
      active = false;
    };
  }, []);

  // Connect WebSocket when authenticated
  useEffect(() => {
    if (!admin) return;
    let unmounted = false;

    loadSnapshot();

    function connectWs() {
      if (unmounted) return;
      const token = getAuthToken();
      if (!token) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!unmounted) setWsConnected(true);
      };

      ws.onmessage = (ev) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(ev.data) as WsMessage;
          switch (msg.event) {
            case 'init': {
              const p = msg.payload as SnapshotResponse;
              setVehicles(p.vehicles);
              setRoutes(p.routes);
              setRequests(p.requests);
              setSchedules(p.schedules);
              setTracking(p.tracking);
              setConflicts(p.conflicts);
              setNotifications(p.notifications);
              setAnalytics(p.analytics);
              setSimulation(p.simulation);
              break;
            }
            case 'vehicle:created':
            case 'vehicle:updated':
            case 'vehicle:deleted':
              setVehicles(msg.payload as HeavyVehicle[]);
              break;
            case 'route:created':
            case 'route:updated':
              setRoutes(msg.payload as MineRoute[]);
              break;
            case 'schedule:created':
            case 'schedule:updated':
              setSchedules(msg.payload as TransportationSchedule[]);
              break;
            case 'trip:progress':
              setTracking(msg.payload as TripTracking[]);
              break;
            case 'conflict:created':
            case 'conflict:resolved':
              setConflicts(msg.payload as RouteConflict[]);
              break;
            case 'notification:created':
              if (msg.payload) {
                const item = msg.payload as NotificationItem;
                setNotifications((prev) =>
                  prev.some((n) => n.id === item.id) ? prev : [item, ...prev]
                );
              }
              break;
            case 'stats:updated':
              setAnalytics(msg.payload as FleetAnalytics);
              break;
            case 'simulation:state':
              setSimulation(msg.payload as SimulationState);
              break;
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsConnected(false);
        reconnectTimerRef.current = window.setTimeout(connectWs, 3000);
      };
    }

    connectWs();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
      wsRef.current = null;
      setWsConnected(false);
    };
  }, [admin, loadSnapshot]);

  function handleLogout() {
    wsRef.current?.close();
    setAuthToken(null);
    setAdmin(null);
    setNeedsSetup(false);
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0B111E] text-slate-300 flex items-center justify-center text-sm">
        Loading MineFleet Ops console...
      </div>
    );
  }

  if (!admin) {
    return (
      <AuthScreen
        needsSetup={needsSetup}
        envPasscodeConfigured={envPasscodeConfigured}
        onAuthenticated={(user, token) => {
          setAuthToken(token);
          setNeedsSetup(false);
          setAdmin(user);
        }}
      />
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const activeConflictsCount = conflicts.filter((c) => c.status === 'Active').length;

  return (
    <div className="min-h-screen bg-[#0B111E] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#0F172A] border-r border-[#263349] shrink-0">
        <div className="h-16 px-5 border-b border-[#263349] flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-white whitespace-nowrap">
            MineFleet Ops
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3 py-2.5 rounded-md text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-[#162032] border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'conflicts' && activeConflictsCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-red-400 tabular-nums">
                    {activeConflictsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#263349] space-y-3">
          <div className="text-xs">
            <div className="font-medium text-slate-200 truncate">
              {admin.fullName}
            </div>
            <div className="text-slate-500 font-mono text-[11px] truncate">
              @{admin.username} · {admin.role}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full px-3 py-2 rounded-md border border-[#2C3B54] text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-[#0F172A] border-r border-[#263349] flex flex-col z-10">
            <div className="h-14 px-4 border-b border-[#263349] flex items-center justify-between">
              <span className="font-display font-bold text-base text-white">
                MineFleet Ops
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-md text-left text-xs font-medium flex items-center justify-between cursor-pointer ${
                      active
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'text-slate-300 hover:bg-[#162032]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'conflicts' && activeConflictsCount > 0 && (
                      <span className="font-mono text-xs text-red-400">
                        {activeConflictsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#263349]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-3 py-2 rounded-md border border-[#2C3B54] text-xs font-medium text-slate-300 hover:text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 px-4 sm:px-6 border-b border-[#263349] bg-[#0F172A] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded border border-[#2C3B54] text-slate-300 hover:text-white cursor-pointer"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-white truncate">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
              {wsConnected ? 'Live Stream Active' : 'Connecting Stream...'}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('scheduling')}
              className="px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dispatch Vehicle
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
          <div className="max-w-[1400px] mx-auto">
            {loadingData && vehicles.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-400">
                Loading mine operations telemetry...
              </div>
            ) : (
              <>
                {activeTab === 'overview' && (
                  <OverviewPanel
                    analytics={analytics}
                    tracking={tracking}
                    conflicts={conflicts}
                    onNavigate={(tab) => setActiveTab(tab as NavTab)}
                  />
                )}
                {activeTab === 'vehicles' && (
                  <VehiclesPanel
                    vehicles={vehicles}
                    onRefresh={loadSnapshot}
                    onToast={showToast}
                  />
                )}
                {activeTab === 'scheduling' && (
                  <SchedulingPanel
                    requests={requests}
                    schedules={schedules}
                    routes={routes}
                    onRefresh={loadSnapshot}
                    onToast={showToast}
                    onNavigate={(tab) => setActiveTab(tab as NavTab)}
                  />
                )}
                {activeTab === 'routes' && (
                  <RoutesPanel
                    routes={routes}
                    onRefresh={loadSnapshot}
                    onToast={showToast}
                  />
                )}
                {activeTab === 'monitoring' && (
                  <LiveMonitoringPanel
                    tracking={tracking}
                    simulation={simulation}
                    wsConnected={wsConnected}
                    onToast={showToast}
                  />
                )}
                {activeTab === 'conflicts' && (
                  <ConflictsPanel
                    conflicts={conflicts}
                    notifications={notifications}
                    onRefresh={loadSnapshot}
                    onToast={showToast}
                  />
                )}
                {activeTab === 'analytics' && (
                  <ReportsPanel
                    analytics={analytics}
                    vehicles={vehicles}
                    schedules={schedules}
                    conflicts={conflicts}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-lg border shadow-xl text-xs font-medium flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-[#131C2E] border-emerald-500/60 text-emerald-200'
              : 'bg-[#131C2E] border-red-500/60 text-red-200'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
