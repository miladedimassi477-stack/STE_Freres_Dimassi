package com.stedimassi.workspace.plateau;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public final class PlateauDtos {
    private PlateauDtos() {
    }

    public record CarrierRequest(
            @Size(max = 40) String reference,
            @NotBlank @Size(max = 120) String clientName,
            @Size(max = 40) String clientPhone,
            @Size(max = 160) String destination,
            @DecimalMin("0.001") @Digits(integer = 5, fraction = 3) BigDecimal lengthMeters,
            @NotNull @DecimalMin("0.001") @Digits(integer = 5, fraction = 3) BigDecimal widthMeters,
            @NotNull @DecimalMin("0.001") @Digits(integer = 5, fraction = 3) BigDecimal heightMeters,
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amountDue,
            @NotNull @DecimalMin("0.000") @Digits(integer = 10, fraction = 3) BigDecimal advanceAmount,
            LocalDate desiredDeliveryOn,
            @NotBlank @Size(max = 2000) String description
    ) {
    }

    public record DeliveryRequest(@NotNull LocalDate deliveredOn) {
    }

    public record PaymentRequest(
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount,
            @NotNull LocalDate paidOn,
            @NotNull PlateauPaymentPool pool,
            @Size(max = 80) String reference
    ) {
    }

    public record CarrierResponse(
            Long id,
            String reference,
            String clientName,
            String clientPhone,
            String destination,
            BigDecimal lengthMeters,
            BigDecimal widthMeters,
            BigDecimal heightMeters,
            BigDecimal amountDue,
            BigDecimal advanceAmount,
            BigDecimal balanceDue,
            LocalDate desiredDeliveryOn,
            String description,
            PlateauCarrierStatus status,
            LocalDate createdOn,
            LocalDate deliveredOn,
            LocalDate paidOn,
            PlateauPaymentMethod paymentMethod,
            String paymentReference,
            String invoiceNumber
    ) {
    }

    public record CarrierSummary(
            long totalCount,
            long inProgressCount,
            long deliveredUnpaidCount,
            BigDecimal deliveredUnpaidAmount,
            long paidCount
    ) {
    }

    public record DashboardResponse(CarrierSummary summary, List<CarrierResponse> carriers) {
    }

    public record CarrierInvoiceResponse(
            String companyName,
            String documentTitle,
            String invoiceNumber,
            String reference,
            String clientName,
            String clientPhone,
            String destination,
            BigDecimal lengthMeters,
            BigDecimal widthMeters,
            BigDecimal heightMeters,
            String description,
            BigDecimal amount,
            BigDecimal advanceAmount,
            LocalDate deliveredOn,
            LocalDate paidOn,
            PlateauPaymentMethod paymentMethod,
            String paymentReference
    ) {
    }

    public record GeneralDevisRequest(
            @Size(max = 64) String devisNumber,
            @NotNull LocalDate devisDate,
            @NotBlank @Size(max = 200) String sellerAddress,
            @Size(max = 80) String sellerTaxId,
            @Size(max = 80) String sellerRib,
            @NotBlank @Size(max = 120) String clientName,
            @Size(max = 80) String clientTaxId,
            @Size(max = 240) String clientAddress,
            @Size(max = 80) String itemReference,
            @NotBlank @Size(max = 2000) String itemDescription,
            @NotNull @Positive @Digits(integer = 10, fraction = 3) BigDecimal quantity,
            @NotNull @DecimalMin("0.000") @Digits(integer = 10, fraction = 3) BigDecimal unitPrice,
            @NotNull @DecimalMin("0.00") @DecimalMax("100.00") @Digits(integer = 3, fraction = 2)
            BigDecimal fodecRate,
            @NotNull @DecimalMin("0.00") @DecimalMax("100.00") @Digits(integer = 3, fraction = 2)
            BigDecimal vatRate,
            @Size(max = 500) String amountInWords,
            @Size(max = 2000) String notes
    ) {
    }

    public record GeneralDevisResponse(
            Long id,
            String devisNumber,
            LocalDate devisDate,
            String sellerAddress,
            String sellerTaxId,
            String sellerRib,
            String clientName,
            String clientTaxId,
            String clientAddress,
            String itemReference,
            String itemDescription,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal fodecRate,
            BigDecimal vatRate,
            BigDecimal totalHt,
            BigDecimal totalFodec,
            BigDecimal totalHtva,
            BigDecimal totalVat,
            BigDecimal totalTtc,
            String amountInWords,
            String notes
    ) {
    }
}
