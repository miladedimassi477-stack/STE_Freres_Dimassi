package com.stedimassi.workspace.isuzu;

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
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(
        name = "isuzu_check",
        uniqueConstraints = @UniqueConstraint(name = "uk_isuzu_check_number", columnNames = "check_number")
)
public class IsuzuCheck {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "check_number", nullable = false, length = 80)
    private String checkNumber;

    @Column(name = "bank_name", nullable = false, length = 100)
    private String bankName;

    @Column(name = "received_on", nullable = false)
    private LocalDate receivedOn;

    @Column(nullable = false, precision = 13, scale = 3)
    private BigDecimal amount;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recorded_by_user_id", nullable = false)
    private AppUser recordedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected IsuzuCheck() {
    }

    public IsuzuCheck(
            String checkNumber,
            String bankName,
            LocalDate receivedOn,
            BigDecimal amount,
            AppUser recordedBy
    ) {
        this.checkNumber = checkNumber;
        this.bankName = bankName;
        this.receivedOn = receivedOn;
        this.amount = amount;
        this.recordedBy = recordedBy;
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

    public String getCheckNumber() {
        return checkNumber;
    }

    public String getBankName() {
        return bankName;
    }

    public LocalDate getReceivedOn() {
        return receivedOn;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public AppUser getRecordedBy() {
        return recordedBy;
    }
}
