import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Router } from 'express';
import {
  extractBearerToken,
  hashPassword,
  hasRegisteredAdmin,
  isEnvPasscodeConfigured,
  requireAuth,
  signToken,
  verifyPassword,
  verifyToken,
  type AuthenticatedRequest,
} from './auth';
import {
  computeFleetAnalytics,
  db,
  listConflicts,
  listDrivers,
  listNotifications,
  listRequests,
  listRoutes,
  listSchedules,
  listTripTracking,
  listVehicles,
} from './db';
import { evaluateScheduleAllocation } from '../src/domain/scheduling';
import type { VehicleSimulationService } from './simulation';
import type {
  HeavyVehicle,
  MineRoute,
  RequestPriority,
  RouteStatus,
  ScheduleStatus,
  VehicleStatus,
  WsEventType,
} from '../src/types/mine';

type Broadcaster = <T>(event: WsEventType, payload: T) => void;

const VALID_VEHICLE_STATUSES: VehicleStatus[] = [
  'Available',
  'Assigned',
  'In Transit',
  'Maintenance',
  'Inactive',
];

const VALID_PRIORITIES: RequestPriority[] = ['Urgent', 'High', 'Normal', 'Low'];
const VALID_ROUTE_STATUSES: RouteStatus[] = ['Open', 'Restricted', 'Closed'];
const VALID_SCHEDULE_STATUSES: ScheduleStatus[] = [
  'Scheduled',
  'In Progress',
  'Completed',
  'Cancelled',
];

function safeTimingEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function generateCode(prefix: string): string {
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${suffix}`;
}

export function createApiRouter(
  broadcast: Broadcaster,
  simulation: VehicleSimulationService
): Router {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'minefleet-ops' });
  });

  // ── Authentication Endpoints ───────────────────────────────────────────
  router.get('/auth/status', (req, res) => {
    const token = extractBearerToken(req);
    const admin = verifyToken(token);
    const envConfigured = isEnvPasscodeConfigured();
    const registered = hasRegisteredAdmin();
    res.json({
      needsSetup: !envConfigured && !registered,
      envPasscodeConfigured: envConfigured,
      authenticated: Boolean(admin),
      admin,
    });
  });

  router.post('/auth/setup', (req, res) => {
    if (isEnvPasscodeConfigured() || hasRegisteredAdmin()) {
      res.status(409).json({
        error: 'Administrator account is already configured. Please sign in.',
      });
      return;
    }

    const username = String(req.body?.username ?? '').trim();
    const fullName = String(req.body?.fullName ?? 'Mine Operations Admin').trim();
    const password = String(req.body?.password ?? '');

    if (username.length < 3 || username.length > 40) {
      res.status(400).json({ error: 'Username must be between 3 and 40 characters.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const setupTx = db.transaction(() => {
      if (hasRegisteredAdmin()) {
        throw new Error('ALREADY_CONFIGURED');
      }
      const result = db
        .prepare(
          `INSERT INTO admin (username, full_name, role, password_hash) VALUES (?, ?, 'SUPER_ADMIN', ?)`
        )
        .run(username, fullName || username, passwordHash);

      return {
        id: Number(result.lastInsertRowid),
        username,
        fullName: fullName || username,
        role: 'SUPER_ADMIN',
      };
    });

    try {
      const admin = setupTx();
      const token = signToken(admin);
      res.status(201).json({ token, admin });
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_CONFIGURED') {
        res.status(409).json({ error: 'Administrator already initialized.' });
        return;
      }
      res.status(500).json({ error: 'Failed to initialize administrator account.' });
    }
  });

  router.post('/auth/login', (req, res) => {
    const username = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    if (isEnvPasscodeConfigured()) {
      const expectedPasscode = process.env.ADMIN_PASSCODE!.trim();
      if (!safeTimingEqual(password, expectedPasscode)) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }
      const admin = {
        id: 1,
        username: username || 'admin',
        fullName: 'Mine Control Administrator',
        role: 'SUPER_ADMIN',
      };
      const token = signToken(admin);
      res.json({ token, admin });
      return;
    }

    if (!username) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT id, username, full_name, role, password_hash FROM admin WHERE username = ?`
      )
      .get(username) as
      | { id: number; username: string; full_name: string; role: string; password_hash: string }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const admin = {
      id: row.id,
      username: row.username,
      fullName: row.full_name,
      role: row.role,
    };
    const token = signToken(admin);
    res.json({ token, admin });
  });

  // Protect all subsequent API routes
  router.use(requireAuth);

  // ── Full State Snapshot ────────────────────────────────────────────────
  router.get('/snapshot', (_req, res) => {
    res.json({
      vehicles: listVehicles(),
      drivers: listDrivers(),
      routes: listRoutes(),
      requests: listRequests(),
      schedules: listSchedules(),
      tracking: listTripTracking(),
      conflicts: listConflicts(),
      notifications: listNotifications(),
      analytics: computeFleetAnalytics(),
      simulation: simulation.getState(),
    });
  });

  // ── Heavy Vehicle CRUD & Search ────────────────────────────────────────
  router.get('/vehicles', (req, res) => {
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const status = String(req.query.status ?? '').trim();
    let items = listVehicles();
    if (search) {
      items = items.filter(
        (v) =>
          v.registrationNumber.toLowerCase().includes(search) ||
          v.vehicleCode.toLowerCase().includes(search) ||
          v.driverName.toLowerCase().includes(search)
      );
    }
    if (status && status !== 'All') {
      items = items.filter((v) => v.status === status);
    }
    res.json(items);
  });

  router.post('/vehicles', (req, res) => {
    const registrationNumber = String(req.body?.registrationNumber ?? '')
      .trim()
      .toUpperCase();
    const vehicleType = String(req.body?.vehicleType ?? '').trim();
    const loadCapacityTons = Number(req.body?.loadCapacityTons);
    const driverName = String(req.body?.driverName ?? '').trim();
    const driverContact = String(req.body?.driverContact ?? '').trim();
    const status = String(req.body?.status ?? 'Available') as VehicleStatus;

    if (!registrationNumber || registrationNumber.length < 3) {
      res.status(400).json({ error: 'Valid registration number is required (min 3 chars).' });
      return;
    }
    if (!vehicleType) {
      res.status(400).json({ error: 'Vehicle type is required.' });
      return;
    }
    if (!Number.isFinite(loadCapacityTons) || loadCapacityTons <= 0 || loadCapacityTons > 1000) {
      res.status(400).json({ error: 'Load capacity must be between 1 and 1000 tons.' });
      return;
    }
    if (!driverName || !driverContact) {
      res.status(400).json({ error: 'Driver name and contact are required.' });
      return;
    }
    if (!VALID_VEHICLE_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid vehicle operational status.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM heavy_vehicles WHERE UPPER(registration_number) = ?')
      .get(registrationNumber);
    if (dup) {
      res.status(409).json({
        error: `Registration number ${registrationNumber} is already registered.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const vehicleCode = generateCode('VH');
    const driverCode = generateCode('DRV');

    const tx = db.transaction(() => {
      const drvRes = db
        .prepare(
          `INSERT INTO drivers (driver_code, name, contact, license_number, shift, status, created_at)
           VALUES (?, ?, ?, ?, 'Day Shift', 'Active', ?)`
        )
        .run(
          driverCode,
          driverName,
          driverContact,
          `HV-LIC-${Math.floor(10000 + Math.random() * 89999)}`,
          nowIso
        );

      const drvId = Number(drvRes.lastInsertRowid);
      const vehRes = db
        .prepare(
          `INSERT INTO heavy_vehicles (vehicle_code, registration_number, vehicle_type, load_capacity_tons, driver_id, driver_name, driver_contact, status, last_updated)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          vehicleCode,
          registrationNumber,
          vehicleType,
          loadCapacityTons,
          drvId,
          driverName,
          driverContact,
          status,
          nowIso
        );

      db.prepare(
        `INSERT INTO notifications (type, title, message, severity, is_read, related_entity_type, related_entity_id, created_at)
         VALUES ('VEHICLE', ?, ?, 'info', 0, 'heavy_vehicles', ?, ?)`
      ).run(
        'New Heavy Vehicle Registered',
        `${registrationNumber} (${vehicleType}, ${loadCapacityTons}t) added with driver ${driverName}.`,
        Number(vehRes.lastInsertRowid),
        nowIso
      );

      return Number(vehRes.lastInsertRowid);
    });

    const newId = tx();
    const created = listVehicles().find((v) => v.id === newId);
    broadcast('vehicle:created', listVehicles());
    broadcast('stats:updated', computeFleetAnalytics());
    broadcast('notification:created', listNotifications()[0]);
    res.status(201).json(created);
  });

  router.put('/vehicles/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid vehicle ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM heavy_vehicles WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }

    const registrationNumber = String(
      req.body?.registrationNumber ?? existing.registration_number
    )
      .trim()
      .toUpperCase();
    const vehicleType = String(req.body?.vehicleType ?? existing.vehicle_type).trim();
    const loadCapacityTons = Number(
      req.body?.loadCapacityTons ?? existing.load_capacity_tons
    );
    const driverName = String(req.body?.driverName ?? existing.driver_name).trim();
    const driverContact = String(
      req.body?.driverContact ?? existing.driver_contact
    ).trim();
    const status = String(req.body?.status ?? existing.status) as VehicleStatus;

    if (!registrationNumber || !vehicleType || !driverName || !driverContact) {
      res.status(400).json({ error: 'All vehicle and driver fields are required.' });
      return;
    }
    if (!Number.isFinite(loadCapacityTons) || loadCapacityTons <= 0 || loadCapacityTons > 1000) {
      res.status(400).json({ error: 'Load capacity must be between 1 and 1000 tons.' });
      return;
    }
    if (!VALID_VEHICLE_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid vehicle operational status.' });
      return;
    }

    const dup = db
      .prepare(
        'SELECT id FROM heavy_vehicles WHERE UPPER(registration_number) = ? AND id != ?'
      )
      .get(registrationNumber, id);
    if (dup) {
      res.status(409).json({
        error: `Registration number ${registrationNumber} belongs to another vehicle.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE heavy_vehicles
       SET registration_number = ?, vehicle_type = ?, load_capacity_tons = ?,
           driver_name = ?, driver_contact = ?, status = ?, last_updated = ?
       WHERE id = ?`
    ).run(
      registrationNumber,
      vehicleType,
      loadCapacityTons,
      driverName,
      driverContact,
      status,
      nowIso,
      id
    );

    const updated = listVehicles().find((v) => v.id === id);
    broadcast('vehicle:updated', listVehicles());
    broadcast('stats:updated', computeFleetAnalytics());
    res.json(updated);
  });

  router.delete('/vehicles/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid vehicle ID.' });
      return;
    }

    const activeAssignment = db
      .prepare(
        `SELECT schedule_code FROM transportation_schedule WHERE vehicle_id = ? AND status IN ('Scheduled', 'In Progress') LIMIT 1`
      )
      .get(id) as { schedule_code: string } | undefined;

    if (activeAssignment) {
      res.status(409).json({
        error: `Cannot delete vehicle while assigned to active trip ${activeAssignment.schedule_code}. Complete or cancel the trip first.`,
      });
      return;
    }

    const result = db.prepare('DELETE FROM heavy_vehicles WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }

    broadcast('vehicle:deleted', listVehicles());
    broadcast('stats:updated', computeFleetAnalytics());
    res.json({ deleted: true, id });
  });

  // ── Drivers ────────────────────────────────────────────────────────────
  router.get('/drivers', (_req, res) => {
    res.json(listDrivers());
  });

  // ── Routes Management ──────────────────────────────────────────────────
  router.get('/routes', (_req, res) => {
    res.json(listRoutes());
  });

  router.post('/routes', (req, res) => {
    const routeCode = String(req.body?.routeCode ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const sourceLocation = String(req.body?.sourceLocation ?? '').trim();
    const destinationLocation = String(req.body?.destinationLocation ?? '').trim();
    const distanceKm = Number(req.body?.distanceKm);
    const maxLoadLimitTons = Number(req.body?.maxLoadLimitTons);
    const maxConcurrentVehicles = Number(req.body?.maxConcurrentVehicles ?? 1);
    const isRestricted = Boolean(req.body?.isRestricted);
    const status = String(req.body?.status ?? (isRestricted ? 'Restricted' : 'Open')) as RouteStatus;
    const estimatedDurationMin = Number(req.body?.estimatedDurationMin ?? 25);

    if (!routeCode || !name || !sourceLocation || !destinationLocation) {
      res.status(400).json({ error: 'Route code, name, source, and destination are required.' });
      return;
    }
    if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
      res.status(400).json({ error: 'Distance must be a positive number.' });
      return;
    }
    if (!Number.isFinite(maxLoadLimitTons) || maxLoadLimitTons <= 0) {
      res.status(400).json({ error: 'Max load limit must be a positive number.' });
      return;
    }
    if (!Number.isInteger(maxConcurrentVehicles) || maxConcurrentVehicles < 1) {
      res.status(400).json({ error: 'Max concurrent vehicles must be >= 1.' });
      return;
    }
    if (!VALID_ROUTE_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid route status.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM routes WHERE UPPER(route_code) = ?')
      .get(routeCode);
    if (dup) {
      res.status(409).json({ error: `Route code ${routeCode} already exists.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO routes (route_code, name, source_location, destination_location, distance_km, max_load_limit_tons, max_concurrent_vehicles, is_restricted, status, estimated_duration_min, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        routeCode,
        name,
        sourceLocation,
        destinationLocation,
        distanceKm,
        maxLoadLimitTons,
        isRestricted ? 1 : maxConcurrentVehicles,
        isRestricted ? 1 : 0,
        status,
        estimatedDurationMin > 0 ? estimatedDurationMin : 25,
        nowIso
      );

    const created = listRoutes().find((r) => r.id === Number(result.lastInsertRowid));
    broadcast('route:created', listRoutes());
    res.status(201).json(created);
  });

  router.patch('/routes/:id/status', (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? '') as RouteStatus;
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid route ID.' });
      return;
    }
    if (!VALID_ROUTE_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid route status.' });
      return;
    }

    const isRestricted = status === 'Restricted' ? 1 : 0;
    const result = db
      .prepare('UPDATE routes SET status = ?, is_restricted = ? WHERE id = ?')
      .run(status, isRestricted, id);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Route not found.' });
      return;
    }
    const updated = listRoutes().find((r) => r.id === id);
    broadcast('route:updated', listRoutes());
    res.json(updated);
  });

  // ── Transportation Requests & Intelligent Scheduling ───────────────────
  router.get('/requests', (_req, res) => {
    res.json(listRequests());
  });

  router.get('/schedules', (_req, res) => {
    res.json(listSchedules());
  });

  function allocateRequestTransaction(
    requestId: number,
    overrideRouteId?: number
  ) {
    return db.transaction(() => {
      const reqRow = db
        .prepare('SELECT * FROM transportation_requests WHERE id = ?')
        .get(requestId) as Record<string, unknown> | undefined;

      if (!reqRow) {
        throw new Error('REQUEST_NOT_FOUND');
      }

      const vehicles = listVehicles();
      let routes = listRoutes();
      const schedules = listSchedules();

      if (overrideRouteId) {
        const chosen = routes.find((r) => r.id === overrideRouteId);
        if (chosen) {
          routes = [
            {
              ...chosen,
              sourceLocation: String(reqRow.source_location),
              destinationLocation: String(reqRow.destination_location),
            },
          ];
        }
      }

      const evalResult = evaluateScheduleAllocation({
        sourceLocation: String(reqRow.source_location),
        destinationLocation: String(reqRow.destination_location),
        requiredLoadTons: Number(reqRow.required_load_tons),
        priority: reqRow.priority as RequestPriority,
        requestedStart: String(reqRow.requested_start),
        requestedEnd: String(reqRow.requested_end),
        vehicles,
        routes,
        existingSchedules: schedules,
      });

      const nowIso = new Date().toISOString();

      if (evalResult.allocated) {
        const scheduleCode = generateCode('SCH');
        const schRes = db
          .prepare(
            `INSERT INTO transportation_schedule
              (schedule_code, request_id, vehicle_id, route_id, scheduled_start, scheduled_end, status, allocation_score, allocation_reason, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'Scheduled', ?, ?, ?, ?)`
          )
          .run(
            scheduleCode,
            requestId,
            evalResult.vehicle.id,
            evalResult.route.id,
            String(reqRow.requested_start),
            String(reqRow.requested_end),
            evalResult.allocationScore,
            evalResult.allocationReason,
            nowIso,
            nowIso
          );

        const scheduleId = Number(schRes.lastInsertRowid);

        db.prepare(
          `UPDATE heavy_vehicles SET status = 'Assigned', last_updated = ? WHERE id = ?`
        ).run(nowIso, evalResult.vehicle.id);

        db.prepare(
          `UPDATE transportation_requests SET status = 'Allocated' WHERE id = ?`
        ).run(requestId);

        db.prepare(
          `INSERT INTO trip_tracking (schedule_id, vehicle_id, route_id, progress_percent, current_speed_kmh, simulated_lat, simulated_lng, is_simulated, current_checkpoint, eta_minutes, last_updated)
           VALUES (?, ?, ?, 0, 0, -23.415, 119.725, 1, 'Dispatch Bay', ?, ?)`
        ).run(
          scheduleId,
          evalResult.vehicle.id,
          evalResult.route.id,
          evalResult.route.estimatedDurationMin,
          nowIso
        );

        db.prepare(
          `INSERT INTO notifications (type, title, message, severity, is_read, related_entity_type, related_entity_id, created_at)
           VALUES ('ALLOCATION', ?, ?, 'success', 0, 'transportation_schedule', ?, ?)`
        ).run(
          `Dispatch ${scheduleCode} Allocated`,
          evalResult.allocationReason,
          scheduleId,
          nowIso
        );

        return {
          allocated: true as const,
          scheduleId,
          scheduleCode,
          mlFeatureVector: evalResult.mlFeatureVector,
        };
      }

      // Conflict detected
      db.prepare(
        `UPDATE transportation_requests SET status = 'Conflict' WHERE id = ?`
      ).run(requestId);

      const createdConflictIds: number[] = [];
      for (const c of evalResult.conflicts) {
        const conflictCode = generateCode('CNF');
        const cRes = db
          .prepare(
            `INSERT INTO route_conflicts
              (conflict_code, conflict_type, vehicle_id, route_id, request_id, scheduled_time, description, suggested_solution, alternative_route_id, severity, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?)`
          )
          .run(
            conflictCode,
            c.conflictType,
            c.vehicleId,
            c.routeId,
            requestId,
            String(reqRow.requested_start),
            c.description,
            c.suggestedSolution,
            c.alternativeRouteId,
            c.severity,
            nowIso
          );
        createdConflictIds.push(Number(cRes.lastInsertRowid));

        db.prepare(
          `INSERT INTO notifications (type, title, message, severity, is_read, related_entity_type, related_entity_id, created_at)
           VALUES ('CONFLICT', ?, ?, 'error', 0, 'route_conflicts', ?, ?)`
        ).run(
          `Scheduling Conflict (${conflictCode})`,
          `${c.description} Suggestion: ${c.suggestedSolution}`,
          Number(cRes.lastInsertRowid),
          nowIso
        );
      }

      return {
        allocated: false as const,
        conflictIds: createdConflictIds,
        conflicts: evalResult.conflicts,
        alternativeRoutes: evalResult.alternativeRoutes,
      };
    })();
  }

  router.post('/requests', (req, res) => {
    const sourceLocation = String(req.body?.sourceLocation ?? '').trim();
    const destinationLocation = String(req.body?.destinationLocation ?? '').trim();
    const requiredLoadTons = Number(req.body?.requiredLoadTons);
    const priority = String(req.body?.priority ?? 'Normal') as RequestPriority;
    const requestedStart = String(req.body?.requestedStart ?? new Date().toISOString());
    const requestedEnd = String(
      req.body?.requestedEnd ?? new Date(Date.now() + 45 * 60_000).toISOString()
    );
    const notes = String(req.body?.notes ?? '').trim();
    const autoAllocate = req.body?.autoAllocate !== false;

    if (!sourceLocation || !destinationLocation) {
      res.status(400).json({ error: 'Source and destination locations are required.' });
      return;
    }
    if (sourceLocation.toLowerCase() === destinationLocation.toLowerCase()) {
      res.status(400).json({ error: 'Source and destination locations must be different.' });
      return;
    }
    if (!Number.isFinite(requiredLoadTons) || requiredLoadTons <= 0 || requiredLoadTons > 2000) {
      res.status(400).json({ error: 'Required load must be between 1 and 2000 tons.' });
      return;
    }
    if (!VALID_PRIORITIES.includes(priority)) {
      res.status(400).json({ error: 'Invalid priority level.' });
      return;
    }
    const startMs = Date.parse(requestedStart);
    const endMs = Date.parse(requestedEnd);
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs >= endMs) {
      res.status(400).json({ error: 'Valid time window required (end time must be after start time).' });
      return;
    }

    const nowIso = new Date().toISOString();
    const requestCode = generateCode('REQ');
    const insertRes = db
      .prepare(
        `INSERT INTO transportation_requests (request_code, source_location, destination_location, required_load_tons, priority, requested_start, requested_end, status, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
      )
      .run(
        requestCode,
        sourceLocation,
        destinationLocation,
        requiredLoadTons,
        priority,
        new Date(startMs).toISOString(),
        new Date(endMs).toISOString(),
        notes,
        nowIso
      );

    const requestId = Number(insertRes.lastInsertRowid);

    if (!autoAllocate) {
      res.status(201).json({
        request: listRequests().find((r) => r.id === requestId),
        allocated: false,
      });
      return;
    }

    const outcome = allocateRequestTransaction(requestId);
    broadcast('vehicle:updated', listVehicles());
    broadcast('schedule:updated', listSchedules());
    broadcast('trip:progress', listTripTracking());
    broadcast('conflict:created', listConflicts());
    broadcast('notification:created', listNotifications()[0]);
    broadcast('stats:updated', computeFleetAnalytics());

    res.status(201).json({
      request: listRequests().find((r) => r.id === requestId),
      ...outcome,
    });
  });

  router.post('/requests/:id/allocate', (req, res) => {
    const id = Number(req.params.id);
    const overrideRouteId = req.body?.overrideRouteId
      ? Number(req.body.overrideRouteId)
      : undefined;

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid request ID.' });
      return;
    }

    try {
      const outcome = allocateRequestTransaction(id, overrideRouteId);
      broadcast('vehicle:updated', listVehicles());
      broadcast('schedule:updated', listSchedules());
      broadcast('trip:progress', listTripTracking());
      broadcast('conflict:created', listConflicts());
      broadcast('notification:created', listNotifications()[0]);
      broadcast('stats:updated', computeFleetAnalytics());
      res.json({
        request: listRequests().find((r) => r.id === id),
        ...outcome,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'REQUEST_NOT_FOUND') {
        res.status(404).json({ error: 'Transportation request not found.' });
        return;
      }
      res.status(500).json({ error: 'Allocation transaction failed.' });
    }
  });

  router.patch('/schedules/:id/status', (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? '') as ScheduleStatus;
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid schedule ID.' });
      return;
    }
    if (!VALID_SCHEDULE_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid schedule status.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM transportation_schedule WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE transportation_schedule SET status = ?, updated_at = ? WHERE id = ?`
      ).run(status, nowIso, id);

      if (status === 'In Progress') {
        db.prepare(
          `UPDATE heavy_vehicles SET status = 'In Transit', last_updated = ? WHERE id = ?`
        ).run(nowIso, Number(row.vehicle_id));
        db.prepare(
          `UPDATE trip_tracking SET progress_percent = MAX(progress_percent, 15), current_speed_kmh = 32.0, current_checkpoint = 'Pit Ramp Gate 1', last_updated = ? WHERE schedule_id = ?`
        ).run(nowIso, id);
      } else if (status === 'Completed' || status === 'Cancelled') {
        db.prepare(
          `UPDATE heavy_vehicles SET status = 'Available', last_updated = ? WHERE id = ?`
        ).run(nowIso, Number(row.vehicle_id));
        db.prepare(
          `UPDATE transportation_requests SET status = ? WHERE id = ?`
        ).run(status, Number(row.request_id));
        if (status === 'Completed') {
          db.prepare(
            `UPDATE trip_tracking SET progress_percent = 100, current_speed_kmh = 0, current_checkpoint = 'Unloading Apron', eta_minutes = 0, last_updated = ? WHERE schedule_id = ?`
          ).run(nowIso, id);
        }
      }
    });

    tx();
    broadcast('schedule:updated', listSchedules());
    broadcast('vehicle:updated', listVehicles());
    broadcast('trip:progress', listTripTracking());
    broadcast('stats:updated', computeFleetAnalytics());
    res.json(listSchedules().find((s) => s.id === id));
  });

  // ── Live Tracking, Conflicts, Notifications, Analytics ─────────────────
  router.get('/tracking', (_req, res) => {
    res.json(listTripTracking());
  });

  router.get('/conflicts', (_req, res) => {
    res.json(listConflicts());
  });

  router.post('/conflicts/:id/resolve', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid conflict ID.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE route_conflicts SET status = 'Resolved', resolved_at = ? WHERE id = ?`
      )
      .run(nowIso, id);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Conflict record not found.' });
      return;
    }

    broadcast('conflict:resolved', listConflicts());
    broadcast('stats:updated', computeFleetAnalytics());
    res.json(listConflicts().find((c) => c.id === id));
  });

  router.post('/conflicts/:id/apply-alternative', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid conflict ID.' });
      return;
    }

    const conflict = db
      .prepare('SELECT * FROM route_conflicts WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;

    if (!conflict) {
      res.status(404).json({ error: 'Conflict record not found.' });
      return;
    }

    const reqId = conflict.request_id ? Number(conflict.request_id) : null;
    const altRouteId = conflict.alternative_route_id
      ? Number(conflict.alternative_route_id)
      : null;

    if (!reqId || !altRouteId) {
      res.status(400).json({
        error: 'This conflict does not have an automated alternative route attached.',
      });
      return;
    }

    const outcome = allocateRequestTransaction(reqId, altRouteId);
    if (outcome.allocated) {
      db.prepare(
        `UPDATE route_conflicts SET status = 'Resolved', resolved_at = ? WHERE id = ?`
      ).run(new Date().toISOString(), id);
    }

    broadcast('vehicle:updated', listVehicles());
    broadcast('schedule:updated', listSchedules());
    broadcast('trip:progress', listTripTracking());
    broadcast('conflict:resolved', listConflicts());
    broadcast('notification:created', listNotifications()[0]);
    broadcast('stats:updated', computeFleetAnalytics());

    res.json({ ...outcome, conflictsList: listConflicts() });
  });

  router.get('/notifications', (_req, res) => {
    res.json(listNotifications());
  });

  router.patch('/notifications/:id/read', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', (_req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1').run();
    res.json({ ok: true });
  });

  router.get('/analytics', (_req, res) => {
    res.json(computeFleetAnalytics());
  });

  // ── Simulation Control ─────────────────────────────────────────────────
  router.get('/simulation', (_req, res) => {
    res.json(simulation.getState());
  });

  router.post('/simulation/control', (req, res) => {
    const action = String(req.body?.action ?? '');
    if (action === 'start') {
      simulation.start();
    } else if (action === 'stop') {
      simulation.stop();
    } else if (action === 'step') {
      simulation.step();
    } else if (action === 'interval') {
      simulation.setIntervalMs(Number(req.body?.intervalMs ?? 4000));
    } else {
      res.status(400).json({ error: 'Invalid simulation control action.' });
      return;
    }
    res.json(simulation.getState());
  });

  // ── Deliverables Download Endpoints ────────────────────────────────────
  router.get('/deliverables/:artifact', (req, res) => {
    const artifact = String(req.params.artifact ?? '');
    const map: Record<string, string> = {
      'mysql-schema': path.resolve(process.cwd(), 'deliverables/mysql/smart_mine_db.sql'),
      'postman-collection': path.resolve(
        process.cwd(),
        'deliverables/postman/smart_mine_postman_collection.json'
      ),
      'spring-boot-readme': path.resolve(process.cwd(), 'deliverables/README.md'),
    };
    const filePath = map[artifact];
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Deliverable file not found.' });
      return;
    }
    res.sendFile(filePath);
  });

  return router;
}
