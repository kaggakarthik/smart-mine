package com.minefleet.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "route_conflicts")
public class RouteConflict {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conflict_code", nullable = false, unique = true)
    private String conflictCode;

    @Column(name = "conflict_type", nullable = false)
    private String conflictType;

    @ManyToOne
    @JoinColumn(name = "vehicle_id")
    private HeavyVehicle vehicle;

    @ManyToOne
    @JoinColumn(name = "route_id")
    private MineRoute route;

    @ManyToOne
    @JoinColumn(name = "request_id")
    private TransportationRequest request;

    @Column(name = "scheduled_time", nullable = false)
    private LocalDateTime scheduledTime;

    @Column(nullable = false)
    private String description;

    @Column(name = "suggested_solution", nullable = false)
    private String suggestedSolution;

    @ManyToOne
    @JoinColumn(name = "alternative_route_id")
    private MineRoute alternativeRoute;

    @Column(nullable = false)
    private String severity = "High";

    @Column(nullable = false)
    private String status = "Active";

    public Long getId() { return id; }
    public void setConflictCode(String conflictCode) { this.conflictCode = conflictCode; }
    public void setConflictType(String conflictType) { this.conflictType = conflictType; }
    public void setVehicle(HeavyVehicle vehicle) { this.vehicle = vehicle; }
    public void setRoute(MineRoute route) { this.route = route; }
    public void setRequest(TransportationRequest request) { this.request = request; }
    public void setScheduledTime(LocalDateTime scheduledTime) { this.scheduledTime = scheduledTime; }
    public void setDescription(String description) { this.description = description; }
    public void setSuggestedSolution(String suggestedSolution) { this.suggestedSolution = suggestedSolution; }
    public void setAlternativeRoute(MineRoute alternativeRoute) { this.alternativeRoute = alternativeRoute; }
    public void setSeverity(String severity) { this.severity = severity; }
    public void setStatus(String status) { this.status = status; }
}
