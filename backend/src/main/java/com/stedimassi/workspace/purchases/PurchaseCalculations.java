package com.stedimassi.workspace.purchases;

import java.math.BigDecimal;
import java.util.List;

final class PurchaseCalculations {
    static final BigDecimal ZERO = new BigDecimal("0.000");

    private PurchaseCalculations() {
    }

    static BigDecimal paid(List<PurchasePayment> payments) {
        return payments.stream()
                .map(PurchasePayment::getAmount)
                .reduce(ZERO, BigDecimal::add);
    }

    static BigDecimal remaining(BigDecimal total, BigDecimal paid) {
        return total.subtract(paid);
    }

    static String status(BigDecimal total, BigDecimal paid) {
        if (total.compareTo(paid) == 0) return "PAID";
        return paid.signum() == 0 ? "UNPAID" : "PARTIAL";
    }
}
