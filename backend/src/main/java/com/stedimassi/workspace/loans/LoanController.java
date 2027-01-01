package com.stedimassi.workspace.loans;

import static com.stedimassi.workspace.loans.LoanDtos.*;

import java.io.IOException;
import java.util.List;

import com.stedimassi.workspace.security.SessionAuthentication;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.core.io.PathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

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
    @Operation(summary = "Update a loan while preserving recorded repayments")
    public LoanResponse updateLoan(
            @PathVariable Long loanId,
            @Valid @RequestBody UpdateLoanRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return loans.updateLoan(loanId, request, userId);
    }

    @PostMapping(value = "/{loanId}/payments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Record a repayment against a loan")
    public LoanResponse recordPayment(
            @PathVariable Long loanId,
            @RequestParam("amount") java.math.BigDecimal amount,
            @RequestParam("paidOn") java.time.LocalDate paidOn,
            @RequestParam(value = "note", required = false) String note,
            @RequestParam(value = "image", required = false) MultipartFile image,
            HttpSession session
    ) throws IOException {
        Long userId = SessionAuthentication.requireUserId(session);
        return loans.recordPayment(
                loanId,
                new RecordLoanPaymentRequest(amount, paidOn, note),
                image,
                userId
        );
    }

    @PutMapping(value = "/payments/{paymentId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Correct a repayment and its optional image")
    public LoanResponse updatePayment(
            @PathVariable Long paymentId,
            @RequestParam("amount") java.math.BigDecimal amount,
            @RequestParam("paidOn") java.time.LocalDate paidOn,
            @RequestParam(value = "note", required = false) String note,
            @RequestParam(value = "image", required = false) MultipartFile image,
            @RequestParam(value = "removeImage", defaultValue = "false") boolean removeImage,
            HttpSession session
    ) throws IOException {
        Long userId = SessionAuthentication.requireUserId(session);
        return loans.updatePayment(
                paymentId,
                new RecordLoanPaymentRequest(amount, paidOn, note),
                image,
                removeImage,
                userId
        );
    }

    @DeleteMapping("/payments/{paymentId}")
    public LoanResponse deletePayment(@PathVariable Long paymentId, HttpSession session) {
        Long userId = SessionAuthentication.requireUserId(session);
        return loans.deletePayment(paymentId, userId);
    }

    @GetMapping("/payments/{paymentId}/image")
    public ResponseEntity<Resource> paymentImage(
            @PathVariable Long paymentId,
            HttpSession session
    ) throws IOException {
        SessionAuthentication.requireUserId(session);
        LoanService.StoredLoanPaymentImage image = loans.getPaymentImage(paymentId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(image.contentType()))
                .body(new PathResource(image.path()));
    }

    @DeleteMapping("/{loanId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a loan and its repayment history")
    public void deleteLoan(@PathVariable Long loanId, HttpSession session) {
        Long userId = SessionAuthentication.requireUserId(session);
        loans.deleteLoan(loanId, userId);
    }
}
