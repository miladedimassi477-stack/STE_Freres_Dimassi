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
import jakarta.persistence.Version;

@Entity
@Table(name = "company_loan")
public class LoanRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "lender_name", nullable = false, length = 120)
    private String lenderName;

    @Column(name = "principal_amount", nullable = false, precision = 13, scale = 3)
    private BigDecimal principalAmount;

    @Column(name = "borrowed_on", nullable = false)
    private LocalDate borrowedOn;

    @Column(length = 300)
    private String note;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recorded_by_user_id", nullable = false)
    private AppUser recordedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    private long version;

    protected LoanRecord() {
    }

    public LoanRecord(
            String lenderName,
            BigDecimal principalAmount,
            LocalDate borrowedOn,
            String note,
            AppUser recordedBy
    ) {
        this.lenderName = lenderName;
        this.principalAmount = principalAmount;
        this.borrowedOn = borrowedOn;
        this.note = note;
        this.recordedBy = recordedBy;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getLenderName() {
        return lenderName;
    }

    public BigDecimal getPrincipalAmount() {
        return principalAmount;
    }

    public LocalDate getBorrowedOn() {
        return borrowedOn;
    }

    public String getNote() {
        return note;
    }

    public AppUser getRecordedBy() {
        return recordedBy;
    }

    public void updateDetails(
            String lenderName,
            BigDecimal principalAmount,
            LocalDate borrowedOn,
            String note
    ) {
        this.lenderName = lenderName;
        this.principalAmount = principalAmount;
        this.borrowedOn = borrowedOn;
        this.note = note;
    }
}
