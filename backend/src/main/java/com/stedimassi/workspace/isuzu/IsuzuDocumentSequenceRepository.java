package com.stedimassi.workspace.isuzu;

import java.time.LocalDate;
import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface IsuzuDocumentSequenceRepository extends JpaRepository<IsuzuDocumentSequence, LocalDate> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<IsuzuDocumentSequence> findBySequenceMonth(LocalDate sequenceMonth);

    @Modifying
    @Query(
            value = """
                    INSERT INTO isuzu_document_sequence(sequence_month, last_number)
                    VALUES (:sequenceMonth, 1)
                    ON DUPLICATE KEY UPDATE last_number = last_number + 1
                    """,
            nativeQuery = true
    )
    int incrementSequence(@Param("sequenceMonth") LocalDate sequenceMonth);
}
