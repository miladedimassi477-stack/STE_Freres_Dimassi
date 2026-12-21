package com.stedimassi.workspace.loans;

import static com.stedimassi.workspace.loans.LoanDtos.*;

import java.math.BigDecimal;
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
public class LoanService {
    private static final BigDecimal ZERO = new BigDecimal("0.000");

    private final LoanRecordRepository loans;
    private final LoanPaymentRepository payments;
    private final AppUserRepository users;

    public LoanService(
            LoanRecordRepository loans,
            LoanPaymentRepository payments,
            AppUserRepository users
    ) {
        this.loans = loans;
        this.payments = payments;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<LoanResponse> getLoans() {
        List<LoanRecord> loanRecords = loans.findAllByOrderByBorrowedOnDescIdDesc();
        Map<Long, List<LoanPayment>> paymentsByLoan = new HashMap<>();
        for (LoanPayment payment : payments.findAllByOrderByPaidOnDescIdDesc()) {
            paymentsByLoan.computeIfAbsent(payment.getLoan().getId(), ignored -> new ArrayList<>()).add(payment);
        }
        return loanRecords.stream()
                .map(loan -> toResponse(loan, paymentsByLoan.getOrDefault(loan.getId(), List.of())))
                .toList();
    }

    @Transactional(readOnly = true)
    public LoanSummaryResponse getSummary() {
        List<LoanRecord> loanRecords = loans.findAll();
        List<LoanPayment> allPayments = payments.findAll();
        Map<Long, BigDecimal> paidByLoan = new HashMap<>();
        for (LoanPayment payment : allPayments) {
            paidByLoan.merge(
                    payment.getLoan().getId(),
                    payment.getAmount(),
                    BigDecimal::add
            );
        }
        BigDecimal totalBorrowed = loanRecords.stream()
                .map(LoanRecord::getPrincipalAmount)
                .reduce(ZERO, BigDecimal::add);
        BigDecimal totalPaid = allPayments.stream()
                .map(LoanPayment::getAmount)
                .reduce(ZERO, BigDecimal::add);
        BigDecimal outstanding = totalBorrowed.subtract(totalPaid);
        long activeLoanCount = loanRecords.stream()
                .filter(loan -> paidByLoan.getOrDefault(loan.getId(), ZERO)
                        .compareTo(loan.getPrincipalAmount()) < 0)
                .count();
        return new LoanSummaryResponse(
                totalBorrowed,
                totalPaid,
                outstanding.max(ZERO),
                loanRecords.size(),
                activeLoanCount
        );
    }

    @Transactional
    public LoanResponse createLoan(CreateLoanRequest request, Long userId) {
        if (request.borrowedOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The loan date cannot be in the future.");
        }
        AppUser actor = findUser(userId);
        LoanRecord loan = loans.save(new LoanRecord(
                request.lenderName().trim(),
                request.principalAmount(),
                request.borrowedOn(),
                normalize(request.note()),
                actor
        ));
        return toResponse(loan, List.of());
    }

    @Transactional
    public LoanResponse updateLoan(Long loanId, UpdateLoanRequest request) {
        if (request.borrowedOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The loan date cannot be in the future.");
        }
        LoanRecord loan = loans.findByIdForUpdate(loanId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loan not found."));
        BigDecimal totalPaid = payments.sumAmountsByLoanId(loanId);
        if (totalPaid.compareTo(loan.getPrincipalAmount()) >= 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Fully repaid loans cannot be edited.");
        }
        if (request.principalAmount().compareTo(totalPaid) < 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The principal cannot be less than the amount already repaid."
            );
        }
        List<LoanPayment> loanPayments = payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(loanId);
        boolean paymentPrecedesNewLoanDate = request.borrowedOn().isAfter(loan.getBorrowedOn())
                && loanPayments.stream().anyMatch(payment -> payment.getPaidOn().isBefore(request.borrowedOn()));
        if (paymentPrecedesNewLoanDate) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The loan date cannot be after an existing repayment date."
            );
        }
        loan.updateDetails(
                request.lenderName().trim(),
                request.principalAmount(),
                request.borrowedOn(),
                normalize(request.note())
        );
        return toResponse(loan, loanPayments);
    }

    @Transactional
    public void deleteLoan(Long loanId) {
        LoanRecord loan = loans.findByIdForUpdate(loanId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loan not found."));
        BigDecimal totalPaid = payments.sumAmountsByLoanId(loanId);
        if (totalPaid.compareTo(loan.getPrincipalAmount()) < 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only fully repaid loans can be deleted."
            );
        }
        payments.deleteAllByLoanId(loanId);
        loans.delete(loan);
    }

    @Transactional
    public LoanResponse recordPayment(Long loanId, RecordLoanPaymentRequest request, Long userId) {
        if (request.paidOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The payment date cannot be in the future.");
        }
        LoanRecord loan = loans.findByIdForUpdate(loanId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loan not found."));
        BigDecimal paidBefore = payments.sumAmountsByLoanId(loanId);
        BigDecimal outstanding = loan.getPrincipalAmount().subtract(paidBefore);
        if (outstanding.compareTo(ZERO) <= 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This loan has already been paid in full.");
        }
        if (request.amount().compareTo(outstanding) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The payment cannot exceed the remaining loan balance."
            );
        }
        payments.save(new LoanPayment(
                loan,
                request.amount(),
                request.paidOn(),
                normalize(request.note()),
                findUser(userId)
        ));
        List<LoanPayment> loanPayments = payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(loanId);
        return toResponse(loan, loanPayments);
    }

    private LoanResponse toResponse(LoanRecord loan, List<LoanPayment> loanPayments) {
        BigDecimal totalPaid = loanPayments.stream()
                .map(LoanPayment::getAmount)
                .reduce(ZERO, BigDecimal::add);
        BigDecimal outstanding = loan.getPrincipalAmount().subtract(totalPaid).max(ZERO);
        return new LoanResponse(
                loan.getId(),
                loan.getLenderName(),
                loan.getPrincipalAmount(),
                totalPaid,
                outstanding,
                loan.getBorrowedOn(),
                loan.getNote(),
                loan.getRecordedBy().getDisplayName(),
                outstanding.compareTo(ZERO) == 0,
                loanPayments.stream().map(this::toPaymentResponse).toList()
        );
    }

    private LoanPaymentResponse toPaymentResponse(LoanPayment payment) {
        return new LoanPaymentResponse(
                payment.getId(),
                payment.getAmount(),
                payment.getPaidOn(),
                payment.getNote(),
                payment.getRecordedBy().getDisplayName()
        );
    }

    private AppUser findUser(Long userId) {
        return users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
    }

    private String normalize(String value) {
        if (value == null || value.isBlank()) return null;
        String normalized = value.trim();
        return normalized.isEmpty() ? null : normalized;
    }
}
