package com.stedimassi.workspace.loans;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class LoanDtos {
    private LoanDtos() {
    }

    public record CreateLoanRequest(
            @NotBlank @Size(max = 120) String lenderName,
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal principalAmount,
            @NotNull LocalDate borrowedOn,
            @Size(max = 300) String note
    ) {
    }

    public record UpdateLoanRequest(
            @NotBlank @Size(max = 120) String lenderName,
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal principalAmount,
            @NotNull LocalDate borrowedOn,
            @Size(max = 300) String note
    ) {
    }

    public record RecordLoanPaymentRequest(
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount,
            @NotNull LocalDate paidOn,
            @Size(max = 300) String note
    ) {
    }

    public record LoanPaymentResponse(
            Long id,
            BigDecimal amount,
            LocalDate paidOn,
            String note,
            String recordedBy,
            String imageUrl
    ) {
    }

    public record LoanResponse(
            Long id,
            String lenderName,
            BigDecimal principalAmount,
            BigDecimal totalPaid,
            BigDecimal outstandingAmount,
            LocalDate borrowedOn,
            String note,
            String recordedBy,
            boolean paidOff,
            List<LoanPaymentResponse> payments
    ) {
    }

    public record LoanSummaryResponse(
            BigDecimal totalBorrowed,
            BigDecimal totalPaid,
            BigDecimal outstandingAmount,
            long loanCount,
            long activeLoanCount
    ) {
    }
}
