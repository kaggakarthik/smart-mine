package com.minefleet.repository;

import com.minefleet.entity.MineRoute;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MineRouteRepository extends JpaRepository<MineRoute, Long> {
    List<MineRoute> findBySourceLocationIgnoreCaseAndDestinationLocationIgnoreCase(
        String sourceLocation,
        String destinationLocation
    );
}
