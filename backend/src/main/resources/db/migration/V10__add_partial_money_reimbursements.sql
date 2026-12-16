CREATE TABLE IF NOT EXISTS company_money_reimbursement (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_user_id BIGINT NOT NULL,
  amount DECIMAL(13, 3) NOT NULL,
  reimbursed_on DATE NOT NULL,
  reimbursed_by_user_id BIGINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_money_reimbursement_member_date (member_user_id, reimbursed_on),
  INDEX idx_money_reimbursement_date (reimbursed_on),
  CONSTRAINT fk_money_reimbursement_member
    FOREIGN KEY (member_user_id) REFERENCES app_user (id),
  CONSTRAINT fk_money_reimbursement_actor
    FOREIGN KEY (reimbursed_by_user_id) REFERENCES app_user (id)
);

INSERT INTO company_money_reimbursement
  (member_user_id, amount, reimbursed_on, reimbursed_by_user_id)
SELECT created_by_user_id,
       SUM(amount),
       reimbursed_on,
       COALESCE(reimbursed_by_user_id, created_by_user_id)
FROM company_money_movement
WHERE direction = 'OUTFLOW'
  AND reimbursed_on IS NOT NULL
GROUP BY created_by_user_id,
         reimbursed_on,
         COALESCE(reimbursed_by_user_id, created_by_user_id);
