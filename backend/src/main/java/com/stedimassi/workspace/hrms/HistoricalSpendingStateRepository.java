package com.stedimassi.workspace.hrms;

import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface HistoricalSpendingStateRepository extends JpaRepository<HistoricalSpendingState, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select state from HistoricalSpendingState state where state.id = :id")
    Optional<HistoricalSpendingState> findByIdForUpdate(@Param("id") Long id);
}
