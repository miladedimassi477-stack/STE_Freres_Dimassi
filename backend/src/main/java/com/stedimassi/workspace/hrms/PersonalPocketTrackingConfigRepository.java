package com.stedimassi.workspace.hrms;

import java.time.LocalDate;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PersonalPocketTrackingConfigRepository
        extends JpaRepository<PersonalPocketTrackingConfig, Integer> {
    @Query("""
            select config.trackingStartedOn
            from PersonalPocketTrackingConfig config
            where config.id = 1
            """)
    Optional<LocalDate> findTrackingStartedOn();
}
