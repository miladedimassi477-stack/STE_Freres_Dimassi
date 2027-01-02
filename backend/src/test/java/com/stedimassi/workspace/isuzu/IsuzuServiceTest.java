package com.stedimassi.workspace.isuzu;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import com.stedimassi.workspace.hrms.CompanyMoneyMovement;
import com.stedimassi.workspace.hrms.CompanyMoneyMovementRepository;
import com.stedimassi.workspace.hrms.BusinessAuditService;
import com.stedimassi.workspace.hrms.MoneyPool;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

class IsuzuServiceTest {
    private static final Long USER_ID = 8L;
    private static final LocalDate DATE = LocalDate.of(2026, 12, 8);

    private final IsuzuVehicleRepository vehicles = mock(IsuzuVehicleRepository.class);
    private final IsuzuCheckRepository checks = mock(IsuzuCheckRepository.class);
    private final CompanyMoneyMovementRepository movements = mock(CompanyMoneyMovementRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final BusinessAuditService audit = mock(BusinessAuditService.class);
    private final IsuzuDocumentSequenceRepository documentSequences = mock(IsuzuDocumentSequenceRepository.class);
    private final IsuzuService service =
            new IsuzuService(vehicles, checks, movements, users, audit, documentSequences);

    @Test
    void createsVehicleInTheYardWithAnAuditedUser() {
        when(vehicles.existsByReferenceIgnoreCase("ISZ-001")).thenReturn(false);
        when(vehicles.save(any(IsuzuVehicle.class))).thenAnswer(invocation -> invocation.getArgument(0));
        prepareMonthlySequence();
        user();

        var result = service.createVehicle(
                new IsuzuDtos.VehicleRequest(
                        " ISZ-001 ",
                        " Plateau 6 mètres ",
                        new BigDecimal("12.500"),
                        " Camion ",
                        new BigDecimal("750.000"),
                        DATE
                ),
                USER_ID
        );

        assertEquals("ISZ-001", result.reference());
        assertThat(result.documentNumber()).matches("\\d{8}");
        assertEquals("pec", result.unit());
        assertThat(result.documentCode()).matches("ISZ-[0-9A-F]{32}");
        assertEquals("Plateau 6 mètres", result.description());
        assertEquals(new BigDecimal("12.500"), result.tonnage());
        assertEquals("Camion", result.vehicleType());
        assertEquals(IsuzuVehicleStatus.IN_YARD, result.status());
        verify(vehicles).save(any(IsuzuVehicle.class));
    }

    @Test
    void assignsStableUniqueNumbersToVehiclesUsingTheCurrentMonthSequence() {
        when(vehicles.existsByReferenceIgnoreCase("ISZ-001")).thenReturn(false);
        when(vehicles.existsByReferenceIgnoreCase("ISZ-002")).thenReturn(false);
        when(vehicles.save(any(IsuzuVehicle.class))).thenAnswer(invocation -> invocation.getArgument(0));
        prepareMonthlySequence();
        user();

        var first = service.createVehicle(
                new IsuzuDtos.VehicleRequest(
                        "ISZ-001",
                        null,
                        new BigDecimal("12.500"),
                        "Camion",
                        new BigDecimal("750.000"),
                        DATE
                ),
                USER_ID
        );
        var second = service.createVehicle(
                new IsuzuDtos.VehicleRequest(
                        "ISZ-002",
                        null,
                        new BigDecimal("12.500"),
                        "Camion",
                        new BigDecimal("750.000"),
                        DATE
                ),
                USER_ID
        );
        when(vehicles.existsByReferenceIgnoreCase("ISZ-003")).thenReturn(false);
        AppUser createdBy = user();
        IsuzuVehicle deletedVehicle = new IsuzuVehicle(
                "ISZ-001",
                first.documentNumber(),
                null,
                new BigDecimal("750.000"),
                DATE,
                createdBy
        );
        when(vehicles.findByIdForUpdate(1L)).thenReturn(Optional.of(deletedVehicle));
        service.deleteVehicle(1L);
        var third = service.createVehicle(
                new IsuzuDtos.VehicleRequest(
                        "ISZ-003",
                        null,
                        new BigDecimal("12.500"),
                        "Camion",
                        new BigDecimal("750.000"),
                        DATE
                ),
                USER_ID
        );
        String prefix = String.format("%04d%02d", LocalDate.now().getYear(), LocalDate.now().getMonthValue());

        assertEquals(prefix + "01", first.documentNumber());
        assertEquals(prefix + "02", second.documentNumber());
        assertEquals(prefix + "03", third.documentNumber());
        assertThat(first.documentNumber()).isNotEqualTo(second.documentNumber());
        verify(documentSequences, org.mockito.Mockito.times(3)).incrementSequence(LocalDate.now().withDayOfMonth(1));
    }

    @Test
    void deletesAProductStillInFabrication() {
        IsuzuVehicle vehicle = new IsuzuVehicle(
                "ISZ-001",
                "20261201",
                "Plateforme",
                new BigDecimal("12.500"),
                DATE,
                user()
        );
        when(vehicles.findByIdForUpdate(1L)).thenReturn(Optional.of(vehicle));

        service.deleteVehicle(1L);

        verify(vehicles).delete(vehicle);
    }

    @Test
    void deletesAProductAfterDelivery() {
        IsuzuVehicle vehicle = deliveredVehicle("ISZ-002", "425.500");
        when(vehicles.findByIdForUpdate(2L)).thenReturn(Optional.of(vehicle));

        service.deleteVehicle(2L);

        verify(vehicles).delete(vehicle);
    }

    @Test
    void deletesAPaidProduct() {
        IsuzuVehicle vehicle = deliveredVehicle("ISZ-003", "500.000");
        vehicle.markPaid(new IsuzuCheck(
                "CH-003",
                "Banque STE",
                DATE,
                new BigDecimal("500.000"),
                user()
        ));
        when(vehicles.findByIdForUpdate(3L)).thenReturn(Optional.of(vehicle));

        service.deleteVehicle(3L);

        verify(vehicles).delete(vehicle);
    }

    @Test
    void recordsTheDriverAndDeliveryDateBeforeCheckPayment() {
        IsuzuVehicle vehicle = new IsuzuVehicle(
                "ISZ-002",
                "20261202",
                "Plateforme",
                new BigDecimal("425.500"),
                DATE.minusDays(1),
                user()
        );
        when(vehicles.findByIdForUpdate(2L)).thenReturn(Optional.of(vehicle));
        when(vehicles.save(vehicle)).thenReturn(vehicle);

        var result = service.recordDelivery(
                2L,
                new IsuzuDtos.DeliveryRequest(" Karim Ben Ali ", DATE)
        );

        assertEquals(IsuzuVehicleStatus.DELIVERED, result.status());
        assertEquals("Karim Ben Ali", result.deliveryDriver());
        assertEquals(DATE, result.deliveredOn());
    }

    @Test
    void receivesOneCheckForSeveralVehiclesAndRecordsOneCompanyIncome() {
        IsuzuVehicle first = deliveredVehicle("ISZ-101", "750.000");
        IsuzuVehicle second = deliveredVehicle("ISZ-102", "425.500");
        AppUser user = user();
        when(checks.existsByCheckNumberIgnoreCase("CH-100")).thenReturn(false);
        when(vehicles.findAllByIdInForUpdate(List.of(1L, 2L))).thenReturn(List.of(first, second));
        when(checks.save(any(IsuzuCheck.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(movements.save(any(CompanyMoneyMovement.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.receiveCheck(
                new IsuzuDtos.CheckRequest(
                        " CH-100 ",
                        " Banque STE ",
                        DATE,
                        new BigDecimal("1175.500"),
                        List.of(1L, 2L)
                ),
                USER_ID
        );

        assertEquals("CH-100", result.checkNumber());
        assertEquals("Banque STE", result.bankName());
        assertEquals(new BigDecimal("1175.500"), result.amount());
        assertEquals(2, result.vehicles().size());
        assertEquals("20261206", result.vehicles().get(0).documentNumber());
        assertEquals(IsuzuVehicleStatus.PAID, first.getStatus());
        assertEquals(IsuzuVehicleStatus.PAID, second.getStatus());
        assertEquals(DATE, first.getCheck().getReceivedOn());
        verify(vehicles).saveAll(List.of(first, second));
        ArgumentCaptor<CompanyMoneyMovement> movementCaptor =
                ArgumentCaptor.forClass(CompanyMoneyMovement.class);
        verify(movements).save(movementCaptor.capture());
        CompanyMoneyMovement bankDeposit = movementCaptor.getValue();
        assertEquals(MoneyPool.BANK, bankDeposit.getMoneyPool());
        assertEquals("BANK_CHEQUE", bankDeposit.getCategory());
        assertEquals(new BigDecimal("1175.500"), bankDeposit.getAmount());
        assertEquals(DATE, bankDeposit.getOccurredOn());
        assertEquals("ISUZU check CH-100 (2 vehicles)", bankDeposit.getDescription());
    }

    @Test
    void rejectsCheckThatDoesNotMatchTheSelectedVehicleTotal() {
        IsuzuVehicle vehicle = deliveredVehicle("ISZ-201", "750.000");
        when(checks.existsByCheckNumberIgnoreCase("CH-201")).thenReturn(false);
        when(vehicles.findAllByIdInForUpdate(List.of(1L))).thenReturn(List.of(vehicle));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.receiveCheck(
                        new IsuzuDtos.CheckRequest(
                                "CH-201",
                                "Banque STE",
                                DATE,
                                new BigDecimal("700.000"),
                                List.of(1L)
                        ),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(checks, never()).save(any(IsuzuCheck.class));
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
    }

    @Test
    void preventsPayingAnUndeliveredOrAlreadyPaidVehicle() {
        IsuzuVehicle vehicle = new IsuzuVehicle("ISZ-301", "20261203", null, new BigDecimal("100.000"), DATE, user());
        when(checks.existsByCheckNumberIgnoreCase("CH-301")).thenReturn(false);
        when(vehicles.findAllByIdInForUpdate(List.of(1L))).thenReturn(List.of(vehicle));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.receiveCheck(
                        new IsuzuDtos.CheckRequest(
                                "CH-301",
                                "Banque STE",
                                DATE,
                                new BigDecimal("100.000"),
                                List.of(1L)
                        ),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(checks, never()).save(any(IsuzuCheck.class));
    }

    @Test
    void rejectsCheckDatedBeforeVehicleDelivery() {
        IsuzuVehicle vehicle = deliveredVehicle("ISZ-302", "100.000");
        when(checks.existsByCheckNumberIgnoreCase("CH-302")).thenReturn(false);
        when(vehicles.findAllByIdInForUpdate(List.of(1L))).thenReturn(List.of(vehicle));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.receiveCheck(
                        new IsuzuDtos.CheckRequest(
                                "CH-302",
                                "Banque STE",
                                DATE.minusDays(2),
                                new BigDecimal("100.000"),
                                List.of(1L)
                        ),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(checks, never()).save(any(IsuzuCheck.class));
    }

    @Test
    void refusesToReturnADeliveryNoteBeforeVehicleDelivery() {
        IsuzuVehicle vehicle = new IsuzuVehicle("ISZ-401", "20261204", "Plateforme", new BigDecimal("200.000"), DATE, user());
        when(vehicles.findById(4L)).thenReturn(Optional.of(vehicle));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.getInvoice(4L)
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
    }

    @Test
    void updatesDocumentDetailsForSelectedVehicles() {
        IsuzuVehicle first = deliveredVehicle("ISZ-404", "200.000");
        IsuzuVehicle second = deliveredVehicle("ISZ-405", "300.000");
        ReflectionTestUtils.setField(first, "id", 4L);
        ReflectionTestUtils.setField(second, "id", 5L);
        when(vehicles.findAllByIdInForUpdate(List.of(4L, 5L))).thenReturn(List.of(first, second));
        when(vehicles.existsByDocumentNumberAndIdNotIn("CUSTOM-404", List.of(4L, 5L)))
                .thenReturn(false);
        when(vehicles.existsByDocumentNumberAndIdNotIn("CUSTOM-405", List.of(4L, 5L)))
                .thenReturn(false);
        when(vehicles.saveAll(List.of(first, second))).thenReturn(List.of(first, second));

        var result = service.updateDocumentDetails(new IsuzuDtos.DocumentDetailsRequest(List.of(
                new IsuzuDtos.DocumentDetailsEntry(4L, " CUSTOM-404 ", " pce "),
                new IsuzuDtos.DocumentDetailsEntry(5L, " CUSTOM-405 ", " kg ")
        )));

        assertEquals("CUSTOM-404", first.getDocumentNumber());
        assertEquals("pce", first.getUnit());
        assertEquals("CUSTOM-405", second.getDocumentNumber());
        assertEquals("kg", second.getUnit());
        assertEquals(List.of("CUSTOM-404", "CUSTOM-405"),
                result.stream().map(IsuzuDtos.VehicleResponse::documentNumber).toList());
        verify(vehicles).saveAll(List.of(first, second));
    }

    @Test
    void rejectsADocumentNumberAlreadyAssignedToAnotherVehicle() {
        IsuzuVehicle vehicle = deliveredVehicle("ISZ-405", "200.000");
        when(vehicles.findAllByIdInForUpdate(List.of(4L))).thenReturn(List.of(vehicle));
        when(vehicles.existsByDocumentNumberAndIdNotIn("20261299", List.of(4L))).thenReturn(true);

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.updateDocumentDetails(new IsuzuDtos.DocumentDetailsRequest(List.of(
                        new IsuzuDtos.DocumentDetailsEntry(4L, "20261299", "pec")
                )))
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(vehicles, never()).saveAll(any());
    }

    @Test
    void returnsADeliveryNoteForAnUnpaidDeliveredVehicle() {
        IsuzuVehicle vehicle = deliveredVehicle("ISZ-403", "200.000");
        when(vehicles.findById(4L)).thenReturn(Optional.of(vehicle));

        var bill = service.getInvoice(4L);

        assertEquals("20261206", bill.billNumber());
        assertEquals("20261206", bill.documentNumber());
        assertEquals("pec", bill.unit());
        assertThat(bill.documentCode()).matches("ISZ-[0-9A-F]{32}");
        assertEquals("ISZ-403", bill.vehicleReference());
        assertEquals(new BigDecimal("200.000"), bill.amount());
        assertEquals(DATE.minusDays(1), bill.deliveredOn());
        assertNull(bill.paidOn());
        assertNull(bill.checkNumber());
        assertNull(bill.bankName());
    }

    @Test
    void returnsAnIndividualBillForAPaidVehicle() {
        IsuzuVehicle vehicle = deliveredVehicle("ISZ-402", "200.000");
        IsuzuCheck check = new IsuzuCheck(
                "CH-402",
                "Banque STE",
                DATE,
                new BigDecimal("200.000"),
                user()
        );
        vehicle.markPaid(check);
        when(vehicles.findById(4L)).thenReturn(Optional.of(vehicle));

        var bill = service.getInvoice(4L);

        assertEquals("20261206", bill.billNumber());
        assertEquals("20261206", bill.documentNumber());
        assertEquals("ISZ-402", bill.vehicleReference());
        assertEquals("CH-402", bill.checkNumber());
        assertEquals(new BigDecimal("200.000"), bill.amount());
        assertEquals(DATE, bill.paidOn());
    }

    @Test
    void reportsVehicleCountsAndOutstandingValueAtTheEndOfSelectedMonth() {
        LocalDate monthEnd = LocalDate.of(2026, 12, 31);
        IsuzuVehicle inYard = new IsuzuVehicle(
                "ISZ-501",
                "20261205",
                null,
                new BigDecimal("750.000"),
                DATE,
                user()
        );
        IsuzuVehicle deliveredUnpaid = deliveredVehicle("ISZ-502", "425.500");
        IsuzuVehicle paidInNextMonth = deliveredVehicle("ISZ-503", "100.000");
        IsuzuCheck nextMonthCheck = new IsuzuCheck(
                "CH-503",
                "Banque STE",
                LocalDate.of(2027, 1, 2),
                new BigDecimal("100.000"),
                user()
        );
        paidInNextMonth.markPaid(nextMonthCheck);
        IsuzuVehicle paidInMonth = deliveredVehicle("ISZ-504", "300.000");
        IsuzuCheck monthCheck = new IsuzuCheck(
                "CH-504",
                "Banque STE",
                DATE.plusDays(5),
                new BigDecimal("300.000"),
                user()
        );
        paidInMonth.markPaid(monthCheck);

        when(vehicles.findAllByOrderByCreatedOnDescIdDesc())
                .thenReturn(List.of(inYard, deliveredUnpaid, paidInNextMonth, paidInMonth));
        when(checks.findAllByOrderByReceivedOnDescIdDesc()).thenReturn(List.of());
        when(checks.findAllByReceivedOnBetweenOrderByReceivedOnDescIdDesc(
                LocalDate.of(2026, 12, 1),
                monthEnd
        )).thenReturn(List.of(monthCheck));
        var result = service.getDashboard(LocalDate.of(2026, 12, 1), monthEnd);

        assertEquals(1, result.analytics().inYardCount());
        assertEquals(2, result.analytics().deliveredUnpaidCount());
        assertEquals(new BigDecimal("525.500"), result.analytics().deliveredUnpaidAmount());
        assertEquals(1, result.analytics().checksReceivedInPeriod());
        assertEquals(new BigDecimal("300.000"), result.analytics().amountCollectedInPeriod());
        assertEquals(new BigDecimal("1275.500"), result.analytics().outstandingAmount());
    }

    private IsuzuVehicle deliveredVehicle(String reference, String amount) {
        IsuzuVehicle vehicle = new IsuzuVehicle(
                reference,
                "20261206",
                "Plateforme",
                new BigDecimal(amount),
                DATE.minusDays(2),
                user()
        );
        vehicle.deliver("Chauffeur", DATE.minusDays(1));
        return vehicle;
    }

    private AppUser user() {
        AppUser user = mock(AppUser.class);
        when(user.getId()).thenReturn(USER_ID);
        when(user.getDisplayName()).thenReturn("Sami");
        when(users.findById(USER_ID)).thenReturn(Optional.of(user));
        return user;
    }

    private void prepareMonthlySequence() {
        LocalDate month = LocalDate.now().withDayOfMonth(1);
        IsuzuDocumentSequence sequence = new IsuzuDocumentSequence(month);
        when(documentSequences.incrementSequence(month)).thenAnswer(invocation -> {
            sequence.increment();
            return 1;
        });
        when(documentSequences.findBySequenceMonth(month)).thenReturn(Optional.of(sequence));
    }
}
