package com.stedimassi.workspace.plateau;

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
        name = "plateau_general_devis",
        uniqueConstraints = @UniqueConstraint(name = "uk_plateau_general_devis_number", columnNames = "devis_number")
)
public class PlateauGeneralDevis {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "devis_number", nullable = false, length = 64)
    private String devisNumber;

    @Column(name = "devis_date", nullable = false)
    private LocalDate devisDate;

    @Column(name = "seller_address", nullable = false, length = 200)
    private String sellerAddress;

    @Column(name = "seller_tax_id", length = 80)
    private String sellerTaxId;

    @Column(name = "seller_rib", length = 80)
    private String sellerRib;

    @Column(name = "client_name", nullable = false, length = 120)
    private String clientName;

    @Column(name = "client_tax_id", length = 80)
    private String clientTaxId;

    @Column(name = "client_address", length = 240)
    private String clientAddress;

    @Column(name = "item_reference", length = 80)
    private String itemReference;

    @Column(name = "item_description", nullable = false, length = 2000)
    private String itemDescription;

    @Column(nullable = false, precision = 13, scale = 3)
    private BigDecimal quantity;

    @Column(name = "unit_price", nullable = false, precision = 13, scale = 3)
    private BigDecimal unitPrice;

    @Column(name = "fodec_rate", nullable = false, precision = 5, scale = 2)
    private BigDecimal fodecRate;

    @Column(name = "vat_rate", nullable = false, precision = 5, scale = 2)
    private BigDecimal vatRate;

    @Column(name = "total_ht", nullable = false, precision = 13, scale = 3)
    private BigDecimal totalHt;

    @Column(name = "total_fodec", nullable = false, precision = 13, scale = 3)
    private BigDecimal totalFodec;

    @Column(name = "total_htva", nullable = false, precision = 13, scale = 3)
    private BigDecimal totalHtva;

    @Column(name = "total_vat", nullable = false, precision = 13, scale = 3)
    private BigDecimal totalVat;

    @Column(name = "total_ttc", nullable = false, precision = 13, scale = 3)
    private BigDecimal totalTtc;

    @Column(name = "amount_in_words", length = 500)
    private String amountInWords;

    @Column(length = 2000)
    private String notes;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by_user_id", nullable = false)
    private AppUser createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PlateauGeneralDevis() {
    }

    public PlateauGeneralDevis(
            String devisNumber,
            LocalDate devisDate,
            String sellerAddress,
            String sellerTaxId,
            String sellerRib,
            String clientName,
            String clientTaxId,
            String clientAddress,
            String itemReference,
            String itemDescription,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal fodecRate,
            BigDecimal vatRate,
            BigDecimal totalHt,
            BigDecimal totalFodec,
            BigDecimal totalHtva,
            BigDecimal totalVat,
            BigDecimal totalTtc,
            String amountInWords,
            String notes,
            AppUser createdBy
    ) {
        this.devisNumber = devisNumber;
        this.devisDate = devisDate;
        this.sellerAddress = sellerAddress;
        this.sellerTaxId = sellerTaxId;
        this.sellerRib = sellerRib;
        this.clientName = clientName;
        this.clientTaxId = clientTaxId;
        this.clientAddress = clientAddress;
        this.itemReference = itemReference;
        this.itemDescription = itemDescription;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
        this.fodecRate = fodecRate;
        this.vatRate = vatRate;
        this.totalHt = totalHt;
        this.totalFodec = totalFodec;
        this.totalHtva = totalHtva;
        this.totalVat = totalVat;
        this.totalTtc = totalTtc;
        this.amountInWords = amountInWords;
        this.notes = notes;
        this.createdBy = createdBy;
    }

    void setDevisNumber(String devisNumber) {
        this.devisNumber = devisNumber;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getDevisNumber() { return devisNumber; }
    public LocalDate getDevisDate() { return devisDate; }
    public String getSellerAddress() { return sellerAddress; }
    public String getSellerTaxId() { return sellerTaxId; }
    public String getSellerRib() { return sellerRib; }
    public String getClientName() { return clientName; }
    public String getClientTaxId() { return clientTaxId; }
    public String getClientAddress() { return clientAddress; }
    public String getItemReference() { return itemReference; }
    public String getItemDescription() { return itemDescription; }
    public BigDecimal getQuantity() { return quantity; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public BigDecimal getFodecRate() { return fodecRate; }
    public BigDecimal getVatRate() { return vatRate; }
    public BigDecimal getTotalHt() { return totalHt; }
    public BigDecimal getTotalFodec() { return totalFodec; }
    public BigDecimal getTotalHtva() { return totalHtva; }
    public BigDecimal getTotalVat() { return totalVat; }
    public BigDecimal getTotalTtc() { return totalTtc; }
    public String getAmountInWords() { return amountInWords; }
    public String getNotes() { return notes; }
}
