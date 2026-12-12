package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import com.stedimassi.workspace.user.AppUser;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

@Entity
@Table(name = "hrms_payroll_settlement")
public class PayrollSettlement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "worker_id", nullable = false)
    private HrmsWorker worker;

    @Column(name = "worker_name", nullable = false, length = 100)
    private String workerName;

    @Column(name = "week_start", nullable = false)
    private LocalDate weekStart;

    @Column(name = "paid_on", nullable = false)
    private LocalDate paidOn;

    @Column(name = "weekly_salary", nullable = false, precision = 13, scale = 3)
    private BigDecimal weeklySalary;

    @Column(name = "days_worked", nullable = false, precision = 4, scale = 1)
    private BigDecimal daysWorked;

    @Column(name = "earned_pay", nullable = false, precision = 13, scale = 3)
    private BigDecimal earnedPay;

    @Column(name = "advance_deduction", nullable = false, precision = 13, scale = 3)
    private BigDecimal advanceDeduction;

    @Column(name = "cash_paid", nullable = false, precision = 13, scale = 3)
    private BigDecimal cashPaid;

    @Column(name = "advance_balance_carried", nullable = false, precision = 13, scale = 3)
    private BigDecimal advanceBalanceCarried;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "paid_by_user_id", nullable = false)
    private AppUser paidBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PayrollSettlement() {
    }

    public PayrollSettlement(
            HrmsWorker worker,
            LocalDate weekStart,
            LocalDate paidOn,
            BigDecimal weeklySalary,
            BigDecimal daysWorked,
            BigDecimal earnedPay,
            BigDecimal advanceDeduction,
            BigDecimal cashPaid,
            BigDecimal advanceBalanceCarried,
            AppUser paidBy
    ) {
        this.worker = worker;
        this.workerName = worker.getName();
        this.weekStart = weekStart;
        this.paidOn = paidOn;
        this.weeklySalary = weeklySalary;
        this.daysWorked = daysWorked;
        this.earnedPay = earnedPay;
        this.advanceDeduction = advanceDeduction;
        this.cashPaid = cashPaid;
        this.advanceBalanceCarried = advanceBalanceCarried;
        this.paidBy = paidBy;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public HrmsWorker getWorker() {
        return worker;
    }

    public String getWorkerName() {
        return workerName;
    }

    public LocalDate getWeekStart() {
        return weekStart;
    }

    public LocalDate getPaidOn() {
        return paidOn;
    }

    public BigDecimal getWeeklySalary() {
        return weeklySalary;
    }

    public BigDecimal getDaysWorked() {
        return daysWorked;
    }

    public BigDecimal getEarnedPay() {
        return earnedPay;
    }

    public BigDecimal getAdvanceDeduction() {
        return advanceDeduction;
    }

    public BigDecimal getCashPaid() {
        return cashPaid;
    }

    public BigDecimal getAdvanceBalanceCarried() {
        return advanceBalanceCarried;
    }

    public AppUser getPaidBy() {
        return paidBy;
    }
}
