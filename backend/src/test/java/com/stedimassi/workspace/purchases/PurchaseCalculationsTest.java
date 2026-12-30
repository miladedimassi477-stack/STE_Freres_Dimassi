package com.stedimassi.workspace.purchases;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

class PurchaseCalculationsTest {
    @Test
    void sumsPaymentsExactlyAtTndMillimePrecision() {
        List<PurchasePayment> payments = List.of(
                payment("12.125"),
                payment("0.005"),
                payment("2.870")
        );

        BigDecimal paid = PurchaseCalculations.paid(payments);

        assertThat(paid).isEqualByComparingTo("15.000");
        assertThat(PurchaseCalculations.remaining(new BigDecimal("20.000"), paid))
                .isEqualByComparingTo("5.000");
        assertThat(PurchaseCalculations.status(new BigDecimal("20.000"), paid)).isEqualTo("PARTIAL");
        assertThat(PurchaseCalculations.status(paid, paid)).isEqualTo("PAID");
    }

    private PurchasePayment payment(String amount) {
        return new PurchasePayment(null, new BigDecimal(amount), LocalDate.of(2026, 1, 1), null, null);
    }
}
