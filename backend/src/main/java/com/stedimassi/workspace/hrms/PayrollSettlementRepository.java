package com.stedimassi.workspace.hrms;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PayrollSettlementRepository extends JpaRepository<PayrollSettlement, Long> {
    Optional<PayrollSettlement> findByWorker_IdAndWeekStart(Long workerId, LocalDate weekStart);

    List<PayrollSettlement> findAllByWorker_IdOrderByWeekStartDesc(Long workerId);

    List<PayrollSettlement> findAllByWeekStartOrderByWorkerNameAsc(LocalDate weekStart);

    List<PayrollSettlement> findAllByOrderByPaidOnDescIdDesc();

    boolean existsByWorker_Id(Long workerId);

    boolean existsByWorker_IdAndWeekStart(Long workerId, LocalDate weekStart);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select settlement from PayrollSettlement settlement
            where settlement.worker.id = :workerId and settlement.weekStart = :weekStart
            """)
    Optional<PayrollSettlement> findByWorkerAndWeekForUpdate(
            @Param("workerId") Long workerId,
            @Param("weekStart") LocalDate weekStart
    );
}
