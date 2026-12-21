package com.stedimassi.workspace.loans;

import static com.stedimassi.workspace.loans.LoanDtos.*;

import java.util.List;

import com.stedimassi.workspace.security.SessionAuthentication;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/loans")
@Tag(name = "Loans", description = "Track loans received from lenders and repayments.")
public class LoanController {
    private final LoanService loans;

    public LoanController(LoanService loans) {
        this.loans = loans;
    }

    @GetMapping
    @Operation(summary = "List loans with their repayments and remaining balances")
    public List<LoanResponse> getLoans(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return loans.getLoans();
    }

    @GetMapping("/summary")
    @Operation(summary = "Get total borrowed, paid, and outstanding loan amounts")
    public LoanSummaryResponse getSummary(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return loans.getSummary();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Record a loan received from a lender")
    public LoanResponse createLoan(
            @Valid @RequestBody CreateLoanRequest request,
            HttpSession session
    ) {
        return loans.createLoan(request, SessionAuthentication.requireUserId(session));
    }

    @PutMapping("/{loanId}")
    @Operation(summary = "Update an unpaid loan while preserving recorded repayments")
    public LoanResponse updateLoan(
            @PathVariable Long loanId,
            @Valid @RequestBody UpdateLoanRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return loans.updateLoan(loanId, request);
    }

    @PostMapping("/{loanId}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Record a repayment against a loan")
    public LoanResponse recordPayment(
            @PathVariable Long loanId,
            @Valid @RequestBody RecordLoanPaymentRequest request,
            HttpSession session
    ) {
        return loans.recordPayment(loanId, request, SessionAuthentication.requireUserId(session));
    }

    @DeleteMapping("/{loanId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a fully repaid loan and its repayment history")
    public void deleteLoan(@PathVariable Long loanId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        loans.deleteLoan(loanId);
    }
}
