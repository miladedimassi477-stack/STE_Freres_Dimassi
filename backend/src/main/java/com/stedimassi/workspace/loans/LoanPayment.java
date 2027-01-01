package com.stedimassi.workspace.loans;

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
@Table(name = "company_loan_payment")
public class LoanPayment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "loan_id", nullable = false)
    private LoanRecord loan;

    @Column(nullable = false, precision = 13, scale = 3)
    private BigDecimal amount;

    @Column(name = "paid_on", nullable = false)
    private LocalDate paidOn;

    @Column(length = 300)
    private String note;

    @Column(name = "image_key", length = 64)
    private String imageKey;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recorded_by_user_id", nullable = false)
    private AppUser recordedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected LoanPayment() {
    }

    public LoanPayment(
            LoanRecord loan,
            BigDecimal amount,
            LocalDate paidOn,
            String note,
            String imageKey,
            AppUser recordedBy
    ) {
        this.loan = loan;
        this.amount = amount;
        this.paidOn = paidOn;
        this.note = note;
        this.imageKey = imageKey;
        this.recordedBy = recordedBy;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public LoanRecord getLoan() {
        return loan;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public LocalDate getPaidOn() {
        return paidOn;
    }

    public String getNote() {
        return note;
    }

    public String getImageKey() {
        return imageKey;
    }

    public AppUser getRecordedBy() {
        return recordedBy;
    }

    public void update(BigDecimal amount, LocalDate paidOn, String note, String imageKey) {
        this.amount = amount;
        this.paidOn = paidOn;
        this.note = note;
        this.imageKey = imageKey;
    }
}
