package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(
        name = "hrms_payroll_deduction",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_hrms_deduction_settlement_advance",
                columnNames = {"settlement_id", "advance_id"}
        )
)
public class PayrollDeduction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "settlement_id", nullable = false)
    private PayrollSettlement settlement;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "advance_id", nullable = false)
    private HrmsAdvance advance;

    @Column(name = "advance_date", nullable = false)
    private LocalDate advanceDate;

    @Column(name = "original_amount", nullable = false, precision = 13, scale = 3)
    private BigDecimal originalAmount;

    @Column(name = "balance_before", nullable = false, precision = 13, scale = 3)
    private BigDecimal balanceBefore;

    @Column(name = "amount_deducted", nullable = false, precision = 13, scale = 3)
    private BigDecimal amountDeducted;

    @Column(name = "balance_after", nullable = false, precision = 13, scale = 3)
    private BigDecimal balanceAfter;

    protected PayrollDeduction() {
    }

    public PayrollDeduction(
            PayrollSettlement settlement,
            HrmsAdvance advance,
            BigDecimal balanceBefore,
            BigDecimal amountDeducted,
            BigDecimal balanceAfter
    ) {
        this.settlement = settlement;
        this.advance = advance;
        this.advanceDate = advance.getIssuedOn();
        this.originalAmount = advance.getAmount();
        this.balanceBefore = balanceBefore;
        this.amountDeducted = amountDeducted;
        this.balanceAfter = balanceAfter;
    }

    public Long getId() {
        return id;
    }

    public PayrollSettlement getSettlement() {
        return settlement;
    }

    public HrmsAdvance getAdvance() {
        return advance;
    }

    public LocalDate getAdvanceDate() {
        return advanceDate;
    }

    public BigDecimal getOriginalAmount() {
        return originalAmount;
    }

    public BigDecimal getBalanceBefore() {
        return balanceBefore;
    }

    public BigDecimal getAmountDeducted() {
        return amountDeducted;
    }

    public BigDecimal getBalanceAfter() {
        return balanceAfter;
    }
}
