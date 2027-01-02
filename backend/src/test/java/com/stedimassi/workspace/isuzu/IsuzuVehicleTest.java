package com.stedimassi.workspace.isuzu;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.stedimassi.workspace.user.AppUser;
import jakarta.persistence.Column;
import org.junit.jupiter.api.Test;

class IsuzuVehicleTest {
    @Test
    void storedDocumentCodeRemainsStableForTheVehicle() throws NoSuchFieldException {
        AppUser user = new AppUser("Test User", "test@example.com", "hash");
        IsuzuVehicle vehicle = new IsuzuVehicle(
                "VEH-1",
                "20270101",
                null,
                BigDecimal.ONE,
                LocalDate.of(2027, 1, 1),
                user
        );

        vehicle.deliver("Driver", LocalDate.of(2027, 1, 2));
        String documentNumber = vehicle.getDocumentNumber();
        String documentCode = vehicle.getDocumentCode();

        assertThat(documentNumber).isEqualTo("20270101");
        assertThat(vehicle.getDocumentNumber()).isEqualTo(documentNumber);
        assertThat(vehicle.getUnit()).isEqualTo("pec");
        assertThat(documentCode).matches("ISZ-[0-9A-F]{32}");
        int documentCodeColumnLength = IsuzuVehicle.class
                .getDeclaredField("documentCode")
                .getAnnotation(Column.class)
                .length();
        assertThat(documentCode.length()).isLessThanOrEqualTo(documentCodeColumnLength);
        assertThat(vehicle.getDocumentCode()).isEqualTo(documentCode);
    }
}
