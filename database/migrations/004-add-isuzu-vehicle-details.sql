USE ste_dimassi;

ALTER TABLE isuzu_vehicle
  ADD COLUMN tonnage DECIMAL(10,3) NULL,
  ADD COLUMN vehicle_type VARCHAR(100) NULL,
  ADD CONSTRAINT chk_isuzu_vehicle_tonnage CHECK (tonnage IS NULL OR tonnage > 0);
