package com.stedimassi.workspace.hrms;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface CompanyMoneyMovementRepository extends JpaRepository<CompanyMoneyMovement, Long> {
    List<CompanyMoneyMovement> findAllByCategoryOrderByOccurredOnDescCreatedAtDesc(String category);

    List<CompanyMoneyMovement> findAllByOccurredOnBetweenOrderByOccurredOnDescCreatedAtDesc(
            LocalDate from,
            LocalDate to
    );

    java.util.Optional<CompanyMoneyMovement> findByAdvance_Id(Long advanceId);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("""
            select movement from CompanyMoneyMovement movement
            left join fetch movement.advance
            left join fetch movement.createdBy
            where movement.id = :id
            """)
    java.util.Optional<CompanyMoneyMovement> findByIdForUpdateWithAdvance(
            @org.springframework.data.repository.query.Param("id") Long id
    );
}
