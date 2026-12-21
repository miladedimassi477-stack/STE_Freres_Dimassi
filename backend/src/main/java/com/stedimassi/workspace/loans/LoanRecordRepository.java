package com.stedimassi.workspace.loans;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LoanRecordRepository extends JpaRepository<LoanRecord, Long> {
    List<LoanRecord> findAllByOrderByBorrowedOnDescIdDesc();

    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select loan from LoanRecord loan where loan.id = :id")
    Optional<LoanRecord> findByIdForUpdate(@Param("id") Long id);
}
