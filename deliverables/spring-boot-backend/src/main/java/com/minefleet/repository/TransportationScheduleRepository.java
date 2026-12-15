package com.minefleet.repository;

import com.minefleet.entity.TransportationSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;

public interface TransportationScheduleRepository extends JpaRepository<TransportationSchedule, Long> {
    @Query("""
        SELECT s FROM TransportationSchedule s
        WHERE s.vehicle.id = :vehicleId
          AND s.status IN ('Scheduled', 'In Progress')
          AND s.scheduledStart < :endTime
          AND :startTime < s.scheduledEnd
    """)
    List<TransportationSchedule> findOverlappingVehicleSchedules(
        @Param("vehicleId") Long vehicleId,
        @Param("startTime") LocalDateTime startTime,
        @Param("endTime") LocalDateTime endTime
    );

    @Query("""
        SELECT COUNT(s) FROM TransportationSchedule s
        WHERE s.route.id = :routeId
          AND s.status IN ('Scheduled', 'In Progress')
          AND s.scheduledStart < :endTime
          AND :startTime < s.scheduledEnd
    """)
    long countOverlappingRouteSchedules(
        @Param("routeId") Long routeId,
        @Param("startTime") LocalDateTime startTime,
        @Param("endTime") LocalDateTime endTime
    );
}
