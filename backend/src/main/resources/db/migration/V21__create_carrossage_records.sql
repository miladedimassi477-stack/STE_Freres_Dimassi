CREATE TABLE carrossage_record (
    id BIGINT NOT NULL AUTO_INCREMENT,
    document_number VARCHAR(24) NULL,
    status VARCHAR(16) NOT NULL,
    builder_name VARCHAR(512) NOT NULL,
    owner_name VARCHAR(512) NOT NULL,
    vin VARCHAR(64) NOT NULL,
    registration VARCHAR(32) NOT NULL,
    document_date DATE NULL,
    fields_json LONGTEXT NOT NULL,
    recorded_by_user_id BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    printed_at TIMESTAMP NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_carrossage_document_number (document_number),
    KEY idx_carrossage_updated_at (updated_at),
    KEY idx_carrossage_vin (vin),
    CONSTRAINT fk_carrossage_recorded_by
        FOREIGN KEY (recorded_by_user_id) REFERENCES app_user (id)
);

CREATE TABLE carrossage_settings (
    id TINYINT NOT NULL,
    builder_name VARCHAR(512) NOT NULL,
    builder_address VARCHAR(512) NOT NULL,
    builder_phone VARCHAR(120) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT chk_carrossage_settings_singleton CHECK (id = 1)
);

INSERT INTO carrossage_settings (id, builder_name, builder_address, builder_phone)
VALUES (1, 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE', '', '');
