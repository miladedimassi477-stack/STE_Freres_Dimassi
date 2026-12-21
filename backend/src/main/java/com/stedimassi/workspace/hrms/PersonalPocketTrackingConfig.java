package com.stedimassi.workspace.hrms;

import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "personal_pocket_tracking_config")
public class PersonalPocketTrackingConfig {
    @Id
    private Integer id;

    @Column(name = "tracking_started_on", nullable = false)
    private LocalDate trackingStartedOn;

    protected PersonalPocketTrackingConfig() {
    }

    public LocalDate getTrackingStartedOn() {
        return trackingStartedOn;
    }
}
