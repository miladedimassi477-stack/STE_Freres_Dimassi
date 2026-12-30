ALTER TABLE isuzu_vehicle
    ADD COLUMN document_code VARCHAR(32) NULL;

UPDATE isuzu_vehicle
SET document_code = CONCAT('ISZ-', LPAD(id, 6, '0'))
WHERE document_code IS NULL;

ALTER TABLE isuzu_vehicle
    MODIFY COLUMN document_code VARCHAR(32) NOT NULL,
    ADD CONSTRAINT uk_isuzu_vehicle_document_code UNIQUE (document_code);
