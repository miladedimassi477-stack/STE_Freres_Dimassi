package com.stedimassi.workspace.isuzu;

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
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(
        name = "isuzu_vehicle",
        uniqueConstraints = @UniqueConstraint(name = "uk_isuzu_vehicle_reference", columnNames = "reference")
)
public class IsuzuVehicle {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String reference;

    @Column(name = "document_code", nullable = false, unique = true, length = 36)
    private String documentCode;

    @Column(name = "document_number", nullable = false, unique = true, length = 32)
    private String documentNumber;

    @Column(nullable = false, length = 32)
    private String unit = "pec";

    @Column(length = 160)
    private String description;

    @Column(precision = 10, scale = 3)
    private BigDecimal tonnage;

    @Column(name = "vehicle_type", length = 100)
    private String vehicleType;

    @Column(name = "amount_due", nullable = false, precision = 13, scale = 3)
    private BigDecimal amountDue;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private IsuzuVehicleStatus status;

    @Column(name = "created_on", nullable = false)
    private LocalDate createdOn;

    @Column(name = "delivered_on")
    private LocalDate deliveredOn;

    @Column(name = "delivery_driver", length = 100)
    private String deliveryDriver;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "check_id")
    private IsuzuCheck check;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by_user_id", nullable = false)
    private AppUser createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected IsuzuVehicle() {
    }

    public IsuzuVehicle(
            String reference,
            String documentNumber,
            String description,
            BigDecimal tonnage,
            String vehicleType,
            BigDecimal amountDue,
            LocalDate createdOn,
            AppUser createdBy
    ) {
        this.reference = reference;
        this.documentCode = newDocumentCode();
        this.documentNumber = documentNumber;
        this.description = description;
        this.tonnage = tonnage;
        this.vehicleType = vehicleType;
        this.amountDue = amountDue;
        this.createdOn = createdOn;
        this.createdBy = createdBy;
        this.status = IsuzuVehicleStatus.IN_YARD;
    }

    public IsuzuVehicle(
            String reference,
            String documentNumber,
            String description,
            BigDecimal amountDue,
            LocalDate createdOn,
            AppUser createdBy
    ) {
        this(reference, documentNumber, description, null, null, amountDue, createdOn, createdBy);
    }

    public void deliver(String driver, LocalDate date) {
        this.deliveryDriver = driver;
        this.deliveredOn = date;
        this.status = IsuzuVehicleStatus.DELIVERED;
    }

    public void markPaid(IsuzuCheck receivedCheck) {
        this.check = receivedCheck;
        this.status = IsuzuVehicleStatus.PAID;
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

    public String getReference() {
        return reference;
    }

    public String getDocumentCode() {
        return documentCode;
    }

    public String getDocumentNumber() {
        return documentNumber;
    }

    public String getUnit() {
        return unit;
    }

    public void changeDocumentDetails(String documentNumber, String unit) {
        this.documentNumber = documentNumber;
        this.unit = unit;
    }

    private String newDocumentCode() {
        return "ISZ-" + java.util.UUID.randomUUID().toString().replace("-", "")
                .toUpperCase(java.util.Locale.ROOT);
    }

    public String getDescription() {
        return description;
    }

    public BigDecimal getTonnage() {
        return tonnage;
    }

    public String getVehicleType() {
        return vehicleType;
    }

    public BigDecimal getAmountDue() {
        return amountDue;
    }

    public IsuzuVehicleStatus getStatus() {
        return status;
    }

    public LocalDate getCreatedOn() {
        return createdOn;
    }

    public LocalDate getDeliveredOn() {
        return deliveredOn;
    }

    public String getDeliveryDriver() {
        return deliveryDriver;
    }

    public IsuzuCheck getCheck() {
        return check;
    }
}
