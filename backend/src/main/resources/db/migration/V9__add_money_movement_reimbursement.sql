ALTER TABLE company_money_movement
  ADD COLUMN reimbursed_on DATE NULL,
  ADD COLUMN reimbursed_by_user_id BIGINT NULL,
  ADD CONSTRAINT fk_money_movement_reimbursed_by
    FOREIGN KEY (reimbursed_by_user_id) REFERENCES app_user (id);
