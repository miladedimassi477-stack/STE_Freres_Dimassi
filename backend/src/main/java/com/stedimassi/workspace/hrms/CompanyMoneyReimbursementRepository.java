package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CompanyMoneyReimbursementRepository
        extends JpaRepository<CompanyMoneyReimbursement, Long> {
    List<CompanyMoneyReimbursement> findAllByOrderByReimbursedOnDescIdDesc();

    List<CompanyMoneyReimbursement> findAllByOrderByReimbursedOnAscIdAsc();

    List<CompanyMoneyReimbursement> findAllByMember_IdOrderByReimbursedOnDescIdDesc(Long memberId);

    List<CompanyMoneyReimbursement> findAllByReimbursedOnBetweenOrderByReimbursedOnDescIdDesc(
            LocalDate from,
            LocalDate to
    );

    List<CompanyMoneyReimbursement> findAllByReimbursedOnBetweenOrderByReimbursedOnAscIdAsc(
            LocalDate from,
            LocalDate to
    );

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    List<CompanyMoneyReimbursement> findAllByAmountAndReimbursedOnAndReimbursedBy_IdOrderByIdAsc(
            BigDecimal amount,
            LocalDate reimbursedOn,
            Long reimbursedById
    );

    @Query("""
            select coalesce(sum(reimbursement.amount), 0)
            from CompanyMoneyReimbursement reimbursement
            where reimbursement.member.id = :memberId
            """)
    BigDecimal sumAmountsByMemberId(@Param("memberId") Long memberId);
}
