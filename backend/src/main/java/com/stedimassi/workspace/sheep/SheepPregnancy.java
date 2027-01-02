package com.stedimassi.workspace.sheep;

import java.time.Instant;
import java.time.LocalDate;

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
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "sheep_pregnancy")
public class SheepPregnancy {
    public enum Status {
        PREGNANT,
        DELIVERED,
        NOT_PREGNANT,
        LOST
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sheep_id", nullable = false)
    private Sheep sheep;

    @Column(name = "mated_on", nullable = false)
    private LocalDate matedOn;

    @Column(name = "expected_delivery_on", nullable = false)
    private LocalDate expectedDeliveryOn;

    @Column(name = "ram_tag", length = 80)
    private String ramTag;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status;

    @Column(name = "lambed_on")
    private LocalDate lambedOn;

    @Column(name = "lamb_count")
    private Short lambCount;

    @Column(columnDefinition = "text")
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SheepPregnancy() {
    }

    public SheepPregnancy(
            Sheep sheep,
            LocalDate matedOn,
            LocalDate expectedDeliveryOn,
            String ramTag,
            Status status,
            LocalDate lambedOn,
            Short lambCount,
            String notes
    ) {
        this.sheep = sheep;
        update(matedOn, expectedDeliveryOn, ramTag, status, lambedOn, lambCount, notes);
    }

    public void update(
            LocalDate matedOn,
            LocalDate expectedDeliveryOn,
            String ramTag,
            Status status,
            LocalDate lambedOn,
            Short lambCount,
            String notes
    ) {
        this.matedOn = matedOn;
        this.expectedDeliveryOn = expectedDeliveryOn;
        this.ramTag = ramTag;
        this.status = status;
        this.lambedOn = lambedOn;
        this.lambCount = lambCount;
        this.notes = notes;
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

    public Long getId() {
        return id;
    }

    public Sheep getSheep() {
        return sheep;
    }

    public LocalDate getMatedOn() {
        return matedOn;
    }

    public LocalDate getExpectedDeliveryOn() {
        return expectedDeliveryOn;
    }

    public String getRamTag() {
        return ramTag;
    }

    public Status getStatus() {
        return status;
    }

    public LocalDate getLambedOn() {
        return lambedOn;
    }

    public Short getLambCount() {
        return lambCount;
    }

    public String getNotes() {
        return notes;
    }
}
