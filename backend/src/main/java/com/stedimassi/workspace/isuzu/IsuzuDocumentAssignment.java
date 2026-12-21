package com.stedimassi.workspace.isuzu;

import java.time.Instant;
import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "isuzu_document_assignment")
public class IsuzuDocumentAssignment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "document_number", nullable = false, unique = true, length = 16)
    private String documentNumber;

    @Enumerated(EnumType.STRING)
    @Column(name = "document_type", nullable = false, length = 16)
    private IsuzuDocumentType documentType;

    @Column(name = "sequence_month", nullable = false)
    private LocalDate sequenceMonth;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected IsuzuDocumentAssignment() {
    }

    public IsuzuDocumentAssignment(
            String documentNumber,
            IsuzuDocumentType documentType,
            LocalDate sequenceMonth
    ) {
        this.documentNumber = documentNumber;
        this.documentType = documentType;
        this.sequenceMonth = sequenceMonth;
        this.createdAt = Instant.now();
    }

    public String getDocumentNumber() {
        return documentNumber;
    }
}
