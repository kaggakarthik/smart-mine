package com.minefleet.controller;

import com.minefleet.entity.TransportationRequest;
import com.minefleet.entity.TransportationSchedule;
import com.minefleet.service.IntelligentSchedulingService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/schedules")
public class SchedulingController {

    private final IntelligentSchedulingService schedulingService;

    public SchedulingController(IntelligentSchedulingService schedulingService) {
        this.schedulingService = schedulingService;
    }

    @PostMapping("/allocate")
    public ResponseEntity<?> allocate(@RequestBody TransportationRequest request) {
        try {
            TransportationSchedule result = schedulingService.allocateRequest(request);
            return ResponseEntity.ok(result);
        } catch (IllegalStateException ex) {
            return ResponseEntity.unprocessableEntity().body(ex.getMessage());
        }
    }
}
