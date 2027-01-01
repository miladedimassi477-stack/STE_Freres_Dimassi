package com.stedimassi.workspace.hrms;

import static com.stedimassi.workspace.hrms.HrmsDtos.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.TreeMap;

import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import com.stedimassi.workspace.user.UserRole;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class HrmsService {
    private static final BigDecimal ZERO = new BigDecimal("0.000");
    private static final BigDecimal SIX = BigDecimal.valueOf(6);
    private static final BigDecimal TWELVE = BigDecimal.valueOf(12);
    private static final String BUREAU_INFLOW_CATEGORY = "BUREAU_MONEY_IN";
    private static final String BANK_INFLOW_CATEGORY = "BANK_CHEQUE";
    private static final String BUREAU_WITHDRAWAL_CATEGORY = "BUREAU_WITHDRAWAL";
    private static final String BANK_WITHDRAWAL_CATEGORY = "BANK_WITHDRAWAL";
    private static final String USER_REIMBURSEMENT_CATEGORY = "USER_REIMBURSEMENT";
    private static final String ANCIENT_EXPENSE_CATEGORY = "ANCIENNE_DEPENSE";

    private final HrmsWorkerRepository workers;
    private final AttendanceRecordRepository attendance;
    private final HrmsAdvanceRepository advances;
    private final PayrollSettlementRepository settlements;
    private final PayrollDeductionRepository deductions;
    private final CompanyMoneyMovementRepository movements;
    private final CompanyMoneyReimbursementRepository reimbursements;
    private final HistoricalSpendingStateRepository historicalSpendingStates;
    private final PersonalPocketTrackingConfigRepository pocketTrackingConfig;
    private final AppUserRepository users;
    private final BusinessAuditService audit;

    public HrmsService(
            HrmsWorkerRepository workers,
            AttendanceRecordRepository attendance,
            HrmsAdvanceRepository advances,
            PayrollSettlementRepository settlements,
            PayrollDeductionRepository deductions,
            CompanyMoneyMovementRepository movements,
            CompanyMoneyReimbursementRepository reimbursements,
            HistoricalSpendingStateRepository historicalSpendingStates,
            PersonalPocketTrackingConfigRepository pocketTrackingConfig,
            AppUserRepository users,
            BusinessAuditService audit
    ) {
        this.workers = workers;
        this.attendance = attendance;
        this.advances = advances;
        this.settlements = settlements;
        this.deductions = deductions;
        this.movements = movements;
        this.reimbursements = reimbursements;
        this.historicalSpendingStates = historicalSpendingStates;
        this.pocketTrackingConfig = pocketTrackingConfig;
        this.users = users;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<WorkerResponse> getWorkers(LocalDate weekStart, boolean includeInactive) {
        requireMonday(weekStart);
        List<HrmsWorker> workerList = includeInactive
                ? workers.findAllByOrderByNameAsc()
                : workers.findAllByActiveTrueOrderByNameAsc();
        if (workerList.isEmpty()) return List.of();

        List<Long> workerIds = workerList.stream().map(HrmsWorker::getId).toList();
        Map<Long, Map<String, AttendanceStatus>> attendanceByWorker =
                getAttendanceByWorker(workerIds, weekStart);

        return workerList.stream()
                .map(worker -> toWorkerResponse(
                        worker,
                        attendanceByWorker.getOrDefault(worker.getId(), Map.of())
                ))
                .toList();
    }

    @Transactional
    public WorkerResponse createWorker(WorkerRequest request) {
        HrmsWorker worker = workers.save(new HrmsWorker(
                request.name().trim(),
                normalize(request.role()),
                normalize(request.phone()),
                request.weeklySalary()
        ));
        return toWorkerResponse(worker, Map.of());
    }

    @Transactional
    public WorkerResponse updateWorker(Long workerId, WorkerRequest request) {
        HrmsWorker worker = findWorkerForUpdate(workerId);
        worker.updateProfile(
                request.name().trim(),
                normalize(request.role()),
                normalize(request.phone()),
                request.weeklySalary()
        );
        return toWorkerResponse(workers.save(worker), Map.of());
    }

    @Transactional
    public WorkerResponse setWorkerActive(Long workerId, ActiveRequest request) {
        HrmsWorker worker = findWorkerForUpdate(workerId);
        worker.setActive(request.active());
        return toWorkerResponse(workers.save(worker), Map.of());
    }

    @Transactional
    public void deleteWorker(Long workerId) {
        HrmsWorker worker = findWorkerForUpdate(workerId);
        if (attendance.existsByWorker_Id(workerId)
                || advances.existsByWorker_Id(workerId)
                || settlements.existsByWorker_Id(workerId)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Workers with attendance or payment history must be archived, not deleted."
            );
        }
        workers.delete(worker);
    }

    @Transactional
    public void setAttendance(Long workerId, LocalDate workDate, AttendanceStatus status) {
        if (workDate.getDayOfWeek() == DayOfWeek.SUNDAY) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Attendance is recorded Monday to Saturday."
            );
        }
        HrmsWorker worker = findWorkerForUpdate(workerId);
        requireActive(worker);
        LocalDate weekStart = mondayOf(workDate);
        if (settlements.existsByWorker_IdAndWeekStart(workerId, weekStart)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Attendance for a settled week cannot be changed."
            );
        }

        AttendanceRecord record = attendance.findByWorker_IdAndWorkDate(workerId, workDate)
                .map(existing -> {
                    existing.setStatus(status);
                    return existing;
                })
                .orElseGet(() -> new AttendanceRecord(worker, workDate, status));
        attendance.save(record);
    }

    @Transactional
    public void clearAttendance(Long workerId, LocalDate workDate) {
        HrmsWorker worker = findWorkerForUpdate(workerId);
        requireActive(worker);
        if (settlements.existsByWorker_IdAndWeekStart(workerId, mondayOf(workDate))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Attendance for a settled week cannot be changed."
            );
        }
        attendance.deleteByWorker_IdAndWorkDate(workerId, workDate);
    }

    @Transactional(readOnly = true)
    public List<AdvanceResponse> getAdvances(Long workerId) {
        List<HrmsAdvance> history = workerId == null
                ? advances.findAllByOrderByIssuedOnDescIdDesc()
                : advances.findAllByWorker_IdOrderByIssuedOnDescIdDesc(workerId);
        return history.stream().map(this::toAdvanceResponse).toList();
    }

    @Transactional
    public AdvanceResponse createAdvance(Long workerId, AdvanceRequest request, Long userId) {
        HrmsWorker worker = workers.findByIdForUpdate(workerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Worker not found."));
        requireActive(worker);
        if (request.date().getDayOfWeek() == DayOfWeek.SUNDAY) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Worker advances must be dated Monday to Saturday."
            );
        }
        if (settlements.existsByWorker_IdAndWeekStart(workerId, mondayOf(request.date()))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An advance cannot be added to a week that has already been paid."
            );
        }
        AppUser recordedBy = findUser(userId);
        HrmsAdvance advance = advances.save(new HrmsAdvance(
                worker,
                request.date(),
                request.amount(),
                normalize(request.note()),
                recordedBy
        ));
        CompanyMoneyMovement movement = movements.save(new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                CompanyMoneyMovement.WORKER_ADVANCE_CATEGORY,
                worker,
                null,
                request.amount(),
                request.date(),
                "Worker advance: " + worker.getName(),
                recordedBy,
                advance
        ));
        audit.record("ADVANCE", advance.getId(), "CREATED", recordedBy, null, advanceSnapshot(advance));
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "CREATED",
                recordedBy,
                null,
                movementSnapshot(movement)
        );
        return toAdvanceResponse(advance);
    }

    @Transactional
    public AdvanceResponse updateAdvance(Long advanceId, AdvanceRequest request, Long userId) {
        HrmsAdvance advance = advances.findByIdForUpdate(advanceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Advance not found."));
        if (advance.getRemainingBalance().compareTo(advance.getAmount()) != 0
                || settlements.existsByWorker_IdAndWeekStart(
                        advance.getWorker().getId(),
                        mondayOf(advance.getIssuedOn())
                )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An advance cannot be edited after its balance has been used by payroll."
            );
        }
        if (request.date().getDayOfWeek() == DayOfWeek.SUNDAY) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Worker advances must be dated Monday to Saturday.");
        }
        if (settlements.existsByWorker_IdAndWeekStart(
                advance.getWorker().getId(),
                mondayOf(request.date())
        )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An advance cannot be moved into a week that has already been paid."
            );
        }
        CompanyMoneyMovement movement = movements.findByAdvance_Id(advanceId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "This legacy advance has no linked finance record and cannot be edited."
                ));
        AppUser editor = findUser(userId);
        AdvanceAuditSnapshot beforeAdvance = advanceSnapshot(advance);
        MoneyMovementAuditSnapshot beforeMovement = movementSnapshot(movement);
        advance.update(request.date(), request.amount(), normalize(request.note()));
        movement.update(
                CashDirection.OUTFLOW,
                CompanyMoneyMovement.WORKER_ADVANCE_CATEGORY,
                request.amount(),
                request.date(),
                "Worker advance: " + advance.getWorker().getName()
        );
        advances.save(advance);
        movements.save(movement);
        audit.record("ADVANCE", advanceId, "UPDATED", editor, beforeAdvance, advanceSnapshot(advance));
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "UPDATED",
                editor,
                beforeMovement,
                movementSnapshot(movement)
        );
        return toAdvanceResponse(advance);
    }

    @Transactional
    public void deleteAdvance(Long advanceId, Long userId) {
        HrmsAdvance advance = advances.findByIdForUpdate(advanceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Advance not found."));
        if (advance.getRemainingBalance().compareTo(advance.getAmount()) != 0
                || settlements.existsByWorker_IdAndWeekStart(
                        advance.getWorker().getId(),
                        mondayOf(advance.getIssuedOn())
                )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An advance cannot be deleted after its balance has been used by payroll."
            );
        }
        CompanyMoneyMovement movement = movements.findByAdvance_Id(advanceId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "This legacy advance has no linked finance record and cannot be deleted."
                ));
        AppUser actor = findUser(userId);
        audit.record(
                "ADVANCE",
                advanceId,
                "DELETED",
                actor,
                advanceSnapshot(advance),
                null
        );
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "DELETED",
                actor,
                movementSnapshot(movement),
                null
        );
        movements.delete(movement);
        advances.delete(advance);
    }

    @Transactional(readOnly = true)
    public List<PayrollResponse> getPayroll(LocalDate weekStart) {
        requireMonday(weekStart);
        List<HrmsWorker> activeWorkers = workers.findAllByActiveTrueOrderByNameAsc();
        if (activeWorkers.isEmpty()) return List.of();

        List<Long> workerIds = activeWorkers.stream().map(HrmsWorker::getId).toList();
        Map<Long, Map<String, AttendanceStatus>> attendanceByWorker =
                getAttendanceByWorker(workerIds, weekStart);
        Map<Long, List<HrmsAdvance>> advancesByWorker = new HashMap<>();
        advances.findAllByWorker_IdInOrderByIssuedOnAscIdAsc(workerIds).stream()
                .filter(advance -> !advance.getIssuedOn().isAfter(weekStart.plusDays(5)))
                .forEach(advance -> advancesByWorker
                        .computeIfAbsent(advance.getWorker().getId(), ignored -> new ArrayList<>())
                        .add(advance));
        Map<Long, PayrollSettlement> paymentsByWorker = new HashMap<>();
        settlements.findAllByWeekStartOrderByWorkerNameAsc(weekStart)
                .forEach(payment -> paymentsByWorker.put(payment.getWorker().getId(), payment));

        return activeWorkers.stream()
                .map(worker -> toPayrollResponse(
                        worker,
                        weekStart,
                        attendanceByWorker.getOrDefault(worker.getId(), Map.of()),
                        advancesByWorker.getOrDefault(worker.getId(), List.of()),
                        paymentsByWorker.get(worker.getId())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PaymentResponse> getPayments(Long workerId, LocalDate weekStart) {
        List<PayrollSettlement> records;
        if (workerId != null && weekStart != null) {
            records = settlements.findByWorker_IdAndWeekStart(workerId, weekStart).stream().toList();
        } else if (workerId != null) {
            records = settlements.findAllByWorker_IdOrderByWeekStartDesc(workerId);
        } else if (weekStart != null) {
            records = settlements.findAllByWeekStartOrderByWorkerNameAsc(weekStart);
        } else {
            records = settlements.findAllByOrderByPaidOnDescIdDesc();
        }
        return records.stream().map(this::toPaymentResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<MoneyMovementResponse> getMoneyMovements(LocalDate from, LocalDate to) {
        if (from == null || to == null || from.isAfter(to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The date range is invalid.");
        }
        return movements.findAllRelevantForDateRange(from, to)
                .stream()
                .map(this::toMoneyMovementResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MoneyMovementResponse> getTrackableMoneyMovements() {
        return movements.findAllByDirectionOrderByOccurredOnDescCreatedAtDesc(CashDirection.OUTFLOW)
                .stream()
                .filter(this::isTrackableExpense)
                .map(this::toMoneyMovementResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MoneyReimbursementEventResponse> getMoneyReimbursements(
            LocalDate from,
            LocalDate to
    ) {
        if ((from == null) != (to == null) || (from != null && from.isAfter(to))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The date range is invalid.");
        }
        List<CompanyMoneyReimbursement> events = from == null
                ? reimbursements.findAllByOrderByReimbursedOnDescIdDesc()
                : reimbursements.findAllByReimbursedOnBetweenOrderByReimbursedOnDescIdDesc(from, to);
        return events.stream().map(this::toMoneyReimbursementEventResponse).toList();
    }

    @Transactional(readOnly = true)
    public PoolSummaryResponse getPoolSummary() {
        BigDecimal bureauTotal = calculatePoolTotal(MoneyPool.BUREAU);
        BigDecimal bankTotal = calculatePoolTotal(MoneyPool.BANK);
        return new PoolSummaryResponse(bureauTotal, bankTotal, bureauTotal.add(bankTotal));
    }

    @Transactional
    public MoneyMovementResponse addPoolEntry(MoneyPool pool, FinanceEntryRequest request, Long userId) {
        if (request.amount() == null || request.amount().compareTo(ZERO) <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The amount must be greater than zero.");
        }
        AppUser actor = findUser(userId);
        String category = pool == MoneyPool.BUREAU ? BUREAU_INFLOW_CATEGORY : BANK_INFLOW_CATEGORY;
        CompanyMoneyMovement movement = movements.save(new CompanyMoneyMovement(
                CashDirection.INFLOW,
                pool,
                category,
                request.amount(),
                request.occurredOn(),
                normalize(request.description()),
                actor
        ));
        audit.record("MONEY_MOVEMENT", movement.getId(), "CREATED", actor, null, movementSnapshot(movement));
        return toMoneyMovementResponse(movement);
    }

    @Transactional
    public MoneyMovementResponse withdrawPool(MoneyPool pool, FinanceEntryRequest request, Long userId) {
        if (request.amount() == null || request.amount().compareTo(ZERO) <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The amount must be greater than zero.");
        }
        if (pool == MoneyPool.BUREAU && request.occurredOn().isBefore(pocketTrackingStartDate())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The date precedes the personal pocket tracking start."
            );
        }
        BigDecimal available = calculatePoolTotal(pool);
        if (request.amount().compareTo(available) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The withdrawal exceeds the pool balance.");
        }
        if (pool == MoneyPool.BANK && request.paymentMethod() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The bank withdrawal payment method is required."
            );
        }
        AppUser actor = findUser(userId);
        String category = pool == MoneyPool.BUREAU ? BUREAU_WITHDRAWAL_CATEGORY : BANK_WITHDRAWAL_CATEGORY;
        CompanyMoneyMovement movement = movements.save(new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                pool,
                category,
                request.amount(),
                request.occurredOn(),
                normalize(request.description()),
                actor
        ));
        if (pool == MoneyPool.BANK) {
            movement.setBankPaymentMethod(request.paymentMethod());
            movements.save(movement);
        }
        audit.record("MONEY_MOVEMENT", movement.getId(), "CREATED", actor, null, movementSnapshot(movement));
        return toMoneyMovementResponse(movement);
    }

    @Transactional(readOnly = true)
    public List<UserSpendingResponse> getUserSpendingTotals() {
        return List.of(
                new UserSpendingResponse("Sami", calculateUserSpending("Sami")),
                new UserSpendingResponse("Zied", calculateUserSpending("Zied"))
        );
    }

    @Transactional(readOnly = true)
    public SpendingDifferenceResponse getSpendingDifference() {
        BigDecimal sami = calculateUserSpending("Sami");
        BigDecimal zied = calculateUserSpending("Zied");
        BigDecimal difference = sami.subtract(zied).abs();
        String highest = difference.compareTo(ZERO) == 0
                ? null
                : sami.compareTo(zied) > 0 ? "Sami" : "Zied";
        return new SpendingDifferenceResponse(difference, highest, calculatePoolTotal(MoneyPool.BUREAU));
    }

    @Transactional(readOnly = true)
    public HistoricalSpendingSummaryResponse getHistoricalSpendingSummary() {
        List<CompanyMoneyMovement> allMovements = movements.findAll();
        HistoricalSpendingState state = historicalSpendingStates
                .findById(HistoricalSpendingState.SINGLETON_ID)
                .orElse(null);
        return historicalSpendingSummary(allMovements == null ? List.of() : allMovements, state);
    }

    @Transactional
    public MoneyMovementResponse createAncientExpense(AncientExpenseRequest request, Long userId) {
        AppUser administrator = requireAdministrator(findUser(userId));
        HistoricalSpendingState state = findHistoricalStateForUpdate();
        if (state.isClosed()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Historical expenses have already been settled and are closed."
            );
        }
        LocalDate trackingStartedOn = pocketTrackingStartDate();
        if (!request.occurredOn().isBefore(trackingStartedOn)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "An old expense must be dated before personal pocket tracking began."
            );
        }
        AppUser member = users.findAll().stream()
                .filter(account -> account.getDisplayName().equalsIgnoreCase(request.memberName().trim()))
                .filter(account -> isSupportedSpendingMember(account.getDisplayName()))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Choose Sami or Zied for the old expense."
                ));
        CompanyMoneyMovement movement = movements.save(new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                ANCIENT_EXPENSE_CATEGORY,
                request.amount(),
                request.occurredOn(),
                normalize(request.description()),
                member
        ));
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "CREATED",
                administrator,
                null,
                movementSnapshot(movement)
        );
        return toMoneyMovementResponse(movement);
    }

    @Transactional
    public HistoricalSpendingSummaryResponse settleHistoricalSpendingDifference(Long userId) {
        AppUser administrator = requireAdministrator(findUser(userId));
        HistoricalSpendingState state = findHistoricalStateForUpdate();
        if (state.isClosed()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Historical expenses have already been settled and are closed."
            );
        }
        List<CompanyMoneyMovement> allMovements = movements.findAll();
        HistoricalSpendingSummaryResponse summary = historicalSpendingSummary(
                allMovements == null ? List.of() : allMovements,
                state
        );
        if (summary.highestSpender() == null || summary.difference().compareTo(ZERO) <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "There is no difference between the old expenses to settle."
            );
        }
        AppUser member = findSupportedSpendingMember(summary.highestSpender());
        state.settle(summary.difference(), member, LocalDate.now(), administrator);
        historicalSpendingStates.save(state);
        audit.record(
                "HISTORICAL_SPENDING",
                state.getId(),
                "SETTLED",
                administrator,
                null,
                Map.of(
                        "member", member.getDisplayName(),
                        "amount", summary.difference(),
                        "settledOn", state.getSettledOn().toString()
                )
        );
        return historicalSpendingSummary(allMovements == null ? List.of() : allMovements, state);
    }

    @Transactional(readOnly = true)
    public PersonalPocketSummaryResponse getPersonalPocketSummary() {
        LocalDate trackingStartedOn = pocketTrackingStartDate();
        LocalDate today = LocalDate.now();
        if (trackingStartedOn.isAfter(today)) {
            throw new IllegalStateException("Personal pocket tracking start date is in the future.");
        }

        NavigableMap<LocalDate, PocketDelta> deltas = new TreeMap<>();
        movements.findAllByOccurredOnBetweenOrderByOccurredOnAscCreatedAtAsc(trackingStartedOn, today)
                .stream()
                .filter(movement -> !movement.getOccurredOn().isBefore(trackingStartedOn))
                .filter(movement -> !movement.getOccurredOn().isAfter(today))
                .forEach(movement -> {
                    if (movement.getDirection() == CashDirection.OUTFLOW
                            && movement.getMoneyPool() == MoneyPool.BUREAU
                            && BUREAU_WITHDRAWAL_CATEGORY.equals(movement.getCategory())) {
                        String memberName = movement.getCreatedBy().getDisplayName();
                        BigDecimal half = movement.getAmount().divide(BigDecimal.valueOf(2), 3, RoundingMode.DOWN);
                        BigDecimal remainder = movement.getAmount().subtract(half.multiply(BigDecimal.valueOf(2)));
                        if (sameAccount(memberName, "Sami")) {
                            addPocketDelta(deltas, movement.getOccurredOn(), half.add(remainder), half);
                        } else if (sameAccount(memberName, "Zied")) {
                            addPocketDelta(deltas, movement.getOccurredOn(), half, half.add(remainder));
                        }
                    } else if (isTrackableExpense(movement) && !isAncientExpense(movement)) {
                        BigDecimal expense = movement.getAmount().negate();
                        String memberName = movement.getCreatedBy().getDisplayName();
                        if (sameAccount(memberName, "Sami")) {
                            addPocketDelta(deltas, movement.getOccurredOn(), expense, ZERO);
                        } else if (sameAccount(memberName, "Zied")) {
                            addPocketDelta(deltas, movement.getOccurredOn(), ZERO, expense);
                        }
                    }
                });
        List<CompanyMoneyReimbursement> pocketReimbursements =
                reimbursements.findAllByReimbursedOnBetweenOrderByReimbursedOnAscIdAsc(
                        trackingStartedOn,
                        today
                );
        for (CompanyMoneyReimbursement event : pocketReimbursements) {
            LocalDate reimbursedOn = event.getReimbursedOn();
            String memberName = event.getMember().getDisplayName();
            if (sameAccount(memberName, "Sami")) {
                addPocketDelta(deltas, reimbursedOn, event.getAmount(), ZERO);
            } else if (sameAccount(memberName, "Zied")) {
                addPocketDelta(deltas, reimbursedOn, ZERO, event.getAmount());
            }
        }

        List<PersonalPocketPeriodResponse> weekly =
                buildPocketPeriods(trackingStartedOn, today, deltas, PocketPeriod.WEEKLY);
        List<PersonalPocketPeriodResponse> monthly =
                buildPocketPeriods(trackingStartedOn, today, deltas, PocketPeriod.MONTHLY);
        List<PersonalPocketPeriodResponse> yearly =
                buildPocketPeriods(trackingStartedOn, today, deltas, PocketPeriod.YEARLY);
        PersonalPocketPeriodResponse current = yearly.getLast();
        return new PersonalPocketSummaryResponse(
                trackingStartedOn,
                current.samiBalance(),
                current.ziedBalance(),
                weekly,
                monthly,
                yearly
        );
    }

    @Transactional
    public MoneyMovementReimbursementResponse reimburseHighestOutstanding(
            Long userId,
            BigDecimal requestedAmount
    ) {
        return reimburseMyOutstandingExpenses(userId, requestedAmount);
    }

    @Transactional(readOnly = true)
    public List<MonthlyIncomeResponse> getMonthlyIncome(int year) {
        LocalDate end = LocalDate.of(year, 12, 31);
        List<MonthlyIncomeResponse> result = new ArrayList<>();
        List<CompanyMoneyMovement> allMovements = movements.findAll();
        if (allMovements == null) allMovements = List.of();
        BigDecimal previous = null;
        for (int month = 1; month <= 12; month++) {
            LocalDate monthStart = LocalDate.of(year, month, 1);
            LocalDate monthEnd = monthStart.plusMonths(1).minusDays(1).isAfter(end)
                    ? end : monthStart.plusMonths(1).minusDays(1);
            BigDecimal bureau = ZERO;
            BigDecimal bank = ZERO;
            for (CompanyMoneyMovement movement : allMovements) {
                if ((isBureauPoolIncome(movement) || isBankPoolIncome(movement))
                        && movement.getApprovalStatus() == FinanceApprovalStatus.APPROVED
                        && !movement.getOccurredOn().isBefore(monthStart)
                        && !movement.getOccurredOn().isAfter(monthEnd)) {
                    if (isBureauPoolIncome(movement)) bureau = bureau.add(movement.getAmount());
                    if (isBankPoolIncome(movement)) bank = bank.add(movement.getAmount());
                }
            }
            BigDecimal total = bureau.add(bank);
            BigDecimal change = previous == null ? ZERO : total.subtract(previous);
            result.add(new MonthlyIncomeResponse(
                    monthStart.toString().substring(0, 7),
                    bureau,
                    bank,
                    total,
                    change
            ));
            previous = total;
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<AuditResponse> getAuditHistory(String entityType, Long entityId) {
        if (entityType == null || !List.of(
                "ADVANCE",
                "MONEY_MOVEMENT",
                "PAYROLL",
                "HISTORICAL_SPENDING",
                "LOAN",
                "LOAN_PAYMENT"
        ).contains(entityType)
                || entityId == null || entityId <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The audit record reference is invalid.");
        }
        return audit.getHistory(entityType, entityId);
    }

    @Transactional
    public MoneyMovementResponse createMoneyMovement(MoneyMovementRequest request, Long userId) {
        if (request.direction() == CashDirection.INFLOW) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Choose BUREAU or BANK when recording a company money entry."
            );
        }
        String category = request.category().trim();
        if (isAncientExpenseCategory(category)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Old expenses must be recorded by an administrator through the historical-spending endpoint."
            );
        }
        requireManualCategory(category);
        requireAncientExpenseDirection(category, request.direction());
        if (request.direction() == CashDirection.OUTFLOW
                && request.occurredOn().isBefore(pocketTrackingStartDate())
                && !isAncientExpenseCategory(category)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The date precedes the personal pocket tracking start."
            );
        }

        AppUser actor = findUser(userId);
        CompanyMoneyMovement movement = movements.save(new CompanyMoneyMovement(
                request.direction(),
                category,
                null,
                null,
                request.amount(),
                request.occurredOn(),
                normalize(request.description()),
                actor
        ));
        audit.record("MONEY_MOVEMENT", movement.getId(), "CREATED", actor, null, movementSnapshot(movement));
        return toMoneyMovementResponse(movement);
    }

    @Transactional
    public MoneyMovementResponse updateMoneyMovement(
            Long movementId,
            MoneyMovementRequest request,
            Long userId
    ) {
        CompanyMoneyMovement movement = findMovementForUpdate(movementId);
        if (isBureauPoolMovement(movement)) {
            return updateBureauPoolMovement(movement, request, userId);
        }
        if (isBankPoolMovement(movement)) {
            return updateBankPoolMovement(movement, request, userId);
        }
        if (isUserReimbursement(movement)) {
            return updateReimbursementMovement(movement, request, userId);
        }
        if (!isTrackableExpense(movement)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This system-generated movement cannot be edited from Bureau."
            );
        }
        requireManualMovement(movement);
        AppUser editor = findUser(userId);
        if (isAncientExpense(movement)) {
            requireAdministrator(editor);
            requireHistoricalSpendingOpen();
            if (!isAncientExpenseCategory(request.category())) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "An old expense must remain an old expense."
                );
            }
        } else if (editor.getRole() != UserRole.ADMIN
                && !movement.getCreatedBy().getId().equals(editor.getId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You can only edit your own personal expenses."
            );
        }
        if (movement.getReimbursedOn() != null) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A personally reimbursed expense cannot be edited."
            );
        }
        requireManualCategory(request.category());
        String category = request.category().trim();
        if (isAncientExpenseCategory(category) && !isAncientExpense(movement)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only administrators can add old expenses through the historical-spending endpoint."
            );
        }
        if (request.direction() != CashDirection.OUTFLOW) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A personal expense must remain an outflow.");
        }
        requireAncientExpenseDirection(category, request.direction());
        if (request.direction() == CashDirection.OUTFLOW
                && request.occurredOn().isBefore(pocketTrackingStartDate())
                && !isAncientExpenseCategory(category)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The date precedes the personal pocket tracking start."
            );
        }
        Long memberId = movement.getCreatedBy().getId();
        BigDecimal remainingExpenses = movements
                .findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                        memberId,
                        CashDirection.OUTFLOW
                )
                .stream()
                .filter(this::isTrackableExpense)
                .map(CompanyMoneyMovement::getAmount)
                .reduce(ZERO, BigDecimal::add)
                .subtract(movement.getAmount())
                .add(request.amount());
        if (remainingExpenses.compareTo(allSpendingDeductions(memberId)) < 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This edit would make the user's net spending negative."
            );
        }
        MoneyMovementAuditSnapshot before = movementSnapshot(movement);
        movement.update(
                request.direction(),
                category,
                request.amount(),
                request.occurredOn(),
                normalize(request.description())
        );
        movements.save(movement);
        audit.record(
                "MONEY_MOVEMENT",
                movementId,
                "UPDATED",
                editor,
                before,
                movementSnapshot(movement)
        );
        return toMoneyMovementResponse(movement);
    }

    private MoneyMovementResponse updateBureauPoolMovement(
            CompanyMoneyMovement movement,
            MoneyMovementRequest request,
            Long userId
    ) {
        if (request.direction() != movement.getDirection()
                || !movement.getCategory().equalsIgnoreCase(request.category().trim())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "A Bureau entry's direction and category cannot be changed."
            );
        }
        BigDecimal bureauBalance = calculatePoolTotal(MoneyPool.BUREAU);
        if (isBureauMoneyIn(movement)
                && bureauBalance.subtract(movement.getAmount()).add(request.amount()).compareTo(ZERO) < 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This edit cannot make the Bureau balance negative."
            );
        }
        if (isBureauWithdrawal(movement)) {
            BigDecimal availableWithoutMovement = bureauBalance.add(movement.getAmount());
            if (request.amount().compareTo(availableWithoutMovement) > 0) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "The updated withdrawal exceeds the available Bureau balance."
                );
            }
        }
        AppUser editor = findUser(userId);
        MoneyMovementAuditSnapshot before = movementSnapshot(movement);
        movement.update(
                request.direction(),
                movement.getCategory(),
                request.amount(),
                request.occurredOn(),
                normalize(request.description())
        );
        movements.save(movement);
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "UPDATED",
                editor,
                before,
                movementSnapshot(movement)
        );
        return toMoneyMovementResponse(movement);
    }

    private MoneyMovementResponse updateBankPoolMovement(
            CompanyMoneyMovement movement,
            MoneyMovementRequest request,
            Long userId
    ) {
        if (request.direction() != movement.getDirection()
                || !movement.getCategory().equalsIgnoreCase(request.category().trim())
                || movement.getMoneyPool() != MoneyPool.BANK) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "A Bank entry's direction and category cannot be changed."
            );
        }
        BigDecimal bankBalance = calculatePoolTotal(MoneyPool.BANK);
        if (isBankMoneyIn(movement)
                && bankBalance.subtract(movement.getAmount()).add(request.amount()).compareTo(ZERO) < 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This edit cannot make the Bank balance negative."
            );
        }
        if (isBankWithdrawal(movement)) {
            if (request.paymentMethod() == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "The bank withdrawal payment method is required."
                );
            }
            BigDecimal availableWithoutMovement = bankBalance.add(movement.getAmount());
            if (request.amount().compareTo(availableWithoutMovement) > 0) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "The updated withdrawal exceeds the available Bank balance."
                );
            }
        }
        AppUser editor = findUser(userId);
        MoneyMovementAuditSnapshot before = movementSnapshot(movement);
        movement.update(
                request.direction(),
                movement.getCategory(),
                request.amount(),
                request.occurredOn(),
                normalize(request.description())
        );
        if (isBankWithdrawal(movement)) {
            movement.setBankPaymentMethod(request.paymentMethod());
        }
        movements.save(movement);
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "UPDATED",
                editor,
                before,
                movementSnapshot(movement)
        );
        return toMoneyMovementResponse(movement);
    }

    private MoneyMovementResponse updateReimbursementMovement(
            CompanyMoneyMovement movement,
            MoneyMovementRequest request,
            Long userId
    ) {
        if (request.direction() != CashDirection.OUTFLOW
                || !USER_REIMBURSEMENT_CATEGORY.equals(request.category().trim())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "A reimbursement must remain a Bureau outflow."
            );
        }
        CompanyMoneyReimbursement reimbursement = findReimbursementForMovement(movement);
        Long memberId = reimbursement.getMember().getId();
        BigDecimal outstandingWithCurrentReimbursement = movements
                .findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                        memberId,
                        CashDirection.OUTFLOW
                )
                .stream()
                .filter(this::isTrackableExpense)
                .map(CompanyMoneyMovement::getAmount)
                .reduce(ZERO, BigDecimal::add)
                .subtract(allSpendingDeductions(memberId))
                .add(reimbursement.getAmount());
        if (request.amount().compareTo(outstandingWithCurrentReimbursement) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The reimbursement cannot exceed the remaining personal expenses."
            );
        }
        BigDecimal bureauBalanceWithoutMovement =
                calculatePoolTotal(MoneyPool.BUREAU).add(movement.getAmount());
        if (request.amount().compareTo(bureauBalanceWithoutMovement) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The updated reimbursement exceeds the available Bureau balance."
            );
        }
        AppUser editor = findUser(userId);
        MoneyReimbursementEventResponse beforeReimbursement =
                toMoneyReimbursementEventResponse(reimbursement);
        MoneyMovementAuditSnapshot beforeMovement = movementSnapshot(movement);
        reimbursement.update(request.amount(), request.occurredOn());
        movement.update(
                CashDirection.OUTFLOW,
                USER_REIMBURSEMENT_CATEGORY,
                request.amount(),
                request.occurredOn(),
                movement.getDescription()
        );
        reimbursements.save(reimbursement);
        movements.save(movement);
        audit.record(
                "MONEY_REIMBURSEMENT",
                reimbursement.getId(),
                "UPDATED",
                editor,
                beforeReimbursement,
                toMoneyReimbursementEventResponse(reimbursement)
        );
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "UPDATED",
                editor,
                beforeMovement,
                movementSnapshot(movement)
        );
        return toMoneyMovementResponse(movement);
    }

    @Transactional
    public void deleteMoneyMovement(Long movementId, Long userId) {
        CompanyMoneyMovement movement = findMovementForUpdate(movementId);
        if (isTrackableExpense(movement)) {
            requireManualMovement(movement);
            AppUser actor = findUser(userId);
            if (isAncientExpense(movement)) {
                requireAdministrator(actor);
            } else if (actor.getRole() != UserRole.ADMIN
                    && !movement.getCreatedBy().getId().equals(actor.getId())) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "You can only delete your own personal expenses."
                );
            }
            audit.record(
                    "MONEY_MOVEMENT",
                    movementId,
                    "DELETED",
                    actor,
                    movementSnapshot(movement),
                    null
            );
            movements.delete(movement);
            return;
        }
        if (isBureauPoolMovement(movement)) {
            AppUser actor = findUser(userId);
            if (isBureauMoneyIn(movement)
                    && calculatePoolTotal(MoneyPool.BUREAU).subtract(movement.getAmount()).compareTo(ZERO) < 0) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "This entry cannot be deleted because the Bureau balance would become negative."
                );
            }
            audit.record(
                    "MONEY_MOVEMENT",
                    movementId,
                    "DELETED",
                    actor,
                    movementSnapshot(movement),
                    null
            );
            movements.delete(movement);
            return;
        }
        if (isBankPoolMovement(movement)) {
            AppUser actor = findUser(userId);
            if (isBankMoneyIn(movement)
                    && calculatePoolTotal(MoneyPool.BANK).subtract(movement.getAmount()).compareTo(ZERO) < 0) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "This entry cannot be deleted because the Bank balance would become negative."
                );
            }
            audit.record(
                    "MONEY_MOVEMENT",
                    movementId,
                    "DELETED",
                    actor,
                    movementSnapshot(movement),
                    null
            );
            movements.delete(movement);
            return;
        }
        if (isUserReimbursement(movement)) {
            deleteReimbursementForMovement(movement, findUser(userId));
            return;
        }
        throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Only personal expenses, Bureau entries, and reimbursements can be deleted here."
        );
    }

    private void deleteReimbursementForMovement(CompanyMoneyMovement movement, AppUser actor) {
        CompanyMoneyReimbursement reimbursement = findReimbursementForMovement(movement);
        MoneyReimbursementEventResponse before = toMoneyReimbursementEventResponse(reimbursement);
        audit.record(
                "MONEY_REIMBURSEMENT",
                reimbursement.getId(),
                "DELETED",
                actor,
                before,
                null
        );
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "DELETED",
                actor,
                movementSnapshot(movement),
                null
        );
        movements.delete(movement);
        reimbursements.delete(reimbursement);
    }

    private CompanyMoneyReimbursement findReimbursementForMovement(CompanyMoneyMovement movement) {
        List<CompanyMoneyReimbursement> candidates =
                reimbursements.findAllByAmountAndReimbursedOnAndReimbursedBy_IdOrderByIdAsc(
                        movement.getAmount(),
                        movement.getOccurredOn(),
                        movement.getCreatedBy().getId()
                );
        return candidates.stream()
                .filter(candidate -> matchesReimbursementDescription(movement, candidate))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "The reimbursement record linked to this Bureau outflow could not be found."
                ));
    }

    private boolean matchesReimbursementDescription(
            CompanyMoneyMovement movement,
            CompanyMoneyReimbursement reimbursement
    ) {
        String description = movement.getDescription();
        return ("Remboursement " + reimbursement.getReimbursedBy().getDisplayName()).equals(description)
                || ("Remboursement historique - " + reimbursement.getMember().getDisplayName()).equals(description);
    }

    private boolean isBureauMoneyIn(CompanyMoneyMovement movement) {
        return movement.getDirection() == CashDirection.INFLOW
                && movement.getMoneyPool() == MoneyPool.BUREAU
                && BUREAU_INFLOW_CATEGORY.equals(movement.getCategory());
    }

    private boolean isBankMoneyIn(CompanyMoneyMovement movement) {
        return movement.getDirection() == CashDirection.INFLOW
                && movement.getMoneyPool() == MoneyPool.BANK
                && BANK_INFLOW_CATEGORY.equals(movement.getCategory());
    }

    private boolean isBureauPoolIncome(CompanyMoneyMovement movement) {
        return isBureauMoneyIn(movement)
                || (movement.getDirection() == CashDirection.INFLOW
                && movement.getMoneyPool() == MoneyPool.BUREAU
                && (CompanyMoneyMovement.PLATEAU_CARRIER_ADVANCE_CATEGORY.equals(movement.getCategory())
                || CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY.equals(movement.getCategory())));
    }

    private boolean isBankPoolIncome(CompanyMoneyMovement movement) {
        return isBankMoneyIn(movement)
                || (movement.getDirection() == CashDirection.INFLOW
                && movement.getMoneyPool() == MoneyPool.BANK
                && CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY.equals(movement.getCategory()));
    }

    private boolean isBureauWithdrawal(CompanyMoneyMovement movement) {
        return movement.getDirection() == CashDirection.OUTFLOW
                && movement.getMoneyPool() == MoneyPool.BUREAU
                && BUREAU_WITHDRAWAL_CATEGORY.equals(movement.getCategory());
    }

    private boolean isBankWithdrawal(CompanyMoneyMovement movement) {
        return movement.getDirection() == CashDirection.OUTFLOW
                && movement.getMoneyPool() == MoneyPool.BANK
                && BANK_WITHDRAWAL_CATEGORY.equals(movement.getCategory());
    }

    private boolean isBureauPayroll(CompanyMoneyMovement movement) {
        return movement.getDirection() == CashDirection.OUTFLOW
                && movement.getMoneyPool() == MoneyPool.BUREAU
                && CompanyMoneyMovement.WORKER_PAYROLL_CATEGORY.equals(movement.getCategory());
    }

    private boolean isBureauPoolMovement(CompanyMoneyMovement movement) {
        return isBureauMoneyIn(movement) || isBureauWithdrawal(movement);
    }

    private boolean isBankPoolMovement(CompanyMoneyMovement movement) {
        return isBankMoneyIn(movement) || isBankWithdrawal(movement);
    }

    private boolean isUserReimbursement(CompanyMoneyMovement movement) {
        return movement.getDirection() == CashDirection.OUTFLOW
                && movement.getMoneyPool() == MoneyPool.BUREAU
                && USER_REIMBURSEMENT_CATEGORY.equals(movement.getCategory());
    }

    @Transactional
    public MoneyMovementReimbursementResponse reimburseMyOutstandingExpenses(
            Long userId,
            BigDecimal requestedAmount
    ) {
        if (requestedAmount == null || requestedAmount.compareTo(ZERO) <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The reimbursement amount must be greater than zero."
            );
        }
        AppUser actor = findUser(userId);
        List<CompanyMoneyMovement> expenses = movements
                .findAllByCreatedBy_IdAndDirectionOrderByOccurredOnAscCreatedAtAsc(
                        userId,
                        CashDirection.OUTFLOW
                )
                .stream()
                .filter(this::isTrackableExpense)
                .toList();
        BigDecimal totalSpent = expenses.stream()
                .map(CompanyMoneyMovement::getAmount)
                .reduce(ZERO, BigDecimal::add);
        BigDecimal outstanding = totalSpent.subtract(allSpendingDeductions(userId));
        if (outstanding.compareTo(ZERO) <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "There are no outstanding personal expenses to reimburse."
            );
        }
        if (requestedAmount.compareTo(outstanding) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The reimbursement amount cannot exceed the outstanding balance."
            );
        }
        BigDecimal sami = calculateUserSpending("Sami");
        BigDecimal zied = calculateUserSpending("Zied");
        int spendingComparison = sami.compareTo(zied);
        if (spendingComparison == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "There is no outstanding spending difference.");
        }
        String highest = spendingComparison > 0 ? "Sami" : "Zied";
        if (!sameAccount(actor.getDisplayName(), highest)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only the highest spender can receive a reimbursement.");
        }
        BigDecimal bureauTotal = calculatePoolTotal(MoneyPool.BUREAU);
        if (requestedAmount.compareTo(bureauTotal) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The reimbursement exceeds the bureau balance.");
        }
        LocalDate reimbursedOn = LocalDate.now();
        CompanyMoneyReimbursement reimbursement = reimbursements.save(
                new CompanyMoneyReimbursement(actor, requestedAmount, reimbursedOn, actor)
        );
        CompanyMoneyMovement bureauOutflow = movements.save(new CompanyMoneyMovement(
                CashDirection.OUTFLOW,
                MoneyPool.BUREAU,
                USER_REIMBURSEMENT_CATEGORY,
                requestedAmount,
                reimbursedOn,
                "Remboursement " + actor.getDisplayName(),
                actor
        ));
        MoneyReimbursementEventResponse event = toMoneyReimbursementEventResponse(reimbursement);
        audit.record(
                "MONEY_REIMBURSEMENT",
                reimbursement.getId(),
                "CREATED",
                actor,
                null,
                event
        );
        return new MoneyMovementReimbursementResponse(
                reimbursement.getId(),
                actor.getDisplayName(),
                requestedAmount,
                outstanding.subtract(requestedAmount),
                reimbursedOn,
                actor.getDisplayName()
        );
    }

    @Transactional
    public PaymentResponse settlePayroll(Long workerId, PayRequest request, Long userId) {
        requireMonday(request.weekStart());
        HrmsWorker worker = workers.findByIdForUpdate(workerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Worker not found."));
        requireActive(worker);
        if (settlements.findByWorkerAndWeekForUpdate(workerId, request.weekStart()).isPresent()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This worker's payroll for that week has already been recorded."
            );
        }
        requireExpectedPayrollWeek(worker, request.weekStart());

        LocalDate weekEnd = request.weekStart().plusDays(5);
        List<AttendanceRecord> weekAttendance = attendance.findAllByWorker_IdAndWorkDateBetween(
                workerId,
                request.weekStart(),
                weekEnd
        );
        Map<String, AttendanceStatus> attendanceMap = toAttendanceMap(weekAttendance);
        if (weekAttendance.size() != 6) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Record all six attendance days, including absences, before settling payroll."
            );
        }

        List<HrmsAdvance> outstandingAdvances =
                advances.findOutstandingByWorkerForUpdate(workerId, weekEnd);
        BigDecimal totalBalance = outstandingAdvances.stream()
                .map(HrmsAdvance::getRemainingBalance)
                .reduce(ZERO, BigDecimal::add);
        int workedHalfDays = countWorkedHalfDays(weekAttendance);
        BigDecimal daysWorked = BigDecimal.valueOf(workedHalfDays)
                .divide(BigDecimal.valueOf(2), 1, RoundingMode.UNNECESSARY);
        BigDecimal earnedPay = calculateEarnedPay(worker.getWeeklySalary(), workedHalfDays);
        BigDecimal deduction = request.advanceDeduction().setScale(3, RoundingMode.UNNECESSARY);
        BigDecimal maximumDeduction = earnedPay.min(totalBalance);

        if (deduction.signum() < 0 || deduction.compareTo(maximumDeduction) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The advance deduction must be between zero and the earned wage or outstanding advance balance."
            );
        }

        AppUser paidBy = findUser(userId);
        BigDecimal cashPaid = earnedPay.subtract(deduction).setScale(3, RoundingMode.HALF_UP);
        if (cashPaid.compareTo(calculatePoolTotal(MoneyPool.BUREAU)) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The Bureau balance is insufficient to pay this payroll."
            );
        }
        PayrollAuditSnapshot payrollSnapshot = new PayrollAuditSnapshot(
                worker.getId(),
                worker.getName(),
                request.weekStart(),
                worker.getWeeklySalary(),
                earnedPay,
                deduction,
                cashPaid,
                LocalDate.now()
        );
        BigDecimal carryOver = totalBalance.subtract(deduction).setScale(3, RoundingMode.HALF_UP);
        PayrollSettlement settlement = settlements.save(new PayrollSettlement(
                worker,
                request.weekStart(),
                LocalDate.now(),
                worker.getWeeklySalary(),
                daysWorked,
                earnedPay,
                deduction,
                cashPaid,
                carryOver,
                paidBy
        ));

        BigDecimal deductionRemaining = deduction;
        for (HrmsAdvance advance : outstandingAdvances) {
            BigDecimal balanceBefore = advance.getRemainingBalance();
            BigDecimal applied = balanceBefore.min(deductionRemaining);
            AdvanceAuditSnapshot advanceBefore = advanceSnapshot(advance);
            advance.deduct(applied);
            advances.save(advance);
            audit.record(
                    "ADVANCE",
                    advance.getId(),
                    "PAYROLL_DEDUCTION",
                    paidBy,
                    advanceBefore,
                    advanceSnapshot(advance)
            );
            deductions.save(new PayrollDeduction(
                    settlement,
                    advance,
                    balanceBefore,
                    applied,
                    advance.getRemainingBalance()
            ));
            deductionRemaining = deductionRemaining.subtract(applied);
        }

        if (cashPaid.signum() > 0) {
            CompanyMoneyMovement payrollMovement = movements.save(new CompanyMoneyMovement(
                    CashDirection.OUTFLOW,
                    MoneyPool.BUREAU,
                    CompanyMoneyMovement.WORKER_PAYROLL_CATEGORY,
                    worker,
                    settlement,
                    cashPaid,
                    LocalDate.now(),
                    "Weekly payroll: " + worker.getName(),
                    paidBy,
                    null
            ));
            audit.record(
                    "MONEY_MOVEMENT",
                    payrollMovement.getId(),
                    "CREATED",
                    paidBy,
                    null,
                    movementSnapshot(payrollMovement)
            );
        }
        audit.record("PAYROLL", settlement.getId(), "SETTLED", paidBy, null, payrollSnapshot);
        return toPaymentResponse(settlement, attendanceMap);
    }

    private PayrollResponse toPayrollResponse(
            HrmsWorker worker,
            LocalDate weekStart,
            Map<String, AttendanceStatus> workerAttendance,
            List<HrmsAdvance> workerAdvances,
            PayrollSettlement payment
    ) {
        BigDecimal weeklySalary = payment == null ? worker.getWeeklySalary() : payment.getWeeklySalary();
        BigDecimal daysWorked;
        BigDecimal earnedPay;
        BigDecimal advanceBalance;
        boolean attendanceComplete;
        if (payment == null) {
            int halfDays = countWorkedHalfDays(workerAttendance);
            daysWorked = BigDecimal.valueOf(halfDays).divide(BigDecimal.valueOf(2), 1, RoundingMode.UNNECESSARY);
            earnedPay = calculateEarnedPay(weeklySalary, halfDays);
            advanceBalance = workerAdvances.stream()
                    .map(HrmsAdvance::getRemainingBalance)
                    .reduce(ZERO, BigDecimal::add);
            attendanceComplete = workerAttendance.size() == 6;
        } else {
            daysWorked = payment.getDaysWorked();
            earnedPay = payment.getEarnedPay();
            advanceBalance = payment.getAdvanceBalanceCarried();
            attendanceComplete = true;
        }
        BigDecimal maximumDeduction = payment == null ? earnedPay.min(advanceBalance) : ZERO;
        return new PayrollResponse(
                worker.getId(),
                worker.getName(),
                worker.getRole(),
                weekStart,
                weeklySalary,
                daysWorked,
                earnedPay,
                advanceBalance,
                maximumDeduction,
                attendanceComplete,
                workerAttendance,
                workerAdvances.stream().map(this::toAdvanceResponse).toList(),
                payment == null ? null : toPaymentResponse(payment, workerAttendance)
        );
    }

    private PaymentResponse toPaymentResponse(PayrollSettlement payment) {
        List<AttendanceRecord> records = attendance.findAllByWorker_IdAndWorkDateBetween(
                payment.getWorker().getId(),
                payment.getWeekStart(),
                payment.getWeekStart().plusDays(5)
        );
        return toPaymentResponse(payment, toAttendanceMap(records));
    }

    private PaymentResponse toPaymentResponse(
            PayrollSettlement payment,
            Map<String, AttendanceStatus> attendanceMap
    ) {
        List<AdvanceDeductionResponse> advanceDetails =
                deductions.findAllBySettlement_IdOrderByAdvanceDateAscIdAsc(payment.getId())
                        .stream()
                        .map(deduction -> new AdvanceDeductionResponse(
                                deduction.getAdvance().getId(),
                                deduction.getAdvanceDate(),
                                deduction.getAdvance().getNote(),
                                deduction.getOriginalAmount(),
                                deduction.getBalanceBefore(),
                                deduction.getAmountDeducted(),
                                deduction.getBalanceAfter(),
                                deduction.getAdvance().getRecordedBy().getDisplayName()
                        ))
                        .toList();
        return new PaymentResponse(
                payment.getId(),
                payment.getWorker().getId(),
                payment.getWorkerName(),
                payment.getWeekStart(),
                payment.getPaidOn(),
                payment.getWeeklySalary(),
                payment.getDaysWorked(),
                payment.getEarnedPay(),
                payment.getAdvanceDeduction(),
                payment.getCashPaid(),
                payment.getAdvanceBalanceCarried(),
                attendanceMap,
                advanceDetails,
                payment.getPaidBy().getDisplayName(),
                payment.getPaidBy().getEmail()
        );
    }

    private Map<Long, Map<String, AttendanceStatus>> getAttendanceByWorker(
            List<Long> workerIds,
            LocalDate weekStart
    ) {
        Map<Long, Map<String, AttendanceStatus>> attendanceByWorker = new HashMap<>();
        attendance.findAllByWorker_IdInAndWorkDateBetween(
                        workerIds,
                        weekStart,
                        weekStart.plusDays(5)
                )
                .forEach(record -> attendanceByWorker
                        .computeIfAbsent(record.getWorker().getId(), ignored -> new HashMap<>())
                        .put(record.getWorkDate().toString(), record.getStatus()));
        return attendanceByWorker;
    }

    private Map<String, AttendanceStatus> toAttendanceMap(List<AttendanceRecord> records) {
        Map<String, AttendanceStatus> map = new HashMap<>();
        records.forEach(record -> map.put(record.getWorkDate().toString(), record.getStatus()));
        return Map.copyOf(map);
    }

    private WorkerResponse toWorkerResponse(
            HrmsWorker worker,
            Map<String, AttendanceStatus> workerAttendance
    ) {
        return new WorkerResponse(
                worker.getId(),
                worker.getName(),
                worker.getRole(),
                worker.getPhone(),
                worker.getWeeklySalary(),
                worker.getCreatedWeek(),
                worker.isActive(),
                Map.copyOf(workerAttendance)
        );
    }

    private AdvanceResponse toAdvanceResponse(HrmsAdvance advance) {
        return new AdvanceResponse(
                advance.getId(),
                advance.getWorker().getId(),
                advance.getWorker().getName(),
                advance.getAmount(),
                advance.getRemainingBalance(),
                advance.getIssuedOn(),
                advance.getNote(),
                advance.getRecordedBy().getDisplayName(),
                advance.getRecordedBy().getEmail(),
                advance.getApprovalStatus(),
                advance.getApprovedBy() == null ? null : advance.getApprovedBy().getDisplayName(),
                advance.getApprovedAt(),
                advance.getReviewNote()
        );
    }

    private MoneyMovementResponse toMoneyMovementResponse(CompanyMoneyMovement movement) {
        HrmsWorker worker = movement.getWorker();
        return new MoneyMovementResponse(
                movement.getId(),
                movement.getDirection(),
                movement.getMoneyPool(),
                movement.getCategory(),
                worker == null ? null : worker.getId(),
                worker == null ? null : worker.getName(),
                movement.getAmount(),
                movement.getOccurredOn(),
                movement.getDescription(),
                movement.getCreatedBy().getDisplayName(),
                movement.getApprovalStatus(),
                movement.getApprovedBy() == null ? null : movement.getApprovedBy().getDisplayName(),
                movement.getApprovedAt(),
                movement.getReviewNote(),
                movement.getAdvance() == null ? null : movement.getAdvance().getId(),
                movement.getReimbursedOn(),
                movement.getReimbursedBy() == null
                        ? null
                        : movement.getReimbursedBy().getDisplayName(),
                movement.getBankPaymentMethod()
        );
    }

    private MoneyReimbursementEventResponse toMoneyReimbursementEventResponse(
            CompanyMoneyReimbursement reimbursement
    ) {
        return new MoneyReimbursementEventResponse(
                reimbursement.getId(),
                reimbursement.getMember().getDisplayName(),
                reimbursement.getAmount(),
                reimbursement.getReimbursedOn(),
                reimbursement.getReimbursedBy().getDisplayName()
        );
    }

    private CompanyMoneyMovement findMovementForUpdate(Long movementId) {
        return movements.findByIdForUpdateWithAdvance(movementId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Finance record not found."));
    }

    private void requireManualMovement(CompanyMoneyMovement movement) {
        if (movement.getAdvance() != null
                || movement.getSettlement() != null
                || isManagedCategory(movement.getCategory())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Automatically generated finance records cannot be edited here."
            );
        }
    }

    private boolean isTrackableExpense(CompanyMoneyMovement movement) {
        return movement.getDirection() == CashDirection.OUTFLOW
                && movement.getAdvance() == null
                && movement.getSettlement() == null
                && movement.getMoneyPool() == MoneyPool.BUREAU
                && !isManagedCategory(movement.getCategory());
    }

    private boolean isAncientExpense(CompanyMoneyMovement movement) {
        return isTrackableExpense(movement) && isAncientExpenseCategory(movement.getCategory());
    }

    private boolean isAncientExpenseCategory(String category) {
        return category != null && ANCIENT_EXPENSE_CATEGORY.equalsIgnoreCase(category.trim());
    }

    private void requireAncientExpenseDirection(String category, CashDirection direction) {
        if (isAncientExpenseCategory(category) && direction != CashDirection.OUTFLOW) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "An ancient expense must be recorded as an outflow."
            );
        }
    }

    private BigDecimal ancientExpensesFor(List<CompanyMoneyMovement> allMovements, String memberName) {
        return allMovements.stream()
                .filter(this::isAncientExpense)
                .filter(movement -> sameAccount(movement.getCreatedBy().getDisplayName(), memberName))
                .map(CompanyMoneyMovement::getAmount)
                .reduce(ZERO, BigDecimal::add);
    }

    private HistoricalSpendingSummaryResponse historicalSpendingSummary(
            List<CompanyMoneyMovement> allMovements,
            HistoricalSpendingState state
    ) {
        BigDecimal sami = ancientOutstandingFor(allMovements, "Sami");
        BigDecimal zied = ancientOutstandingFor(allMovements, "Zied");
        if (state != null && state.isClosed() && state.getSettledMember() != null) {
            if (sameAccount(state.getSettledMember().getDisplayName(), "Sami")) {
                sami = sami.subtract(state.getSettlementAmount()).max(ZERO);
            } else if (sameAccount(state.getSettledMember().getDisplayName(), "Zied")) {
                zied = zied.subtract(state.getSettlementAmount()).max(ZERO);
            }
        }
        BigDecimal difference = sami.subtract(zied).abs();
        String highestSpender = difference.compareTo(ZERO) == 0
                ? null
                : sami.compareTo(zied) > 0 ? "Sami" : "Zied";
        return new HistoricalSpendingSummaryResponse(
                sami,
                zied,
                difference,
                highestSpender,
                state != null && state.isClosed(),
                state == null ? ZERO : state.getSettlementAmount()
        );
    }

    private BigDecimal ancientOutstandingFor(
            List<CompanyMoneyMovement> allMovements,
            String memberName
    ) {
        AppUser member = findSupportedSpendingMemberOrNull(memberName);
        if (member == null) return ZERO;
        BigDecimal ancientTotal = ancientExpensesFor(allMovements, memberName);
        BigDecimal cashReimbursements = reimbursements.sumAmountsByMemberId(member.getId());
        if (cashReimbursements == null) cashReimbursements = ZERO;
        return ancientTotal.subtract(cashReimbursements.min(ancientTotal)).max(ZERO);
    }

    private AppUser findSupportedSpendingMember(String memberName) {
        AppUser member = findSupportedSpendingMemberOrNull(memberName);
        if (member == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The old-spending member no longer exists.");
        }
        return member;
    }

    private AppUser findSupportedSpendingMemberOrNull(String memberName) {
        return users.findAll().stream()
                .filter(account -> account.getDisplayName().equalsIgnoreCase(memberName))
                .filter(account -> isSupportedSpendingMember(account.getDisplayName()))
                .findFirst()
                .orElse(null);
    }

    private boolean isSupportedSpendingMember(String name) {
        return name != null && (name.equalsIgnoreCase("Sami") || name.equalsIgnoreCase("Zied"));
    }

    private void requireManualCategory(String category) {
        if (isManagedCategory(category)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "This category is managed automatically by the system."
            );
        }
    }

    private boolean isManagedCategory(String category) {
        return List.of(
                CompanyMoneyMovement.WORKER_ADVANCE_CATEGORY,
                CompanyMoneyMovement.WORKER_PAYROLL_CATEGORY,
                CompanyMoneyMovement.ISUZU_CHECK_CATEGORY,
                CompanyMoneyMovement.PLATEAU_CARRIER_ADVANCE_CATEGORY,
                CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY,
                BUREAU_INFLOW_CATEGORY,
                BANK_INFLOW_CATEGORY,
                BUREAU_WITHDRAWAL_CATEGORY,
                BANK_WITHDRAWAL_CATEGORY,
                USER_REIMBURSEMENT_CATEGORY
        ).stream().anyMatch(managed -> managed.equalsIgnoreCase(category.trim()));
    }

    private AdvanceAuditSnapshot advanceSnapshot(HrmsAdvance advance) {
        return new AdvanceAuditSnapshot(
                advance.getWorker().getId(),
                advance.getWorker().getName(),
                advance.getAmount(),
                advance.getRemainingBalance(),
                advance.getIssuedOn(),
                advance.getNote(),
                advance.getApprovalStatus()
        );
    }

    private MoneyMovementAuditSnapshot movementSnapshot(CompanyMoneyMovement movement) {
        return new MoneyMovementAuditSnapshot(
                movement.getDirection(),
                movement.getMoneyPool(),
                movement.getCategory(),
                movement.getAmount(),
                movement.getOccurredOn(),
                movement.getDescription(),
                movement.getApprovalStatus(),
                movement.getWorker() == null ? null : movement.getWorker().getId(),
                movement.getAdvance() == null ? null : movement.getAdvance().getId(),
                movement.getReimbursedOn(),
                movement.getReimbursedBy() == null
                        ? null
                        : movement.getReimbursedBy().getDisplayName()
        );
    }

    private record AdvanceAuditSnapshot(
            Long workerId,
            String workerName,
            BigDecimal amount,
            BigDecimal remainingBalance,
            LocalDate issuedOn,
            String note,
            FinanceApprovalStatus approvalStatus
    ) {
    }

    private record MoneyMovementAuditSnapshot(
            CashDirection direction,
            MoneyPool moneyPool,
            String category,
            BigDecimal amount,
            LocalDate occurredOn,
            String description,
            FinanceApprovalStatus approvalStatus,
            Long workerId,
            Long advanceId,
            LocalDate reimbursedOn,
            String reimbursedBy
    ) {
    }

    private record PayrollAuditSnapshot(
            Long workerId,
            String workerName,
            LocalDate weekStart,
            BigDecimal weeklySalary,
            BigDecimal earnedPay,
            BigDecimal advanceDeduction,
            BigDecimal cashPaid,
            LocalDate paidOn
    ) {
    }

    private int countWorkedHalfDays(List<AttendanceRecord> records) {
        return records.stream()
                .mapToInt(record -> record.getStatus() == AttendanceStatus.FULL_DAY
                        ? 2
                        : record.getStatus() == AttendanceStatus.HALF_DAY ? 1 : 0)
                .sum();
    }

    private int countWorkedHalfDays(Map<String, AttendanceStatus> records) {
        return records.values().stream()
                .mapToInt(status -> status == AttendanceStatus.FULL_DAY
                        ? 2
                        : status == AttendanceStatus.HALF_DAY ? 1 : 0)
                .sum();
    }

    private BigDecimal calculateEarnedPay(BigDecimal weeklySalary, int workedHalfDays) {
        return weeklySalary.multiply(BigDecimal.valueOf(workedHalfDays))
                .divide(TWELVE, 3, RoundingMode.HALF_UP);
    }

    private void requireExpectedPayrollWeek(HrmsWorker worker, LocalDate weekStart) {
        List<PayrollSettlement> previousPayments =
                settlements.findAllByWorker_IdOrderByWeekStartDesc(worker.getId());
        LocalDate expectedWeek = previousPayments.isEmpty()
                ? worker.getCreatedWeek()
                : previousPayments.getFirst().getWeekStart().plusWeeks(1);
        if (!expectedWeek.equals(weekStart)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Settle each worker's weeks in order, starting with their first registered week."
            );
        }
    }

    private HrmsWorker findWorkerForUpdate(Long workerId) {
        return workers.findByIdForUpdate(workerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Worker not found."));
    }

    private BigDecimal calculatePoolTotal(MoneyPool pool) {
        List<CompanyMoneyMovement> poolMovements =
                movements.findAllByMoneyPoolOrderByOccurredOnDescCreatedAtDesc(pool);
        if (poolMovements == null) poolMovements = List.of();
        return poolMovements.stream()
                .filter(movement -> movement.getApprovalStatus() == FinanceApprovalStatus.APPROVED)
                .filter(movement -> isPoolBalanceMovement(movement, pool))
                .map(movement -> movement.getDirection() == CashDirection.INFLOW
                        ? movement.getAmount()
                        : movement.getAmount().negate())
                .reduce(ZERO, BigDecimal::add);
    }

    private boolean isPoolBalanceMovement(CompanyMoneyMovement movement, MoneyPool pool) {
        if (movement.getMoneyPool() != pool) return false;
        if (pool == MoneyPool.BUREAU) {
            return isBureauPoolIncome(movement)
                    || isBureauWithdrawal(movement)
                    || isBureauPayroll(movement)
                    || isUserReimbursement(movement);
        }
        return isBankPoolIncome(movement) || isBankWithdrawal(movement);
    }

    private void addPocketDelta(
            NavigableMap<LocalDate, PocketDelta> deltas,
            LocalDate date,
            BigDecimal samiDelta,
            BigDecimal ziedDelta
    ) {
        deltas.merge(date, new PocketDelta(samiDelta, ziedDelta), PocketDelta::plus);
    }

    private LocalDate pocketTrackingStartDate() {
        return pocketTrackingConfig.findTrackingStartedOn()
                .orElseThrow(() -> new IllegalStateException("Personal pocket tracking start date is missing."));
    }

    private List<PersonalPocketPeriodResponse> buildPocketPeriods(
            LocalDate trackingStartedOn,
            LocalDate today,
            NavigableMap<LocalDate, PocketDelta> deltas,
            PocketPeriod period
    ) {
        List<PersonalPocketPeriodResponse> result = new ArrayList<>();
        BigDecimal samiBalance = ZERO;
        BigDecimal ziedBalance = ZERO;
        var events = deltas.entrySet().iterator();
        Map.Entry<LocalDate, PocketDelta> nextEvent = events.hasNext() ? events.next() : null;

        for (LocalDate periodStart = trackingStartedOn;
                !periodStart.isAfter(today);) {
            LocalDate periodEnd = switch (period) {
                case WEEKLY -> periodStart.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY));
                case MONTHLY -> periodStart.withDayOfMonth(1).plusMonths(1).minusDays(1);
                case YEARLY -> periodStart.withDayOfYear(1).plusYears(1).minusDays(1);
            };
            if (periodEnd.isAfter(today)) periodEnd = today;

            while (nextEvent != null && !nextEvent.getKey().isAfter(periodEnd)) {
                samiBalance = samiBalance.add(nextEvent.getValue().sami());
                ziedBalance = ziedBalance.add(nextEvent.getValue().zied());
                nextEvent = events.hasNext() ? events.next() : null;
            }
            result.add(new PersonalPocketPeriodResponse(
                    periodStart,
                    periodEnd,
                    samiBalance,
                    ziedBalance
            ));
            periodStart = periodEnd.plusDays(1);
        }
        return result;
    }

    private BigDecimal calculateUserSpending(String name) {
        List<CompanyMoneyMovement> allMovements = movements.findAll();
        if (allMovements == null) allMovements = List.of();
        BigDecimal gross = allMovements.stream()
                .filter(this::isTrackableExpense)
                .filter(movement -> sameAccount(movement.getCreatedBy().getDisplayName(), name))
                .map(CompanyMoneyMovement::getAmount)
                .reduce(ZERO, BigDecimal::add);
        AppUser member = users.findAll().stream()
                .filter(user -> sameAccount(user.getDisplayName(), name))
                .findFirst()
                .orElse(null);
        if (member == null) return ZERO;
        return gross.subtract(allSpendingDeductions(member.getId())).max(ZERO);
    }

    private BigDecimal allSpendingDeductions(Long memberId) {
        BigDecimal cashReimbursements = reimbursements.sumAmountsByMemberId(memberId);
        if (cashReimbursements == null) cashReimbursements = ZERO;
        return cashReimbursements.add(historicalSettlementFor(memberId));
    }

    private BigDecimal historicalSettlementFor(Long memberId) {
        HistoricalSpendingState state = historicalSpendingStates
                .findById(HistoricalSpendingState.SINGLETON_ID)
                .orElse(null);
        return state != null
                && state.isClosed()
                && state.getSettledMember() != null
                && state.getSettledMember().getId().equals(memberId)
                ? state.getSettlementAmount()
                : ZERO;
    }

    private HistoricalSpendingState findHistoricalStateForUpdate() {
        return historicalSpendingStates.findByIdForUpdate(HistoricalSpendingState.SINGLETON_ID)
                .orElseThrow(() -> new IllegalStateException("Historical spending state is missing."));
    }

    private void requireHistoricalSpendingOpen() {
        HistoricalSpendingState state = historicalSpendingStates
                .findById(HistoricalSpendingState.SINGLETON_ID)
                .orElseThrow(() -> new IllegalStateException("Historical spending state is missing."));
        if (state.isClosed()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Historical expenses have already been settled and are closed."
            );
        }
    }

    private AppUser requireAdministrator(AppUser user) {
        if (user.getRole() != UserRole.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Administrator access is required.");
        }
        return user;
    }

    private boolean sameAccount(String first, String second) {
        if (first == null || second == null) return false;
        String normalizedFirst = first.trim().toLowerCase();
        String normalizedSecond = second.trim().toLowerCase();
        return normalizedFirst.startsWith(normalizedSecond)
                || normalizedSecond.startsWith(normalizedFirst);
    }

    private AppUser findUser(Long userId) {
        return users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
    }

    private void requireActive(HrmsWorker worker) {
        if (!worker.isActive()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Archived workers cannot be changed.");
        }
    }

    private void requireMonday(LocalDate date) {
        if (date == null || date.getDayOfWeek() != DayOfWeek.MONDAY) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The week must start on Monday.");
        }
    }

    private LocalDate mondayOf(LocalDate date) {
        return date.minusDays(date.getDayOfWeek().getValue() - DayOfWeek.MONDAY.getValue());
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim();
    }

    private enum PocketPeriod {
        WEEKLY,
        MONTHLY,
        YEARLY
    }

    private record PocketDelta(BigDecimal sami, BigDecimal zied) {
        private PocketDelta plus(PocketDelta other) {
            return new PocketDelta(sami.add(other.sami), zied.add(other.zied));
        }
    }
}
