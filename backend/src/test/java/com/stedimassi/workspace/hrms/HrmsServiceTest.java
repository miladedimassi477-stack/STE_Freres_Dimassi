package com.stedimassi.workspace.hrms;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import com.stedimassi.workspace.hrms.HrmsDtos.AdvanceRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.PayRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementRequest;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class HrmsServiceTest {
    private static final Long WORKER_ID = 3L;
    private static final Long OTHER_WORKER_ID = 9L;
    private static final Long USER_ID = 7L;
    private static final LocalDate WEEK_START = LocalDate.of(2026, 12, 7);

    private final HrmsWorkerRepository workers = mock(HrmsWorkerRepository.class);
    private final AttendanceRecordRepository attendance = mock(AttendanceRecordRepository.class);
    private final HrmsAdvanceRepository advances = mock(HrmsAdvanceRepository.class);
    private final PayrollSettlementRepository settlements = mock(PayrollSettlementRepository.class);
    private final PayrollDeductionRepository deductions = mock(PayrollDeductionRepository.class);
    private final CompanyMoneyMovementRepository movements = mock(CompanyMoneyMovementRepository.class);
    private final CompanyMoneyReimbursementRepository reimbursements =
            mock(CompanyMoneyReimbursementRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final BusinessAuditService audit = mock(BusinessAuditService.class);
    private final HrmsService service = new HrmsService(
            workers,
            attendance,
            advances,
            settlements,
            deductions,
            movements,
            reimbursements,
            users,
            audit
    );

    @Test
    void createsAdvanceAndFinanceRecordForOnlyTheSelectedWorker() {
        HrmsWorker selectedWorker = worker(OTHER_WORKER_ID, "Nour Ben Ali");
        AppUser administrator = user();
        when(workers.findByIdForUpdate(OTHER_WORKER_ID)).thenReturn(Optional.of(selectedWorker));
        when(advances.save(any(HrmsAdvance.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(movements.save(any(CompanyMoneyMovement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.createAdvance(
                OTHER_WORKER_ID,
                new AdvanceRequest(new BigDecimal("125.000"), WEEK_START, "Emergency"),
                USER_ID
        );

        var advanceCaptor = org.mockito.ArgumentCaptor.forClass(HrmsAdvance.class);
        verify(advances).save(advanceCaptor.capture());
        assertEquals(OTHER_WORKER_ID, result.workerId());
        assertEquals(FinanceApprovalStatus.APPROVED, result.approvalStatus());
        assertEquals(OTHER_WORKER_ID, advanceCaptor.getValue().getWorker().getId());
        assertEquals(new BigDecimal("125.000"), advanceCaptor.getValue().getAmount());

        var movementCaptor = org.mockito.ArgumentCaptor.forClass(CompanyMoneyMovement.class);
        verify(movements).save(movementCaptor.capture());
        assertEquals(OTHER_WORKER_ID, movementCaptor.getValue().getWorker().getId());
        assertEquals(advanceCaptor.getValue(), movementCaptor.getValue().getAdvance());
        assertEquals(FinanceApprovalStatus.APPROVED, movementCaptor.getValue().getApprovalStatus());
        verify(workers).findByIdForUpdate(OTHER_WORKER_ID);
        verify(workers, never()).findByIdForUpdate(WORKER_ID);
    }

    @Test
    void deletesUnusedAdvanceAndLinkedFinanceRecord() {
        HrmsWorker worker = worker(WORKER_ID, "Amina Ben Ali");
        AppUser administrator = user();
        HrmsAdvance advance = new HrmsAdvance(
                worker,
                WEEK_START,
                new BigDecimal("80.000"),
                "Advance",
                administrator
        );
        CompanyMoneyMovement movement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                CompanyMoneyMovement.WORKER_ADVANCE_CATEGORY,
                worker,
                null,
                new BigDecimal("80.000"),
                WEEK_START,
                "Worker advance: Amina Ben Ali",
                administrator,
                advance
        );
        when(advances.findByIdForUpdate(42L)).thenReturn(Optional.of(advance));
        when(movements.findByAdvance_Id(42L)).thenReturn(Optional.of(movement));

        service.deleteAdvance(42L, USER_ID);

        verify(movements).delete(movement);
        verify(advances).delete(advance);
        verify(audit).record(
                eq("ADVANCE"),
                eq(42L),
                eq("DELETED"),
                eq(administrator),
                any(),
                isNull()
        );
        verify(audit).record(
                eq("MONEY_MOVEMENT"),
                isNull(),
                eq("DELETED"),
                eq(administrator),
                any(),
                isNull()
        );
    }

    @Test
    void keepsAdvanceBalancesAndDetailsIsolatedBetweenWorkers() {
        HrmsWorker firstWorker = worker(WORKER_ID, "Amina Ben Ali");
        HrmsWorker secondWorker = worker(OTHER_WORKER_ID, "Nour Ben Ali");
        when(workers.findAllByActiveTrueOrderByNameAsc())
                .thenReturn(List.of(firstWorker, secondWorker));
        when(attendance.findAllByWorker_IdInAndWorkDateBetween(
                List.of(WORKER_ID, OTHER_WORKER_ID),
                WEEK_START,
                WEEK_START.plusDays(5)
        )).thenReturn(List.of());
        List<HrmsAdvance> workerAdvances = List.of(
                advance(firstWorker, new BigDecimal("100.000"), WEEK_START),
                advance(secondWorker, new BigDecimal("25.000"), WEEK_START)
        );
        when(advances.findAllByWorker_IdInOrderByIssuedOnAscIdAsc(
                List.of(WORKER_ID, OTHER_WORKER_ID)
        )).thenReturn(workerAdvances);
        when(settlements.findAllByWeekStartOrderByWorkerNameAsc(WEEK_START)).thenReturn(List.of());

        var payroll = service.getPayroll(WEEK_START);

        assertEquals(2, payroll.size());
        assertEquals(WORKER_ID, payroll.get(0).workerId());
        assertEquals(new BigDecimal("100.000"), payroll.get(0).advanceBalance());
        assertEquals(List.of(WORKER_ID), payroll.get(0).advances().stream()
                .map(HrmsDtos.AdvanceResponse::workerId)
                .toList());
        assertEquals(OTHER_WORKER_ID, payroll.get(1).workerId());
        assertEquals(new BigDecimal("25.000"), payroll.get(1).advanceBalance());
        assertEquals(List.of(OTHER_WORKER_ID), payroll.get(1).advances().stream()
                .map(HrmsDtos.AdvanceResponse::workerId)
                .toList());
    }

    @Test
    void appliesChosenDeductionAcrossOldestAdvancesAndCarriesTheRemainder() {
        HrmsWorker worker = worker();
        AppUser administrator = user();
        HrmsAdvance oldest = advance(worker, new BigDecimal("100.000"), WEEK_START.minusDays(7));
        HrmsAdvance newest = advance(worker, new BigDecimal("50.000"), WEEK_START.minusDays(2));
        configureCompleteWeek(worker, administrator, List.of(oldest, newest));
        when(advances.save(any(HrmsAdvance.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(deductions.save(any(PayrollDeduction.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(movements.save(any(CompanyMoneyMovement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(settlements.save(any(PayrollSettlement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(deductions.findAllBySettlement_IdOrderByAdvanceDateAscIdAsc(null))
                .thenReturn(List.of(
                        new PayrollDeduction(null, oldest, new BigDecimal("100.000"),
                                new BigDecimal("100.000"), BigDecimal.ZERO.setScale(3)),
                        new PayrollDeduction(null, newest, new BigDecimal("50.000"),
                                new BigDecimal("20.000"), new BigDecimal("30.000"))
                ));

        var result = service.settlePayroll(
                WORKER_ID,
                new PayRequest(WEEK_START, new BigDecimal("120.000")),
                USER_ID
        );

        assertEquals(new BigDecimal("600.000"), result.earnedPay());
        assertEquals(new BigDecimal("120.000"), result.advanceDeduction());
        assertEquals(new BigDecimal("480.000"), result.cashPaid());
        assertEquals(new BigDecimal("30.000"), result.carryOver());
        assertEquals(2, result.advanceDetails().size());
        assertEquals(BigDecimal.ZERO.setScale(3), oldest.getRemainingBalance());
        assertEquals(new BigDecimal("30.000"), newest.getRemainingBalance());
        verify(advances).findOutstandingByWorkerForUpdate(WORKER_ID, WEEK_START.plusDays(5));
        verify(deductions, org.mockito.Mockito.times(2)).save(any(PayrollDeduction.class));
        verify(movements).save(any(CompanyMoneyMovement.class));
    }

    @Test
    void rejectsDeductionGreaterThanEarnedPayOrOutstandingAdvances() {
        HrmsWorker worker = worker();
        configureCompleteWeek(worker, user(), List.of(
                advance(worker, new BigDecimal("10.000"), WEEK_START.minusDays(1))
        ));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.settlePayroll(
                        WORKER_ID,
                        new PayRequest(WEEK_START, new BigDecimal("11.000")),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(settlements, never()).save(any(PayrollSettlement.class));
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
    }

    @Test
    void refusesToPayUntilAllSixAttendanceDaysAreRecorded() {
        HrmsWorker worker = worker();
        when(workers.findByIdForUpdate(WORKER_ID)).thenReturn(Optional.of(worker));
        when(settlements.findByWorkerAndWeekForUpdate(WORKER_ID, WEEK_START))
                .thenReturn(Optional.empty());
        when(settlements.findAllByWorker_IdOrderByWeekStartDesc(WORKER_ID)).thenReturn(List.of());
        when(attendance.findAllByWorker_IdAndWorkDateBetween(
                WORKER_ID,
                WEEK_START,
                WEEK_START.plusDays(5)
        )).thenReturn(List.of(new AttendanceRecord(worker, WEEK_START, AttendanceStatus.FULL_DAY)));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.settlePayroll(
                        WORKER_ID,
                        new PayRequest(WEEK_START, BigDecimal.ZERO.setScale(3)),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(settlements, never()).save(any(PayrollSettlement.class));
    }

    @Test
    void createsAndListsCompanyIncomeMovements() {
        AppUser administrator = user();
        LocalDate occurredOn = LocalDate.of(2026, 12, 8);
        CompanyMoneyMovement priorExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Carburant",
                null,
                null,
                new BigDecimal("75.000"),
                occurredOn.minusMonths(1),
                "Plein antérieur",
                administrator
        );
        priorExpense.markReimbursed(occurredOn, administrator);
        when(movements.save(any(CompanyMoneyMovement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(movements.findAllRelevantForDateRange(
                occurredOn.minusDays(1),
                occurredOn
        )).thenReturn(List.of(
                new CompanyMoneyMovement(
                        CashDirection.INFLOW,
                        "Vente de pièces",
                        null,
                        null,
                        new BigDecimal("125.500"),
                        occurredOn,
                        "Vente comptoir",
                        administrator
                ),
                priorExpense
        ));

        var created = service.createMoneyMovement(new MoneyMovementRequest(
                CashDirection.INFLOW,
                " Vente de pièces ",
                new BigDecimal("125.500"),
                occurredOn,
                " Vente comptoir "
        ), USER_ID);
        var listed = service.getMoneyMovements(occurredOn.minusDays(1), occurredOn);

        assertEquals(CashDirection.INFLOW, created.direction());
        assertEquals("Vente de pièces", created.category());
        assertEquals("Vente comptoir", created.description());
        assertEquals(2, listed.size());
        assertEquals(occurredOn.minusMonths(1), listed.get(1).occurredOn());
        assertEquals(occurredOn, listed.get(1).reimbursedOn());
        assertEquals("Sami", created.createdBy());
        assertEquals(2, listed.size());
        assertEquals(new BigDecimal("125.500"), listed.getFirst().amount());
    }

    @Test
    void createsCompanyExpenseMovements() {
        user();
        LocalDate occurredOn = LocalDate.of(2026, 12, 9);
        when(movements.save(any(CompanyMoneyMovement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var created = service.createMoneyMovement(new MoneyMovementRequest(
                CashDirection.OUTFLOW,
                "Carburant",
                new BigDecimal("68.000"),
                occurredOn,
                "Plein de carburant"
        ), USER_ID);

        assertEquals(CashDirection.OUTFLOW, created.direction());
        assertEquals("Carburant", created.category());
        assertEquals(new BigDecimal("68.000"), created.amount());
        assertEquals(FinanceApprovalStatus.APPROVED, created.approvalStatus());
        verify(movements).save(any(CompanyMoneyMovement.class));
    }

    @Test
    void recordsPartialReimbursementAndReturnsTheRemainingBalance() {
        AppUser administrator = user();
        CompanyMoneyMovement firstMovement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Carburant",
                null,
                null,
                new BigDecimal("68.000"),
                WEEK_START,
                "Plein de carburant",
                administrator
        );
        CompanyMoneyMovement secondMovement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Fournitures",
                null,
                null,
                new BigDecimal("32.000"),
                WEEK_START.minusDays(2),
                "Visserie",
                administrator
        );
        when(movements
                .findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                        USER_ID,
                        CashDirection.OUTFLOW
                ))
                .thenReturn(List.of(firstMovement, secondMovement));
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(new BigDecimal("0.000"));
        when(reimbursements.save(any(CompanyMoneyReimbursement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var reimbursed = service.reimburseMyOutstandingExpenses(
                USER_ID,
                new BigDecimal("40.000")
        );

        assertEquals("Sami", reimbursed.memberName());
        assertEquals(new BigDecimal("40.000"), reimbursed.amount());
        assertEquals(new BigDecimal("60.000"), reimbursed.remainingAmount());
        assertEquals(LocalDate.now(), reimbursed.reimbursedOn());
        assertEquals("Sami", reimbursed.reimbursedBy());
        assertNull(firstMovement.getReimbursedOn());
        assertNull(secondMovement.getReimbursedOn());
        verify(movements).findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                USER_ID,
                CashDirection.OUTFLOW
        );
        verify(reimbursements).save(any(CompanyMoneyReimbursement.class));
        verify(audit).record(
                eq("MONEY_REIMBURSEMENT"),
                isNull(),
                eq("CREATED"),
                eq(administrator),
                isNull(),
                any()
        );
    }

    @Test
    void rejectsReimbursementAboveTheOutstandingBalance() {
        AppUser administrator = user();
        CompanyMoneyMovement movement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Carburant",
                null,
                null,
                new BigDecimal("100.000"),
                WEEK_START,
                "Plein de carburant",
                administrator
        );
        when(movements.findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                USER_ID,
                CashDirection.OUTFLOW
        )).thenReturn(List.of(movement));
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(new BigDecimal("75.000"));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.reimburseMyOutstandingExpenses(USER_ID, new BigDecimal("25.001"))
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(reimbursements, never()).save(any(CompanyMoneyReimbursement.class));
    }

    @Test
    void doesNotConfirmAnEmptyReimbursement() {
        user();
        when(movements
                .findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                        USER_ID,
                        CashDirection.OUTFLOW
                ))
                .thenReturn(List.of());
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(new BigDecimal("0.000"));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.reimburseMyOutstandingExpenses(USER_ID, new BigDecimal("10.000"))
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(reimbursements, never()).save(any(CompanyMoneyReimbursement.class));
    }

    @Test
    void trackingOverviewExcludesSystemManagedExpenses() {
        AppUser administrator = user();
        CompanyMoneyMovement manualExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Carburant",
                null,
                null,
                new BigDecimal("68.000"),
                WEEK_START,
                "Plein de carburant",
                administrator
        );
        CompanyMoneyMovement managedExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY,
                null,
                null,
                new BigDecimal("300.000"),
                WEEK_START,
                "Paiement transporteur",
                administrator
        );
        when(movements.findAllByDirectionOrderByOccurredOnDescCreatedAtDesc(CashDirection.OUTFLOW))
                .thenReturn(List.of(manualExpense, managedExpense));

        var tracked = service.getTrackableMoneyMovements();

        assertEquals(1, tracked.size());
        assertEquals("Carburant", tracked.getFirst().category());
    }

    @Test
    void doesNotAllowAReimbursedExpenseToBeEdited() {
        AppUser administrator = user();
        CompanyMoneyMovement movement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Carburant",
                null,
                null,
                new BigDecimal("68.000"),
                WEEK_START,
                "Plein de carburant",
                administrator
        );
        movement.markReimbursed(WEEK_START, administrator);
        when(movements.findByIdForUpdateWithAdvance(42L)).thenReturn(Optional.of(movement));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.updateMoneyMovement(
                        42L,
                        new MoneyMovementRequest(
                                CashDirection.OUTFLOW,
                                "Carburant",
                                new BigDecimal("75.000"),
                                WEEK_START,
                                "Montant modifié"
                        ),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
    }

    @Test
    void deletesAnOwnedUnreimbursedPersonalExpense() {
        AppUser administrator = user();
        CompanyMoneyMovement movement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Carburant",
                null,
                null,
                new BigDecimal("68.000"),
                WEEK_START,
                "Plein de carburant",
                administrator
        );
        when(movements.findByIdForUpdateWithAdvance(42L)).thenReturn(Optional.of(movement));
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(new BigDecimal("0.000"));

        service.deleteMoneyMovement(42L, USER_ID);

        verify(movements).delete(movement);
        verify(audit).record(
                eq("MONEY_MOVEMENT"),
                eq(42L),
                eq("DELETED"),
                eq(administrator),
                any(),
                isNull()
        );
    }

    @Test
    void rejectsDeletingAnotherUsersPersonalExpense() {
        AppUser otherUser = mock(AppUser.class);
        when(otherUser.getId()).thenReturn(OTHER_WORKER_ID);
        CompanyMoneyMovement movement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Carburant",
                null,
                null,
                new BigDecimal("68.000"),
                WEEK_START,
                "Plein de carburant",
                otherUser
        );
        when(movements.findByIdForUpdateWithAdvance(42L)).thenReturn(Optional.of(movement));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.deleteMoneyMovement(42L, USER_ID)
        );

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
        verify(movements, never()).delete(any(CompanyMoneyMovement.class));
    }

    @Test
    void rejectsInvalidCompanyMovementDateRange() {
        LocalDate from = LocalDate.of(2026, 12, 9);
        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.getMoneyMovements(from, from.minusDays(1))
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(movements, never())
                .findAllRelevantForDateRange(any(), any());
    }

    private HrmsWorker worker() {
        return worker(WORKER_ID, "Amina Ben Ali");
    }

    private HrmsWorker worker(Long id, String name) {
        HrmsWorker worker = mock(HrmsWorker.class);
        when(worker.getId()).thenReturn(id);
        when(worker.getName()).thenReturn(name);
        when(worker.getRole()).thenReturn("Soudeuse");
        when(worker.getWeeklySalary()).thenReturn(new BigDecimal("600.000"));
        when(worker.getCreatedWeek()).thenReturn(WEEK_START);
        when(worker.isActive()).thenReturn(true);
        return worker;
    }

    private AppUser user() {
        AppUser user = mock(AppUser.class);
        when(user.getId()).thenReturn(USER_ID);
        when(user.getDisplayName()).thenReturn("Sami");
        when(user.getEmail()).thenReturn("sami@stedimassi.local");
        when(users.findById(USER_ID)).thenReturn(Optional.of(user));
        return user;
    }

    private HrmsAdvance advance(HrmsWorker worker, BigDecimal amount, LocalDate date) {
        AppUser recordedBy = user();
        return new HrmsAdvance(worker, date, amount, "Advance", recordedBy);
    }

    private void configureCompleteWeek(
            HrmsWorker worker,
            AppUser administrator,
            List<HrmsAdvance> outstanding
    ) {
        when(workers.findByIdForUpdate(WORKER_ID)).thenReturn(Optional.of(worker));
        when(settlements.findByWorkerAndWeekForUpdate(WORKER_ID, WEEK_START))
                .thenReturn(Optional.empty());
        when(settlements.findAllByWorker_IdOrderByWeekStartDesc(WORKER_ID)).thenReturn(List.of());
        when(attendance.findAllByWorker_IdAndWorkDateBetween(
                WORKER_ID,
                WEEK_START,
                WEEK_START.plusDays(5)
        )).thenReturn(List.of(
                new AttendanceRecord(worker, WEEK_START, AttendanceStatus.FULL_DAY),
                new AttendanceRecord(worker, WEEK_START.plusDays(1), AttendanceStatus.FULL_DAY),
                new AttendanceRecord(worker, WEEK_START.plusDays(2), AttendanceStatus.FULL_DAY),
                new AttendanceRecord(worker, WEEK_START.plusDays(3), AttendanceStatus.FULL_DAY),
                new AttendanceRecord(worker, WEEK_START.plusDays(4), AttendanceStatus.FULL_DAY),
                new AttendanceRecord(worker, WEEK_START.plusDays(5), AttendanceStatus.FULL_DAY)
        ));
        when(advances.findOutstandingByWorkerForUpdate(WORKER_ID, WEEK_START.plusDays(5)))
                .thenReturn(outstanding);
        when(users.findById(USER_ID)).thenReturn(Optional.of(administrator));
    }
}
