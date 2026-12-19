package com.stedimassi.workspace.hrms;

import static com.stedimassi.workspace.hrms.HrmsDtos.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class HrmsService {
    private static final BigDecimal ZERO = new BigDecimal("0.000");
    private static final BigDecimal SIX = BigDecimal.valueOf(6);
    private static final BigDecimal TWELVE = BigDecimal.valueOf(12);

    private final HrmsWorkerRepository workers;
    private final AttendanceRecordRepository attendance;
    private final HrmsAdvanceRepository advances;
    private final PayrollSettlementRepository settlements;
    private final PayrollDeductionRepository deductions;
    private final CompanyMoneyMovementRepository movements;
    private final CompanyMoneyReimbursementRepository reimbursements;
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
    public List<AuditResponse> getAuditHistory(String entityType, Long entityId) {
        if (entityType == null || !List.of("ADVANCE", "MONEY_MOVEMENT", "PAYROLL").contains(entityType)
                || entityId == null || entityId <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The audit record reference is invalid.");
        }
        return audit.getHistory(entityType, entityId);
    }

    @Transactional
    public MoneyMovementResponse createMoneyMovement(MoneyMovementRequest request, Long userId) {
        String category = request.category().trim();
        requireManualCategory(category);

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
        requireManualMovement(movement);
        if (movement.getReimbursedOn() != null) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A reimbursed expense cannot be edited."
            );
        }
        if (isTrackableExpense(movement)
                && reimbursements.sumAmountsByMemberId(movement.getCreatedBy().getId()).compareTo(ZERO) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Personal expenses cannot be edited after a reimbursement has been recorded."
            );
        }
        requireManualCategory(request.category());
        AppUser editor = findUser(userId);
        MoneyMovementAuditSnapshot before = movementSnapshot(movement);
        movement.update(
                request.direction(),
                request.category().trim(),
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

    @Transactional
    public void deleteMoneyMovement(Long movementId, Long userId) {
        CompanyMoneyMovement movement = findMovementForUpdate(movementId);
        requireManualMovement(movement);
        if (!isTrackableExpense(movement)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only personal expenses can be deleted here."
            );
        }
        if (!movement.getCreatedBy().getId().equals(userId)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You can only delete your own expenses."
            );
        }
        AppUser actor = findUser(userId);
        audit.record(
                "MONEY_MOVEMENT",
                movementId,
                "DELETED",
                actor,
                movementSnapshot(movement),
                null
        );
        movements.delete(movement);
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
        BigDecimal totalReimbursed = reimbursements.sumAmountsByMemberId(userId);
        BigDecimal outstanding = totalSpent.subtract(totalReimbursed);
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
        LocalDate reimbursedOn = LocalDate.now();
        CompanyMoneyReimbursement reimbursement = reimbursements.save(
                new CompanyMoneyReimbursement(actor, requestedAmount, reimbursedOn, actor)
        );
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
                        : movement.getReimbursedBy().getDisplayName()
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
                && !isManagedCategory(movement.getCategory());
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
                CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY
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
}
