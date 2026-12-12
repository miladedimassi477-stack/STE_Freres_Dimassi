package com.stedimassi.workspace.hrms;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PayrollDeductionRepository extends JpaRepository<PayrollDeduction, Long> {
    List<PayrollDeduction> findAllBySettlement_IdOrderByAdvanceDateAscIdAsc(Long settlementId);
}
