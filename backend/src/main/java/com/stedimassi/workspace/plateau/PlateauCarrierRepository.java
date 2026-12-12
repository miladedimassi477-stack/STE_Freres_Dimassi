package com.stedimassi.workspace.plateau;

import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PlateauCarrierRepository extends JpaRepository<PlateauCarrier, Long> {
    List<PlateauCarrier> findAllByOrderByCreatedOnDescIdDesc();

    boolean existsByReferenceIgnoreCase(String reference);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select carrier from PlateauCarrier carrier where carrier.id = :carrierId")
    Optional<PlateauCarrier> findByIdForUpdate(@Param("carrierId") Long carrierId);
}
