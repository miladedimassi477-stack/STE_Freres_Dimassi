package com.stedimassi.workspace.purchases;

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
@Table(name = "received_facture_payment")
public class PurchasePayment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "facture_id", nullable = false)
    private PurchaseInvoice facture;

    @Column(nullable = false, precision = 13, scale = 3)
    private BigDecimal amount;

    @Column(name = "paid_on", nullable = false)
    private LocalDate paidOn;

    @Column(length = 300)
    private String note;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recorded_by_user_id", nullable = false)
    private AppUser recordedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PurchasePayment() {
    }

    public PurchasePayment(
            PurchaseInvoice facture,
            BigDecimal amount,
            LocalDate paidOn,
            String note,
            AppUser recordedBy
    ) {
        this.facture = facture;
        this.amount = amount;
        this.paidOn = paidOn;
        this.note = note;
        this.recordedBy = recordedBy;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public void update(BigDecimal amount, LocalDate paidOn, String note) {
        this.amount = amount;
        this.paidOn = paidOn;
        this.note = note;
    }

    public Long getId() {
        return id;
    }

    public PurchaseInvoice getFacture() {
        return facture;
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

    public AppUser getRecordedBy() {
        return recordedBy;
    }
}
