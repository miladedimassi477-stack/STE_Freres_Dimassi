package com.stedimassi.workspace.sheep;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "sheep")
public class Sheep {
    public enum Sex {
        EWE,
        RAM,
        LAMB
    }

    public enum LifeStatus {
        ACTIVE,
        SOLD,
        DECEASED
    }

    public enum HealthStatus {
        GOOD,
        WATCH,
        TREATMENT,
        QUARANTINE
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tag_number", nullable = false, unique = true, length = 40)
    private String tagNumber;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, length = 100)
    private String breed;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private Sex sex;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(name = "acquired_on")
    private LocalDate acquiredOn;

    @Column(name = "weight_kg", precision = 8, scale = 3)
    private BigDecimal weightKg;

    @Enumerated(EnumType.STRING)
    @Column(name = "life_status", nullable = false, length = 16)
    private LifeStatus lifeStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "health_status", nullable = false, length = 16)
    private HealthStatus healthStatus;

    @Column(name = "health_notes", columnDefinition = "text")
    private String healthNotes;

    @Column(columnDefinition = "text")
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Sheep() {
    }

    public Sheep(
            String tagNumber,
            String name,
            String breed,
            Sex sex,
            LocalDate birthDate,
            LocalDate acquiredOn,
            BigDecimal weightKg,
            LifeStatus lifeStatus,
            HealthStatus healthStatus,
            String healthNotes,
            String notes
    ) {
        update(tagNumber, name, breed, sex, birthDate, acquiredOn, weightKg, lifeStatus, healthStatus, healthNotes, notes);
    }

    public void update(
            String tagNumber,
            String name,
            String breed,
            Sex sex,
            LocalDate birthDate,
            LocalDate acquiredOn,
            BigDecimal weightKg,
            LifeStatus lifeStatus,
            HealthStatus healthStatus,
            String healthNotes,
            String notes
    ) {
        this.tagNumber = tagNumber;
        this.name = name;
        this.breed = breed;
        this.sex = sex;
        this.birthDate = birthDate;
        this.acquiredOn = acquiredOn;
        this.weightKg = weightKg;
        this.lifeStatus = lifeStatus;
        this.healthStatus = healthStatus;
        this.healthNotes = healthNotes;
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

    public String getTagNumber() {
        return tagNumber;
    }

    public String getName() {
        return name;
    }

    public String getBreed() {
        return breed;
    }

    public Sex getSex() {
        return sex;
    }

    public LocalDate getBirthDate() {
        return birthDate;
    }

    public LocalDate getAcquiredOn() {
        return acquiredOn;
    }

    public BigDecimal getWeightKg() {
        return weightKg;
    }

    public LifeStatus getLifeStatus() {
        return lifeStatus;
    }

    public HealthStatus getHealthStatus() {
        return healthStatus;
    }

    public String getHealthNotes() {
        return healthNotes;
    }

    public String getNotes() {
        return notes;
    }
}
