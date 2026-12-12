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
import jakarta.persistence.Version;

@Entity
@Table(name = "hrms_advance")
public class HrmsAdvance {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "worker_id", nullable = false)
    private HrmsWorker worker;

    @Column(name = "issued_on", nullable = false)
    private LocalDate issuedOn;

    @Column(nullable = false, precision = 13, scale = 3)
    private BigDecimal amount;

    @Column(name = "remaining_balance", nullable = false, precision = 13, scale = 3)
    private BigDecimal remainingBalance;

    @Column(length = 160)
    private String note;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recorded_by_user_id", nullable = false)
    private AppUser recordedBy;

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "approval_status", nullable = false, length = 16)
    private FinanceApprovalStatus approvalStatus = FinanceApprovalStatus.APPROVED;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approved_by_user_id")
    private AppUser approvedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "review_note", length = 500)
    private String reviewNote;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    private Long version;

    protected HrmsAdvance() {
    }

    public HrmsAdvance(
            HrmsWorker worker,
            LocalDate issuedOn,
            BigDecimal amount,
            String note,
            AppUser recordedBy
    ) {
        this.worker = worker;
        this.issuedOn = issuedOn;
        this.amount = amount;
        this.remainingBalance = amount;
        this.note = note;
        this.recordedBy = recordedBy;
        approvedAt = Instant.now();
    }

    public void deduct(BigDecimal amount) {
        if (amount.signum() < 0 || amount.compareTo(remainingBalance) > 0) {
            throw new IllegalArgumentException("Deduction exceeds the outstanding advance.");
        }
        remainingBalance = remainingBalance.subtract(amount);
    }

    public void update(LocalDate issuedOn, BigDecimal amount, String note) {
        this.issuedOn = issuedOn;
        this.amount = amount;
        this.remainingBalance = amount;
        this.note = note;
        approvalStatus = FinanceApprovalStatus.APPROVED;
        approvedBy = null;
        approvedAt = Instant.now();
        reviewNote = null;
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

    public LocalDate getIssuedOn() {
        return issuedOn;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public BigDecimal getRemainingBalance() {
        return remainingBalance;
    }

    public String getNote() {
        return note;
    }

    public AppUser getRecordedBy() {
        return recordedBy;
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
}
