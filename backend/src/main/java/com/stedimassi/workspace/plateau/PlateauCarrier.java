package com.stedimassi.workspace.plateau;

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
        name = "plateau_carrier",
        uniqueConstraints = @UniqueConstraint(name = "uk_plateau_carrier_reference", columnNames = "reference")
)
public class PlateauCarrier {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String reference;

    @Column(name = "client_name", nullable = false, length = 120)
    private String clientName;

    @Column(name = "client_phone", length = 40)
    private String clientPhone;

    @Column(length = 160)
    private String destination;

    @Column(name = "length_m", precision = 8, scale = 3)
    private BigDecimal lengthMeters;

    @Column(name = "width_m", nullable = false, precision = 8, scale = 3)
    private BigDecimal widthMeters;

    @Column(name = "height_m", nullable = false, precision = 8, scale = 3)
    private BigDecimal heightMeters;

    @Column(name = "amount_due", nullable = false, precision = 13, scale = 3)
    private BigDecimal amountDue;

    @Column(name = "advance_amount", nullable = false, precision = 13, scale = 3)
    private BigDecimal advanceAmount = BigDecimal.ZERO;

    @Column(name = "desired_delivery_on")
    private LocalDate desiredDeliveryOn;

    @Column(nullable = false, length = 2000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private PlateauCarrierStatus status;

    @Column(name = "created_on", nullable = false)
    private LocalDate createdOn;

    @Column(name = "delivered_on")
    private LocalDate deliveredOn;

    @Column(name = "paid_on")
    private LocalDate paidOn;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", length = 24)
    private PlateauPaymentMethod paymentMethod;

    @Column(name = "payment_reference", length = 80)
    private String paymentReference;

    @Column(name = "invoice_number", unique = true, length = 64)
    private String invoiceNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by_user_id", nullable = false)
    private AppUser createdBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "paid_by_user_id")
    private AppUser paidBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PlateauCarrier() {
    }

    public PlateauCarrier(
            String reference,
            String clientName,
            String clientPhone,
            String destination,
            BigDecimal lengthMeters,
            BigDecimal widthMeters,
            BigDecimal heightMeters,
            BigDecimal amountDue,
            BigDecimal advanceAmount,
            LocalDate desiredDeliveryOn,
            String description,
            AppUser createdBy
    ) {
        this.reference = reference;
        this.clientName = clientName;
        this.clientPhone = clientPhone;
        this.destination = destination;
        this.lengthMeters = lengthMeters;
        this.widthMeters = widthMeters;
        this.heightMeters = heightMeters;
        this.amountDue = amountDue;
        this.advanceAmount = advanceAmount;
        this.desiredDeliveryOn = desiredDeliveryOn;
        this.description = description;
        this.createdBy = createdBy;
        this.status = PlateauCarrierStatus.IN_PROGRESS;
        this.createdOn = LocalDate.now();
    }

    public PlateauCarrier(
            String reference,
            String clientName,
            String clientPhone,
            String destination,
            BigDecimal lengthMeters,
            BigDecimal widthMeters,
            BigDecimal heightMeters,
            BigDecimal amountDue,
            LocalDate desiredDeliveryOn,
            String description,
            AppUser createdBy
    ) {
        this(
                reference,
                clientName,
                clientPhone,
                destination,
                lengthMeters,
                widthMeters,
                heightMeters,
                amountDue,
                BigDecimal.ZERO,
                desiredDeliveryOn,
                description,
                createdBy
        );
    }

    void setReference(String reference) {
        this.reference = reference;
    }

    public void markDelivered(LocalDate date) {
        this.deliveredOn = date;
        this.status = PlateauCarrierStatus.DELIVERED;
    }

    public void markPaid(
            LocalDate date,
            PlateauPaymentMethod method,
            String paymentReference,
            AppUser user
    ) {
        this.paidOn = date;
        this.paymentMethod = method;
        this.paymentReference = paymentReference;
        this.paidBy = user;
        this.invoiceNumber = "DEV-" + reference;
        this.status = PlateauCarrierStatus.PAID;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getReference() { return reference; }
    public String getClientName() { return clientName; }
    public String getClientPhone() { return clientPhone; }
    public String getDestination() { return destination; }
    public BigDecimal getLengthMeters() { return lengthMeters; }
    public BigDecimal getWidthMeters() { return widthMeters; }
    public BigDecimal getHeightMeters() { return heightMeters; }
    public BigDecimal getAmountDue() { return amountDue; }
    public BigDecimal getAdvanceAmount() { return advanceAmount; }
    public BigDecimal getBalanceDue() { return amountDue.subtract(advanceAmount); }
    public LocalDate getDesiredDeliveryOn() { return desiredDeliveryOn; }
    public String getDescription() { return description; }
    public PlateauCarrierStatus getStatus() { return status; }
    public LocalDate getCreatedOn() { return createdOn; }
    public LocalDate getDeliveredOn() { return deliveredOn; }
    public LocalDate getPaidOn() { return paidOn; }
    public PlateauPaymentMethod getPaymentMethod() { return paymentMethod; }
    public String getPaymentReference() { return paymentReference; }
    public String getInvoiceNumber() { return invoiceNumber; }
    public AppUser getCreatedBy() { return createdBy; }
}
