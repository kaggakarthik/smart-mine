package com.minefleet.service;

import com.minefleet.entity.*;
import com.minefleet.repository.*;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class IntelligentSchedulingService {

    private final HeavyVehicleRepository vehicleRepo;
    private final MineRouteRepository routeRepo;
    private final TransportationScheduleRepository scheduleRepo;
    private final SimpMessagingTemplate messagingTemplate;

    public IntelligentSchedulingService(
        HeavyVehicleRepository vehicleRepo,
        MineRouteRepository routeRepo,
        TransportationScheduleRepository scheduleRepo,
        SimpMessagingTemplate messagingTemplate
    ) {
        this.vehicleRepo = vehicleRepo;
        this.routeRepo = routeRepo;
        this.scheduleRepo = scheduleRepo;
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional
    public TransportationSchedule allocateRequest(TransportationRequest request) {
        List<MineRoute> candidates = routeRepo
            .findBySourceLocationIgnoreCaseAndDestinationLocationIgnoreCase(
                request.getSourceLocation(),
                request.getDestinationLocation()
            )
            .stream()
            .filter(r -> !"Closed".equals(r.getStatus()))
            .filter(r -> r.getMaxLoadLimitTons().compareTo(request.getRequiredLoadTons()) >= 0)
            .filter(r -> {
                long overlaps = scheduleRepo.countOverlappingRouteSchedules(
                    r.getId(),
                    request.getRequestedStart(),
                    request.getRequestedEnd()
                );
                int limit = Boolean.TRUE.equals(r.getIsRestricted()) ? 1 : r.getMaxConcurrentVehicles();
                return overlaps < limit;
            })
            .toList();

        if (candidates.isEmpty()) {
            messagingTemplate.convertAndSend("/topic/conflicts", "No open conflict-free corridor available for " + request.getRequestCode());
            throw new IllegalStateException("Route capacity or concurrency conflict detected.");
        }

        List<HeavyVehicle> available = vehicleRepo
            .findByStatusAndLoadCapacityTonsGreaterThanEqual("Available", request.getRequiredLoadTons())
            .stream()
            .filter(v -> scheduleRepo.findOverlappingVehicleSchedules(
                v.getId(),
                request.getRequestedStart(),
                request.getRequestedEnd()
            ).isEmpty())
            .sorted(Comparator.comparing(HeavyVehicle::getLoadCapacityTons))
            .toList();

        if (available.isEmpty()) {
            messagingTemplate.convertAndSend("/topic/conflicts", "No available heavy vehicle meets payload for " + request.getRequestCode());
            throw new IllegalStateException("No available heavy vehicle meets capacity without schedule overlap.");
        }

        HeavyVehicle chosenVehicle = available.get(0);
        MineRoute chosenRoute = candidates.get(0);

        BigDecimal efficiency = request.getRequiredLoadTons()
            .divide(chosenVehicle.getLoadCapacityTons(), 3, RoundingMode.HALF_UP)
            .multiply(BigDecimal.valueOf(100));

        TransportationSchedule schedule = new TransportationSchedule();
        schedule.setScheduleCode("SCH-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        schedule.setRequest(request);
        schedule.setVehicle(chosenVehicle);
        schedule.setRoute(chosenRoute);
        schedule.setScheduledStart(request.getRequestedStart());
        schedule.setScheduledEnd(request.getRequestedEnd());
        schedule.setStatus("Scheduled");
        schedule.setAllocationScore(efficiency);
        schedule.setAllocationReason("Rule-based best-fit allocation for " + request.getPriority() + " priority.");

        chosenVehicle.setStatus("Assigned");
        vehicleRepo.save(chosenVehicle);
        request.setStatus("Allocated");

        TransportationSchedule saved = scheduleRepo.save(schedule);
        messagingTemplate.convertAndSend("/topic/schedules", saved);
        messagingTemplate.convertAndSend("/topic/vehicles", chosenVehicle);
        return saved;
    }
}
