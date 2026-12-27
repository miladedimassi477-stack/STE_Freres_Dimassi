package com.stedimassi.workspace.carrossage;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface CarrossageRecordRepository extends JpaRepository<CarrossageRecord, Long> {
    List<CarrossageRecord> findAllByOrderByUpdatedAtDescIdDesc();
}
