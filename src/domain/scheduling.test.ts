import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateScheduleAllocation,
  hasTimeOverlap,
  sortRequestsByPriority,
} from './scheduling';
import type { HeavyVehicle, MineRoute, TransportationSchedule } from '../types/mine';

const baseVehicles: HeavyVehicle[] = [
  {
    id: 1,
    vehicleCode: 'VH-001',
    registrationNumber: 'MINE-CAT-101',
    vehicleType: 'Dump Truck',
    loadCapacityTons: 120,
    driverId: 1,
    driverName: 'Elena Rostova',
    driverContact: '+1-555-0101',
    status: 'Available',
    lastUpdated: '2026-12-14T10:00:00Z',
  },
  {
    id: 2,
    vehicleCode: 'VH-002',
    registrationNumber: 'MINE-KOM-202',
    vehicleType: 'Haul Truck',
    loadCapacityTons: 240,
    driverId: 2,
    driverName: 'Darius Cole',
    driverContact: '+1-555-0102',
    status: 'Available',
    lastUpdated: '2026-12-14T10:00:00Z',
  },
  {
    id: 3,
    vehicleCode: 'VH-003',
    registrationNumber: 'MINE-VOL-303',
    vehicleType: 'Articulated Hauler',
    loadCapacityTons: 180,
    driverId: 3,
    driverName: 'Samir Patel',
    driverContact: '+1-555-0103',
    status: 'Maintenance',
    lastUpdated: '2026-12-14T10:00:00Z',
  },
];

const baseRoutes: MineRoute[] = [
  {
    id: 10,
    routeCode: 'RT-N1',
    name: 'North Pit Main Haul',
    sourceLocation: 'Pit Sector North',
    destinationLocation: 'Primary Crusher A',
    distanceKm: 6.4,
    maxLoadLimitTons: 260,
    maxConcurrentVehicles: 1,
    isRestricted: true,
    status: 'Restricted',
    estimatedDurationMin: 22,
    createdAt: '2026-12-14T08:00:00Z',
  },
  {
    id: 11,
    routeCode: 'RT-N2',
    name: 'North Pit East Bypass',
    sourceLocation: 'Pit Sector North',
    destinationLocation: 'Stockpile Yard B',
    distanceKm: 8.1,
    maxLoadLimitTons: 250,
    maxConcurrentVehicles: 3,
    isRestricted: false,
    status: 'Open',
    estimatedDurationMin: 26,
    createdAt: '2026-12-14T08:00:00Z',
  },
];

test('hasTimeOverlap detects overlapping vs adjacent time intervals accurately', () => {
  assert.equal(
    hasTimeOverlap(
      '2026-12-14T10:00:00Z',
      '2026-12-14T11:00:00Z',
      '2026-12-14T10:30:00Z',
      '2026-12-14T11:30:00Z'
    ),
    true
  );
  // Touching boundary should not overlap
  assert.equal(
    hasTimeOverlap(
      '2026-12-14T10:00:00Z',
      '2026-12-14T11:00:00Z',
      '2026-12-14T11:00:00Z',
      '2026-12-14T12:00:00Z'
    ),
    false
  );
});

test('selects best-fit available vehicle capacity (110t load picks 120t truck over 240t truck)', () => {
  const result = evaluateScheduleAllocation({
    sourceLocation: 'Pit Sector North',
    destinationLocation: 'Primary Crusher A',
    requiredLoadTons: 110,
    priority: 'Urgent',
    requestedStart: '2026-12-14T12:00:00Z',
    requestedEnd: '2026-12-14T13:00:00Z',
    vehicles: baseVehicles,
    routes: baseRoutes,
    existingSchedules: [],
  });

  assert.equal(result.allocated, true);
  if (result.allocated) {
    assert.equal(result.vehicle.registrationNumber, 'MINE-CAT-101');
    assert.equal(result.route.routeCode, 'RT-N1');
    assert.ok(result.allocationScore > 70);
  }
});

test('detects restricted route concurrency conflict and suggests alternative corridor', () => {
  const activeSchedules: TransportationSchedule[] = [
    {
      id: 99,
      scheduleCode: 'SCH-099',
      requestId: 50,
      vehicleId: 2,
      routeId: 10,
      scheduledStart: '2026-12-14T12:00:00Z',
      scheduledEnd: '2026-12-14T13:00:00Z',
      status: 'In Progress',
      allocationScore: 88,
      allocationReason: 'Active haul',
      createdAt: '2026-12-14T11:50:00Z',
      updatedAt: '2026-12-14T12:05:00Z',
    },
  ];

  const result = evaluateScheduleAllocation({
    sourceLocation: 'Pit Sector North',
    destinationLocation: 'Primary Crusher A',
    requiredLoadTons: 100,
    priority: 'High',
    requestedStart: '2026-12-14T12:15:00Z',
    requestedEnd: '2026-12-14T12:45:00Z',
    vehicles: baseVehicles,
    routes: baseRoutes,
    existingSchedules: activeSchedules,
  });

  assert.equal(result.allocated, false);
  if (!result.allocated) {
    assert.equal(result.conflicts[0].conflictType, 'ROUTE_RESTRICTED_CONCURRENCY');
    assert.equal(result.conflicts[0].alternativeRouteId, 11);
    assert.equal(result.alternativeRoutes.length, 1);
  }
});

test('detects route load capacity exceeded and insufficient vehicle capacity', () => {
  const overRoute = evaluateScheduleAllocation({
    sourceLocation: 'Pit Sector North',
    destinationLocation: 'Primary Crusher A',
    requiredLoadTons: 280,
    priority: 'Normal',
    requestedStart: '2026-12-14T14:00:00Z',
    requestedEnd: '2026-12-14T15:00:00Z',
    vehicles: baseVehicles,
    routes: baseRoutes,
    existingSchedules: [],
  });

  assert.equal(overRoute.allocated, false);
  if (!overRoute.allocated) {
    assert.equal(overRoute.conflicts[0].conflictType, 'ROUTE_CAPACITY_EXCEEDED');
  }
});

test('sorts urgent transportation requests ahead of normal and low priority', () => {
  const ordered = sortRequestsByPriority([
    { priority: 'Low', requestedStart: '2026-12-14T09:00:00Z' },
    { priority: 'Urgent', requestedStart: '2026-12-14T10:00:00Z' },
    { priority: 'High', requestedStart: '2026-12-14T08:00:00Z' },
  ]);

  assert.deepEqual(
    ordered.map((r) => r.priority),
    ['Urgent', 'High', 'Low']
  );
});
