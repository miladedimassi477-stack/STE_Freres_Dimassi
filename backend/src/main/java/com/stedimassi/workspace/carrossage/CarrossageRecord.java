package com.stedimassi.workspace.carrossage;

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
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "carrossage_record")
public class CarrossageRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "document_number", length = 24, unique = true)
    private String documentNumber;

    @Column(nullable = false, length = 16)
    private String status;

    @Column(name = "builder_name", nullable = false, length = 512)
    private String builderName;

    @Column(name = "owner_name", nullable = false, length = 512)
    private String ownerName;

    @Column(nullable = false, length = 64)
    private String vin;

    @Column(nullable = false, length = 32)
    private String registration;

    @Column(name = "document_date")
    private LocalDate documentDate;

    @Column(name = "fields_json", nullable = false, columnDefinition = "longtext")
    private String fieldsJson;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recorded_by_user_id", nullable = false)
    private AppUser recordedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "printed_at")
    private Instant printedAt;

    protected CarrossageRecord() {
    }

    public CarrossageRecord(
            String status,
            String builderName,
            String ownerName,
            String vin,
            String registration,
            LocalDate documentDate,
            String fieldsJson,
            AppUser recordedBy
    ) {
        updateFields(status, builderName, ownerName, vin, registration, documentDate, fieldsJson);
        this.recordedBy = recordedBy;
    }

    @PrePersist
    void setCreatedAt() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void setUpdatedAt() {
        updatedAt = Instant.now();
    }

    public void assignDocumentNumber() {
        if (documentNumber == null && id != null) {
            documentNumber = "CB-" + String.format("%08d", id);
        }
    }

    public void updateFields(
            String status,
            String builderName,
            String ownerName,
            String vin,
            String registration,
            LocalDate documentDate,
            String fieldsJson
    ) {
        if ("DRAFT".equals(status)) {
            printedAt = null;
        }
        this.status = status;
        this.builderName = builderName;
        this.ownerName = ownerName;
        this.vin = vin;
        this.registration = registration;
        this.documentDate = documentDate;
        this.fieldsJson = fieldsJson;
    }

    public void markPrinted() {
        status = "FINAL";
        printedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getDocumentNumber() {
        return documentNumber;
    }

    public String getStatus() {
        return status;
    }

    public String getBuilderName() {
        return builderName;
    }

    public String getOwnerName() {
        return ownerName;
    }

    public String getVin() {
        return vin;
    }

    public String getRegistration() {
        return registration;
    }

    public LocalDate getDocumentDate() {
        return documentDate;
    }

    public String getFieldsJson() {
        return fieldsJson;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Instant getPrintedAt() {
        return printedAt;
    }
}
