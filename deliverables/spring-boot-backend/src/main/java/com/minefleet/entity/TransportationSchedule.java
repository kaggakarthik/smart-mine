package com.minefleet.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "transportation_schedule")
public class TransportationSchedule {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "schedule_code", nullable = false, unique = true)
    private String scheduleCode;

    @ManyToOne(optional = false)
    @JoinColumn(name = "request_id")
    private TransportationRequest request;

    @ManyToOne(optional = false)
    @JoinColumn(name = "vehicle_id")
    private HeavyVehicle vehicle;

    @ManyToOne(optional = false)
    @JoinColumn(name = "route_id")
    private MineRoute route;

    @Column(name = "scheduled_start", nullable = false)
    private LocalDateTime scheduledStart;

    @Column(name = "scheduled_end", nullable = false)
    private LocalDateTime scheduledEnd;

    @Column(nullable = false)
    private String status = "Scheduled";

    @Column(name = "allocation_score", nullable = false)
    private BigDecimal allocationScore = BigDecimal.ZERO;

    @Column(name = "allocation_reason", nullable = false)
    private String allocationReason = "";

    public Long getId() { return id; }
    public String getScheduleCode() { return scheduleCode; }
    public void setScheduleCode(String scheduleCode) { this.scheduleCode = scheduleCode; }
    public TransportationRequest getRequest() { return request; }
    public void setRequest(TransportationRequest request) { this.request = request; }
    public HeavyVehicle getVehicle() { return vehicle; }
    public void setVehicle(HeavyVehicle vehicle) { this.vehicle = vehicle; }
    public MineRoute getRoute() { return route; }
    public void setRoute(MineRoute route) { this.route = route; }
    public LocalDateTime getScheduledStart() { return scheduledStart; }
    public void setScheduledStart(LocalDateTime scheduledStart) { this.scheduledStart = scheduledStart; }
    public LocalDateTime getScheduledEnd() { return scheduledEnd; }
    public void setScheduledEnd(LocalDateTime scheduledEnd) { this.scheduledEnd = scheduledEnd; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public BigDecimal getAllocationScore() { return allocationScore; }
    public void setAllocationScore(BigDecimal allocationScore) { this.allocationScore = allocationScore; }
    public String getAllocationReason() { return allocationReason; }
    public void setAllocationReason(String allocationReason) { this.allocationReason = allocationReason; }
}
