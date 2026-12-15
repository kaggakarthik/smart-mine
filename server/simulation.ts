import {
  computeFleetAnalytics,
  db,
  listSchedules,
  listTripTracking,
  listVehicles,
} from './db';
import type { SimulationState, WsEventType } from '../src/types/mine';

type Broadcaster = <T>(event: WsEventType, payload: T) => void;

const CHECKPOINTS = [
  'Dispatch Bay',
  'Pit Ramp Gate 1',
  'Mid-Haul Weighbridge',
  'Bypass Junction',
  'Crusher Approach',
  'Unloading Apron',
];

export class VehicleSimulationService {
  private timer: NodeJS.Timeout | null = null;
  private running = true;
  private intervalMs = 4000;
  private tickCount = 0;
  private lastTickAt: string | null = null;
  private broadcast: Broadcaster;

  constructor(broadcast: Broadcaster) {
    this.broadcast = broadcast;
  }

  start(): void {
    if (this.timer) return;
    this.running = true;
    this.timer = setInterval(() => {
      this.step();
    }, this.intervalMs);
    this.broadcast('simulation:state', this.getState());
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    this.broadcast('simulation:state', this.getState());
  }

  setIntervalMs(ms: number): void {
    const clamped = Math.max(1500, Math.min(15000, Math.round(ms)));
    this.intervalMs = clamped;
    if (this.running) {
      this.stop();
      this.start();
    } else {
      this.broadcast('simulation:state', this.getState());
    }
  }

  getState(): SimulationState {
    return {
      running: this.running,
      intervalMs: this.intervalMs,
      tickCount: this.tickCount,
      lastTickAt: this.lastTickAt,
    };
  }

  step(): void {
    const nowIso = new Date().toISOString();
    let changed = false;

    const activeRows = db
      .prepare(`
        SELECT t.id AS tracking_id, t.schedule_id, t.vehicle_id, t.route_id,
               t.progress_percent, t.simulated_lat, t.simulated_lng,
               s.status AS schedule_status, s.schedule_code,
               v.registration_number, rt.estimated_duration_min, rt.route_code
        FROM trip_tracking t
        JOIN transportation_schedule s ON s.id = t.schedule_id
        JOIN heavy_vehicles v ON v.id = t.vehicle_id
        JOIN routes rt ON rt.id = t.route_id
        WHERE s.status IN ('Scheduled', 'In Progress')
      `)
      .all() as Array<{
        tracking_id: number;
        schedule_id: number;
        vehicle_id: number;
        route_id: number;
        progress_percent: number;
        simulated_lat: number;
        simulated_lng: number;
        schedule_status: string;
        schedule_code: string;
        registration_number: string;
        estimated_duration_min: number;
        route_code: string;
      }>;

    const tx = db.transaction(() => {
      for (const row of activeRows) {
        changed = true;
        // Start scheduled trips automatically into In Progress
        if (row.schedule_status === 'Scheduled') {
          db.prepare(
            `UPDATE transportation_schedule SET status = 'In Progress', updated_at = ? WHERE id = ?`
          ).run(nowIso, row.schedule_id);
          db.prepare(
            `UPDATE heavy_vehicles SET status = 'In Transit', last_updated = ? WHERE id = ?`
          ).run(nowIso, row.vehicle_id);
        }

        const increment = 8 + Math.round((row.vehicle_id % 3) * 2);
        const nextProgress = Math.min(100, row.progress_percent + increment);
        const speed = nextProgress >= 100 ? 0 : Number((28 + ((this.tickCount + row.vehicle_id) % 12) * 1.1).toFixed(1));
        const checkpointIndex = Math.min(
          CHECKPOINTS.length - 1,
          Math.floor((nextProgress / 100) * (CHECKPOINTS.length - 1))
        );
        const checkpoint = CHECKPOINTS[checkpointIndex];
        const eta = Math.max(
          0,
          Math.round(((100 - nextProgress) / 100) * row.estimated_duration_min)
        );
        const lat = Number((row.simulated_lat + 0.0008).toFixed(5));
        const lng = Number((row.simulated_lng + 0.0011).toFixed(5));

        db.prepare(`
          UPDATE trip_tracking
          SET progress_percent = ?, current_speed_kmh = ?, simulated_lat = ?, simulated_lng = ?,
              current_checkpoint = ?, eta_minutes = ?, last_updated = ?
          WHERE id = ?
        `).run(
          nextProgress,
          speed,
          lat,
          lng,
          checkpoint,
          eta,
          nowIso,
          row.tracking_id
        );

        if (nextProgress >= 100) {
          db.prepare(
            `UPDATE transportation_schedule SET status = 'Completed', updated_at = ? WHERE id = ?`
          ).run(nowIso, row.schedule_id);
          db.prepare(`
            UPDATE transportation_requests
            SET status = 'Completed'
            WHERE id = (SELECT request_id FROM transportation_schedule WHERE id = ?)
          `).run(row.schedule_id);
          db.prepare(
            `UPDATE heavy_vehicles SET status = 'Available', last_updated = ? WHERE id = ?`
          ).run(nowIso, row.vehicle_id);

          const notifResult = db
            .prepare(`
              INSERT INTO notifications (type, title, message, severity, is_read, related_entity_type, related_entity_id, created_at)
              VALUES ('TRIP_UPDATE', ?, ?, 'success', 0, 'transportation_schedule', ?, ?)
            `)
            .run(
              `Trip ${row.schedule_code} Completed`,
              `${row.registration_number} completed haul on ${row.route_code} and returned to Available pool.`,
              row.schedule_id,
              nowIso
            );

          this.broadcast('notification:created', {
            id: Number(notifResult.lastInsertRowid),
            type: 'TRIP_UPDATE',
            title: `Trip ${row.schedule_code} Completed`,
            message: `${row.registration_number} completed haul on ${row.route_code} and returned to Available pool.`,
            severity: 'success',
            isRead: false,
            relatedEntityType: 'transportation_schedule',
            relatedEntityId: row.schedule_id,
            createdAt: nowIso,
          });
        }
      }
    });

    if (activeRows.length > 0) {
      tx();
    }

    this.tickCount += 1;
    this.lastTickAt = nowIso;

    if (changed) {
      this.broadcast('trip:progress', listTripTracking());
      this.broadcast('vehicle:updated', listVehicles());
      this.broadcast('schedule:updated', listSchedules());
      this.broadcast('stats:updated', computeFleetAnalytics());
    }
    this.broadcast('simulation:state', this.getState());
  }
}
