package com.stedimassi.workspace.hrms;

import java.time.LocalDate;
import java.util.List;

import com.stedimassi.workspace.hrms.HrmsDtos.ActiveRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.AdvanceRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.AdvanceResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.AuditResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.AttendanceRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementReimbursementRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementReimbursementResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyMovementResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.MoneyReimbursementEventResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.PayRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.PaymentResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.PayrollResponse;
import com.stedimassi.workspace.hrms.HrmsDtos.WorkerRequest;
import com.stedimassi.workspace.hrms.HrmsDtos.WorkerResponse;
import com.stedimassi.workspace.security.SessionAuthentication;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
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
    @ResponseStatus(HttpStatus.CREATED)
    public MoneyMovementResponse createMoneyMovement(
            @Valid @RequestBody MoneyMovementRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.createMoneyMovement(request, userId);
    }

    @PutMapping("/money-movements/{movementId}")
    public MoneyMovementResponse updateMoneyMovement(
            @PathVariable Long movementId,
            @Valid @RequestBody MoneyMovementRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return hrms.updateMoneyMovement(movementId, request, userId);
    }

    @DeleteMapping("/money-movements/{movementId}")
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
