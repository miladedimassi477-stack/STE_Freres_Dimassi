UPDATE company_money_movement
SET money_pool = 'BANK',
    category = 'BANK_CHEQUE'
WHERE category = 'ISUZU_CHECK'
  AND direction = 'INFLOW';
