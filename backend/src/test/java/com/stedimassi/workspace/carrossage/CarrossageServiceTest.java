package com.stedimassi.workspace.carrossage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stedimassi.workspace.user.AppUserRepository;
import org.junit.jupiter.api.Test;

class CarrossageServiceTest {
    @Test
    void updatesFinalizedCertificateInPlaceAndReturnsItToDraft() {
        CarrossageRecordRepository records = mock(CarrossageRecordRepository.class);
        CarrossageRecord record = new CarrossageRecord(
                "FINAL",
                "Builder",
                "Original owner",
                "VIN",
                "Registration",
                LocalDate.of(2027, 1, 2),
                "{\"ownerName\":\"Original owner\"}",
                null
        );
        record.markPrinted();
        when(records.findById(42L)).thenReturn(Optional.of(record));
        ObjectMapper mapper = new ObjectMapper();
        CarrossageService service = new CarrossageService(
                records,
                mock(CarrossageSettingsRepository.class),
                mock(AppUserRepository.class),
                mapper,
                null
        );

        var response = service.update(
                42L,
                new CarrossageDtos.SaveCarrossageRequest(Map.of("ownerName", "Updated owner"))
        );

        assertEquals(record.getId(), response.id());
        assertEquals("DRAFT", response.status());
        assertEquals("Updated owner", response.fields().path("ownerName").asText());
        assertEquals("Updated owner", record.getOwnerName());
        assertNull(response.printedAt());
        assertNull(record.getPrintedAt());
        verify(records).findById(42L);
    }
}
