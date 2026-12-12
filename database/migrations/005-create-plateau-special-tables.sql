USE ste_dimassi;

CREATE TABLE IF NOT EXISTS plateau_carrier (
  id BIGINT NOT NULL AUTO_INCREMENT,
  reference VARCHAR(40) NOT NULL,
  client_name VARCHAR(120) NOT NULL,
  client_phone VARCHAR(40),
  destination VARCHAR(160),
  length_m DECIMAL(8,3),
  width_m DECIMAL(8,3) NOT NULL,
  height_m DECIMAL(8,3) NOT NULL,
  amount_due DECIMAL(13,3) NOT NULL,
  desired_delivery_on DATE,
  description VARCHAR(2000) NOT NULL,
  status VARCHAR(24) NOT NULL,
  created_on DATE NOT NULL,
  delivered_on DATE,
  paid_on DATE,
  payment_method VARCHAR(24),
  payment_reference VARCHAR(80),
  invoice_number VARCHAR(64),
  created_by_user_id BIGINT NOT NULL,
  paid_by_user_id BIGINT,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_plateau_carrier_reference UNIQUE (reference),
  CONSTRAINT uk_plateau_carrier_invoice_number UNIQUE (invoice_number),
  INDEX idx_plateau_carrier_status_created (status, created_on, id),
  CONSTRAINT chk_plateau_carrier_dimensions CHECK (
    (length_m IS NULL OR length_m > 0) AND width_m > 0 AND height_m > 0
  ),
  CONSTRAINT chk_plateau_carrier_amount CHECK (amount_due > 0),
  CONSTRAINT chk_plateau_carrier_status CHECK (
    status IN ('IN_PROGRESS', 'DELIVERED', 'PAID')
  ),
  CONSTRAINT fk_plateau_carrier_created_user FOREIGN KEY (created_by_user_id)
    REFERENCES app_user (id),
  CONSTRAINT fk_plateau_carrier_paid_user FOREIGN KEY (paid_by_user_id)
    REFERENCES app_user (id)
);

CREATE TABLE IF NOT EXISTS plateau_general_devis (
  id BIGINT NOT NULL AUTO_INCREMENT,
  devis_number VARCHAR(64) NOT NULL,
  devis_date DATE NOT NULL,
  seller_address VARCHAR(200) NOT NULL,
  seller_tax_id VARCHAR(80),
  seller_rib VARCHAR(80),
  client_name VARCHAR(120) NOT NULL,
  client_tax_id VARCHAR(80),
  client_address VARCHAR(240),
  item_reference VARCHAR(80),
  item_description VARCHAR(2000) NOT NULL,
  quantity DECIMAL(13,3) NOT NULL,
  unit_price DECIMAL(13,3) NOT NULL,
  fodec_rate DECIMAL(5,2) NOT NULL,
  vat_rate DECIMAL(5,2) NOT NULL,
  total_ht DECIMAL(13,3) NOT NULL,
  total_fodec DECIMAL(13,3) NOT NULL,
  total_htva DECIMAL(13,3) NOT NULL,
  total_vat DECIMAL(13,3) NOT NULL,
  total_ttc DECIMAL(13,3) NOT NULL,
  amount_in_words VARCHAR(500),
  notes VARCHAR(2000),
  created_by_user_id BIGINT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_plateau_general_devis_number UNIQUE (devis_number),
  INDEX idx_plateau_general_devis_date (devis_date, id),
  CONSTRAINT chk_plateau_general_devis_amounts CHECK (
    quantity > 0 AND unit_price >= 0 AND total_ht >= 0 AND total_fodec >= 0
    AND total_htva >= 0 AND total_vat >= 0 AND total_ttc >= 0
  ),
  CONSTRAINT chk_plateau_general_devis_rates CHECK (
    fodec_rate BETWEEN 0 AND 100 AND vat_rate BETWEEN 0 AND 100
  ),
  CONSTRAINT fk_plateau_general_devis_user FOREIGN KEY (created_by_user_id)
    REFERENCES app_user (id)
);
