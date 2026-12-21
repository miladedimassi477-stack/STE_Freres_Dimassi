ALTER TABLE company_money_movement
    ADD COLUMN bank_payment_method VARCHAR(16) NULL;

UPDATE company_money_movement
SET bank_payment_method = 'ESPECES'
WHERE money_pool = 'BANK'
  AND direction = 'OUTFLOW'
  AND category = 'BANK_WITHDRAWAL'
  AND bank_payment_method IS NULL;
