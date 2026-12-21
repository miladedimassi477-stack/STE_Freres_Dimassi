package com.stedimassi.workspace.loans;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LoanPaymentRepository extends JpaRepository<LoanPayment, Long> {
    List<LoanPayment> findAllByOrderByPaidOnDescIdDesc();

    List<LoanPayment> findAllByLoan_IdOrderByPaidOnDescIdDesc(Long loanId);

    @Query("""
            select coalesce(sum(payment.amount), 0)
            from LoanPayment payment
            where payment.loan.id = :loanId
            """)
    BigDecimal sumAmountsByLoanId(@Param("loanId") Long loanId);

    @Modifying
    @Query("delete from LoanPayment payment where payment.loan.id = :loanId")
    void deleteAllByLoanId(@Param("loanId") Long loanId);
}
