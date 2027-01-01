package com.stedimassi.workspace.carrossage;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class CarrossageDtos {
    private CarrossageDtos() {
    }

    public record SaveCarrossageRequest(@NotNull Map<String, Object> fields) {
    }

    public record CarrossagePdfRequest(@NotNull Map<String, String> values) {
    }

    public record BuilderSettingsRequest(
            @NotBlank @Size(max = 512) String builderName,
            @Size(max = 512) String builderAddress,
            @Size(max = 120) String builderPhone
    ) {
    }

    public record BuilderSettingsResponse(String builderName, String builderAddress, String builderPhone) {
    }

    public record CarrossageResponse(
            Long id,
            String documentNumber,
            String status,
            JsonNode fields,
            Instant createdAt,
            Instant updatedAt,
            Instant printedAt
    ) {
    }

    public record CarrossageListItem(
            Long id,
            String documentNumber,
            String status,
            String builderName,
            String ownerName,
            String vin,
            String registration,
            LocalDate documentDate,
            Instant updatedAt,
            Instant printedAt
    ) {
    }
}
