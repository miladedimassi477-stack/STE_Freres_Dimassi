package com.stedimassi.workspace.loans;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LoanPaymentRepository extends JpaRepository<LoanPayment, Long> {
    List<LoanPayment> findAllByOrderByPaidOnDescIdDesc();

    List<LoanPayment> findAllByLoan_IdOrderByPaidOnDescIdDesc(Long loanId);

    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select payment from LoanPayment payment where payment.id = :paymentId")
    Optional<LoanPayment> findByIdForUpdate(@Param("paymentId") Long paymentId);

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
