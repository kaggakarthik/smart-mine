package com.minefleet.repository;

import com.minefleet.entity.HeavyVehicle;
import org.springframework.data.jpa.repository.JpaRepository;
import java.math.BigDecimal;
import java.util.List;

public interface HeavyVehicleRepository extends JpaRepository<HeavyVehicle, Long> {
    boolean existsByRegistrationNumberIgnoreCase(String registrationNumber);
    List<HeavyVehicle> findByStatusAndLoadCapacityTonsGreaterThanEqual(String status, BigDecimal requiredLoad);
    List<HeavyVehicle> findByRegistrationNumberContainingIgnoreCase(String registrationNumber);
}
