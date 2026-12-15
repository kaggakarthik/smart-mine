package com.minefleet.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "heavy_vehicles")
public class HeavyVehicle {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "vehicle_code", nullable = false, unique = true)
    private String vehicleCode;

    @Column(name = "registration_number", nullable = false, unique = true)
    private String registrationNumber;

    @Column(name = "vehicle_type", nullable = false)
    private String vehicleType;

    @Column(name = "load_capacity_tons", nullable = false)
    private BigDecimal loadCapacityTons;

    @Column(name = "driver_name", nullable = false)
    private String driverName;

    @Column(name = "driver_contact", nullable = false)
    private String driverContact;

    @Column(nullable = false)
    private String status = "Available";

    @Column(name = "last_updated", nullable = false)
    private Instant lastUpdated = Instant.now();

    public Long getId() { return id; }
    public String getVehicleCode() { return vehicleCode; }
    public void setVehicleCode(String vehicleCode) { this.vehicleCode = vehicleCode; }
    public String getRegistrationNumber() { return registrationNumber; }
    public void setRegistrationNumber(String registrationNumber) { this.registrationNumber = registrationNumber; }
    public String getVehicleType() { return vehicleType; }
    public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }
    public BigDecimal getLoadCapacityTons() { return loadCapacityTons; }
    public void setLoadCapacityTons(BigDecimal loadCapacityTons) { this.loadCapacityTons = loadCapacityTons; }
    public String getDriverName() { return driverName; }
    public void setDriverName(String driverName) { this.driverName = driverName; }
    public String getDriverContact() { return driverContact; }
    public void setDriverContact(String driverContact) { this.driverContact = driverContact; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getLastUpdated() { return lastUpdated; }
    public void setLastUpdated(Instant lastUpdated) { this.lastUpdated = lastUpdated; }
}
