SET @has_tonnage = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'isuzu_vehicle'
    AND COLUMN_NAME = 'tonnage'
);
SET @add_tonnage_sql = IF(
  @has_tonnage = 0,
  'ALTER TABLE isuzu_vehicle ADD COLUMN tonnage DECIMAL(10,3) NULL',
  'SELECT 1'
);
PREPARE add_tonnage_stmt FROM @add_tonnage_sql;
EXECUTE add_tonnage_stmt;
DEALLOCATE PREPARE add_tonnage_stmt;

SET @has_vehicle_type = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'isuzu_vehicle'
    AND COLUMN_NAME = 'vehicle_type'
);
SET @add_vehicle_type_sql = IF(
  @has_vehicle_type = 0,
  'ALTER TABLE isuzu_vehicle ADD COLUMN vehicle_type VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE add_vehicle_type_stmt FROM @add_vehicle_type_sql;
EXECUTE add_vehicle_type_stmt;
DEALLOCATE PREPARE add_vehicle_type_stmt;

SET @has_tonnage_check = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'isuzu_vehicle'
    AND CONSTRAINT_NAME = 'chk_isuzu_vehicle_tonnage'
);
SET @add_tonnage_check_sql = IF(
  @has_tonnage_check = 0,
  'ALTER TABLE isuzu_vehicle ADD CONSTRAINT chk_isuzu_vehicle_tonnage CHECK (tonnage IS NULL OR tonnage > 0)',
  'SELECT 1'
);
PREPARE add_tonnage_check_stmt FROM @add_tonnage_check_sql;
EXECUTE add_tonnage_check_stmt;
DEALLOCATE PREPARE add_tonnage_check_stmt;
