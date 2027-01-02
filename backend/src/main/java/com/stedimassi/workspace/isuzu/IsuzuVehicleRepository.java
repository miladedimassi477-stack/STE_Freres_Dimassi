package com.stedimassi.workspace.isuzu;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface IsuzuVehicleRepository extends JpaRepository<IsuzuVehicle, Long> {
    List<IsuzuVehicle> findAllByOrderByCreatedOnDescIdDesc();

    List<IsuzuVehicle> findAllByCheck_IdInOrderByCheck_ReceivedOnDescIdDescReferenceAsc(
            Collection<Long> checkIds
    );

    boolean existsByReferenceIgnoreCase(String reference);

    boolean existsByDocumentNumberAndIdNotIn(String documentNumber, Collection<Long> ids);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select vehicle from IsuzuVehicle vehicle where vehicle.id = :vehicleId")
    Optional<IsuzuVehicle> findByIdForUpdate(@Param("vehicleId") Long vehicleId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select vehicle from IsuzuVehicle vehicle where vehicle.id in :vehicleIds")
    List<IsuzuVehicle> findAllByIdInForUpdate(@Param("vehicleIds") Collection<Long> vehicleIds);
}
