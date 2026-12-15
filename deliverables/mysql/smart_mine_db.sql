-- =============================================================================
-- Smart Mine Transportation and Heavy Vehicle Logistics Management System
-- MySQL 8.0+ Database Schema & Sample Operational Records
-- Database: smart_mine_db
-- =============================================================================

CREATE DATABASE IF NOT EXISTS smart_mine_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE smart_mine_db;

-- 1. admin
CREATE TABLE IF NOT EXISTS admin (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'SUPER_ADMIN',
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. drivers
CREATE TABLE IF NOT EXISTS drivers (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  driver_code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  contact VARCHAR(40) NOT NULL,
  license_number VARCHAR(64) NOT NULL UNIQUE,
  shift VARCHAR(32) NOT NULL DEFAULT 'Day Shift',
  status ENUM('Active', 'Off Duty', 'On Leave') NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. heavy_vehicles
CREATE TABLE IF NOT EXISTS heavy_vehicles (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  vehicle_code VARCHAR(32) NOT NULL UNIQUE,
  registration_number VARCHAR(40) NOT NULL UNIQUE,
  vehicle_type VARCHAR(64) NOT NULL,
  load_capacity_tons DECIMAL(10, 2) NOT NULL,
  driver_id BIGINT NULL,
  driver_name VARCHAR(120) NOT NULL,
  driver_contact VARCHAR(40) NOT NULL,
  status ENUM('Available', 'Assigned', 'In Transit', 'Maintenance', 'Inactive') NOT NULL DEFAULT 'Available',
  last_updated TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_vehicle_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
  INDEX idx_vehicle_status (status),
  INDEX idx_vehicle_reg (registration_number)
) ENGINE=InnoDB;

-- 4. routes
CREATE TABLE IF NOT EXISTS routes (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  route_code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  source_location VARCHAR(120) NOT NULL,
  destination_location VARCHAR(120) NOT NULL,
  distance_km DECIMAL(8, 2) NOT NULL,
  max_load_limit_tons DECIMAL(10, 2) NOT NULL,
  max_concurrent_vehicles INT NOT NULL DEFAULT 1,
  is_restricted BOOLEAN NOT NULL DEFAULT FALSE,
  status ENUM('Open', 'Restricted', 'Closed') NOT NULL DEFAULT 'Open',
  estimated_duration_min INT NOT NULL DEFAULT 30,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_routes_corridor (source_location, destination_location)
) ENGINE=InnoDB;

-- 5. transportation_requests
CREATE TABLE IF NOT EXISTS transportation_requests (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_code VARCHAR(32) NOT NULL UNIQUE,
  source_location VARCHAR(120) NOT NULL,
  destination_location VARCHAR(120) NOT NULL,
  required_load_tons DECIMAL(10, 2) NOT NULL,
  priority ENUM('Urgent', 'High', 'Normal', 'Low') NOT NULL DEFAULT 'Normal',
  requested_start DATETIME NOT NULL,
  requested_end DATETIME NOT NULL,
  status ENUM('Pending', 'Allocated', 'Conflict', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  notes VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 6. transportation_schedule
CREATE TABLE IF NOT EXISTS transportation_schedule (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  schedule_code VARCHAR(32) NOT NULL UNIQUE,
  request_id BIGINT NOT NULL,
  vehicle_id BIGINT NOT NULL,
  route_id BIGINT NOT NULL,
  scheduled_start DATETIME NOT NULL,
  scheduled_end DATETIME NOT NULL,
  status ENUM('Scheduled', 'In Progress', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
  allocation_score DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  allocation_reason VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_schedule_request FOREIGN KEY (request_id) REFERENCES transportation_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_schedule_vehicle FOREIGN KEY (vehicle_id) REFERENCES heavy_vehicles(id) ON DELETE RESTRICT,
  CONSTRAINT fk_schedule_route FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE RESTRICT,
  INDEX idx_schedule_vehicle_status (vehicle_id, status),
  INDEX idx_schedule_route_status (route_id, status)
) ENGINE=InnoDB;

-- 7. trip_tracking
CREATE TABLE IF NOT EXISTS trip_tracking (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  schedule_id BIGINT NOT NULL UNIQUE,
  vehicle_id BIGINT NOT NULL,
  route_id BIGINT NOT NULL,
  progress_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  current_speed_kmh DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  simulated_lat DECIMAL(10, 6) NOT NULL DEFAULT 0.000000,
  simulated_lng DECIMAL(10, 6) NOT NULL DEFAULT 0.000000,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  current_checkpoint VARCHAR(120) NOT NULL DEFAULT 'Dispatch Bay',
  eta_minutes INT NOT NULL DEFAULT 0,
  last_updated TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tracking_schedule FOREIGN KEY (schedule_id) REFERENCES transportation_schedule(id) ON DELETE CASCADE,
  CONSTRAINT fk_tracking_vehicle FOREIGN KEY (vehicle_id) REFERENCES heavy_vehicles(id) ON DELETE CASCADE,
  CONSTRAINT fk_tracking_route FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. route_conflicts
CREATE TABLE IF NOT EXISTS route_conflicts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  conflict_code VARCHAR(32) NOT NULL UNIQUE,
  conflict_type VARCHAR(64) NOT NULL,
  vehicle_id BIGINT NULL,
  route_id BIGINT NULL,
  request_id BIGINT NULL,
  scheduled_time DATETIME NOT NULL,
  description VARCHAR(500) NOT NULL,
  suggested_solution VARCHAR(500) NOT NULL,
  alternative_route_id BIGINT NULL,
  severity ENUM('Critical', 'High', 'Medium') NOT NULL DEFAULT 'High',
  status ENUM('Active', 'Resolved') NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  CONSTRAINT fk_conflict_vehicle FOREIGN KEY (vehicle_id) REFERENCES heavy_vehicles(id) ON DELETE SET NULL,
  CONSTRAINT fk_conflict_route FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE SET NULL,
  CONSTRAINT fk_conflict_request FOREIGN KEY (request_id) REFERENCES transportation_requests(id) ON DELETE SET NULL,
  CONSTRAINT fk_conflict_alt_route FOREIGN KEY (alternative_route_id) REFERENCES routes(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 9. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  type ENUM('ALLOCATION', 'CONFLICT', 'TRIP_UPDATE', 'VEHICLE', 'SYSTEM') NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  severity ENUM('info', 'warning', 'error', 'success') NOT NULL DEFAULT 'info',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  related_entity_type VARCHAR(64) NULL,
  related_entity_id BIGINT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =============================================================================
-- Sample Seed Records
-- =============================================================================

INSERT INTO drivers (driver_code, name, contact, license_number, shift, status) VALUES
  ('DRV-101', 'Marcus Vance', '+1-555-0141', 'HV-LIC-8841', 'Day Shift', 'Active'),
  ('DRV-102', 'Elena Rostova', '+1-555-0142', 'HV-LIC-8842', 'Day Shift', 'Active'),
  ('DRV-103', 'Darius Cole', '+1-555-0143', 'HV-LIC-8843', 'Day Shift', 'Active'),
  ('DRV-104', 'Samir Patel', '+1-555-0144', 'HV-LIC-8844', 'Swing Shift', 'Active');

INSERT INTO heavy_vehicles (vehicle_code, registration_number, vehicle_type, load_capacity_tons, driver_id, driver_name, driver_contact, status) VALUES
  ('VH-1001', 'MINE-CAT-797A', 'Ultra Haul Truck', 240.00, 1, 'Marcus Vance', '+1-555-0141', 'In Transit'),
  ('VH-1002', 'MINE-KOM-830E', 'Electric Dump Truck', 220.00, 2, 'Elena Rostova', '+1-555-0142', 'Available'),
  ('VH-1003', 'MINE-CAT-785D', 'Dump Truck', 150.00, 3, 'Darius Cole', '+1-555-0143', 'Available'),
  ('VH-1004', 'MINE-VOL-A60H', 'Articulated Hauler', 110.00, 4, 'Samir Patel', '+1-555-0144', 'Maintenance');

INSERT INTO routes (route_code, name, source_location, destination_location, distance_km, max_load_limit_tons, max_concurrent_vehicles, is_restricted, status, estimated_duration_min) VALUES
  ('RT-N101', 'North Pit Main Haul', 'Pit Sector North', 'Primary Crusher A', 6.80, 260.00, 1, TRUE, 'Restricted', 22),
  ('RT-N102', 'North Pit East Bypass', 'Pit Sector North', 'Primary Crusher A', 8.90, 250.00, 3, FALSE, 'Open', 28),
  ('RT-S201', 'South Bench Ore Corridor', 'Pit Sector South', 'Primary Crusher A', 7.40, 240.00, 2, FALSE, 'Open', 24);
