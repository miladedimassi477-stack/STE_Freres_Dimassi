package com.stedimassi.workspace.isuzu;

import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "isuzu_document_sequence")
public class IsuzuDocumentSequence {
    @Id
    @Column(name = "sequence_month", nullable = false)
    private LocalDate sequenceMonth;

    @Column(name = "last_number", nullable = false)
    private int lastNumber;

    protected IsuzuDocumentSequence() {
    }

    public IsuzuDocumentSequence(LocalDate sequenceMonth) {
        this.sequenceMonth = sequenceMonth;
        this.lastNumber = 0;
    }

    public LocalDate getSequenceMonth() {
        return sequenceMonth;
    }

    public int getLastNumber() {
        return lastNumber;
    }

    public void increment() {
        lastNumber += 1;
    }
}
