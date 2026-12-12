USE ste_dimassi;

SET @has_created_week = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'hrms_worker'
    AND COLUMN_NAME = 'created_week'
);

SET @add_created_week_sql = IF(
  @has_created_week = 0,
  'ALTER TABLE hrms_worker ADD COLUMN created_week DATE NULL',
  'SELECT 1'
);
PREPARE add_created_week_stmt FROM @add_created_week_sql;
EXECUTE add_created_week_stmt;
DEALLOCATE PREPARE add_created_week_stmt;

UPDATE hrms_worker
SET created_week = DATE_SUB(DATE(created_at), INTERVAL WEEKDAY(created_at) DAY)
WHERE created_week IS NULL;

ALTER TABLE hrms_worker
  MODIFY COLUMN created_week DATE NOT NULL;
