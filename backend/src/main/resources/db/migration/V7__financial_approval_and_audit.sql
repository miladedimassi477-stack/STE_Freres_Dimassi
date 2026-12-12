SET @has_advance_approval_status = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hrms_advance'
    AND COLUMN_NAME = 'approval_status'
);
SET @add_advance_approval_status_sql = IF(
  @has_advance_approval_status = 0,
  'ALTER TABLE hrms_advance ADD COLUMN approval_status VARCHAR(16) NOT NULL DEFAULT ''APPROVED''',
  'SELECT 1'
);
PREPARE add_advance_approval_status_stmt FROM @add_advance_approval_status_sql;
EXECUTE add_advance_approval_status_stmt;
DEALLOCATE PREPARE add_advance_approval_status_stmt;

SET @has_advance_approved_by = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hrms_advance'
    AND COLUMN_NAME = 'approved_by_user_id'
);
SET @add_advance_approved_by_sql = IF(
  @has_advance_approved_by = 0,
  'ALTER TABLE hrms_advance ADD COLUMN approved_by_user_id BIGINT NULL',
  'SELECT 1'
);
PREPARE add_advance_approved_by_stmt FROM @add_advance_approved_by_sql;
EXECUTE add_advance_approved_by_stmt;
DEALLOCATE PREPARE add_advance_approved_by_stmt;

SET @has_advance_approved_at = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hrms_advance'
    AND COLUMN_NAME = 'approved_at'
);
SET @add_advance_approved_at_sql = IF(
  @has_advance_approved_at = 0,
  'ALTER TABLE hrms_advance ADD COLUMN approved_at DATETIME(6) NULL',
  'SELECT 1'
);
PREPARE add_advance_approved_at_stmt FROM @add_advance_approved_at_sql;
EXECUTE add_advance_approved_at_stmt;
DEALLOCATE PREPARE add_advance_approved_at_stmt;

SET @has_advance_review_note = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hrms_advance'
    AND COLUMN_NAME = 'review_note'
);
SET @add_advance_review_note_sql = IF(
  @has_advance_review_note = 0,
  'ALTER TABLE hrms_advance ADD COLUMN review_note VARCHAR(500) NULL',
  'SELECT 1'
);
PREPARE add_advance_review_note_stmt FROM @add_advance_review_note_sql;
EXECUTE add_advance_review_note_stmt;
DEALLOCATE PREPARE add_advance_review_note_stmt;

SET @has_advance_reviewer_fk = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'hrms_advance'
    AND CONSTRAINT_NAME = 'fk_hrms_advance_approved_by'
);
SET @add_advance_reviewer_fk_sql = IF(
  @has_advance_reviewer_fk = 0,
  'ALTER TABLE hrms_advance ADD CONSTRAINT fk_hrms_advance_approved_by FOREIGN KEY (approved_by_user_id) REFERENCES app_user (id)',
  'SELECT 1'
);
PREPARE add_advance_reviewer_fk_stmt FROM @add_advance_reviewer_fk_sql;
EXECUTE add_advance_reviewer_fk_stmt;
DEALLOCATE PREPARE add_advance_reviewer_fk_stmt;

SET @has_movement_approval_status = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_money_movement'
    AND COLUMN_NAME = 'approval_status'
);
SET @add_movement_approval_status_sql = IF(
  @has_movement_approval_status = 0,
  'ALTER TABLE company_money_movement ADD COLUMN approval_status VARCHAR(16) NOT NULL DEFAULT ''APPROVED''',
  'SELECT 1'
);
PREPARE add_movement_approval_status_stmt FROM @add_movement_approval_status_sql;
EXECUTE add_movement_approval_status_stmt;
DEALLOCATE PREPARE add_movement_approval_status_stmt;

SET @has_movement_approved_by = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_money_movement'
    AND COLUMN_NAME = 'approved_by_user_id'
);
SET @add_movement_approved_by_sql = IF(
  @has_movement_approved_by = 0,
  'ALTER TABLE company_money_movement ADD COLUMN approved_by_user_id BIGINT NULL',
  'SELECT 1'
);
PREPARE add_movement_approved_by_stmt FROM @add_movement_approved_by_sql;
EXECUTE add_movement_approved_by_stmt;
DEALLOCATE PREPARE add_movement_approved_by_stmt;

SET @has_movement_approved_at = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_money_movement'
    AND COLUMN_NAME = 'approved_at'
);
SET @add_movement_approved_at_sql = IF(
  @has_movement_approved_at = 0,
  'ALTER TABLE company_money_movement ADD COLUMN approved_at DATETIME(6) NULL',
  'SELECT 1'
);
PREPARE add_movement_approved_at_stmt FROM @add_movement_approved_at_sql;
EXECUTE add_movement_approved_at_stmt;
DEALLOCATE PREPARE add_movement_approved_at_stmt;

SET @has_movement_review_note = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_money_movement'
    AND COLUMN_NAME = 'review_note'
);
SET @add_movement_review_note_sql = IF(
  @has_movement_review_note = 0,
  'ALTER TABLE company_money_movement ADD COLUMN review_note VARCHAR(500) NULL',
  'SELECT 1'
);
PREPARE add_movement_review_note_stmt FROM @add_movement_review_note_sql;
EXECUTE add_movement_review_note_stmt;
DEALLOCATE PREPARE add_movement_review_note_stmt;

SET @has_movement_advance_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_money_movement'
    AND COLUMN_NAME = 'advance_id'
);
SET @add_movement_advance_id_sql = IF(
  @has_movement_advance_id = 0,
  'ALTER TABLE company_money_movement ADD COLUMN advance_id BIGINT NULL',
  'SELECT 1'
);
PREPARE add_movement_advance_id_stmt FROM @add_movement_advance_id_sql;
EXECUTE add_movement_advance_id_stmt;
DEALLOCATE PREPARE add_movement_advance_id_stmt;

SET @has_movement_approver_fk = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'company_money_movement'
    AND CONSTRAINT_NAME = 'fk_money_movement_approved_by'
);
SET @add_movement_approver_fk_sql = IF(
  @has_movement_approver_fk = 0,
  'ALTER TABLE company_money_movement ADD CONSTRAINT fk_money_movement_approved_by FOREIGN KEY (approved_by_user_id) REFERENCES app_user (id)',
  'SELECT 1'
);
PREPARE add_movement_approver_fk_stmt FROM @add_movement_approver_fk_sql;
EXECUTE add_movement_approver_fk_stmt;
DEALLOCATE PREPARE add_movement_approver_fk_stmt;

SET @has_movement_advance_fk = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'company_money_movement'
    AND CONSTRAINT_NAME = 'fk_money_movement_advance'
);
SET @add_movement_advance_fk_sql = IF(
  @has_movement_advance_fk = 0,
  'ALTER TABLE company_money_movement ADD CONSTRAINT fk_money_movement_advance FOREIGN KEY (advance_id) REFERENCES hrms_advance (id)',
  'SELECT 1'
);
PREPARE add_movement_advance_fk_stmt FROM @add_movement_advance_fk_sql;
EXECUTE add_movement_advance_fk_stmt;
DEALLOCATE PREPARE add_movement_advance_fk_stmt;

SET @has_advance_unique_index = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_money_movement'
    AND INDEX_NAME = 'uq_money_movement_advance'
);
SET @add_advance_unique_index_sql = IF(
  @has_advance_unique_index = 0,
  'CREATE UNIQUE INDEX uq_money_movement_advance ON company_money_movement (advance_id)',
  'SELECT 1'
);
PREPARE add_advance_unique_index_stmt FROM @add_advance_unique_index_sql;
EXECUTE add_advance_unique_index_stmt;
DEALLOCATE PREPARE add_advance_unique_index_stmt;

CREATE TABLE IF NOT EXISTS business_audit_log (
  id BIGINT NOT NULL AUTO_INCREMENT,
  entity_type VARCHAR(32) NOT NULL,
  entity_id BIGINT NOT NULL,
  action VARCHAR(24) NOT NULL,
  actor_user_id BIGINT NOT NULL,
  occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  before_data VARCHAR(4000),
  after_data VARCHAR(4000),
  PRIMARY KEY (id),
  INDEX idx_business_audit_entity (entity_type, entity_id, occurred_at, id),
  CONSTRAINT fk_business_audit_actor FOREIGN KEY (actor_user_id) REFERENCES app_user (id)
);

INSERT INTO business_audit_log
  (entity_type, entity_id, action, actor_user_id, occurred_at, after_data)
SELECT 'MONEY_MOVEMENT', id, 'CREATED', created_by_user_id, created_at,
       JSON_OBJECT('direction', direction, 'category', category, 'amount', amount,
                   'occurredOn', occurred_on, 'description', description)
FROM company_money_movement;

INSERT INTO business_audit_log
  (entity_type, entity_id, action, actor_user_id, occurred_at, after_data)
SELECT 'ADVANCE', id, 'CREATED', recorded_by_user_id, created_at,
       JSON_OBJECT('workerId', worker_id, 'amount', amount, 'remainingBalance', remaining_balance,
                   'issuedOn', issued_on, 'note', note)
FROM hrms_advance;

INSERT INTO business_audit_log
  (entity_type, entity_id, action, actor_user_id, occurred_at, after_data)
SELECT 'PAYROLL', id, 'SETTLED', paid_by_user_id, created_at,
       JSON_OBJECT('workerId', worker_id, 'workerName', worker_name, 'weekStart', week_start,
                   'earnedPay', earned_pay, 'advanceDeduction', advance_deduction,
                   'cashPaid', cash_paid, 'paidOn', paid_on)
FROM hrms_payroll_settlement;
