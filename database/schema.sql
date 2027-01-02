CREATE DATABASE IF NOT EXISTS ste_dimassi_prod
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ste_dimassi_prod;

CREATE TABLE IF NOT EXISTS app_user (
  id BIGINT NOT NULL AUTO_INCREMENT,
  display_name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(60) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_app_user_email UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS hrms_worker (
  id BIGINT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  job_title VARCHAR(80) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  weekly_salary DECIMAL(13,3) NOT NULL,
  created_week DATE NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS hrms_attendance (
  id BIGINT NOT NULL AUTO_INCREMENT,
  worker_id BIGINT NOT NULL,
  work_date DATE NOT NULL,
  status VARCHAR(16) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_hrms_attendance_worker_date UNIQUE (worker_id, work_date),
  CONSTRAINT fk_hrms_attendance_worker FOREIGN KEY (worker_id) REFERENCES hrms_worker (id)
);

CREATE TABLE IF NOT EXISTS hrms_advance (
  id BIGINT NOT NULL AUTO_INCREMENT,
  worker_id BIGINT NOT NULL,
  issued_on DATE NOT NULL,
  amount DECIMAL(13,3) NOT NULL,
  remaining_balance DECIMAL(13,3) NOT NULL,
  note VARCHAR(160),
  recorded_by_user_id BIGINT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  version BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  INDEX idx_hrms_advance_worker_date (worker_id, issued_on, id),
  CONSTRAINT fk_hrms_advance_worker FOREIGN KEY (worker_id) REFERENCES hrms_worker (id),
  CONSTRAINT fk_hrms_advance_user FOREIGN KEY (recorded_by_user_id) REFERENCES app_user (id)
);

CREATE TABLE IF NOT EXISTS hrms_payroll_settlement (
  id BIGINT NOT NULL AUTO_INCREMENT,
  worker_id BIGINT NOT NULL,
  worker_name VARCHAR(100) NOT NULL,
  week_start DATE NOT NULL,
  paid_on DATE NOT NULL,
  weekly_salary DECIMAL(13,3) NOT NULL,
  days_worked DECIMAL(4,1) NOT NULL,
  earned_pay DECIMAL(13,3) NOT NULL,
  advance_deduction DECIMAL(13,3) NOT NULL,
  cash_paid DECIMAL(13,3) NOT NULL,
  advance_balance_carried DECIMAL(13,3) NOT NULL,
  paid_by_user_id BIGINT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_hrms_payroll_worker_week UNIQUE (worker_id, week_start),
  CONSTRAINT fk_hrms_payroll_worker FOREIGN KEY (worker_id) REFERENCES hrms_worker (id),
  CONSTRAINT fk_hrms_payroll_user FOREIGN KEY (paid_by_user_id) REFERENCES app_user (id)
);

CREATE TABLE IF NOT EXISTS hrms_payroll_deduction (
  id BIGINT NOT NULL AUTO_INCREMENT,
  settlement_id BIGINT NOT NULL,
  advance_id BIGINT NOT NULL,
  advance_date DATE NOT NULL,
  original_amount DECIMAL(13,3) NOT NULL,
  balance_before DECIMAL(13,3) NOT NULL,
  amount_deducted DECIMAL(13,3) NOT NULL,
  balance_after DECIMAL(13,3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_hrms_deduction_settlement_advance UNIQUE (settlement_id, advance_id),
  CONSTRAINT fk_hrms_deduction_settlement FOREIGN KEY (settlement_id)
    REFERENCES hrms_payroll_settlement (id),
  CONSTRAINT fk_hrms_deduction_advance FOREIGN KEY (advance_id) REFERENCES hrms_advance (id)
);

CREATE TABLE IF NOT EXISTS company_money_movement (
  id BIGINT NOT NULL AUTO_INCREMENT,
  direction VARCHAR(8) NOT NULL,
  category VARCHAR(50) NOT NULL,
  worker_id BIGINT,
  settlement_id BIGINT,
  amount DECIMAL(13,3) NOT NULL,
  occurred_on DATE NOT NULL,
  description VARCHAR(160),
  created_by_user_id BIGINT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  INDEX idx_money_movement_date_category (occurred_on, category),
  CONSTRAINT fk_money_movement_worker FOREIGN KEY (worker_id) REFERENCES hrms_worker (id),
  CONSTRAINT fk_money_movement_settlement FOREIGN KEY (settlement_id)
    REFERENCES hrms_payroll_settlement (id),
  CONSTRAINT fk_money_movement_user FOREIGN KEY (created_by_user_id) REFERENCES app_user (id)
);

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
  tonnage DECIMAL(10,3),
  vehicle_type VARCHAR(100),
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
  CONSTRAINT chk_isuzu_vehicle_tonnage CHECK (tonnage IS NULL OR tonnage > 0),
  CONSTRAINT chk_isuzu_vehicle_status CHECK (status IN ('IN_YARD', 'DELIVERED', 'PAID')),
  CONSTRAINT fk_isuzu_vehicle_check FOREIGN KEY (check_id) REFERENCES isuzu_check (id),
  CONSTRAINT fk_isuzu_vehicle_user FOREIGN KEY (created_by_user_id) REFERENCES app_user (id)
);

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

CREATE TABLE IF NOT EXISTS product_gallery_folder (
  id BIGINT NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(2000),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  INDEX idx_product_gallery_folder_updated (updated_at, id)
);

CREATE TABLE IF NOT EXISTS product_gallery_photo (
  id BIGINT NOT NULL AUTO_INCREMENT,
  folder_id BIGINT NOT NULL,
  title VARCHAR(160) NOT NULL,
  description VARCHAR(2000),
  image_key VARCHAR(100) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  INDEX idx_product_gallery_photo_folder (folder_id, created_at, id),
  CONSTRAINT uk_product_gallery_photo_image_key UNIQUE (image_key),
  CONSTRAINT fk_product_gallery_photo_folder FOREIGN KEY (folder_id)
    REFERENCES product_gallery_folder (id) ON DELETE CASCADE
);
