package com.stedimassi.workspace.purchases;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class PurchaseDtos {
    private PurchaseDtos() {
    }

    public record PaymentRequest(
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount,
            @NotNull LocalDate paidOn,
            @Size(max = 300) String note
    ) {
    }

    public record PaymentResponse(
            Long id,
            BigDecimal amount,
            LocalDate paidOn,
            String note,
            String recordedBy
    ) {
    }

    public record InvoiceResponse(
            Long id,
            String supplierName,
            LocalDate factureDate,
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            BigDecimal remainingAmount,
            String status,
            String description,
            String imageUrl,
            List<PaymentResponse> payments,
            String recordedBy
    ) {
    }
}
