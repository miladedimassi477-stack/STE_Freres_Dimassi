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
import com.stedimassi.workspace.hrms.HrmsDtos.AncientExpenseRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.FinanceEntryRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.PayRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementRequest;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import com.stedimassi.workspace.user.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class HrmsServiceTest {
    private static final Long WORKER_ID = 3L;
    private static final Long OTHER_WORKER_ID = 9L;
    private static final Long USER_ID = 7L;
    private static final Long ADMIN_ID = 11L;
    private static final LocalDate WEEK_START = LocalDate.of(2026, 12, 7);

    private final HrmsWorkerRepository workers = mock(HrmsWorkerRepository.class);
    private final AttendanceRecordRepository attendance = mock(AttendanceRecordRepository.class);
    private final HrmsAdvanceRepository advances = mock(HrmsAdvanceRepository.class);
    private final PayrollSettlementRepository settlements = mock(PayrollSettlementRepository.class);
    private final PayrollDeductionRepository deductions = mock(PayrollDeductionRepository.class);
    private final CompanyMoneyMovementRepository movements = mock(CompanyMoneyMovementRepository.class);
    private final CompanyMoneyReimbursementRepository reimbursements =
            mock(CompanyMoneyReimbursementRepository.class);
    private final HistoricalSpendingStateRepository historicalSpendingStates =
            mock(HistoricalSpendingStateRepository.class);
    private final PersonalPocketTrackingConfigRepository pocketTrackingConfig =
            mock(PersonalPocketTrackingConfigRepository.class);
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
            historicalSpendingStates,
            pocketTrackingConfig,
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
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(new CompanyMoneyMovement(
                        CashDirection.INFLOW,
                        MoneyPool.BUREAU,
                        "BUREAU_MONEY_IN",
                        new BigDecimal("500.000"),
                        WEEK_START,
                        "Dépôt Bureau",
                        administrator
                )));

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
        var payrollMovementCaptor = org.mockito.ArgumentCaptor.forClass(CompanyMoneyMovement.class);
        verify(movements).save(payrollMovementCaptor.capture());
        CompanyMoneyMovement payrollMovement = payrollMovementCaptor.getValue();
        assertEquals(MoneyPool.BUREAU, payrollMovement.getMoneyPool());
        assertEquals(CompanyMoneyMovement.WORKER_PAYROLL_CATEGORY, payrollMovement.getCategory());
        assertEquals(new BigDecimal("480.000"), payrollMovement.getAmount());
    }

    @Test
    void refusesPayrollWhenBureauCannotCoverTheNetPay() {
        HrmsWorker worker = worker();
        AppUser administrator = user();
        configureCompleteWeek(worker, administrator, List.of());
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(new CompanyMoneyMovement(
                        CashDirection.INFLOW,
                        MoneyPool.BUREAU,
                        "BUREAU_MONEY_IN",
                        new BigDecimal("479.000"),
                        WEEK_START,
                        "Dépôt Bureau",
                        administrator
                )));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.settlePayroll(
                        WORKER_ID,
                        new PayRequest(WEEK_START, BigDecimal.ZERO.setScale(3)),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        assertEquals("The Bureau balance is insufficient to pay this payroll.", error.getReason());
        verify(settlements, never()).save(any(PayrollSettlement.class));
        verify(advances, never()).save(any(HrmsAdvance.class));
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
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

        var created = service.addPoolEntry(
                MoneyPool.BUREAU,
                new FinanceEntryRequest(
                new BigDecimal("125.500"),
                occurredOn,
                " Vente comptoir "
                ),
                USER_ID
        );
        var listed = service.getMoneyMovements(occurredOn.minusDays(1), occurredOn);

        assertEquals(CashDirection.INFLOW, created.direction());
        assertEquals(MoneyPool.BUREAU, created.moneyPool());
        assertEquals("BUREAU_MONEY_IN", created.category());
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
        when(pocketTrackingConfig.findTrackingStartedOn()).thenReturn(Optional.of(occurredOn.minusDays(1)));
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
    void onlyAdministratorsCanCreateAncientExpensesForSamiOrZied() {
        AppUser sami = user();
        AppUser administrator = mock(AppUser.class);
        when(administrator.getId()).thenReturn(ADMIN_ID);
        when(administrator.getDisplayName()).thenReturn("Miled");
        when(administrator.getEmail()).thenReturn("miled@stedimassi.local");
        when(administrator.getRole()).thenReturn(UserRole.ADMIN);
        when(users.findById(ADMIN_ID)).thenReturn(Optional.of(administrator));
        when(users.findAll()).thenReturn(List.of(sami, administrator));

        LocalDate trackingStart = LocalDate.of(2026, 12, 20);
        LocalDate oldDate = trackingStart.minusYears(2);
        when(pocketTrackingConfig.findTrackingStartedOn()).thenReturn(Optional.of(trackingStart));
        when(historicalSpendingStates.findByIdForUpdate(HistoricalSpendingState.SINGLETON_ID))
                .thenReturn(Optional.of(new HistoricalSpendingState()));
        when(movements.save(any(CompanyMoneyMovement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ResponseStatusException regularUser = assertThrows(
                ResponseStatusException.class,
                () -> service.createMoneyMovement(new MoneyMovementRequest(
                CashDirection.OUTFLOW,
                "ANCIENNE_DEPENSE",
                new BigDecimal("45.000"),
                oldDate,
                "Ancien achat"
                ), USER_ID)
        );
        assertEquals(HttpStatus.FORBIDDEN, regularUser.getStatusCode());

        var created = service.createAncientExpense(new AncientExpenseRequest(
                "Sami",
                new BigDecimal("45.000"),
                oldDate,
                "Ancien achat"
        ), ADMIN_ID);

        assertEquals(oldDate, created.occurredOn());
        assertEquals("ANCIENNE_DEPENSE", created.category());
        assertEquals("Sami", created.createdBy());
        var savedMovement = org.mockito.ArgumentCaptor.forClass(CompanyMoneyMovement.class);
        verify(movements).save(savedMovement.capture());
        assertEquals(sami, savedMovement.getValue().getCreatedBy());
        verify(reimbursements, never()).save(any(CompanyMoneyReimbursement.class));
    }

    @Test
    void settlesOnlyTheOldSpendingDifferenceAndClosesFurtherOldEntries() {
        AppUser sami = mock(AppUser.class);
        when(sami.getId()).thenReturn(USER_ID);
        when(sami.getDisplayName()).thenReturn("Sami");
        AppUser zied = mock(AppUser.class);
        when(zied.getId()).thenReturn(8L);
        when(zied.getDisplayName()).thenReturn("Zied");
        AppUser administrator = mock(AppUser.class);
        when(administrator.getId()).thenReturn(ADMIN_ID);
        when(administrator.getDisplayName()).thenReturn("Miled");
        when(administrator.getRole()).thenReturn(UserRole.ADMIN);
        when(users.findById(ADMIN_ID)).thenReturn(Optional.of(administrator));
        when(users.findAll()).thenReturn(List.of(sami, zied, administrator));

        CompanyMoneyMovement samiExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW, "ANCIENNE_DEPENSE", null, null,
                new BigDecimal("100.000"), WEEK_START.minusYears(2), "Old expense", sami
        );
        CompanyMoneyMovement ziedExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW, "ANCIENNE_DEPENSE", null, null,
                new BigDecimal("40.000"), WEEK_START.minusYears(2), "Old expense", zied
        );
        when(movements.findAll()).thenReturn(List.of(samiExpense, ziedExpense));
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(BigDecimal.ZERO);
        when(reimbursements.sumAmountsByMemberId(8L)).thenReturn(BigDecimal.ZERO);
        HistoricalSpendingState state = new HistoricalSpendingState();
        when(historicalSpendingStates.findByIdForUpdate(HistoricalSpendingState.SINGLETON_ID))
                .thenReturn(Optional.of(state));
        when(historicalSpendingStates.save(state)).thenReturn(state);

        var result = service.settleHistoricalSpendingDifference(ADMIN_ID);

        assertEquals(new BigDecimal("40.000"), result.samiOutstanding());
        assertEquals(new BigDecimal("40.000"), result.ziedOutstanding());
        assertEquals(BigDecimal.ZERO.setScale(3), result.difference());
        assertEquals("Sami", state.getSettledMember().getDisplayName());
        assertEquals(new BigDecimal("60.000"), state.getSettlementAmount());
        assertEquals(true, result.closed());
        when(historicalSpendingStates.findById(HistoricalSpendingState.SINGLETON_ID))
                .thenReturn(Optional.of(state));
        var spendingAfterSettlement = service.getUserSpendingTotals();
        assertEquals(new BigDecimal("40.000"), spendingAfterSettlement.get(0).spendingTotal());
        assertEquals(new BigDecimal("40.000"), spendingAfterSettlement.get(1).spendingTotal());
        when(historicalSpendingStates.findByIdForUpdate(HistoricalSpendingState.SINGLETON_ID))
                .thenReturn(Optional.of(state));
        ResponseStatusException closed = assertThrows(
                ResponseStatusException.class,
                () -> service.createAncientExpense(
                        new AncientExpenseRequest(
                                "Sami",
                                new BigDecimal("10.000"),
                                WEEK_START.minusYears(2),
                                "Too late"
                        ),
                        ADMIN_ID
                )
        );
        assertEquals(HttpStatus.CONFLICT, closed.getStatusCode());
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
        verify(reimbursements, never()).save(any(CompanyMoneyReimbursement.class));
    }

    @Test
    void doesNotAllowRegularUsersToConvertNewExpensesIntoOldExpenses() {
        AppUser sami = user();
        CompanyMoneyMovement movement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Spending",
                null,
                null,
                new BigDecimal("25.000"),
                WEEK_START,
                "Fuel",
                sami
        );
        when(movements.findByIdForUpdateWithAdvance(1L)).thenReturn(Optional.of(movement));

        ResponseStatusException forbidden = assertThrows(
                ResponseStatusException.class,
                () -> service.updateMoneyMovement(
                        1L,
                        new MoneyMovementRequest(
                                CashDirection.OUTFLOW,
                                "ANCIENNE_DEPENSE",
                                new BigDecimal("25.000"),
                                WEEK_START.minusYears(1),
                                "Fuel"
                        ),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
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
        CompanyMoneyMovement bureauIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BUREAU_MONEY_IN",
                new BigDecimal("100.000"),
                WEEK_START,
                null,
                administrator
        );
        when(movements.findAll()).thenReturn(List.of(firstMovement, secondMovement, bureauIncome));
        when(users.findAll()).thenReturn(List.of(administrator));
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(bureauIncome));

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
    void poolSummaryUsesOnlyEntriesCategorizedForEachPool() {
        AppUser administrator = user();
        CompanyMoneyMovement bureauIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BUREAU_MONEY_IN",
                new BigDecimal("100.000"),
                WEEK_START,
                null,
                administrator
        );
        CompanyMoneyMovement bureauPlateauAdvance = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                CompanyMoneyMovement.PLATEAU_CARRIER_ADVANCE_CATEGORY,
                new BigDecimal("20.000"),
                WEEK_START,
                "Plateau advance",
                administrator
        );
        CompanyMoneyMovement bureauPlateauPayment = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY,
                new BigDecimal("10.000"),
                WEEK_START,
                "Plateau payment",
                administrator
        );
        CompanyMoneyMovement personalSpending = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Carburant",
                null,
                null,
                new BigDecimal("25.000"),
                WEEK_START,
                "Personal spending",
                administrator
        );
        CompanyMoneyMovement bureauWithdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "BUREAU_WITHDRAWAL",
                new BigDecimal("10.000"),
                WEEK_START,
                "Retrait",
                administrator
        );
        CompanyMoneyMovement reimbursement = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "USER_REIMBURSEMENT",
                new BigDecimal("5.000"),
                WEEK_START,
                "Remboursement",
                administrator
        );
        CompanyMoneyMovement payroll = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                CompanyMoneyMovement.WORKER_PAYROLL_CATEGORY,
                new BigDecimal("40.000"),
                WEEK_START,
                "Paie",
                administrator
        );
        CompanyMoneyMovement miscategorizedBankIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BANK_CHEQUE",
                new BigDecimal("200.000"),
                WEEK_START,
                "Chèque",
                administrator
        );
        CompanyMoneyMovement bankIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BANK,
                "BANK_CHEQUE",
                new BigDecimal("70.000"),
                WEEK_START,
                "Chèque Banque",
                administrator
        );
        CompanyMoneyMovement bankPlateauPayment = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BANK,
                CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY,
                new BigDecimal("15.000"),
                WEEK_START,
                "Plateau payment",
                administrator
        );
        CompanyMoneyMovement bankWithdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BANK,
                "BANK_WITHDRAWAL",
                new BigDecimal("20.000"),
                WEEK_START,
                "Retrait Banque",
                administrator
        );
        CompanyMoneyMovement bankPayroll = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BANK,
                CompanyMoneyMovement.WORKER_PAYROLL_CATEGORY,
                new BigDecimal("25.000"),
                WEEK_START,
                "Weekly payroll",
                administrator
        );
        CompanyMoneyMovement miscategorizedBureauIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BANK,
                "BUREAU_MONEY_IN",
                new BigDecimal("300.000"),
                WEEK_START,
                "Dépôt Bureau",
                administrator
        );
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(
                        bureauIncome,
                        bureauPlateauAdvance,
                        bureauPlateauPayment,
                        personalSpending,
                        bureauWithdrawal,
                        reimbursement,
                        payroll,
                        miscategorizedBankIncome
                ));
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BANK))
                .thenReturn(List.of(
                        bankIncome,
                        bankPlateauPayment,
                        bankWithdrawal,
                        bankPayroll,
                        miscategorizedBureauIncome
                ));

        var summary = service.getPoolSummary();

        assertEquals(new BigDecimal("75.000"), summary.bureauTotal());
        assertEquals(new BigDecimal("65.000"), summary.bankTotal());
        assertEquals(new BigDecimal("140.000"), summary.companyTotal());
    }

    @Test
    void monthlyIncomeCountsOnlyPoolMoneyInCategories() {
        AppUser administrator = user();
        CompanyMoneyMovement bureauIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BUREAU_MONEY_IN",
                new BigDecimal("100.000"),
                WEEK_START,
                "Dépôt Bureau",
                administrator
        );
        CompanyMoneyMovement bureauPlateauAdvance = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                CompanyMoneyMovement.PLATEAU_CARRIER_ADVANCE_CATEGORY,
                new BigDecimal("25.000"),
                WEEK_START,
                "Plateau advance",
                administrator
        );
        CompanyMoneyMovement bankIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BANK,
                "BANK_CHEQUE",
                new BigDecimal("50.000"),
                WEEK_START,
                "Chèque Banque",
                administrator
        );
        CompanyMoneyMovement bankPlateauPayment = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BANK,
                CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY,
                new BigDecimal("75.000"),
                WEEK_START,
                "Plateau payment",
                administrator
        );
        CompanyMoneyMovement unrelatedBureauIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "OTHER_INCOME",
                new BigDecimal("200.000"),
                WEEK_START,
                "Autre entrée",
                administrator
        );
        CompanyMoneyMovement mismatchedBankIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BANK,
                "BUREAU_MONEY_IN",
                new BigDecimal("300.000"),
                WEEK_START,
                "Dépôt Bureau mal catégorisé",
                administrator
        );
        when(movements.findAll()).thenReturn(List.of(
                bureauIncome,
                bureauPlateauAdvance,
                bankIncome,
                bankPlateauPayment,
                unrelatedBureauIncome,
                mismatchedBankIncome
        ));

        var december = service.getMonthlyIncome(2026).get(11);

        assertEquals(new BigDecimal("125.000"), december.bureauIncome());
        assertEquals(new BigDecimal("125.000"), december.bankIncome());
        assertEquals(new BigDecimal("250.000"), december.totalIncome());
    }

    @Test
    void personalPocketsStartTodayAndApplyWithdrawalsSpendingAndReimbursements() {
        LocalDate trackingStart = LocalDate.now().minusDays(2);
        LocalDate today = LocalDate.now();
        AppUser sami = mock(AppUser.class);
        when(sami.getDisplayName()).thenReturn("Sami");
        AppUser zied = mock(AppUser.class);
        when(zied.getDisplayName()).thenReturn("Zied");

        CompanyMoneyMovement olderWithdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "BUREAU_WITHDRAWAL",
                new BigDecimal("50.000"),
                trackingStart.minusDays(1),
                "Old withdrawal",
                sami
        );
        CompanyMoneyMovement withdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "BUREAU_WITHDRAWAL",
                new BigDecimal("100.000"),
                trackingStart,
                "Bureau withdrawal",
                zied
        );
        CompanyMoneyMovement workerPayroll = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                CompanyMoneyMovement.WORKER_PAYROLL_CATEGORY,
                new BigDecimal("300.000"),
                trackingStart,
                "Worker payroll",
                zied
        );
        CompanyMoneyMovement samiWithdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "BUREAU_WITHDRAWAL",
                new BigDecimal("40.000"),
                trackingStart,
                "Sami Bureau withdrawal",
                sami
        );
        CompanyMoneyMovement bankWithdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BANK,
                "BANK_WITHDRAWAL",
                new BigDecimal("25.000"),
                trackingStart,
                "Bank withdrawal",
                zied
        );
        CompanyMoneyMovement samiExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Fournitures",
                null,
                null,
                new BigDecimal("20.000"),
                trackingStart.plusDays(1),
                "Sami expense",
                sami
        );
        CompanyMoneyMovement samiAncientExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "ANCIENNE_DEPENSE",
                null,
                null,
                new BigDecimal("15.000"),
                trackingStart.plusDays(1),
                "Sami ancient expense",
                sami
        );
        CompanyMoneyMovement ziedExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Fournitures",
                null,
                null,
                new BigDecimal("30.000"),
                trackingStart.plusDays(1),
                "Zied expense",
                zied
        );
        CompanyMoneyReimbursement samiReimbursement = new CompanyMoneyReimbursement(
                sami,
                new BigDecimal("10.000"),
                today,
                sami
        );
        CompanyMoneyReimbursement additionalSamiReimbursement = new CompanyMoneyReimbursement(
                sami,
                new BigDecimal("10.000"),
                today,
                sami
        );

        when(pocketTrackingConfig.findTrackingStartedOn()).thenReturn(Optional.of(trackingStart));
        when(movements.findAllByOccurredOnBetweenOrderByOccurredOnAscCreatedAtAsc(trackingStart, today))
                .thenReturn(List.of(
                        olderWithdrawal,
                        withdrawal,
                        workerPayroll,
                        samiWithdrawal,
                        bankWithdrawal,
                        samiExpense,
                        samiAncientExpense,
                        ziedExpense
                ));
        when(reimbursements.findAllByReimbursedOnBetweenOrderByReimbursedOnAscIdAsc(trackingStart, today))
                .thenReturn(List.of(samiReimbursement, additionalSamiReimbursement));

        var summary = service.getPersonalPocketSummary();

        assertEquals(trackingStart, summary.trackingStartedOn());
        assertEquals(new BigDecimal("70.000"), summary.samiBalance());
        assertEquals(new BigDecimal("40.000"), summary.ziedBalance());
        assertEquals(new BigDecimal("70.000"), summary.weekly().getLast().samiBalance());
        assertEquals(new BigDecimal("40.000"), summary.monthly().getLast().ziedBalance());
        assertEquals(new BigDecimal("70.000"), summary.yearly().getLast().samiBalance());
        verify(movements).findAllByOccurredOnBetweenOrderByOccurredOnAscCreatedAtAsc(trackingStart, today);
    }

    @Test
    void ancientExpensesAndTheirSettlementDoNotChangePocketBalances() {
        LocalDate trackingStart = LocalDate.now().minusDays(2);
        LocalDate today = LocalDate.now();
        AppUser sami = mock(AppUser.class);
        when(sami.getId()).thenReturn(USER_ID);
        when(sami.getDisplayName()).thenReturn("Sami");
        AppUser zied = mock(AppUser.class);
        when(zied.getId()).thenReturn(8L);
        when(zied.getDisplayName()).thenReturn("Zied");
        AppUser administrator = mock(AppUser.class);

        CompanyMoneyMovement samiAncientExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "ANCIENNE_DEPENSE",
                null,
                null,
                new BigDecimal("100.000"),
                trackingStart.minusDays(1),
                "Old Sami expense",
                sami
        );
        CompanyMoneyMovement ziedAncientExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "ANCIENNE_DEPENSE",
                null,
                null,
                new BigDecimal("40.000"),
                trackingStart.minusDays(1),
                "Old Zied expense",
                zied
        );
        HistoricalSpendingState state = new HistoricalSpendingState();
        state.settle(new BigDecimal("60.000"), sami, today, administrator);

        when(pocketTrackingConfig.findTrackingStartedOn()).thenReturn(Optional.of(trackingStart));
        when(movements.findAll()).thenReturn(List.of(samiAncientExpense, ziedAncientExpense));
        when(movements.findAllByOccurredOnBetweenOrderByOccurredOnAscCreatedAtAsc(trackingStart, today))
                .thenReturn(List.of());
        when(reimbursements.findAllByReimbursedOnBetweenOrderByReimbursedOnAscIdAsc(trackingStart, today))
                .thenReturn(List.of());
        when(reimbursements.findAllByOrderByReimbursedOnAscIdAsc()).thenReturn(List.of());
        when(users.findAll()).thenReturn(List.of(sami, zied));
        when(historicalSpendingStates.findById(HistoricalSpendingState.SINGLETON_ID))
                .thenReturn(Optional.of(state));

        var summary = service.getPersonalPocketSummary();

        assertEquals(BigDecimal.ZERO.setScale(3), summary.samiBalance());
        assertEquals(BigDecimal.ZERO.setScale(3), summary.ziedBalance());
        assertEquals(BigDecimal.ZERO.setScale(3), summary.yearly().getLast().samiBalance());
        assertEquals(BigDecimal.ZERO.setScale(3), summary.yearly().getLast().ziedBalance());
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
    void rejectsEditingAnotherUsersPersonalExpense() {
        AppUser actor = user();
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

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
        verify(movements, never()).save(any(CompanyMoneyMovement.class));
        verify(audit, never()).record(
                eq("MONEY_MOVEMENT"),
                eq(42L),
                eq("UPDATED"),
                eq(actor),
                any(),
                any()
        );
    }

    @Test
    void miledAdministratorCanEditAnotherUsersPersonalExpense() {
        AppUser miled = mock(AppUser.class);
        when(miled.getId()).thenReturn(ADMIN_ID);
        when(miled.getDisplayName()).thenReturn("Miled");
        when(miled.getEmail()).thenReturn("miled@stedimassi.local");
        when(miled.getRole()).thenReturn(UserRole.ADMIN);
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
        when(users.findById(ADMIN_ID)).thenReturn(Optional.of(miled));
        when(movements.findByIdForUpdateWithAdvance(42L)).thenReturn(Optional.of(movement));
        when(movements.findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                OTHER_WORKER_ID,
                CashDirection.OUTFLOW
        )).thenReturn(List.of(movement));
        when(reimbursements.sumAmountsByMemberId(OTHER_WORKER_ID)).thenReturn(BigDecimal.ZERO);
        when(pocketTrackingConfig.findTrackingStartedOn()).thenReturn(Optional.of(WEEK_START.minusDays(1)));

        service.updateMoneyMovement(
                42L,
                new MoneyMovementRequest(
                        CashDirection.OUTFLOW,
                        "Carburant",
                        new BigDecimal("75.000"),
                        WEEK_START,
                        "Montant modifié"
                ),
                ADMIN_ID
        );

        assertEquals(new BigDecimal("75.000"), movement.getAmount());
        verify(movements).save(movement);
        verify(audit).record(
                eq("MONEY_MOVEMENT"),
                eq(42L),
                eq("UPDATED"),
                eq(miled),
                any(),
                any()
        );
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
        when(movements.findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                USER_ID,
                CashDirection.OUTFLOW
        )).thenReturn(List.of(movement));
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
        AppUser actor = user();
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
        verify(audit, never()).record(
                eq("MONEY_MOVEMENT"),
                eq(42L),
                eq("DELETED"),
                eq(actor),
                any(),
                isNull()
        );
    }

    @Test
    void miledAdministratorCanDeleteAnotherUsersPersonalExpense() {
        AppUser miled = mock(AppUser.class);
        when(miled.getId()).thenReturn(ADMIN_ID);
        when(miled.getDisplayName()).thenReturn("Miled");
        when(miled.getEmail()).thenReturn("miled@stedimassi.local");
        when(miled.getRole()).thenReturn(UserRole.ADMIN);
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
        when(users.findById(ADMIN_ID)).thenReturn(Optional.of(miled));
        when(movements.findByIdForUpdateWithAdvance(42L)).thenReturn(Optional.of(movement));

        service.deleteMoneyMovement(42L, ADMIN_ID);

        verify(movements).delete(movement);
        verify(audit).record(
                eq("MONEY_MOVEMENT"),
                eq(42L),
                eq("DELETED"),
                eq(miled),
                any(),
                isNull()
        );
    }

    @Test
    void administratorCanDeleteOldExpenseAfterSettlementAndNetSpendingStaysAtZero() {
        AppUser sami = mock(AppUser.class);
        when(sami.getId()).thenReturn(USER_ID);
        when(sami.getDisplayName()).thenReturn("Sami");
        AppUser administrator = mock(AppUser.class);
        when(administrator.getId()).thenReturn(ADMIN_ID);
        when(administrator.getDisplayName()).thenReturn("Miled");
        when(administrator.getRole()).thenReturn(UserRole.ADMIN);
        CompanyMoneyMovement ancientExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "ANCIENNE_DEPENSE",
                null,
                null,
                new BigDecimal("25.000"),
                WEEK_START.minusYears(2),
                "Old Sami expense",
                sami
        );
        HistoricalSpendingState state = new HistoricalSpendingState();
        state.settle(new BigDecimal("30.000"), sami, LocalDate.now(), administrator);
        when(movements.findByIdForUpdateWithAdvance(45L)).thenReturn(Optional.of(ancientExpense));
        when(users.findById(ADMIN_ID)).thenReturn(Optional.of(administrator));
        when(users.findAll()).thenReturn(List.of(sami, administrator));
        when(movements.findAll()).thenReturn(List.of());
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(new BigDecimal("40.000"));
        when(historicalSpendingStates.findById(HistoricalSpendingState.SINGLETON_ID))
                .thenReturn(Optional.of(state));

        service.deleteMoneyMovement(45L, ADMIN_ID);
        var spending = service.getUserSpendingTotals();

        verify(movements).delete(ancientExpense);
        assertEquals(BigDecimal.ZERO.setScale(3), spending.getFirst().spendingTotal());
    }

    @Test
    void deletesABureauMoneyInEntryWithoutMakingThePoolNegative() {
        AppUser administrator = user();
        CompanyMoneyMovement entry = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BUREAU_MONEY_IN",
                new BigDecimal("50.000"),
                LocalDate.now(),
                "Dépôt",
                administrator
        );
        when(movements.findByIdForUpdateWithAdvance(42L)).thenReturn(Optional.of(entry));
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(entry));

        service.deleteMoneyMovement(42L, USER_ID);

        verify(movements).delete(entry);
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
    void deletesBureauWithdrawalsRecordedByAnyUser() {
        AppUser administrator = user();
        AppUser recordedBy = mock(AppUser.class);
        when(recordedBy.getId()).thenReturn(OTHER_WORKER_ID);
        CompanyMoneyMovement withdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "BUREAU_WITHDRAWAL",
                new BigDecimal("25.000"),
                WEEK_START,
                "Retrait",
                recordedBy
        );
        when(movements.findByIdForUpdateWithAdvance(44L)).thenReturn(Optional.of(withdrawal));

        service.deleteMoneyMovement(44L, USER_ID);

        verify(movements).delete(withdrawal);
        verify(audit).record(
                eq("MONEY_MOVEMENT"),
                eq(44L),
                eq("DELETED"),
                eq(administrator),
                any(),
                isNull()
        );
    }

    @Test
    void editsBureauWithdrawalAndKeepsThePoolBalanceValid() {
        AppUser administrator = user();
        CompanyMoneyMovement income = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BUREAU_MONEY_IN",
                new BigDecimal("100.000"),
                WEEK_START,
                "Dépôt",
                administrator
        );
        CompanyMoneyMovement withdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "BUREAU_WITHDRAWAL",
                new BigDecimal("30.000"),
                WEEK_START,
                "Retrait",
                administrator
        );
        when(movements.findByIdForUpdateWithAdvance(42L)).thenReturn(Optional.of(withdrawal));
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(income, withdrawal));

        service.updateMoneyMovement(
                42L,
                new MoneyMovementRequest(
                        CashDirection.OUTFLOW,
                        "BUREAU_WITHDRAWAL",
                        new BigDecimal("75.000"),
                        WEEK_START.plusDays(1),
                        "Retrait corrigé"
                ),
                USER_ID
        );

        assertEquals(new BigDecimal("75.000"), withdrawal.getAmount());
        assertEquals(WEEK_START.plusDays(1), withdrawal.getOccurredOn());
        assertEquals("Retrait corrigé", withdrawal.getDescription());
        verify(audit).record(
                eq("MONEY_MOVEMENT"),
                isNull(),
                eq("UPDATED"),
                eq(administrator),
                any(),
                any()
        );
    }

    @Test
    void rejectsEditingBureauIncomeWhenItWouldMakeThePoolNegative() {
        AppUser administrator = user();
        CompanyMoneyMovement income = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BUREAU_MONEY_IN",
                new BigDecimal("50.000"),
                WEEK_START,
                "Dépôt",
                administrator
        );
        CompanyMoneyMovement withdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "BUREAU_WITHDRAWAL",
                new BigDecimal("50.000"),
                WEEK_START,
                "Retrait",
                administrator
        );
        when(movements.findByIdForUpdateWithAdvance(45L)).thenReturn(Optional.of(income));
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(income, withdrawal));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.updateMoneyMovement(
                        45L,
                        new MoneyMovementRequest(
                                CashDirection.INFLOW,
                                "BUREAU_MONEY_IN",
                                new BigDecimal("25.000"),
                                WEEK_START,
                                "Dépôt corrigé"
                        ),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        assertEquals(new BigDecimal("50.000"), income.getAmount());
    }

    @Test
    void editsReimbursementAndItsBureauOutflowTogether() {
        AppUser administrator = user();
        BigDecimal oldAmount = new BigDecimal("20.000");
        CompanyMoneyMovement expense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Spending",
                null,
                null,
                new BigDecimal("100.000"),
                WEEK_START,
                "Dépense",
                administrator
        );
        CompanyMoneyMovement outflow = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "USER_REIMBURSEMENT",
                oldAmount,
                WEEK_START,
                "Remboursement Sami",
                administrator
        );
        CompanyMoneyReimbursement reimbursement = new CompanyMoneyReimbursement(
                administrator,
                oldAmount,
                WEEK_START,
                administrator
        );
        when(movements.findByIdForUpdateWithAdvance(43L)).thenReturn(Optional.of(outflow));
        when(reimbursements.findAllByAmountAndReimbursedOnAndReimbursedBy_IdOrderByIdAsc(
                oldAmount,
                WEEK_START,
                USER_ID
        )).thenReturn(List.of(reimbursement));
        when(movements.findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                USER_ID,
                CashDirection.OUTFLOW
        )).thenReturn(List.of(expense));
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(oldAmount);
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(outflow, new CompanyMoneyMovement(
                        CashDirection.INFLOW,
                        MoneyPool.BUREAU,
                        "BUREAU_MONEY_IN",
                        new BigDecimal("100.000"),
                        WEEK_START,
                        "Dépôt",
                        administrator
                )));

        service.updateMoneyMovement(
                43L,
                new MoneyMovementRequest(
                        CashDirection.OUTFLOW,
                        "USER_REIMBURSEMENT",
                        new BigDecimal("30.000"),
                        WEEK_START.plusDays(1),
                        "Changed description is not used for pair integrity"
                ),
                USER_ID
        );

        assertEquals(new BigDecimal("30.000"), reimbursement.getAmount());
        assertEquals(WEEK_START.plusDays(1), reimbursement.getReimbursedOn());
        assertEquals(new BigDecimal("30.000"), outflow.getAmount());
        assertEquals("Remboursement Sami", outflow.getDescription());
        verify(reimbursements).save(reimbursement);
        verify(movements).save(outflow);
    }

    @Test
    void rejectsDeletingABureauMoneyInEntryThatWouldMakeThePoolNegative() {
        AppUser administrator = user();
        CompanyMoneyMovement entry = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BUREAU_MONEY_IN",
                new BigDecimal("50.000"),
                WEEK_START,
                "Dépôt",
                administrator
        );
        CompanyMoneyMovement otherIncome = new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BUREAU,
                "BUREAU_MONEY_IN",
                new BigDecimal("30.000"),
                WEEK_START,
                "Autre dépôt",
                administrator
        );
        CompanyMoneyMovement withdrawal = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "BUREAU_WITHDRAWAL",
                new BigDecimal("70.000"),
                WEEK_START,
                "Retrait",
                administrator
        );
        when(movements.findByIdForUpdateWithAdvance(42L)).thenReturn(Optional.of(entry));
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BUREAU))
                .thenReturn(List.of(entry, otherIncome, withdrawal));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.deleteMoneyMovement(42L, USER_ID)
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(movements, never()).delete(any(CompanyMoneyMovement.class));
    }

    @Test
    void deletesAReimbursementAndItsBureauOutflowTogether() {
        AppUser administrator = user();
        LocalDate reimbursedOn = LocalDate.now();
        BigDecimal amount = new BigDecimal("40.000");
        CompanyMoneyMovement outflow = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "USER_REIMBURSEMENT",
                amount,
                reimbursedOn,
                "Remboursement Sami",
                administrator
        );
        CompanyMoneyReimbursement reimbursement = new CompanyMoneyReimbursement(
                administrator,
                amount,
                reimbursedOn,
                administrator
        );
        when(movements.findByIdForUpdateWithAdvance(43L)).thenReturn(Optional.of(outflow));
        when(reimbursements.findAllByAmountAndReimbursedOnAndReimbursedBy_IdOrderByIdAsc(
                amount,
                reimbursedOn,
                USER_ID
        )).thenReturn(List.of(reimbursement));

        service.deleteMoneyMovement(43L, USER_ID);

        verify(movements).delete(outflow);
        verify(reimbursements).delete(reimbursement);
        verify(audit).record(
                eq("MONEY_REIMBURSEMENT"),
                isNull(),
                eq("DELETED"),
                eq(administrator),
                any(),
                isNull()
        );
    }

    @Test
    void preservesBothReimbursementRecordsWhenThePairedRecordCannotBeFound() {
        AppUser administrator = user();
        CompanyMoneyMovement outflow = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                "USER_REIMBURSEMENT",
                new BigDecimal("40.000"),
                WEEK_START,
                "Remboursement Sami",
                administrator
        );
        when(movements.findByIdForUpdateWithAdvance(43L)).thenReturn(Optional.of(outflow));
        when(reimbursements.findAllByAmountAndReimbursedOnAndReimbursedBy_IdOrderByIdAsc(
                new BigDecimal("40.000"),
                WEEK_START,
                USER_ID
        )).thenReturn(List.of());

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.deleteMoneyMovement(43L, USER_ID)
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(movements, never()).delete(any(CompanyMoneyMovement.class));
        verify(reimbursements, never()).delete(any(CompanyMoneyReimbursement.class));
    }

    @Test
    void rejectsInvalidCompanyMovementDateRange() {
        LocalDate from = LocalDate.of(2026, 12, 9);
        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.getMoneyMovements(from, from.minusDays(1))
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    }

    @Test
    void neverReturnsNegativeNetPersonalSpending() {
        AppUser sami = user();
        CompanyMoneyMovement expense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "Spending",
                null,
                null,
                new BigDecimal("25.000"),
                WEEK_START,
                "Dépense",
                sami
        );
        when(movements.findAll()).thenReturn(List.of(expense));
        when(users.findAll()).thenReturn(List.of(sami));
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(new BigDecimal("30.000"));

        var spending = service.getUserSpendingTotals();

        assertEquals(0, spending.get(0).spendingTotal().compareTo(BigDecimal.ZERO));
        verify(movements, never())
                .findAllRelevantForDateRange(any(), any());
    }

    @Test
    void includesAncientExpensesInNetPersonalSpendingTotals() {
        AppUser sami = user();
        CompanyMoneyMovement ancientExpense = new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                "ANCIENNE_DEPENSE",
                null,
                null,
                new BigDecimal("45.000"),
                WEEK_START.minusYears(2),
                "Ancien achat",
                sami
        );
        when(movements.findAll()).thenReturn(List.of(ancientExpense));
        when(movements.findAllByDirectionOrderByOccurredOnDescCreatedAtDesc(CashDirection.OUTFLOW))
                .thenReturn(List.of(ancientExpense));
        when(users.findAll()).thenReturn(List.of(sami));
        when(reimbursements.sumAmountsByMemberId(USER_ID)).thenReturn(BigDecimal.ZERO);

        var spending = service.getUserSpendingTotals();
        var logs = service.getTrackableMoneyMovements();
        var pools = service.getPoolSummary();

        assertEquals(new BigDecimal("45.000"), spending.get(0).spendingTotal());
        assertEquals(1, logs.size());
        assertEquals("ANCIENNE_DEPENSE", logs.getFirst().category());
        assertEquals(BigDecimal.ZERO.setScale(3), pools.bureauTotal());
        assertEquals(BigDecimal.ZERO.setScale(3), pools.bankTotal());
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
        when(user.getRole()).thenReturn(UserRole.USER);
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
        when(movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(MoneyPool.BANK))
                .thenReturn(List.of(new CompanyMoneyMovement(
                        CashDirection.INFLOW,
                        MoneyPool.BANK,
                        "BANK_CHEQUE",
                        new BigDecimal("1000.000"),
                        WEEK_START,
                        "Chèque Banque",
                        administrator
                )));
    }
}
