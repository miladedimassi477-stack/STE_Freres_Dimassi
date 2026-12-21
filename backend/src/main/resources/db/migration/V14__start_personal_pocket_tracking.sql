CREATE TABLE personal_pocket_tracking_config (
  id INT NOT NULL,
  tracking_started_on DATE NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT chk_personal_pocket_tracking_config_singleton CHECK (id = 1)
);

INSERT INTO personal_pocket_tracking_config (id, tracking_started_on)
VALUES (1, CURRENT_DATE);
