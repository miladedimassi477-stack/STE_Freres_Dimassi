package com.stedimassi.workspace.hrms;

import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface HrmsWorkerRepository extends JpaRepository<HrmsWorker, Long> {
    List<HrmsWorker> findAllByOrderByNameAsc();

    List<HrmsWorker> findAllByActiveTrueOrderByNameAsc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select worker from HrmsWorker worker where worker.id = :workerId")
    Optional<HrmsWorker> findByIdForUpdate(@Param("workerId") Long workerId);
}
