package com.stedimassi.workspace.isuzu;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public final class IsuzuDtos {
    private IsuzuDtos() {
    }

    public record VehicleRequest(
            @NotBlank @Size(max = 80) String reference,
            @Size(max = 160) String description,
            @NotNull @DecimalMin("0.001") @Digits(integer = 7, fraction = 3) BigDecimal tonnage,
            @NotBlank @Size(max = 100) String vehicleType,
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amountDue,
            @NotNull LocalDate createdOn
    ) {
    }

    public record DeliveryRequest(
            @NotBlank @Size(max = 100) String driverName,
            @NotNull LocalDate deliveredOn
    ) {
    }

    public record DocumentDetailsEntry(
            @NotNull @Positive Long vehicleId,
            @NotBlank @Size(max = 32) String documentNumber,
            @NotBlank @Size(max = 32) String unit
    ) {
    }

    public record DocumentDetailsRequest(
            @NotEmpty @Size(max = 100) List<@Valid DocumentDetailsEntry> vehicles
    ) {
    }

    public record CheckRequest(
            @NotBlank @Size(max = 80) String checkNumber,
            @NotBlank @Size(max = 100) String bankName,
            @NotNull LocalDate receivedOn,
            @NotNull @DecimalMin("0.001") @Digits(integer = 10, fraction = 3) BigDecimal amount,
            @NotEmpty @Size(max = 100) List<@NotNull @Positive Long> vehicleIds
    ) {
    }

    public record VehicleResponse(
            Long id,
            String reference,
            String documentCode,
            String documentNumber,
            String unit,
            String description,
            BigDecimal tonnage,
            String vehicleType,
            BigDecimal amountDue,
            IsuzuVehicleStatus status,
            LocalDate createdOn,
            String deliveryDriver,
            LocalDate deliveredOn,
            Long checkId,
            String checkNumber,
            LocalDate paidOn
    ) {
    }

    public record CheckVehicleResponse(
            Long id,
            String reference,
            String documentNumber,
            BigDecimal amount
    ) {
    }

    public record CheckResponse(
            Long id,
            String checkNumber,
            String bankName,
            LocalDate receivedOn,
            BigDecimal amount,
            String recordedBy,
            List<CheckVehicleResponse> vehicles
    ) {
    }

    public record InvoiceResponse(
            String companyName,
            String billNumber,
            String vehicleReference,
            String documentCode,
            String documentNumber,
            String unit,
            String description,
            BigDecimal tonnage,
            String vehicleType,
            BigDecimal amount,
            LocalDate paidOn,
            String checkNumber,
            String bankName,
            String deliveryDriver,
            LocalDate deliveredOn
    ) {
    }

    public record AnalyticsResponse(
            long inYardCount,
            long deliveredUnpaidCount,
            BigDecimal deliveredUnpaidAmount,
            long checksReceivedInPeriod,
            BigDecimal amountCollectedInPeriod,
            BigDecimal outstandingAmount
    ) {
    }

    public record DashboardResponse(
            AnalyticsResponse analytics,
            List<VehicleResponse> vehicles,
            List<CheckResponse> checks
    ) {
    }
}
