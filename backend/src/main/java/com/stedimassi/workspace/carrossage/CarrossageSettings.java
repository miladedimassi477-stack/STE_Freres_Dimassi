package com.stedimassi.workspace.carrossage;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "carrossage_settings")
public class CarrossageSettings {
    @Id
    private Integer id;

    @Column(name = "builder_name", nullable = false, length = 512)
    private String builderName;

    @Column(name = "builder_address", nullable = false, length = 512)
    private String builderAddress;

    @Column(name = "builder_phone", nullable = false, length = 120)
    private String builderPhone;

    protected CarrossageSettings() {
    }

    public void update(String name, String address, String phone) {
        builderName = name;
        builderAddress = address;
        builderPhone = phone;
    }

    public String getBuilderName() {
        return builderName;
    }

    public String getBuilderAddress() {
        return builderAddress;
    }

    public String getBuilderPhone() {
        return builderPhone;
    }
}
