CREATE TABLE company_loan (
  id BIGINT NOT NULL AUTO_INCREMENT,
  lender_name VARCHAR(120) NOT NULL,
  principal_amount DECIMAL(13,3) NOT NULL,
  borrowed_on DATE NOT NULL,
  note VARCHAR(300),
  recorded_by_user_id BIGINT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  version BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  INDEX idx_company_loan_borrowed_on (borrowed_on, id),
  CONSTRAINT chk_company_loan_principal_positive CHECK (principal_amount > 0),
  CONSTRAINT fk_company_loan_recorded_by
    FOREIGN KEY (recorded_by_user_id) REFERENCES app_user (id)
);

CREATE TABLE company_loan_payment (
  id BIGINT NOT NULL AUTO_INCREMENT,
  loan_id BIGINT NOT NULL,
  amount DECIMAL(13,3) NOT NULL,
  paid_on DATE NOT NULL,
  note VARCHAR(300),
  recorded_by_user_id BIGINT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  INDEX idx_company_loan_payment_loan_date (loan_id, paid_on, id),
  INDEX idx_company_loan_payment_paid_on (paid_on, id),
  CONSTRAINT chk_company_loan_payment_positive CHECK (amount > 0),
  CONSTRAINT fk_company_loan_payment_loan
    FOREIGN KEY (loan_id) REFERENCES company_loan (id),
  CONSTRAINT fk_company_loan_payment_recorded_by
    FOREIGN KEY (recorded_by_user_id) REFERENCES app_user (id)
);
