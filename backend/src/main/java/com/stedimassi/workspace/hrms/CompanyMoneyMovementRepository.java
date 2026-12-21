package com.stedimassi.workspace.hrms;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CompanyMoneyMovementRepository extends JpaRepository<CompanyMoneyMovement, Long> {
    List<CompanyMoneyMovement> findAllByCategoryOrderByOccurredOnDescCreatedAtDesc(String category);

    @Query("""
            select movement from CompanyMoneyMovement movement
            where movement.occurredOn between :from and :to
                or movement.reimbursedOn between :from and :to
            order by movement.occurredOn desc, movement.createdAt desc
            """)
    List<CompanyMoneyMovement> findAllRelevantForDateRange(
            @Param("from") LocalDate from,
            @Param("to") LocalDate to
    );

    List<CompanyMoneyMovement> findAllByOccurredOnBetweenOrderByOccurredOnAscCreatedAtAsc(
            LocalDate from,
            LocalDate to
    );

    List<CompanyMoneyMovement> findAllByDirectionOrderByOccurredOnDescCreatedAtDesc(
            CashDirection direction
    );

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    List<CompanyMoneyMovement> findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(
            MoneyPool moneyPool
    );

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    List<CompanyMoneyMovement> findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
            Long userId,
            CashDirection direction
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
