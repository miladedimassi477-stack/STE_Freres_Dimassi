package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "hrms_worker")
public class HrmsWorker {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "job_title", nullable = false, length = 80)
    private String role;

    @Column(nullable = false, length = 30)
    private String phone;

    @Column(name = "weekly_salary", nullable = false, precision = 13, scale = 3)
    private BigDecimal weeklySalary;

    @Column(name = "created_week", nullable = false)
    private LocalDate createdWeek;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected HrmsWorker() {
    }

    public HrmsWorker(String name, String role, String phone, BigDecimal weeklySalary) {
        this.name = name;
        this.role = role;
        this.phone = phone;
        this.weeklySalary = weeklySalary;
        this.createdWeek = mondayOf(LocalDate.now());
    }

    public void updateProfile(String name, String role, String phone, BigDecimal weeklySalary) {
        this.name = name;
        this.role = role;
        this.phone = phone;
        this.weeklySalary = weeklySalary;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    @PrePersist
    void setCreatedAndUpdatedAt() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    void setUpdatedAt() {
        updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getRole() {
        return role;
    }

    public String getPhone() {
        return phone;
    }

    public BigDecimal getWeeklySalary() {
        return weeklySalary;
    }

    public LocalDate getCreatedWeek() {
        return createdWeek;
    }

    public boolean isActive() {
        return active;
    }

    private static LocalDate mondayOf(LocalDate date) {
        return date.minusDays(date.getDayOfWeek().getValue() - DayOfWeek.MONDAY.getValue());
    }
}
