package com.stedimassi.workspace.hrms;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, Long> {
    List<AttendanceRecord> findAllByWorker_IdInAndWorkDateBetween(
            List<Long> workerIds,
            LocalDate startDate,
            LocalDate endDate
    );

    List<AttendanceRecord> findAllByWorker_IdAndWorkDateBetween(
            Long workerId,
            LocalDate startDate,
            LocalDate endDate
    );

    Optional<AttendanceRecord> findByWorker_IdAndWorkDate(Long workerId, LocalDate workDate);

    boolean existsByWorker_Id(Long workerId);

    void deleteByWorker_IdAndWorkDate(Long workerId, LocalDate workDate);
}
