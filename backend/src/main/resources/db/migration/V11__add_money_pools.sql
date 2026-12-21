ALTER TABLE company_money_movement
  ADD COLUMN money_pool VARCHAR(8) NOT NULL DEFAULT 'BUREAU';

CREATE INDEX idx_money_movement_pool_date
  ON company_money_movement (money_pool, occurred_on, direction);
