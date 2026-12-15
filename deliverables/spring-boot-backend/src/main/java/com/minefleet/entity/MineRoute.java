package com.minefleet.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "routes")
public class MineRoute {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "route_code", nullable = false, unique = true)
    private String routeCode;

    @Column(nullable = false)
    private String name;

    @Column(name = "source_location", nullable = false)
    private String sourceLocation;

    @Column(name = "destination_location", nullable = false)
    private String destinationLocation;

    @Column(name = "distance_km", nullable = false)
    private BigDecimal distanceKm;

    @Column(name = "max_load_limit_tons", nullable = false)
    private BigDecimal maxLoadLimitTons;

    @Column(name = "max_concurrent_vehicles", nullable = false)
    private Integer maxConcurrentVehicles = 1;

    @Column(name = "is_restricted", nullable = false)
    private Boolean isRestricted = false;

    @Column(nullable = false)
    private String status = "Open";

    public Long getId() { return id; }
    public String getRouteCode() { return routeCode; }
    public String getName() { return name; }
    public String getSourceLocation() { return sourceLocation; }
    public String getDestinationLocation() { return destinationLocation; }
    public BigDecimal getDistanceKm() { return distanceKm; }
    public BigDecimal getMaxLoadLimitTons() { return maxLoadLimitTons; }
    public Integer getMaxConcurrentVehicles() { return maxConcurrentVehicles; }
    public Boolean getIsRestricted() { return isRestricted; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
