USE ste_dimassi;

CREATE TABLE IF NOT EXISTS isuzu_check (
  id BIGINT NOT NULL AUTO_INCREMENT,
  check_number VARCHAR(80) NOT NULL,
  bank_name VARCHAR(100) NOT NULL,
  received_on DATE NOT NULL,
  amount DECIMAL(13,3) NOT NULL,
  recorded_by_user_id BIGINT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_isuzu_check_number UNIQUE (check_number),
  INDEX idx_isuzu_check_received_on (received_on, id),
  CONSTRAINT chk_isuzu_check_amount CHECK (amount > 0),
  CONSTRAINT fk_isuzu_check_user FOREIGN KEY (recorded_by_user_id) REFERENCES app_user (id)
);

CREATE TABLE IF NOT EXISTS isuzu_vehicle (
  id BIGINT NOT NULL AUTO_INCREMENT,
  reference VARCHAR(80) NOT NULL,
  description VARCHAR(160),
  amount_due DECIMAL(13,3) NOT NULL,
  status VARCHAR(16) NOT NULL,
  created_on DATE NOT NULL,
  delivered_on DATE,
  delivery_driver VARCHAR(100),
  check_id BIGINT,
  created_by_user_id BIGINT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_isuzu_vehicle_reference UNIQUE (reference),
  INDEX idx_isuzu_vehicle_status_created (status, created_on, id),
  INDEX idx_isuzu_vehicle_check (check_id),
  CONSTRAINT chk_isuzu_vehicle_amount CHECK (amount_due > 0),
  CONSTRAINT chk_isuzu_vehicle_status CHECK (status IN ('IN_YARD', 'DELIVERED', 'PAID')),
  CONSTRAINT fk_isuzu_vehicle_check FOREIGN KEY (check_id) REFERENCES isuzu_check (id),
  CONSTRAINT fk_isuzu_vehicle_user FOREIGN KEY (created_by_user_id) REFERENCES app_user (id)
);
