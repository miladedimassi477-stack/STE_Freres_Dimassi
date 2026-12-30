package com.stedimassi.workspace.isuzu;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;

import com.stedimassi.workspace.user.AppUser;
import org.junit.jupiter.api.Test;

class IsuzuVehicleTest {
    @Test
    void generatedDocumentCodesAreUniqueAndStableForEachVehicle() {
        AppUser user = new AppUser("Test User", "test@example.com", "hash");
        Set<String> documentCodes = new HashSet<>();

        for (int index = 0; index < 1_000; index++) {
            IsuzuVehicle vehicle = new IsuzuVehicle(
                    "VEH-" + index,
                    null,
                    BigDecimal.ONE,
                    LocalDate.of(2026, 1, 1),
                    user
            );
            String documentCode = vehicle.getDocumentCode();

            assertThat(documentCode).matches("ISZ-[0-9A-F]{32}");
            assertThat(vehicle.getDocumentCode()).isEqualTo(documentCode);
            assertThat(documentCodes.add(documentCode)).isTrue();
        }
    }
}
