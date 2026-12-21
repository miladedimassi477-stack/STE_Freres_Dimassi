CREATE TABLE IF NOT EXISTS isuzu_document_sequence (
    sequence_month DATE NOT NULL,
    last_number INT NOT NULL DEFAULT 0,
    PRIMARY KEY (sequence_month),
    CONSTRAINT ck_isuzu_document_sequence_positive CHECK (last_number >= 0)
);

CREATE TABLE IF NOT EXISTS isuzu_document_assignment (
    id BIGINT NOT NULL AUTO_INCREMENT,
    document_number VARCHAR(16) NOT NULL,
    document_type VARCHAR(16) NOT NULL,
    sequence_month DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uk_isuzu_document_assignment_number UNIQUE (document_number),
    CONSTRAINT fk_isuzu_document_assignment_month
        FOREIGN KEY (sequence_month) REFERENCES isuzu_document_sequence(sequence_month)
);
