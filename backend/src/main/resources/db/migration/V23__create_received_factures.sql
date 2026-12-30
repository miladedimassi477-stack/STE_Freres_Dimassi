CREATE TABLE received_facture (
    id BIGINT NOT NULL AUTO_INCREMENT,
    supplier_name VARCHAR(120),
    facture_date DATE,
    total_amount DECIMAL(13,3) NOT NULL,
    description VARCHAR(1000),
    image_key VARCHAR(100) NOT NULL,
    recorded_by_user_id BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    INDEX idx_received_facture_date (facture_date, id),
    CONSTRAINT chk_received_facture_amount CHECK (total_amount > 0),
    CONSTRAINT uk_received_facture_image_key UNIQUE (image_key),
    CONSTRAINT fk_received_facture_user FOREIGN KEY (recorded_by_user_id) REFERENCES app_user (id)
);

CREATE TABLE received_facture_payment (
    id BIGINT NOT NULL AUTO_INCREMENT,
    facture_id BIGINT NOT NULL,
    amount DECIMAL(13,3) NOT NULL,
    paid_on DATE NOT NULL,
    note VARCHAR(300),
    recorded_by_user_id BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    INDEX idx_received_facture_payment_date (facture_id, paid_on, id),
    CONSTRAINT chk_received_facture_payment_amount CHECK (amount > 0),
    CONSTRAINT fk_received_facture_payment_facture FOREIGN KEY (facture_id)
        REFERENCES received_facture (id) ON DELETE CASCADE,
    CONSTRAINT fk_received_facture_payment_user FOREIGN KEY (recorded_by_user_id) REFERENCES app_user (id)
);
