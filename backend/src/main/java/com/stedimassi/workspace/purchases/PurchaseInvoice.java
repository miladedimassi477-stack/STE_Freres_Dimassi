package com.stedimassi.workspace.purchases;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import com.stedimassi.workspace.user.AppUser;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "received_facture")
public class PurchaseInvoice {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "supplier_name", length = 120)
    private String supplierName;

    @Column(name = "facture_date")
    private LocalDate factureDate;

    @Column(name = "total_amount", nullable = false, precision = 13, scale = 3)
    private BigDecimal totalAmount;

    @Column(length = 1000)
    private String description;

    @Column(name = "image_key", nullable = false, unique = true, length = 100)
    private String imageKey;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recorded_by_user_id", nullable = false)
    private AppUser recordedBy;

    @OneToMany(mappedBy = "facture", cascade = CascadeType.ALL, orphanRemoval = true)
    @jakarta.persistence.OrderBy("paidOn DESC, id DESC")
    private List<PurchasePayment> payments = new ArrayList<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected PurchaseInvoice() {
    }

    public PurchaseInvoice(
            String supplierName,
            LocalDate factureDate,
            BigDecimal totalAmount,
            String description,
            String imageKey,
            AppUser recordedBy
    ) {
        this.supplierName = supplierName;
        this.factureDate = factureDate;
        this.totalAmount = totalAmount;
        this.description = description;
        this.imageKey = imageKey;
        this.recordedBy = recordedBy;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public void updateDetails(
            String supplierName,
            LocalDate factureDate,
            BigDecimal totalAmount,
            String description
    ) {
        this.supplierName = supplierName;
        this.factureDate = factureDate;
        this.totalAmount = totalAmount;
        this.description = description;
    }

    public void replaceImageKey(String imageKey) {
        this.imageKey = imageKey;
    }

    public void addPayment(PurchasePayment payment) {
        payments.add(payment);
    }

    public void removePayment(PurchasePayment payment) {
        payments.remove(payment);
    }

    public Long getId() {
        return id;
    }

    public String getSupplierName() {
        return supplierName;
    }

    public LocalDate getFactureDate() {
        return factureDate;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public String getDescription() {
        return description;
    }

    public String getImageKey() {
        return imageKey;
    }

    public AppUser getRecordedBy() {
        return recordedBy;
    }

    public List<PurchasePayment> getPayments() {
        return payments;
    }
}
