package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface HrmsAdvanceRepository extends JpaRepository<HrmsAdvance, Long> {
    List<HrmsAdvance> findAllByOrderByIssuedOnDescIdDesc();

    List<HrmsAdvance> findAllByWorker_IdOrderByIssuedOnDescIdDesc(Long workerId);

    List<HrmsAdvance> findAllByWorker_IdInOrderByIssuedOnAscIdAsc(List<Long> workerIds);

    List<HrmsAdvance> findAllByWorker_IdAndRemainingBalanceGreaterThanOrderByIssuedOnAscIdAsc(
            Long workerId,
            BigDecimal minimumBalance
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select advance from HrmsAdvance advance
            where advance.worker.id = :workerId
              and advance.remainingBalance > 0
              and advance.issuedOn <= :throughDate
            order by advance.issuedOn asc, advance.id asc
            """)
    List<HrmsAdvance> findOutstandingByWorkerForUpdate(
            @Param("workerId") Long workerId,
            @Param("throughDate") LocalDate throughDate
    );

    boolean existsByWorker_Id(Long workerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select advance from HrmsAdvance advance where advance.id = :id")
    Optional<HrmsAdvance> findByIdForUpdate(@Param("id") Long id);
}
