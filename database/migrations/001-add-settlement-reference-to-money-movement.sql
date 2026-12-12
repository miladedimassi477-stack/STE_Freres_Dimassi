USE ste_dimassi;

SET @has_settlement_id = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'company_money_movement'
    AND COLUMN_NAME = 'settlement_id'
);

SET @add_settlement_id_sql = IF(
  @has_settlement_id = 0,
  'ALTER TABLE company_money_movement ADD COLUMN settlement_id BIGINT NULL',
  'SELECT 1'
);
PREPARE add_settlement_id_stmt FROM @add_settlement_id_sql;
EXECUTE add_settlement_id_stmt;
DEALLOCATE PREPARE add_settlement_id_stmt;

SET @has_settlement_fk = (
  SELECT COUNT(*)
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'company_money_movement'
    AND CONSTRAINT_NAME = 'fk_money_movement_settlement'
);

SET @add_settlement_fk_sql = IF(
  @has_settlement_fk = 0,
  'ALTER TABLE company_money_movement ADD CONSTRAINT fk_money_movement_settlement FOREIGN KEY (settlement_id) REFERENCES hrms_payroll_settlement (id)',
  'SELECT 1'
);
PREPARE add_settlement_fk_stmt FROM @add_settlement_fk_sql;
EXECUTE add_settlement_fk_stmt;
DEALLOCATE PREPARE add_settlement_fk_stmt;
