ALTER TABLE app_user
  ADD COLUMN user_role VARCHAR(16) NOT NULL DEFAULT 'USER';

CREATE TABLE historical_spending_state (
  id BIGINT NOT NULL,
  closed BOOLEAN NOT NULL DEFAULT FALSE,
  settlement_amount DECIMAL(13,3) NOT NULL DEFAULT 0,
  settled_member_user_id BIGINT NULL,
  settled_on DATE NULL,
  settled_by_user_id BIGINT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_historical_spending_member
    FOREIGN KEY (settled_member_user_id) REFERENCES app_user (id),
  CONSTRAINT fk_historical_spending_admin
    FOREIGN KEY (settled_by_user_id) REFERENCES app_user (id)
);

INSERT INTO historical_spending_state (id, closed, settlement_amount)
VALUES (1, FALSE, 0);
