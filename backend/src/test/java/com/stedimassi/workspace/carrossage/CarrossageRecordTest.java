package com.stedimassi.workspace.carrossage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class CarrossageRecordTest {
    @Test
    void editingFinalizedRecordReturnsItToDraftAndClearsPrintedTimestamp() {
        CarrossageRecord record = new CarrossageRecord(
                "FINAL",
                "Builder",
                "Owner",
                "VIN",
                "Registration",
                LocalDate.of(2027, 1, 2),
                "{}",
                null
        );
        record.markPrinted();
        assertNotNull(record.getPrintedAt());

        record.updateFields(
                "DRAFT",
                "Builder",
                "Updated owner",
                "VIN",
                "Registration",
                LocalDate.of(2027, 1, 2),
                "{\"ownerName\":\"Updated owner\"}"
        );

        assertEquals("DRAFT", record.getStatus());
        assertNull(record.getPrintedAt());
    }
}
