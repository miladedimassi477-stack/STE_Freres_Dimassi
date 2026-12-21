package com.stedimassi.workspace.hrms;

import java.time.LocalDate;
import java.util.List;

import com.stedimassi.workspace.hrms.HrmsDtos.ActiveRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.AncientExpenseRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.AdvanceRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.AdvanceResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.AuditResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.AttendanceRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.FinanceEntryRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.HistoricalSpendingSummaryResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.MonthlyIncomeResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementReimbursementRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementReimbursementResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyReimbursementEventResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.PayRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.PaymentResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.PayrollResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.PersonalPocketSummaryResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.PoolSummaryResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.SpendingDifferenceResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.UserSpendingResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.WorkerRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.WorkerResponse;
import com.stedimassi.workspace.security.SessionAuthentication;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/hrms")
public class HrmsController {
    private final HrmsService hrms;

    public HrmsController(HrmsService hrms) {
        this.hrms = hrms;
    }

    @GetMapping("/workers")
    public List<WorkerResponse> getWorkers(
            @RequestParam LocalDate weekStart,
            @RequestParam(defaultValue = "false") boolean includeInactive,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.getWorkers(weekStart, includeInactive);
    }

    @PostMapping("/workers")
    @ResponseStatus(HttpStatus.CREATED)
    public WorkerResponse createWorker(@Valid @RequestBody WorkerRequest request, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return hrms.createWorker(request);
    }

    @PutMapping("/workers/{workerId}")
    public WorkerResponse updateWorker(
            @PathVariable Long workerId,
            @Valid @RequestBody WorkerRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.updateWorker(workerId, request);
    }

    @PatchMapping("/workers/{workerId}/active")
    public WorkerResponse setWorkerActive(
            @PathVariable Long workerId,
            @Valid @RequestBody ActiveRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.setWorkerActive(workerId, request);
    }

    @DeleteMapping("/workers/{workerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteWorker(@PathVariable Long workerId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        hrms.deleteWorker(workerId);
    }

    @PutMapping("/workers/{workerId}/attendance/{workDate}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setAttendance(
            @PathVariable Long workerId,
            @PathVariable LocalDate workDate,
            @Valid @RequestBody AttendanceRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        hrms.setAttendance(workerId, workDate, request.status());
    }

    @DeleteMapping("/workers/{workerId}/attendance/{workDate}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearAttendance(
            @PathVariable Long workerId,
            @PathVariable LocalDate workDate,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        hrms.clearAttendance(workerId, workDate);
    }

    @GetMapping("/advances")
    public List<AdvanceResponse> getAdvances(
            @RequestParam(required = false) Long workerId,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.getAdvances(workerId);
    }

    @PostMapping("/workers/{workerId}/advances")
    @ResponseStatus(HttpStatus.CREATED)
    public AdvanceResponse createAdvance(
            @PathVariable Long workerId,
            @Valid @RequestBody AdvanceRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.createAdvance(workerId, request, userId);
    }

    @PutMapping("/advances/{advanceId}")
    public AdvanceResponse updateAdvance(
            @PathVariable Long advanceId,
            @Valid @RequestBody AdvanceRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.updateAdvance(advanceId, request, userId);
    }

    @DeleteMapping("/advances/{advanceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAdvance(
            @PathVariable Long advanceId,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        hrms.deleteAdvance(advanceId, userId);
    }

    @GetMapping("/payroll")
    public List<PayrollResponse> getPayroll(
            @RequestParam LocalDate weekStart,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.getPayroll(weekStart);
    }

    @PostMapping("/workers/{workerId}/payroll")
    public PaymentResponse settlePayroll(
            @PathVariable Long workerId,
            @Valid @RequestBody PayRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.settlePayroll(workerId, request, userId);
    }

    @GetMapping("/payroll/payments")
    public List<PaymentResponse> getPayments(
            @RequestParam(required = false) Long workerId,
            @RequestParam(required = false) LocalDate weekStart,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.getPayments(workerId, weekStart);
    }

    @GetMapping("/money-movements")
    public List<MoneyMovementResponse> getMoneyMovements(
            @RequestParam LocalDate from,
            @RequestParam LocalDate to,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.getMoneyMovements(from, to);
    }

    @GetMapping("/money-movements/tracking")
    public List<MoneyMovementResponse> getTrackableMoneyMovements(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return hrms.getTrackableMoneyMovements();
    }

    @GetMapping("/money-movements/reimbursements")
    public List<MoneyReimbursementEventResponse> getMoneyReimbursements(
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.getMoneyReimbursements(from, to);
    }

    @PostMapping("/money-movements")
    @Operation(
            summary = "Record a personal expense",
            description = "Use ANCIENNE_DEPENSE for historical expenses; they count toward net spending "
                    + "but do not change pocket balances."
    )
    @ResponseStatus(HttpStatus.CREATED)
    public MoneyMovementResponse createMoneyMovement(
            @Valid @RequestBody MoneyMovementRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.createMoneyMovement(request, userId);
    }

    @PostMapping("/money-movements/ancient")
    @Operation(
            summary = "Record an old Sami or Zied expense",
            description = "Administrator-only. Records an expense before pocket tracking without changing cash."
    )
    @ResponseStatus(HttpStatus.CREATED)
    public MoneyMovementResponse createAncientExpense(
            @Valid @RequestBody AncientExpenseRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.createAncientExpense(request, userId);
    }

    @GetMapping("/finance/historical-spending")
    @Operation(summary = "Get outstanding old spending and whether old entries are closed")
    public HistoricalSpendingSummaryResponse getHistoricalSpendingSummary(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return hrms.getHistoricalSpendingSummary();
    }

    @PostMapping("/finance/historical-spending/settle")
    @Operation(
            summary = "Settle the difference between old expenses",
            description = "Administrator-only. This accounting adjustment does not move Bureau or pocket money."
    )
    public HistoricalSpendingSummaryResponse settleHistoricalSpending(HttpSession session) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.settleHistoricalSpendingDifference(userId);
    }

    @PutMapping("/money-movements/{movementId}")
    @Operation(summary = "Edit a Bureau money movement, personal expense, or reimbursement")
    public MoneyMovementResponse updateMoneyMovement(
            @PathVariable Long movementId,
            @Valid @RequestBody MoneyMovementRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.updateMoneyMovement(movementId, request, userId);
    }

    @DeleteMapping("/money-movements/{movementId}")
    @Operation(summary = "Delete a Bureau movement, personal expense, or reimbursement")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMoneyMovement(
            @PathVariable Long movementId,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        hrms.deleteMoneyMovement(movementId, userId);
    }

    @PatchMapping("/money-movements/reimburse-self")
    public MoneyMovementReimbursementResponse reimburseMyOutstandingExpenses(
            @Valid @RequestBody MoneyMovementReimbursementRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.reimburseMyOutstandingExpenses(userId, request.amount());
    }

    @GetMapping("/finance/pools")
    public PoolSummaryResponse getPoolSummary(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return hrms.getPoolSummary();
    }

    @PostMapping("/finance/pools/{pool}/entry")
    @ResponseStatus(HttpStatus.CREATED)
    public MoneyMovementResponse addPoolEntry(
            @PathVariable MoneyPool pool,
            @Valid @RequestBody FinanceEntryRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.addPoolEntry(pool, request, userId);
    }

    @PostMapping("/finance/pools/{pool}/withdraw")
    @ResponseStatus(HttpStatus.CREATED)
    public MoneyMovementResponse withdrawPool(
            @PathVariable MoneyPool pool,
            @Valid @RequestBody FinanceEntryRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.withdrawPool(pool, request, userId);
    }

    @GetMapping("/finance/spending")
    public List<UserSpendingResponse> getUserSpendingTotals(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return hrms.getUserSpendingTotals();
    }

    @GetMapping("/finance/spending/difference")
    public SpendingDifferenceResponse getSpendingDifference(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return hrms.getSpendingDifference();
    }

    @GetMapping("/finance/personal-pockets")
    @Operation(
            summary = "Get personal pocket balances and trends",
            description = "Returns Sami and Zied's personal pocket balances and weekly, monthly, and yearly history."
    )
    public PersonalPocketSummaryResponse getPersonalPocketSummary(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return hrms.getPersonalPocketSummary();
    }

    @GetMapping("/finance/monthly-income")
    public List<MonthlyIncomeResponse> getMonthlyIncome(
            @RequestParam int year,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.getMonthlyIncome(year);
    }

    @GetMapping("/audit")
    public List<AuditResponse> getAuditHistory(
            @RequestParam String entityType,
            @RequestParam Long entityId,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return hrms.getAuditHistory(entityType, entityId);
    }
}
