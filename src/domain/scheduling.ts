import type {
  ConflictSeverity,
  HeavyVehicle,
  MineRoute,
  RequestPriority,
  TransportationSchedule,
} from '../types/mine';

export interface SchedulingInput {
  sourceLocation: string;
  destinationLocation: string;
  requiredLoadTons: number;
  priority: RequestPriority;
  requestedStart: string;
  requestedEnd: string;
  vehicles: HeavyVehicle[];
  routes: MineRoute[];
  existingSchedules: TransportationSchedule[];
}

export interface AllocationSuccess {
  allocated: true;
  vehicle: HeavyVehicle;
  route: MineRoute;
  allocationScore: number;
  allocationReason: string;
  mlFeatureVector: {
    priorityWeight: number;
    capacityEfficiency: number;
    routeLoadRatio: number;
    routeConcurrencyRatio: number;
  };
}

export interface DetectedConflictSpec {
  conflictType:
    | 'VEHICLE_UNAVAILABLE'
    | 'VEHICLE_SCHEDULE_OVERLAP'
    | 'INSUFFICIENT_VEHICLE_CAPACITY'
    | 'ROUTE_RESTRICTED_CONCURRENCY'
    | 'ROUTE_CAPACITY_EXCEEDED'
    | 'ROUTE_CLOSED'
    | 'NO_MATCHING_ROUTE';
  vehicleId: number | null;
  routeId: number | null;
  severity: ConflictSeverity;
  description: string;
  suggestedSolution: string;
  alternativeRouteId: number | null;
}

export interface AllocationFailure {
  allocated: false;
  conflicts: DetectedConflictSpec[];
  alternativeRoutes: MineRoute[];
}

export type SchedulingResult = AllocationSuccess | AllocationFailure;

const PRIORITY_WEIGHTS: Record<RequestPriority, number> = {
  Urgent: 1.0,
  High: 0.85,
  Normal: 0.65,
  Low: 0.45,
};

export function normalizeLocation(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function hasTimeOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const a0 = Date.parse(startA);
  const a1 = Date.parse(endA);
  const b0 = Date.parse(startB);
  const b1 = Date.parse(endB);

  if (Number.isNaN(a0) || Number.isNaN(a1) || Number.isNaN(b0) || Number.isNaN(b1)) {
    return false;
  }

  return a0 < b1 && b0 < a1;
}

export function isScheduleActiveForConflict(schedule: TransportationSchedule): boolean {
  return schedule.status === 'Scheduled' || schedule.status === 'In Progress';
}

export function countRouteOverlaps(
  routeId: number,
  start: string,
  end: string,
  schedules: TransportationSchedule[]
): number {
  return schedules.filter(
    (s) =>
      s.routeId === routeId &&
      isScheduleActiveForConflict(s) &&
      hasTimeOverlap(start, end, s.scheduledStart, s.scheduledEnd)
  ).length;
}

export function hasVehicleOverlap(
  vehicleId: number,
  start: string,
  end: string,
  schedules: TransportationSchedule[]
): boolean {
  return schedules.some(
    (s) =>
      s.vehicleId === vehicleId &&
      isScheduleActiveForConflict(s) &&
      hasTimeOverlap(start, end, s.scheduledStart, s.scheduledEnd)
  );
}

/**
 * Transparent, deterministic, rule-based scheduling & conflict detection engine.
 * Computes an explicit feature vector and score so an ML ranking model can replace
 * or augment the linear scoring weights in future iterations.
 */
export function evaluateScheduleAllocation(input: SchedulingInput): SchedulingResult {
  const srcNorm = normalizeLocation(input.sourceLocation);
  const dstNorm = normalizeLocation(input.destinationLocation);
  const priorityWeight = PRIORITY_WEIGHTS[input.priority];

  // 1. Find routes connecting source -> destination
  const corridorRoutes = input.routes.filter(
    (r) =>
      normalizeLocation(r.sourceLocation) === srcNorm &&
      normalizeLocation(r.destinationLocation) === dstNorm
  );

  // Alternative routes share destination or source when primary corridor is blocked/congested
  const openAlternatives = input.routes.filter((r) => {
    if (r.status === 'Closed') return false;
    if (r.maxLoadLimitTons < input.requiredLoadTons) return false;
    const effectiveLimit = r.isRestricted ? 1 : r.maxConcurrentVehicles;
    const overlaps = countRouteOverlaps(
      r.id,
      input.requestedStart,
      input.requestedEnd,
      input.existingSchedules
    );
    if (overlaps >= effectiveLimit) return false;
    return (
      normalizeLocation(r.destinationLocation) === dstNorm ||
      normalizeLocation(r.sourceLocation) === srcNorm
    );
  });

  if (corridorRoutes.length === 0) {
    const alt = openAlternatives[0] ?? null;
    return {
      allocated: false,
      alternativeRoutes: openAlternatives,
      conflicts: [
        {
          conflictType: 'NO_MATCHING_ROUTE',
          vehicleId: null,
          routeId: null,
          severity: 'High',
          description: `No configured haul route connects "${input.sourceLocation}" to "${input.destinationLocation}".`,
          suggestedSolution: alt
            ? `Register a direct route or reroute via ${alt.routeCode} (${alt.name}) handling up to ${alt.maxLoadLimitTons}t.`
            : 'Create an active mine haul route for this origin-destination pair in Route Management.',
          alternativeRouteId: alt ? alt.id : null,
        },
      ],
    };
  }

  // Evaluate candidate routes
  const routeConflicts: DetectedConflictSpec[] = [];
  const viableRoutes: Array<{ route: MineRoute; overlaps: number; limit: number }> = [];

  for (const route of corridorRoutes) {
    if (route.status === 'Closed') {
      const alt = openAlternatives.find((a) => a.id !== route.id) ?? null;
      routeConflicts.push({
        conflictType: 'ROUTE_CLOSED',
        vehicleId: null,
        routeId: route.id,
        severity: 'High',
        description: `Route ${route.routeCode} (${route.name}) is currently Closed for haulage.`,
        suggestedSolution: alt
          ? `Reroute dispatch via alternative corridor ${alt.routeCode} (${alt.name}).`
          : 'Re-open the route after pit safety clearance or schedule on an alternate corridor.',
        alternativeRouteId: alt ? alt.id : null,
      });
      continue;
    }

    if (route.maxLoadLimitTons < input.requiredLoadTons) {
      const alt = openAlternatives.find((a) => a.id !== route.id) ?? null;
      routeConflicts.push({
        conflictType: 'ROUTE_CAPACITY_EXCEEDED',
        vehicleId: null,
        routeId: route.id,
        severity: 'Critical',
        description: `Requested payload (${input.requiredLoadTons}t) exceeds ${route.routeCode} structural limit (${route.maxLoadLimitTons}t).`,
        suggestedSolution: alt
          ? `Split payload across two trips or assign alternative route ${alt.routeCode} (${alt.maxLoadLimitTons}t limit).`
          : `Split the ${input.requiredLoadTons}t load into smaller batches below ${route.maxLoadLimitTons}t.`,
        alternativeRouteId: alt ? alt.id : null,
      });
      continue;
    }

    const effectiveLimit = route.isRestricted ? 1 : route.maxConcurrentVehicles;
    const overlaps = countRouteOverlaps(
      route.id,
      input.requestedStart,
      input.requestedEnd,
      input.existingSchedules
    );

    if (overlaps >= effectiveLimit) {
      const alt = openAlternatives.find((a) => a.id !== route.id) ?? null;
      routeConflicts.push({
        conflictType: 'ROUTE_RESTRICTED_CONCURRENCY',
        vehicleId: null,
        routeId: route.id,
        severity: route.isRestricted ? 'Critical' : 'High',
        description: route.isRestricted
          ? `Restricted single-lane route ${route.routeCode} already has an active haul scheduled during this time window.`
          : `Route ${route.routeCode} has reached max concurrent capacity (${overlaps}/${effectiveLimit} vehicles) for this time window.`,
        suggestedSolution: alt
          ? `Assign alternative route ${alt.routeCode} (${alt.name}) or shift start time after current window clears.`
          : `Reschedule trip window outside the overlapping slot on ${route.routeCode}.`,
        alternativeRouteId: alt ? alt.id : null,
      });
      continue;
    }

    viableRoutes.push({ route, overlaps, limit: effectiveLimit });
  }

  if (viableRoutes.length === 0) {
    return {
      allocated: false,
      conflicts: routeConflicts,
      alternativeRoutes: openAlternatives,
    };
  }

  // 2. Evaluate candidate vehicles
  const capableFleet = input.vehicles.filter(
    (v) => v.loadCapacityTons >= input.requiredLoadTons
  );

  if (capableFleet.length === 0) {
    const maxCap = input.vehicles.reduce(
      (max, v) => Math.max(max, v.loadCapacityTons),
      0
    );
    return {
      allocated: false,
      alternativeRoutes: openAlternatives,
      conflicts: [
        {
          conflictType: 'INSUFFICIENT_VEHICLE_CAPACITY',
          vehicleId: null,
          routeId: viableRoutes[0].route.id,
          severity: 'High',
          description: `No heavy vehicle in fleet supports ${input.requiredLoadTons}t payload (max fleet unit: ${maxCap}t).`,
          suggestedSolution: `Split the ${input.requiredLoadTons}t request into multiple trips of <= ${maxCap}t.`,
          alternativeRouteId: null,
        },
      ],
    };
  }

  const availableVehicles: HeavyVehicle[] = [];
  let overlapConflictVehicle: HeavyVehicle | null = null;

  for (const vehicle of capableFleet) {
    if (vehicle.status !== 'Available') {
      continue;
    }
    if (
      hasVehicleOverlap(
        vehicle.id,
        input.requestedStart,
        input.requestedEnd,
        input.existingSchedules
      )
    ) {
      overlapConflictVehicle = vehicle;
      continue;
    }
    availableVehicles.push(vehicle);
  }

  if (availableVehicles.length === 0) {
    const targetRoute = viableRoutes[0].route;
    if (overlapConflictVehicle) {
      return {
        allocated: false,
        alternativeRoutes: openAlternatives,
        conflicts: [
          {
            conflictType: 'VEHICLE_SCHEDULE_OVERLAP',
            vehicleId: overlapConflictVehicle.id,
            routeId: targetRoute.id,
            severity: 'High',
            description: `Capable vehicle ${overlapConflictVehicle.registrationNumber} has an overlapping trip assignment in the requested slot.`,
            suggestedSolution:
              'Shift the departure window after the active trip ends or reassign a non-urgent trip.',
            alternativeRouteId: null,
          },
        ],
      };
    }

    const busyUnit = capableFleet[0];
    return {
      allocated: false,
      alternativeRoutes: openAlternatives,
      conflicts: [
        {
          conflictType: 'VEHICLE_UNAVAILABLE',
          vehicleId: busyUnit?.id ?? null,
          routeId: targetRoute.id,
          severity: input.priority === 'Urgent' ? 'Critical' : 'High',
          description: `All ${capableFleet.length} vehicle(s) meeting >= ${input.requiredLoadTons}t capacity are currently Assigned, In Transit, or in Maintenance.`,
          suggestedSolution:
            input.priority === 'Urgent'
              ? 'Preempt a Low-priority scheduled trip or wait for next inbound unit completion.'
              : 'Queue request for the next available unit returning from transit.',
          alternativeRouteId: null,
        },
      ],
    };
  }

  // 3. Rank (vehicle, route) pairs with transparent rule-based scoring
  let bestPair: {
    vehicle: HeavyVehicle;
    route: MineRoute;
    score: number;
    capacityEfficiency: number;
    routeLoadRatio: number;
    routeConcurrencyRatio: number;
  } | null = null;

  for (const vehicle of availableVehicles) {
    const capacityEfficiency = input.requiredLoadTons / vehicle.loadCapacityTons;
    for (const candidate of viableRoutes) {
      const routeLoadRatio = input.requiredLoadTons / candidate.route.maxLoadLimitTons;
      const routeConcurrencyRatio = candidate.overlaps / candidate.limit;

      // Score out of 100: favors tight capacity match, open/uncongested route, shorter distance, and urgent priority
      const score = Number(
        (
          45 * capacityEfficiency +
          25 * (1 - routeConcurrencyRatio) +
          15 * (candidate.route.status === 'Open' ? 1 : 0.65) +
          15 * priorityWeight
        ).toFixed(2)
      );

      if (!bestPair || score > bestPair.score) {
        bestPair = {
          vehicle,
          route: candidate.route,
          score,
          capacityEfficiency: Number(capacityEfficiency.toFixed(3)),
          routeLoadRatio: Number(routeLoadRatio.toFixed(3)),
          routeConcurrencyRatio: Number(routeConcurrencyRatio.toFixed(3)),
        };
      }
    }
  }

  if (!bestPair) {
    return {
      allocated: false,
      conflicts: routeConflicts,
      alternativeRoutes: openAlternatives,
    };
  }

  const utilizationPct = Math.round(bestPair.capacityEfficiency * 100);
  const reason = `Selected ${bestPair.vehicle.registrationNumber} (${bestPair.vehicle.loadCapacityTons}t, ${utilizationPct}% payload match) on ${bestPair.route.routeCode} (${bestPair.route.distanceKm} km, ${bestPair.route.status}) for ${input.priority} priority dispatch.`;

  return {
    allocated: true,
    vehicle: bestPair.vehicle,
    route: bestPair.route,
    allocationScore: bestPair.score,
    allocationReason: reason,
    mlFeatureVector: {
      priorityWeight,
      capacityEfficiency: bestPair.capacityEfficiency,
      routeLoadRatio: bestPair.routeLoadRatio,
      routeConcurrencyRatio: bestPair.routeConcurrencyRatio,
    },
  };
}

export function sortRequestsByPriority<
  T extends { priority: RequestPriority; requestedStart: string }
>(requests: T[]): T[] {
  return [...requests].sort((a, b) => {
    const diff = PRIORITY_WEIGHTS[b.priority] - PRIORITY_WEIGHTS[a.priority];
    if (diff !== 0) return diff;
    return Date.parse(a.requestedStart) - Date.parse(b.requestedStart);
  });
}
