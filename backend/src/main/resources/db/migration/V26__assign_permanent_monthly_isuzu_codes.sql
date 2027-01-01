ALTER TABLE isuzu_vehicle
    ADD COLUMN document_number VARCHAR(32) NULL;

CREATE TEMPORARY TABLE isuzu_vehicle_code_backfill AS
SELECT
    ranked.id,
    ranked.sequence_month,
    ranked.vehicle_number,
    GREATEST(
        COALESCE(seq.last_number, 0),
        COALESCE(assignments.last_number, 0)
    ) AS previous_number
FROM (
    SELECT
        id,
        STR_TO_DATE(DATE_FORMAT(created_at, '%Y-%m-01'), '%Y-%m-%d') AS sequence_month,
        ROW_NUMBER() OVER (
            PARTITION BY DATE_FORMAT(created_at, '%Y-%m')
            ORDER BY created_at, id
        ) AS vehicle_number
    FROM isuzu_vehicle
) ranked
LEFT JOIN isuzu_document_sequence seq
    ON seq.sequence_month = ranked.sequence_month
LEFT JOIN (
    SELECT
        sequence_month,
        MAX(CAST(SUBSTRING(document_number, 7) AS UNSIGNED)) AS last_number
    FROM isuzu_document_assignment
    GROUP BY sequence_month
) assignments
    ON assignments.sequence_month = ranked.sequence_month;

UPDATE isuzu_vehicle vehicle
JOIN isuzu_vehicle_code_backfill backfill ON backfill.id = vehicle.id
SET vehicle.document_number = CONCAT(
    DATE_FORMAT(backfill.sequence_month, '%Y%m'),
    LPAD(backfill.previous_number + backfill.vehicle_number, 2, '0')
);

INSERT INTO isuzu_document_sequence (sequence_month, last_number)
SELECT
    sequence_month,
    MAX(previous_number + vehicle_number)
FROM isuzu_vehicle_code_backfill
GROUP BY sequence_month
ON DUPLICATE KEY UPDATE
    last_number = GREATEST(last_number, VALUES(last_number));

ALTER TABLE isuzu_vehicle
    MODIFY COLUMN document_number VARCHAR(32) NOT NULL,
    ADD CONSTRAINT uk_isuzu_vehicle_document_number UNIQUE (document_number);

DROP TEMPORARY TABLE isuzu_vehicle_code_backfill;
