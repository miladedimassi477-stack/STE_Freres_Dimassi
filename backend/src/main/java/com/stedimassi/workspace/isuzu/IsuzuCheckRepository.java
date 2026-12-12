package com.stedimassi.workspace.isuzu;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface IsuzuCheckRepository extends JpaRepository<IsuzuCheck, Long> {
    List<IsuzuCheck> findAllByOrderByReceivedOnDescIdDesc();

    List<IsuzuCheck> findAllByReceivedOnBetweenOrderByReceivedOnDescIdDesc(
            LocalDate from,
            LocalDate to
    );

    boolean existsByCheckNumberIgnoreCase(String checkNumber);
}
