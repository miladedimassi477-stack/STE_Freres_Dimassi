package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public final class HrmsDtos {
    private HrmsDtos() {
    }

    public record WorkerRequest(
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Size(max = 80) String role,
            @Size(max = 30) String phone,
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal weeklySalary
    ) {
    }

    public record WorkerResponse(
            Long id,
            String name,
            String role,
            String phone,
            BigDecimal weeklySalary,
            LocalDate createdWeek,
            boolean active,
            Map<String, AttendanceStatus> attendance
    ) {
    }

    public record AttendanceRequest(@NotNull AttendanceStatus status) {
    }

    public record ActiveRequest(@NotNull Boolean active) {
    }

    public record AdvanceRequest(
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount,
            @NotNull LocalDate date,
            @Size(max = 160) String note
    ) {
    }

    public record AdvanceResponse(
            Long id,
            Long workerId,
            String workerName,
            BigDecimal amount,
            BigDecimal remainingBalance,
            LocalDate date,
            String note,
            String recordedBy,
            String recordedByEmail,
            FinanceApprovalStatus approvalStatus,
            String approvedBy,
            Instant approvedAt,
            String reviewNote
    ) {
    }

    public record PayRequest(
            @NotNull LocalDate weekStart,
            @NotNull @DecimalMin("0.000") @Digits(integer = 10, fraction = 3) BigDecimal advanceDeduction
    ) {
    }

    public record PayrollResponse(
            Long workerId,
            String workerName,
            String role,
            LocalDate weekStart,
            BigDecimal weeklySalary,
            BigDecimal daysWorked,
            BigDecimal earnedPay,
            BigDecimal advanceBalance,
            BigDecimal maximumDeduction,
            boolean attendanceComplete,
            Map<String, AttendanceStatus> attendance,
            List<AdvanceResponse> advances,
            PaymentResponse payment
    ) {
    }

    public record AdvanceDeductionResponse(
            Long advanceId,
            LocalDate advanceDate,
            String note,
            BigDecimal originalAmount,
            BigDecimal balanceBefore,
            BigDecimal deducted,
            BigDecimal balanceAfter,
            String recordedBy
    ) {
    }

    public record PaymentResponse(
            Long id,
            Long workerId,
            String workerName,
            LocalDate weekStart,
            LocalDate paidOn,
            BigDecimal weeklySalary,
            BigDecimal daysWorked,
            BigDecimal earnedPay,
            BigDecimal advanceDeduction,
            BigDecimal cashPaid,
            BigDecimal carryOver,
            Map<String, AttendanceStatus> attendance,
            List<AdvanceDeductionResponse> advanceDetails,
            String paidBy,
            String paidByEmail
    ) {
    }

    public record MoneyMovementRequest(
            @NotNull CashDirection direction,
            @NotBlank @Size(max = 50) String category,
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount,
            @NotNull LocalDate occurredOn,
            @Size(max = 160) String description,
            BankPaymentMethod paymentMethod
    ) {
        public MoneyMovementRequest(
                CashDirection direction,
                String category,
                BigDecimal amount,
                LocalDate occurredOn,
                String description
        ) {
            this(direction, category, amount, occurredOn, description, null);
        }
    }

    public record AncientExpenseRequest(
            @NotBlank @Size(max = 100) String memberName,
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount,
            @NotNull LocalDate occurredOn,
            @NotBlank @Size(max = 160) String description
    ) {
    }

    public record HistoricalSpendingSummaryResponse(
            BigDecimal samiOutstanding,
            BigDecimal ziedOutstanding,
            BigDecimal difference,
            String highestSpender,
            boolean closed,
            BigDecimal settledAmount
    ) {
    }

    public record MoneyMovementResponse(
            Long id,
            CashDirection direction,
            MoneyPool moneyPool,
            String category,
            Long workerId,
            String workerName,
            BigDecimal amount,
            LocalDate occurredOn,
            String description,
            String createdBy,
            FinanceApprovalStatus approvalStatus,
            String approvedBy,
            Instant approvedAt,
            String reviewNote,
            Long advanceId,
            LocalDate reimbursedOn,
            String reimbursedBy,
            BankPaymentMethod paymentMethod
    ) {
    }

    public record MoneyMovementReimbursementRequest(
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount
    ) {
    }

    public record MoneyMovementReimbursementResponse(
            Long id,
            String memberName,
            BigDecimal amount,
            BigDecimal remainingAmount,
            LocalDate reimbursedOn,
            String reimbursedBy
    ) {
    }

    public record MoneyReimbursementEventResponse(
            Long id,
            String memberName,
            BigDecimal amount,
            LocalDate reimbursedOn,
            String reimbursedBy
    ) {
    }

    public record FinanceEntryRequest(
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount,
            @NotNull LocalDate occurredOn,
            @Size(max = 160) String description,
            BankPaymentMethod paymentMethod
    ) {
        public FinanceEntryRequest(
                BigDecimal amount,
                LocalDate occurredOn,
                String description
        ) {
            this(amount, occurredOn, description, null);
        }
    }

    public record PoolSummaryResponse(
            BigDecimal bureauTotal,
            BigDecimal bankTotal,
            BigDecimal companyTotal
    ) {
    }

    public record UserSpendingResponse(
            String name,
            BigDecimal spendingTotal
    ) {
    }

    public record PersonalPocketSummaryResponse(
            LocalDate trackingStartedOn,
            BigDecimal samiBalance,
            BigDecimal ziedBalance,
            List<PersonalPocketPeriodResponse> weekly,
            List<PersonalPocketPeriodResponse> monthly,
            List<PersonalPocketPeriodResponse> yearly
    ) {
    }

    public record PersonalPocketPeriodResponse(
            LocalDate periodStart,
            LocalDate periodEnd,
            BigDecimal samiBalance,
            BigDecimal ziedBalance
    ) {
    }

    public record SpendingDifferenceResponse(
            BigDecimal difference,
            String highestSpender,
            BigDecimal bureauTotal
    ) {
    }

    public record MonthlyIncomeResponse(
            String month,
            BigDecimal bureauIncome,
            BigDecimal bankIncome,
            BigDecimal totalIncome,
            BigDecimal previousMonthDifference
    ) {
    }

    public record AuditResponse(
            Long id,
            String entityType,
            Long entityId,
            String action,
            String actor,
            String actorEmail,
            Instant occurredAt,
            String beforeData,
            String afterData
    ) {
    }
}
