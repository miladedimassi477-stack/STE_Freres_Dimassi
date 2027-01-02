package com.stedimassi.workspace.sheep;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class SheepDtos {
    private SheepDtos() {
    }

    public record SaveSheepRequest(
            @NotBlank @Size(max = 40) String tagNumber,
            @Size(max = 100) String name,
            @NotBlank @Size(max = 100) String breed,
            @NotNull Sheep.Sex sex,
            LocalDate birthDate,
            LocalDate acquiredOn,
            @DecimalMin("0.001") @Digits(integer = 5, fraction = 3) BigDecimal weightKg,
            @NotNull Sheep.LifeStatus lifeStatus,
            @NotNull Sheep.HealthStatus healthStatus,
            @Size(max = 4000) String healthNotes,
            @Size(max = 4000) String notes
    ) {
    }

    public record SavePregnancyRequest(
            @NotNull LocalDate matedOn,
            @Size(max = 80) String ramTag,
            @NotNull SheepPregnancy.Status status,
            LocalDate lambedOn,
            @Min(1) @Max(12) Integer lambCount,
            @Size(max = 4000) String notes
    ) {
    }

    public record PregnancyResponse(
            Long id,
            LocalDate matedOn,
            LocalDate expectedDeliveryOn,
            String ramTag,
            SheepPregnancy.Status status,
            LocalDate lambedOn,
            Integer lambCount,
            String notes
    ) {
    }

    public record SheepResponse(
            Long id,
            String tagNumber,
            String name,
            String breed,
            Sheep.Sex sex,
            LocalDate birthDate,
            LocalDate acquiredOn,
            BigDecimal weightKg,
            Sheep.LifeStatus lifeStatus,
            Sheep.HealthStatus healthStatus,
            String healthNotes,
            String notes,
            List<PregnancyResponse> pregnancies
    ) {
    }
}
