UPDATE company_money_movement
SET money_pool = 'BUREAU'
WHERE category = 'WORKER_PAYROLL'
  AND direction = 'OUTFLOW'
  AND money_pool <> 'BUREAU';
