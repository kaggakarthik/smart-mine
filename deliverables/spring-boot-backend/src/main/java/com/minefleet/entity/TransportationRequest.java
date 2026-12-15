package com.minefleet.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "transportation_requests")
public class TransportationRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "request_code", nullable = false, unique = true)
    private String requestCode;

    @Column(name = "source_location", nullable = false)
    private String sourceLocation;

    @Column(name = "destination_location", nullable = false)
    private String destinationLocation;

    @Column(name = "required_load_tons", nullable = false)
    private BigDecimal requiredLoadTons;

    @Column(nullable = false)
    private String priority = "Normal";

    @Column(name = "requested_start", nullable = false)
    private LocalDateTime requestedStart;

    @Column(name = "requested_end", nullable = false)
    private LocalDateTime requestedEnd;

    @Column(nullable = false)
    private String status = "Pending";

    public Long getId() { return id; }
    public String getRequestCode() { return requestCode; }
    public void setRequestCode(String requestCode) { this.requestCode = requestCode; }
    public String getSourceLocation() { return sourceLocation; }
    public void setSourceLocation(String sourceLocation) { this.sourceLocation = sourceLocation; }
    public String getDestinationLocation() { return destinationLocation; }
    public void setDestinationLocation(String destinationLocation) { this.destinationLocation = destinationLocation; }
    public BigDecimal getRequiredLoadTons() { return requiredLoadTons; }
    public void setRequiredLoadTons(BigDecimal requiredLoadTons) { this.requiredLoadTons = requiredLoadTons; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public LocalDateTime getRequestedStart() { return requestedStart; }
    public void setRequestedStart(LocalDateTime requestedStart) { this.requestedStart = requestedStart; }
    public LocalDateTime getRequestedEnd() { return requestedEnd; }
    public void setRequestedEnd(LocalDateTime requestedEnd) { this.requestedEnd = requestedEnd; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
