package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import com.stedimassi.workspace.user.AppUser;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

@Entity
@Table(name = "company_money_movement")
public class CompanyMoneyMovement {
    public static final String WORKER_ADVANCE_CATEGORY = "WORKER_ADVANCE";
    public static final String WORKER_PAYROLL_CATEGORY = "WORKER_PAYROLL";
    public static final String ISUZU_CHECK_CATEGORY = "ISUZU_CHECK";
    public static final String PLATEAU_CARRIER_ADVANCE_CATEGORY = "PLATEAU_CARRIER_ADVANCE";
    public static final String PLATEAU_CARRIER_PAYMENT_CATEGORY = "PLATEAU_CARRIER_PAYMENT";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private CashDirection direction;

    @Enumerated(EnumType.STRING)
    @Column(name = "money_pool", nullable = false, length = 8)
    private MoneyPool moneyPool = MoneyPool.BUREAU;

    @Column(nullable = false, length = 50)
    private String category;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "worker_id")
    private HrmsWorker worker;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "settlement_id")
    private PayrollSettlement settlement;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "advance_id", unique = true)
    private HrmsAdvance advance;

    @Column(nullable = false, precision = 13, scale = 3)
    private BigDecimal amount;

    @Column(name = "occurred_on", nullable = false)
    private LocalDate occurredOn;

    @Column(length = 160)
    private String description;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by_user_id", nullable = false)
    private AppUser createdBy;

    @Enumerated(EnumType.STRING)
    @Column(name = "approval_status", nullable = false, length = 16)
    private FinanceApprovalStatus approvalStatus = FinanceApprovalStatus.APPROVED;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approved_by_user_id")
    private AppUser approvedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "review_note", length = 500)
    private String reviewNote;

    @Column(name = "reimbursed_on")
    private LocalDate reimbursedOn;

    @Enumerated(EnumType.STRING)
    @Column(name = "bank_payment_method", length = 16)
    private BankPaymentMethod bankPaymentMethod;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reimbursed_by_user_id")
    private AppUser reimbursedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected CompanyMoneyMovement() {
    }

    public CompanyMoneyMovement(
            CashDirection direction,
            String category,
            HrmsWorker worker,
            PayrollSettlement settlement,
            BigDecimal amount,
            LocalDate occurredOn,
            String description,
            AppUser createdBy
    ) {
        this(
                direction,
                category,
                worker,
                settlement,
                amount,
                occurredOn,
                description,
                createdBy,
                null
        );
    }

    public CompanyMoneyMovement(
            CashDirection direction,
            String category,
            HrmsWorker worker,
            PayrollSettlement settlement,
            BigDecimal amount,
            LocalDate occurredOn,
            String description,
            AppUser createdBy,
            HrmsAdvance advance
    ) {
        this(
                direction,
                MoneyPool.BUREAU,
                category,
                worker,
                settlement,
                amount,
                occurredOn,
                description,
                createdBy,
                advance
        );
    }

    public CompanyMoneyMovement(
            CashDirection direction,
            MoneyPool moneyPool,
            String category,
            HrmsWorker worker,
            PayrollSettlement settlement,
            BigDecimal amount,
            LocalDate occurredOn,
            String description,
            AppUser createdBy,
            HrmsAdvance advance
    ) {
        this.direction = direction;
        this.moneyPool = moneyPool;
        this.category = category;
        this.worker = worker;
        this.settlement = settlement;
        this.advance = advance;
        this.amount = amount;
        this.occurredOn = occurredOn;
        this.description = description;
        this.createdBy = createdBy;
        this.approvalStatus = FinanceApprovalStatus.APPROVED;
        approvedAt = Instant.now();
    }

    public CompanyMoneyMovement(
            CashDirection direction,
            MoneyPool moneyPool,
            String category,
            BigDecimal amount,
            LocalDate occurredOn,
            String description,
            AppUser createdBy
    ) {
        this.direction = direction;
        this.moneyPool = moneyPool;
        this.category = category;
        this.amount = amount;
        this.occurredOn = occurredOn;
        this.description = description;
        this.createdBy = createdBy;
        this.approvalStatus = FinanceApprovalStatus.APPROVED;
        approvedAt = Instant.now();
    }

    public void setBankPaymentMethod(BankPaymentMethod bankPaymentMethod) {
        this.bankPaymentMethod = bankPaymentMethod;
    }

    public void update(
            CashDirection direction,
            String category,
            BigDecimal amount,
            LocalDate occurredOn,
            String description
    ) {
        this.direction = direction;
        this.category = category;
        this.amount = amount;
        this.occurredOn = occurredOn;
        this.description = description;
        approvalStatus = FinanceApprovalStatus.APPROVED;
        approvedBy = null;
        approvedAt = Instant.now();
        reviewNote = null;
    }

    public void markReimbursed(LocalDate reimbursedOn, AppUser reimbursedBy) {
        this.reimbursedOn = reimbursedOn;
        this.reimbursedBy = reimbursedBy;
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

    public CashDirection getDirection() {
        return direction;
    }

    public MoneyPool getMoneyPool() {
        return moneyPool;
    }

    public String getCategory() {
        return category;
    }

    public HrmsWorker getWorker() {
        return worker;
    }

    public PayrollSettlement getSettlement() {
        return settlement;
    }

    public HrmsAdvance getAdvance() {
        return advance;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public LocalDate getOccurredOn() {
        return occurredOn;
    }

    public BankPaymentMethod getBankPaymentMethod() {
        return bankPaymentMethod;
    }

    public String getDescription() {
        return description;
    }

    public AppUser getCreatedBy() {
        return createdBy;
    }

    public FinanceApprovalStatus getApprovalStatus() {
        return approvalStatus;
    }

    public AppUser getApprovedBy() {
        return approvedBy;
    }

    public Instant getApprovedAt() {
        return approvedAt;
    }

    public String getReviewNote() {
        return reviewNote;
    }

    public LocalDate getReimbursedOn() {
        return reimbursedOn;
    }

    public AppUser getReimbursedBy() {
        return reimbursedBy;
    }
}
