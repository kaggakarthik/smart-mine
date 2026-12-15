package com.minefleet.controller;

import com.minefleet.entity.HeavyVehicle;
import com.minefleet.repository.HeavyVehicleRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/vehicles")
public class FleetController {

    private final HeavyVehicleRepository vehicleRepo;

    public FleetController(HeavyVehicleRepository vehicleRepo) {
        this.vehicleRepo = vehicleRepo;
    }

    @GetMapping
    public List<HeavyVehicle> listVehicles(@RequestParam(required = false) String search) {
        if (search != null && !search.isBlank()) {
            return vehicleRepo.findByRegistrationNumberContainingIgnoreCase(search.trim());
        }
        return vehicleRepo.findAll();
    }

    @PostMapping
    public ResponseEntity<?> registerVehicle(@RequestBody HeavyVehicle vehicle) {
        if (vehicleRepo.existsByRegistrationNumberIgnoreCase(vehicle.getRegistrationNumber())) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                .body("Duplicate vehicle registration number: " + vehicle.getRegistrationNumber());
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(vehicleRepo.save(vehicle));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteVehicle(@PathVariable Long id) {
        if (!vehicleRepo.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        vehicleRepo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
