export type VehicleStatus =
  | 'Available'
  | 'Assigned'
  | 'In Transit'
  | 'Maintenance'
  | 'Inactive';

export type RequestPriority = 'Urgent' | 'High' | 'Normal' | 'Low';

export type RequestStatus = 'Pending' | 'Allocated' | 'Conflict' | 'Completed' | 'Cancelled';

export type ScheduleStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';

export type RouteStatus = 'Open' | 'Restricted' | 'Closed';

export type ConflictStatus = 'Active' | 'Resolved';

export type ConflictSeverity = 'Critical' | 'High' | 'Medium';

export interface AdminUser {
  id: number;
  username: string;
  fullName: string;
  role: string;
}

export interface Driver {
  id: number;
  driverCode: string;
  name: string;
  contact: string;
  licenseNumber: string;
  shift: string;
  status: 'Active' | 'Off Duty' | 'On Leave';
  createdAt: string;
}

export interface HeavyVehicle {
  id: number;
  vehicleCode: string;
  registrationNumber: string;
  vehicleType: string;
  loadCapacityTons: number;
  driverId: number | null;
  driverName: string;
  driverContact: string;
  status: VehicleStatus;
  lastUpdated: string;
}

export interface MineRoute {
  id: number;
  routeCode: string;
  name: string;
  sourceLocation: string;
  destinationLocation: string;
  distanceKm: number;
  maxLoadLimitTons: number;
  maxConcurrentVehicles: number;
  isRestricted: boolean;
  status: RouteStatus;
  estimatedDurationMin: number;
  createdAt: string;
}

export interface TransportationRequest {
  id: number;
  requestCode: string;
  sourceLocation: string;
  destinationLocation: string;
  requiredLoadTons: number;
  priority: RequestPriority;
  requestedStart: string;
  requestedEnd: string;
  status: RequestStatus;
  notes: string;
  createdAt: string;
}

export interface TransportationSchedule {
  id: number;
  scheduleCode: string;
  requestId: number;
  requestCode?: string;
  priority?: RequestPriority;
  requiredLoadTons?: number;
  vehicleId: number;
  vehicleCode?: string;
  registrationNumber?: string;
  driverName?: string;
  routeId: number;
  routeCode?: string;
  routeName?: string;
  sourceLocation?: string;
  destinationLocation?: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: ScheduleStatus;
  allocationScore: number;
  allocationReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface TripTracking {
  id: number;
  scheduleId: number;
  scheduleCode?: string;
  vehicleId: number;
  registrationNumber?: string;
  vehicleType?: string;
  driverName?: string;
  driverContact?: string;
  routeId: number;
  routeCode?: string;
  routeName?: string;
  sourceLocation?: string;
  destinationLocation?: string;
  vehicleStatus?: VehicleStatus;
  scheduleStatus?: ScheduleStatus;
  progressPercent: number;
  currentSpeedKmh: number;
  simulatedLat: number;
  simulatedLng: number;
  isSimulated: boolean;
  currentCheckpoint: string;
  etaMinutes: number;
  lastUpdated: string;
}

export interface RouteConflict {
  id: number;
  conflictCode: string;
  conflictType: string;
  vehicleId: number | null;
  registrationNumber?: string | null;
  routeId: number | null;
  routeCode?: string | null;
  routeName?: string | null;
  requestId: number | null;
  requestCode?: string | null;
  scheduledTime: string;
  description: string;
  suggestedSolution: string;
  alternativeRouteId: number | null;
  alternativeRouteCode?: string | null;
  alternativeRouteName?: string | null;
  severity: ConflictSeverity;
  status: ConflictStatus;
  createdAt: string;
  resolvedAt: string | null;
}

export interface NotificationItem {
  id: number;
  type: 'ALLOCATION' | 'CONFLICT' | 'TRIP_UPDATE' | 'VEHICLE' | 'SYSTEM';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'error' | 'success';
  isRead: boolean;
  relatedEntityType: string | null;
  relatedEntityId: number | null;
  createdAt: string;
}

export interface DailyActivityPoint {
  date: string;
  label: string;
  totalTrips: number;
  completedTrips: number;
  tonsMoved: number;
}

export interface FleetAnalytics {
  totalVehicles: number;
  availableVehicles: number;
  assignedVehicles: number;
  inTransitVehicles: number;
  maintenanceVehicles: number;
  inactiveVehicles: number;
  totalTrips: number;
  completedTrips: number;
  activeTrips: number;
  pendingRequests: number;
  activeConflicts: number;
  utilizationPercent: number;
  totalTonsScheduled: number;
  dailyActivity: DailyActivityPoint[];
}

export interface SimulationState {
  running: boolean;
  intervalMs: number;
  tickCount: number;
  lastTickAt: string | null;
}

export type WsEventType =
  | 'init'
  | 'vehicle:created'
  | 'vehicle:updated'
  | 'vehicle:deleted'
  | 'route:created'
  | 'route:updated'
  | 'schedule:created'
  | 'schedule:updated'
  | 'trip:progress'
  | 'conflict:created'
  | 'conflict:resolved'
  | 'notification:created'
  | 'stats:updated'
  | 'simulation:state';

export interface WsMessage<T = unknown> {
  event: WsEventType;
  payload: T;
  timestamp: string;
}
