package com.stedimassi.workspace.plateau;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
import org.mockito.ArgumentCaptor;

import com.stedimassi.workspace.hrms.CompanyMoneyMovement;
import com.stedimassi.workspace.hrms.CompanyMoneyMovementRepository;
import com.stedimassi.workspace.hrms.MoneyPool;
import com.stedimassi.workspace.hrms.BusinessAuditService;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class PlateauServiceTest {
    private final PlateauCarrierRepository carriers = mock(PlateauCarrierRepository.class);
    private final PlateauGeneralDevisRepository devis = mock(PlateauGeneralDevisRepository.class);
    private final CompanyMoneyMovementRepository movements = mock(CompanyMoneyMovementRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final BusinessAuditService audit = mock(BusinessAuditService.class);
    private final PlateauService service = new PlateauService(carriers, devis, movements, users, audit);
    private final LocalDate today = LocalDate.now();

    @Test
    void createsCarrierWithDimensionsAndStartsInFabrication() {
        when(carriers.existsByReferenceIgnoreCase("PS-2026-014")).thenReturn(false);
        when(carriers.save(any(PlateauCarrier.class))).thenAnswer(invocation -> invocation.getArgument(0));
        AppUser user = user();

        var result = service.createCarrier(
                new PlateauDtos.CarrierRequest(
                        " PS-2026-014 ",
                        " Client atelier ",
                        " +216 20 000 000 ",
                        " Moknine ",
                        new BigDecimal("12.000"),
                        new BigDecimal("2.500"),
                        new BigDecimal("3.800"),
                        new BigDecimal("18500.000"),
                        BigDecimal.ZERO,
                        today.plusDays(20),
                        " Plateau renforcé "
                ),
                user.getId()
        );

        assertEquals("PS-2026-014", result.reference());
        assertEquals("Client atelier", result.clientName());
        assertEquals(new BigDecimal("2.500"), result.widthMeters());
        assertEquals(new BigDecimal("3.800"), result.heightMeters());
        assertEquals(PlateauCarrierStatus.IN_PROGRESS, result.status());
        verify(carriers).save(any(PlateauCarrier.class));
    }

    @Test
    void deletesADossierStillInFabrication() {
        PlateauCarrier carrier = carrier("PS-2026-014", "18500.000");
        when(carriers.findByIdForUpdate(14L)).thenReturn(Optional.of(carrier));

        service.deleteCarrier(14L);

        verify(carriers).delete(carrier);
    }

    @Test
    void rejectsDeletingADossierAfterDelivery() {
        PlateauCarrier carrier = carrier("PS-2026-015", "18500.000");
        carrier.markDelivered(today);
        when(carriers.findByIdForUpdate(15L)).thenReturn(Optional.of(carrier));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.deleteCarrier(15L)
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(carriers, never()).delete(any(PlateauCarrier.class));
    }

    @Test
    void createsBureauIncomeForAdvanceAndExposesRemainingBalance() {
        when(carriers.existsByReferenceIgnoreCase("PS-2026-022")).thenReturn(false);
        when(carriers.save(any(PlateauCarrier.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(movements.save(any(CompanyMoneyMovement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        AppUser user = user();

        var result = service.createCarrier(
                new PlateauDtos.CarrierRequest(
                        "PS-2026-022",
                        "Client",
                        null,
                        "Moknine",
                        null,
                        new BigDecimal("2.500"),
                        new BigDecimal("3.800"),
                        new BigDecimal("18500.000"),
                        new BigDecimal("3500.000"),
                        today.plusDays(20),
                        "Plateau"
                ),
                user.getId()
        );

        assertEquals(new BigDecimal("3500.000"), result.advanceAmount());
        assertEquals(new BigDecimal("15000.000"), result.balanceDue());
        ArgumentCaptor<CompanyMoneyMovement> movement = ArgumentCaptor.forClass(CompanyMoneyMovement.class);
        verify(movements).save(movement.capture());
        assertEquals(MoneyPool.BUREAU, movement.getValue().getMoneyPool());
        assertEquals(CompanyMoneyMovement.PLATEAU_CARRIER_ADVANCE_CATEGORY, movement.getValue().getCategory());
        assertEquals(new BigDecimal("3500.000"), movement.getValue().getAmount());
    }

    @Test
    void blocksDeletingDossierWithRecordedAdvance() {
        PlateauCarrier carrier = new PlateauCarrier(
                "PS-2026-023", "Client", null, "Moknine", null,
                new BigDecimal("2.500"), new BigDecimal("3.800"),
                new BigDecimal("1000.000"), new BigDecimal("250.000"),
                null, "Plateau", user()
        );
        when(carriers.findByIdForUpdate(23L)).thenReturn(Optional.of(carrier));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.deleteCarrier(23L)
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(carriers, never()).delete(any(PlateauCarrier.class));
    }

    @Test
    void movesCarrierFromFabricationToDelivered() {
        PlateauCarrier carrier = carrier("PS-2026-015", "18500.000");
        when(carriers.findByIdForUpdate(15L)).thenReturn(Optional.of(carrier));
        when(carriers.save(carrier)).thenReturn(carrier);

        var result = service.recordDelivery(15L, new PlateauDtos.DeliveryRequest(today));

        assertEquals(PlateauCarrierStatus.DELIVERED, result.status());
        assertEquals(today, result.deliveredOn());
    }

    @Test
    void marksFullyAdvancedCarrierPaidOnDeliveryWithoutSecondMovement() {
        AppUser user = user();
        PlateauCarrier carrier = new PlateauCarrier(
                "PS-2026-024", "Client", null, "Moknine", null,
                new BigDecimal("2.500"), new BigDecimal("3.800"),
                new BigDecimal("1000.000"), new BigDecimal("1000.000"),
                null, "Plateau", user
        );
        when(carriers.findByIdForUpdate(24L)).thenReturn(Optional.of(carrier));
        when(carriers.save(carrier)).thenReturn(carrier);

        var result = service.recordDelivery(24L, new PlateauDtos.DeliveryRequest(today));

        assertEquals(PlateauCarrierStatus.PAID, result.status());
        assertEquals(PlateauPaymentMethod.BUREAU, result.paymentMethod());
        assertEquals(carrier.getCreatedOn(), result.paidOn());
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
    }

    @Test
    void recordsFullPaymentAndCreatesCompanyIncomeMovement() {
        PlateauCarrier carrier = carrier("PS-2026-016", "18500.000");
        carrier.markDelivered(today);
        when(carriers.findByIdForUpdate(16L)).thenReturn(Optional.of(carrier));
        when(carriers.save(carrier)).thenReturn(carrier);
        when(movements.save(any(CompanyMoneyMovement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        AppUser user = user();

        var result = service.recordPayment(
                16L,
                new PlateauDtos.PaymentRequest(
                        new BigDecimal("18500.000"),
                        today,
                        PlateauPaymentPool.BANK,
                        "CH-PS-016"
                ),
                user.getId()
        );

        assertEquals(PlateauCarrierStatus.PAID, result.status());
        assertEquals("DEV-PS-2026-016", result.invoiceNumber());
        assertEquals(PlateauPaymentMethod.BANK, result.paymentMethod());
        assertEquals("CH-PS-016", result.paymentReference());
        ArgumentCaptor<CompanyMoneyMovement> movement = ArgumentCaptor.forClass(CompanyMoneyMovement.class);
        verify(movements).save(movement.capture());
        assertEquals(MoneyPool.BANK, movement.getValue().getMoneyPool());
        assertEquals(CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY, movement.getValue().getCategory());
    }

    @Test
    void recordsOnlyRemainingBalanceInSelectedPool() {
        PlateauCarrier carrier = new PlateauCarrier(
                "PS-2026-025", "Client", null, "Moknine", null,
                new BigDecimal("2.500"), new BigDecimal("3.800"),
                new BigDecimal("18500.000"), new BigDecimal("3500.000"),
                null, "Plateau", user()
        );
        carrier.markDelivered(today);
        when(carriers.findByIdForUpdate(25L)).thenReturn(Optional.of(carrier));
        when(carriers.save(carrier)).thenReturn(carrier);
        when(movements.save(any(CompanyMoneyMovement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        AppUser user = user();

        service.recordPayment(
                25L,
                new PlateauDtos.PaymentRequest(
                        new BigDecimal("15000.000"),
                        today,
                        PlateauPaymentPool.BUREAU,
                        null
                ),
                user.getId()
        );

        ArgumentCaptor<CompanyMoneyMovement> movement = ArgumentCaptor.forClass(CompanyMoneyMovement.class);
        verify(movements).save(movement.capture());
        assertEquals(MoneyPool.BUREAU, movement.getValue().getMoneyPool());
        assertEquals(new BigDecimal("15000.000"), movement.getValue().getAmount());
    }

    @Test
    void rejectsPartialPaymentWithoutChangingCarrierOrLedger() {
        PlateauCarrier carrier = carrier("PS-2026-017", "18500.000");
        carrier.markDelivered(today);
        when(carriers.findByIdForUpdate(17L)).thenReturn(Optional.of(carrier));
        AppUser user = user();

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.recordPayment(
                        17L,
                        new PlateauDtos.PaymentRequest(
                                new BigDecimal("10000.000"),
                                today,
                                PlateauPaymentPool.BUREAU,
                                null
                        ),
                        user.getId()
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        assertEquals(PlateauCarrierStatus.DELIVERED, carrier.getStatus());
        verify(carriers, never()).save(any(PlateauCarrier.class));
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
    }

    @Test
    void makesPaidCarrierDevisAvailableOnlyAfterPayment() {
        PlateauCarrier carrier = carrier("PS-2026-018", "18500.000");
        when(carriers.findById(18L)).thenReturn(Optional.of(carrier));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.getCarrierDevis(18L)
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
    }

    @Test
    void createsGeneralDevisAndCalculatesTaxTotalsOnTheServer() {
        when(devis.existsByDevisNumberIgnoreCase("DEV-2026-001")).thenReturn(false);
        when(devis.save(any(PlateauGeneralDevis.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        AppUser user = user();

        var result = service.createGeneralDevis(
                new PlateauDtos.GeneralDevisRequest(
                        "DEV-2026-001",
                        today,
                        "Moknine",
                        "16842412/A/M/000",
                        "2402406701125130141",
                        "Client de test",
                        null,
                        null,
                        "REF-01",
                        "Fabrication sur mesure",
                        new BigDecimal("2.000"),
                        new BigDecimal("1000.000"),
                        new BigDecimal("1.00"),
                        new BigDecimal("19.00"),
                        null,
                        null
                ),
                user.getId()
        );

        assertEquals(new BigDecimal("2000.000"), result.totalHt());
        assertEquals(new BigDecimal("20.000"), result.totalFodec());
        assertEquals(new BigDecimal("2020.000"), result.totalHtva());
        assertEquals(new BigDecimal("383.800"), result.totalVat());
        assertEquals(new BigDecimal("2403.800"), result.totalTtc());
    }

    @Test
    void summarizesCarrierStatusesAndOutstandingDeliveryValue() {
        PlateauCarrier inProgress = carrier("PS-2026-019", "18500.000");
        PlateauCarrier delivered = carrier("PS-2026-020", "1250.000");
        delivered.markDelivered(today);
        PlateauCarrier paid = carrier("PS-2026-021", "9800.000");
        paid.markDelivered(today);
        paid.markPaid(today, PlateauPaymentMethod.CASH, null, user());
        when(carriers.findAllByOrderByCreatedOnDescIdDesc())
                .thenReturn(List.of(inProgress, delivered, paid));

        var result = service.getDashboard();

        assertEquals(3, result.summary().totalCount());
        assertEquals(1, result.summary().inProgressCount());
        assertEquals(1, result.summary().deliveredUnpaidCount());
        assertEquals(new BigDecimal("1250.000"), result.summary().deliveredUnpaidAmount());
        assertEquals(1, result.summary().paidCount());
    }

    private PlateauCarrier carrier(String reference, String amount) {
        return new PlateauCarrier(
                reference,
                "Client",
                null,
                "Moknine",
                null,
                new BigDecimal("2.500"),
                new BigDecimal("3.800"),
                new BigDecimal(amount),
                null,
                "Porteur personnalisé",
                user()
        );
    }

    private AppUser user() {
        AppUser user = mock(AppUser.class);
        when(user.getId()).thenReturn(8L);
        when(users.findById(8L)).thenReturn(Optional.of(user));
        return user;
    }
}
