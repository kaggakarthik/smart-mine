import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DailyActivityPoint,
  Driver,
  FleetAnalytics,
  HeavyVehicle,
  MineRoute,
  NotificationItem,
  RouteConflict,
  TransportationRequest,
  TransportationSchedule,
  TripTracking,
} from '../src/types/mine';

const dbPath =
  process.env.SMART_MINE_DB_PATH ||
  path.join(process.cwd(), 'data', 'smart_mine_db.sqlite');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'SUPER_ADMIN',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      driver_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      contact TEXT NOT NULL,
      license_number TEXT NOT NULL UNIQUE,
      shift TEXT NOT NULL DEFAULT 'Day Shift',
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Off Duty', 'On Leave')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS heavy_vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_code TEXT NOT NULL UNIQUE,
      registration_number TEXT NOT NULL UNIQUE,
      vehicle_type TEXT NOT NULL,
      load_capacity_tons REAL NOT NULL CHECK (load_capacity_tons > 0),
      driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
      driver_name TEXT NOT NULL,
      driver_contact TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Assigned', 'In Transit', 'Maintenance', 'Inactive')),
      last_updated TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_vehicles_status ON heavy_vehicles(status);
    CREATE INDEX IF NOT EXISTS idx_vehicles_reg ON heavy_vehicles(registration_number);

    CREATE TABLE IF NOT EXISTS routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      source_location TEXT NOT NULL,
      destination_location TEXT NOT NULL,
      distance_km REAL NOT NULL CHECK (distance_km > 0),
      max_load_limit_tons REAL NOT NULL CHECK (max_load_limit_tons > 0),
      max_concurrent_vehicles INTEGER NOT NULL DEFAULT 1 CHECK (max_concurrent_vehicles >= 1),
      is_restricted INTEGER NOT NULL DEFAULT 0 CHECK (is_restricted IN (0, 1)),
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Restricted', 'Closed')),
      estimated_duration_min INTEGER NOT NULL DEFAULT 30 CHECK (estimated_duration_min > 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_routes_corridor ON routes(source_location, destination_location);

    CREATE TABLE IF NOT EXISTS transportation_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT NOT NULL UNIQUE,
      source_location TEXT NOT NULL,
      destination_location TEXT NOT NULL,
      required_load_tons REAL NOT NULL CHECK (required_load_tons > 0),
      priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Urgent', 'High', 'Normal', 'Low')),
      requested_start TEXT NOT NULL,
      requested_end TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Allocated', 'Conflict', 'Completed', 'Cancelled')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transportation_schedule (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_code TEXT NOT NULL UNIQUE,
      request_id INTEGER NOT NULL REFERENCES transportation_requests(id) ON DELETE CASCADE,
      vehicle_id INTEGER NOT NULL REFERENCES heavy_vehicles(id) ON DELETE RESTRICT,
      route_id INTEGER NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
      scheduled_start TEXT NOT NULL,
      scheduled_end TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'In Progress', 'Completed', 'Cancelled')),
      allocation_score REAL NOT NULL DEFAULT 0,
      allocation_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_schedule_vehicle ON transportation_schedule(vehicle_id, status);
    CREATE INDEX IF NOT EXISTS idx_schedule_route ON transportation_schedule(route_id, status);

    CREATE TABLE IF NOT EXISTS trip_tracking (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER NOT NULL UNIQUE REFERENCES transportation_schedule(id) ON DELETE CASCADE,
      vehicle_id INTEGER NOT NULL REFERENCES heavy_vehicles(id) ON DELETE CASCADE,
      route_id INTEGER NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
      progress_percent REAL NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
      current_speed_kmh REAL NOT NULL DEFAULT 0,
      simulated_lat REAL NOT NULL DEFAULT 0,
      simulated_lng REAL NOT NULL DEFAULT 0,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      current_checkpoint TEXT NOT NULL DEFAULT 'Dispatch Bay',
      eta_minutes INTEGER NOT NULL DEFAULT 0,
      last_updated TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS route_conflicts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conflict_code TEXT NOT NULL UNIQUE,
      conflict_type TEXT NOT NULL,
      vehicle_id INTEGER REFERENCES heavy_vehicles(id) ON DELETE SET NULL,
      route_id INTEGER REFERENCES routes(id) ON DELETE SET NULL,
      request_id INTEGER REFERENCES transportation_requests(id) ON DELETE SET NULL,
      scheduled_time TEXT NOT NULL,
      description TEXT NOT NULL,
      suggested_solution TEXT NOT NULL,
      alternative_route_id INTEGER REFERENCES routes(id) ON DELETE SET NULL,
      severity TEXT NOT NULL DEFAULT 'High' CHECK (severity IN ('Critical', 'High', 'Medium')),
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Resolved')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('ALLOCATION', 'CONFLICT', 'TRIP_UPDATE', 'VEHICLE', 'SYSTEM')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'error', 'success')),
      is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
      related_entity_type TEXT,
      related_entity_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedOperationalData();
}

function seedOperationalData(): void {
  const vehicleCount = db
    .prepare('SELECT COUNT(*) as cnt FROM heavy_vehicles')
    .get() as { cnt: number };

  if (vehicleCount.cnt > 0) {
    return;
  }

  const now = new Date();
  const iso = (offsetMin: number) =>
    new Date(now.getTime() + offsetMin * 60_000).toISOString();

  const seedTx = db.transaction(() => {
    const insertDriver = db.prepare(`
      INSERT INTO drivers (driver_code, name, contact, license_number, shift, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const d1 = insertDriver.run('DRV-101', 'Marcus Vance', '+1-555-0141', 'HV-LIC-8841', 'Day Shift', 'Active', iso(-720)).lastInsertRowid;
    const d2 = insertDriver.run('DRV-102', 'Elena Rostova', '+1-555-0142', 'HV-LIC-8842', 'Day Shift', 'Active', iso(-720)).lastInsertRowid;
    const d3 = insertDriver.run('DRV-103', 'Darius Cole', '+1-555-0143', 'HV-LIC-8843', 'Day Shift', 'Active', iso(-720)).lastInsertRowid;
    const d4 = insertDriver.run('DRV-104', 'Samir Patel', '+1-555-0144', 'HV-LIC-8844', 'Swing Shift', 'Active', iso(-720)).lastInsertRowid;
    const d5 = insertDriver.run('DRV-105', 'Kieran Brooks', '+1-555-0145', 'HV-LIC-8845', 'Night Shift', 'Active', iso(-720)).lastInsertRowid;
    const d6 = insertDriver.run('DRV-106', 'Nadia Okafor', '+1-555-0146', 'HV-LIC-8846', 'Day Shift', 'Active', iso(-720)).lastInsertRowid;
    const d7 = insertDriver.run('DRV-107', 'Tomas Lindqvist', '+1-555-0147', 'HV-LIC-8847', 'Swing Shift', 'Active', iso(-720)).lastInsertRowid;
    const d8 = insertDriver.run('DRV-108', 'Carlos Mendez', '+1-555-0148', 'HV-LIC-8848', 'Night Shift', 'Off Duty', iso(-720)).lastInsertRowid;

    const insertVehicle = db.prepare(`
      INSERT INTO heavy_vehicles (vehicle_code, registration_number, vehicle_type, load_capacity_tons, driver_id, driver_name, driver_contact, status, last_updated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const v1 = insertVehicle.run('VH-1001', 'MINE-CAT-797A', 'Ultra Haul Truck', 240, d1, 'Marcus Vance', '+1-555-0141', 'In Transit', iso(-8)).lastInsertRowid;
    const v2 = insertVehicle.run('VH-1002', 'MINE-KOM-830E', 'Electric Dump Truck', 220, d2, 'Elena Rostova', '+1-555-0142', 'In Transit', iso(-5)).lastInsertRowid;
    const v3 = insertVehicle.run('VH-1003', 'MINE-CAT-785D', 'Dump Truck', 150, d3, 'Darius Cole', '+1-555-0143', 'Assigned', iso(-12)).lastInsertRowid;
    const v4 = insertVehicle.run('VH-1004', 'MINE-VOL-A60H', 'Articulated Hauler', 110, d4, 'Samir Patel', '+1-555-0144', 'Available', iso(-45)).lastInsertRowid;
    const v5 = insertVehicle.run('VH-1005', 'MINE-BEL-7530', 'Ore Hauler', 180, d5, 'Kieran Brooks', '+1-555-0145', 'Available', iso(-30)).lastInsertRowid;
    const v6 = insertVehicle.run('VH-1006', 'MINE-HIT-EH40', 'Rigid Haul Truck', 250, d6, 'Nadia Okafor', '+1-555-0146', 'Available', iso(-22)).lastInsertRowid;
    const v7 = insertVehicle.run('VH-1007', 'MINE-LIE-T264', 'Heavy Dumper', 200, d7, 'Tomas Lindqvist', '+1-555-0147', 'Maintenance', iso(-180)).lastInsertRowid;
    const v8 = insertVehicle.run('VH-1008', 'MINE-CAT-777G', 'Support Tipper', 100, d8, 'Carlos Mendez', '+1-555-0148', 'Inactive', iso(-360)).lastInsertRowid;

    const insertRoute = db.prepare(`
      INSERT INTO routes (route_code, name, source_location, destination_location, distance_km, max_load_limit_tons, max_concurrent_vehicles, is_restricted, status, estimated_duration_min, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const r1 = insertRoute.run('RT-N101', 'North Pit Main Haul', 'Pit Sector North', 'Primary Crusher A', 6.8, 260, 1, 1, 'Restricted', 22, iso(-1440)).lastInsertRowid;
    const r2 = insertRoute.run('RT-N102', 'North Pit East Bypass', 'Pit Sector North', 'Primary Crusher A', 8.9, 250, 3, 0, 'Open', 28, iso(-1440)).lastInsertRowid;
    const r3 = insertRoute.run('RT-S201', 'South Bench Ore Corridor', 'Pit Sector South', 'Primary Crusher A', 7.4, 240, 2, 0, 'Open', 24, iso(-1440)).lastInsertRowid;
    const r4 = insertRoute.run('RT-W301', 'West Bench Overburden Ramp', 'Pit Sector West', 'Waste Dump Ridge', 5.2, 220, 2, 0, 'Open', 18, iso(-1440)).lastInsertRowid;
    const r5 = insertRoute.run('RT-C401', 'Crusher to Rail Loadout', 'Primary Crusher A', 'Rail Loadout Terminal', 4.6, 260, 3, 0, 'Open', 15, iso(-1440)).lastInsertRowid;
    const r6 = insertRoute.run('RT-E501', 'East Tailings Haulage', 'Processing Mill', 'Tailings Basin East', 9.5, 160, 1, 1, 'Closed', 32, iso(-1440)).lastInsertRowid;

    const insertRequest = db.prepare(`
      INSERT INTO transportation_requests (request_code, source_location, destination_location, required_load_tons, priority, requested_start, requested_end, status, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Active / In Progress requests
    const req1 = insertRequest.run('REQ-2041', 'Pit Sector North', 'Primary Crusher A', 210, 'Urgent', iso(-15), iso(25), 'Allocated', 'High-grade magnetite feed to Crusher A', iso(-20)).lastInsertRowid;
    const req2 = insertRequest.run('REQ-2042', 'Pit Sector South', 'Primary Crusher A', 195, 'High', iso(-10), iso(30), 'Allocated', 'Bench S4 blasted ore haul', iso(-18)).lastInsertRowid;
    const req3 = insertRequest.run('REQ-2043', 'Pit Sector West', 'Waste Dump Ridge', 135, 'Normal', iso(5), iso(45), 'Allocated', 'Overburden clearing shift batch', iso(-12)).lastInsertRowid;

    // Historical completed requests for analytics chart (past 5 days + today)
    const hist1 = insertRequest.run('REQ-2031', 'Pit Sector South', 'Primary Crusher A', 180, 'High', iso(-2880), iso(-2830), 'Completed', 'Completed ore shift', iso(-2900)).lastInsertRowid;
    const hist2 = insertRequest.run('REQ-2032', 'Primary Crusher A', 'Rail Loadout Terminal', 220, 'Normal', iso(-2800), iso(-2760), 'Completed', 'Concentrate rail transfer', iso(-2810)).lastInsertRowid;
    const hist3 = insertRequest.run('REQ-2033', 'Pit Sector North', 'Primary Crusher A', 200, 'Urgent', iso(-1500), iso(-1450), 'Completed', 'Priority crusher feed', iso(-1520)).lastInsertRowid;
    const hist4 = insertRequest.run('REQ-2034', 'Pit Sector West', 'Waste Dump Ridge', 140, 'Normal', iso(-1400), iso(-1360), 'Completed', 'Waste rock haul', iso(-1420)).lastInsertRowid;
    const hist5 = insertRequest.run('REQ-2035', 'Primary Crusher A', 'Rail Loadout Terminal', 210, 'High', iso(-240), iso(-200), 'Completed', 'Morning rail dispatch', iso(-260)).lastInsertRowid;

    // Pending request queued for operator dispatch
    const reqPending = insertRequest.run('REQ-2044', 'Primary Crusher A', 'Rail Loadout Terminal', 165, 'High', iso(10), iso(55), 'Pending', 'Awaiting afternoon train consist loading', iso(-4)).lastInsertRowid;

    const insertSchedule = db.prepare(`
      INSERT INTO transportation_schedule (schedule_code, request_id, vehicle_id, route_id, scheduled_start, scheduled_end, status, allocation_score, allocation_reason, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const sch1 = insertSchedule.run('SCH-3041', req1, v1, r1, iso(-15), iso(25), 'In Progress', 91.4, 'Selected MINE-CAT-797A (240t, 88% payload match) on RT-N101 (6.8 km, Restricted) for Urgent priority dispatch.', iso(-18), iso(-5)).lastInsertRowid;
    const sch2 = insertSchedule.run('SCH-3042', req2, v2, r3, iso(-10), iso(30), 'In Progress', 88.7, 'Selected MINE-KOM-830E (220t, 89% payload match) on RT-S201 (7.4 km, Open) for High priority dispatch.', iso(-16), iso(-4)).lastInsertRowid;
    const sch3 = insertSchedule.run('SCH-3043', req3, v3, r4, iso(5), iso(45), 'Scheduled', 85.2, 'Selected MINE-CAT-785D (150t, 90% payload match) on RT-W301 (5.2 km, Open) for Normal priority dispatch.', iso(-10), iso(-10)).lastInsertRowid;

    // Completed schedules
    insertSchedule.run('SCH-3031', hist1, v5, r3, iso(-2880), iso(-2830), 'Completed', 89.0, 'Completed historical haul.', iso(-2890), iso(-2830));
    insertSchedule.run('SCH-3032', hist2, v6, r5, iso(-2800), iso(-2760), 'Completed', 90.5, 'Completed historical haul.', iso(-2805), iso(-2760));
    insertSchedule.run('SCH-3033', hist3, v1, r1, iso(-1500), iso(-1450), 'Completed', 92.1, 'Completed historical haul.', iso(-1510), iso(-1450));
    insertSchedule.run('SCH-3034', hist4, v3, r4, iso(-1400), iso(-1360), 'Completed', 87.3, 'Completed historical haul.', iso(-1410), iso(-1360));
    insertSchedule.run('SCH-3035', hist5, v6, r5, iso(-240), iso(-200), 'Completed', 89.8, 'Completed historical haul.', iso(-250), iso(-200));

    const insertTracking = db.prepare(`
      INSERT INTO trip_tracking (schedule_id, vehicle_id, route_id, progress_percent, current_speed_kmh, simulated_lat, simulated_lng, is_simulated, current_checkpoint, eta_minutes, last_updated)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);

    insertTracking.run(sch1, v1, r1, 64, 34.5, -23.4128, 119.7421, 'Mid-Ramp Passing Bay B', 8, iso(-1));
    insertTracking.run(sch2, v2, r3, 42, 38.2, -23.4285, 119.7319, 'South Bench Weighbridge', 14, iso(-1));
    insertTracking.run(sch3, v3, r4, 0, 0, -23.419, 119.7185, 'West Bench Loading Shovel 2', 18, iso(-2));

    const insertConflict = db.prepare(`
      INSERT INTO route_conflicts (conflict_code, conflict_type, vehicle_id, route_id, request_id, scheduled_time, description, suggested_solution, alternative_route_id, severity, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertConflict.run(
      'CNF-901',
      'ROUTE_RESTRICTED_CONCURRENCY',
      v1,
      r1,
      reqPending,
      iso(-5),
      'Restricted single-lane route RT-N101 (North Pit Main Haul) is currently occupied by MINE-CAT-797A.',
      'Reroute additional North Pit dispatches via alternative corridor RT-N102 (North Pit East Bypass).',
      r2,
      'High',
      'Active',
      iso(-6)
    );

    const insertNotification = db.prepare(`
      INSERT INTO notifications (type, title, message, severity, is_read, related_entity_type, related_entity_id, created_at)
      VALUES (?, ?, ?, ?, 0, ?, ?, ?)
    `);

    insertNotification.run(
      'CONFLICT',
      'Restricted Corridor Occupancy Notice',
      'RT-N101 is occupied by MINE-CAT-797A. Alternative route RT-N102 is open for overflow dispatches.',
      'warning',
      'route_conflicts',
      1,
      iso(-6)
    );

    insertNotification.run(
      'ALLOCATION',
      'Urgent Dispatch Assigned',
      'MINE-CAT-797A automatically allocated to REQ-2041 on RT-N101 (Score: 91.4).',
      'success',
      'transportation_schedule',
      sch1,
      iso(-18)
    );
  });

  seedTx();
}

export function listVehicles(): HeavyVehicle[] {
  const rows = db
    .prepare(`
      SELECT id, vehicle_code, registration_number, vehicle_type, load_capacity_tons,
             driver_id, driver_name, driver_contact, status, last_updated
      FROM heavy_vehicles
      ORDER BY id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    vehicleCode: String(r.vehicle_code),
    registrationNumber: String(r.registration_number),
    vehicleType: String(r.vehicle_type),
    loadCapacityTons: Number(r.load_capacity_tons),
    driverId: r.driver_id !== null ? Number(r.driver_id) : null,
    driverName: String(r.driver_name),
    driverContact: String(r.driver_contact),
    status: r.status as HeavyVehicle['status'],
    lastUpdated: String(r.last_updated),
  }));
}

export function listDrivers(): Driver[] {
  const rows = db
    .prepare(`
      SELECT id, driver_code, name, contact, license_number, shift, status, created_at
      FROM drivers
      ORDER BY id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    driverCode: String(r.driver_code),
    name: String(r.name),
    contact: String(r.contact),
    licenseNumber: String(r.license_number),
    shift: String(r.shift),
    status: r.status as Driver['status'],
    createdAt: String(r.created_at),
  }));
}

export function listRoutes(): MineRoute[] {
  const rows = db
    .prepare(`
      SELECT id, route_code, name, source_location, destination_location, distance_km,
             max_load_limit_tons, max_concurrent_vehicles, is_restricted, status,
             estimated_duration_min, created_at
      FROM routes
      ORDER BY id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    routeCode: String(r.route_code),
    name: String(r.name),
    sourceLocation: String(r.source_location),
    destinationLocation: String(r.destination_location),
    distanceKm: Number(r.distance_km),
    maxLoadLimitTons: Number(r.max_load_limit_tons),
    maxConcurrentVehicles: Number(r.max_concurrent_vehicles),
    isRestricted: Boolean(r.is_restricted),
    status: r.status as MineRoute['status'],
    estimatedDurationMin: Number(r.estimated_duration_min),
    createdAt: String(r.created_at),
  }));
}

export function listRequests(): TransportationRequest[] {
  const rows = db
    .prepare(`
      SELECT id, request_code, source_location, destination_location, required_load_tons,
             priority, requested_start, requested_end, status, notes, created_at
      FROM transportation_requests
      ORDER BY id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    requestCode: String(r.request_code),
    sourceLocation: String(r.source_location),
    destinationLocation: String(r.destination_location),
    requiredLoadTons: Number(r.required_load_tons),
    priority: r.priority as TransportationRequest['priority'],
    requestedStart: String(r.requested_start),
    requestedEnd: String(r.requested_end),
    status: r.status as TransportationRequest['status'],
    notes: String(r.notes),
    createdAt: String(r.created_at),
  }));
}

export function listSchedules(): TransportationSchedule[] {
  const rows = db
    .prepare(`
      SELECT s.id, s.schedule_code, s.request_id, req.request_code, req.priority, req.required_load_tons,
             s.vehicle_id, v.vehicle_code, v.registration_number, v.driver_name,
             s.route_id, rt.route_code, rt.name AS route_name, rt.source_location, rt.destination_location,
             s.scheduled_start, s.scheduled_end, s.status, s.allocation_score, s.allocation_reason,
             s.created_at, s.updated_at
      FROM transportation_schedule s
      JOIN transportation_requests req ON req.id = s.request_id
      JOIN heavy_vehicles v ON v.id = s.vehicle_id
      JOIN routes rt ON rt.id = s.route_id
      ORDER BY s.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    scheduleCode: String(r.schedule_code),
    requestId: Number(r.request_id),
    requestCode: String(r.request_code),
    priority: r.priority as TransportationSchedule['priority'],
    requiredLoadTons: Number(r.required_load_tons),
    vehicleId: Number(r.vehicle_id),
    vehicleCode: String(r.vehicle_code),
    registrationNumber: String(r.registration_number),
    driverName: String(r.driver_name),
    routeId: Number(r.route_id),
    routeCode: String(r.route_code),
    routeName: String(r.route_name),
    sourceLocation: String(r.source_location),
    destinationLocation: String(r.destination_location),
    scheduledStart: String(r.scheduled_start),
    scheduledEnd: String(r.scheduled_end),
    status: r.status as TransportationSchedule['status'],
    allocationScore: Number(r.allocation_score),
    allocationReason: String(r.allocation_reason),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function listTripTracking(): TripTracking[] {
  const rows = db
    .prepare(`
      SELECT t.id, t.schedule_id, s.schedule_code, t.vehicle_id, v.registration_number, v.vehicle_type,
             v.driver_name, v.driver_contact, v.status AS vehicle_status,
             t.route_id, rt.route_code, rt.name AS route_name, rt.source_location, rt.destination_location,
             s.status AS schedule_status, t.progress_percent, t.current_speed_kmh,
             t.simulated_lat, t.simulated_lng, t.is_simulated, t.current_checkpoint, t.eta_minutes, t.last_updated
      FROM trip_tracking t
      JOIN transportation_schedule s ON s.id = t.schedule_id
      JOIN heavy_vehicles v ON v.id = t.vehicle_id
      JOIN routes rt ON rt.id = t.route_id
      ORDER BY CASE WHEN s.status = 'In Progress' THEN 0 WHEN s.status = 'Scheduled' THEN 1 ELSE 2 END, t.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    scheduleId: Number(r.schedule_id),
    scheduleCode: String(r.schedule_code),
    vehicleId: Number(r.vehicle_id),
    registrationNumber: String(r.registration_number),
    vehicleType: String(r.vehicle_type),
    driverName: String(r.driver_name),
    driverContact: String(r.driver_contact),
    routeId: Number(r.route_id),
    routeCode: String(r.route_code),
    routeName: String(r.route_name),
    sourceLocation: String(r.source_location),
    destinationLocation: String(r.destination_location),
    vehicleStatus: r.vehicle_status as TripTracking['vehicleStatus'],
    scheduleStatus: r.schedule_status as TripTracking['scheduleStatus'],
    progressPercent: Number(r.progress_percent),
    currentSpeedKmh: Number(r.current_speed_kmh),
    simulatedLat: Number(r.simulated_lat),
    simulatedLng: Number(r.simulated_lng),
    isSimulated: Boolean(r.is_simulated),
    currentCheckpoint: String(r.current_checkpoint),
    etaMinutes: Number(r.eta_minutes),
    lastUpdated: String(r.last_updated),
  }));
}

export function listConflicts(): RouteConflict[] {
  const rows = db
    .prepare(`
      SELECT c.id, c.conflict_code, c.conflict_type, c.vehicle_id, v.registration_number,
             c.route_id, rt.route_code, rt.name AS route_name,
             c.request_id, req.request_code, c.scheduled_time, c.description, c.suggested_solution,
             c.alternative_route_id, alt.route_code AS alternative_route_code, alt.name AS alternative_route_name,
             c.severity, c.status, c.created_at, c.resolved_at
      FROM route_conflicts c
      LEFT JOIN heavy_vehicles v ON v.id = c.vehicle_id
      LEFT JOIN routes rt ON rt.id = c.route_id
      LEFT JOIN transportation_requests req ON req.id = c.request_id
      LEFT JOIN routes alt ON alt.id = c.alternative_route_id
      ORDER BY CASE WHEN c.status = 'Active' THEN 0 ELSE 1 END, c.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    conflictCode: String(r.conflict_code),
    conflictType: String(r.conflict_type),
    vehicleId: r.vehicle_id !== null ? Number(r.vehicle_id) : null,
    registrationNumber: r.registration_number ? String(r.registration_number) : null,
    routeId: r.route_id !== null ? Number(r.route_id) : null,
    routeCode: r.route_code ? String(r.route_code) : null,
    routeName: r.route_name ? String(r.route_name) : null,
    requestId: r.request_id !== null ? Number(r.request_id) : null,
    requestCode: r.request_code ? String(r.request_code) : null,
    scheduledTime: String(r.scheduled_time),
    description: String(r.description),
    suggestedSolution: String(r.suggested_solution),
    alternativeRouteId: r.alternative_route_id !== null ? Number(r.alternative_route_id) : null,
    alternativeRouteCode: r.alternative_route_code ? String(r.alternative_route_code) : null,
    alternativeRouteName: r.alternative_route_name ? String(r.alternative_route_name) : null,
    severity: r.severity as RouteConflict['severity'],
    status: r.status as RouteConflict['status'],
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  }));
}

export function listNotifications(): NotificationItem[] {
  const rows = db
    .prepare(`
      SELECT id, type, title, message, severity, is_read, related_entity_type, related_entity_id, created_at
      FROM notifications
      ORDER BY id DESC
      LIMIT 60
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    type: r.type as NotificationItem['type'],
    title: String(r.title),
    message: String(r.message),
    severity: r.severity as NotificationItem['severity'],
    isRead: Boolean(r.is_read),
    relatedEntityType: r.related_entity_type ? String(r.related_entity_type) : null,
    relatedEntityId: r.related_entity_id !== null ? Number(r.related_entity_id) : null,
    createdAt: String(r.created_at),
  }));
}

export function computeFleetAnalytics(): FleetAnalytics {
  const vStats = db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available,
        SUM(CASE WHEN status = 'Assigned' THEN 1 ELSE 0 END) AS assigned,
        SUM(CASE WHEN status = 'In Transit' THEN 1 ELSE 0 END) AS in_transit,
        SUM(CASE WHEN status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenance,
        SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) AS inactive
      FROM heavy_vehicles
    `)
    .get() as Record<string, number>;

  const tripStats = db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN status IN ('Scheduled', 'In Progress') THEN 1 ELSE 0 END) AS active
      FROM transportation_schedule
    `)
    .get() as Record<string, number>;

  const pendingReq = db
    .prepare(`SELECT COUNT(*) AS cnt FROM transportation_requests WHERE status IN ('Pending', 'Conflict')`)
    .get() as { cnt: number };

  const activeConflicts = db
    .prepare(`SELECT COUNT(*) AS cnt FROM route_conflicts WHERE status = 'Active'`)
    .get() as { cnt: number };

  const tonsRow = db
    .prepare(`
      SELECT COALESCE(SUM(req.required_load_tons), 0) AS tons
      FROM transportation_schedule s
      JOIN transportation_requests req ON req.id = s.request_id
      WHERE s.status != 'Cancelled'
    `)
    .get() as { tons: number };

  const totalVehicles = Number(vStats.total || 0);
  const assignedVehicles = Number(vStats.assigned || 0);
  const inTransitVehicles = Number(vStats.in_transit || 0);
  const maintenanceVehicles = Number(vStats.maintenance || 0);
  const inactiveVehicles = Number(vStats.inactive || 0);
  const availableVehicles = Number(vStats.available || 0);

  const activeFleetPool = Math.max(1, totalVehicles - inactiveVehicles);
  const utilizationPercent = Math.round(
    ((assignedVehicles + inTransitVehicles) / activeFleetPool) * 100
  );

  // Build daily activity for last 5 days from actual DB schedules
  const schedules = db
    .prepare(`
      SELECT s.scheduled_start, s.status, req.required_load_tons
      FROM transportation_schedule s
      JOIN transportation_requests req ON req.id = s.request_id
    `)
    .all() as Array<{ scheduled_start: string; status: string; required_load_tons: number }>;

  const dailyMap = new Map<string, DailyActivityPoint>();
  for (let i = 4; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dailyMap.set(key, {
      date: key,
      label,
      totalTrips: 0,
      completedTrips: 0,
      tonsMoved: 0,
    });
  }

  for (const s of schedules) {
    const key = String(s.scheduled_start).slice(0, 10);
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.totalTrips += 1;
      if (s.status === 'Completed') {
        bucket.completedTrips += 1;
      }
      if (s.status !== 'Cancelled') {
        bucket.tonsMoved += Number(s.required_load_tons || 0);
      }
    }
  }

  return {
    totalVehicles,
    availableVehicles,
    assignedVehicles,
    inTransitVehicles,
    maintenanceVehicles,
    inactiveVehicles,
    totalTrips: Number(tripStats.total || 0),
    completedTrips: Number(tripStats.completed || 0),
    activeTrips: Number(tripStats.active || 0),
    pendingRequests: Number(pendingReq.cnt || 0),
    activeConflicts: Number(activeConflicts.cnt || 0),
    utilizationPercent,
    totalTonsScheduled: Number(tonsRow.tons || 0),
    dailyActivity: Array.from(dailyMap.values()),
  };
}
