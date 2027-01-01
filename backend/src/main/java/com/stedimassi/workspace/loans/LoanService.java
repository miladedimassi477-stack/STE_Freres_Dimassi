package com.stedimassi.workspace.loans;

import static com.stedimassi.workspace.loans.LoanDtos.*;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.stedimassi.workspace.files.WorkspaceImageStorage;
import com.stedimassi.workspace.hrms.BusinessAuditService;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class LoanService {
    private static final BigDecimal ZERO = new BigDecimal("0.000");

    private final LoanRecordRepository loans;
    private final LoanPaymentRepository payments;
    private final AppUserRepository users;
    private final WorkspaceImageStorage images;
    private final ApplicationEventPublisher events;
    private final BusinessAuditService audit;

    public LoanService(
            LoanRecordRepository loans,
            LoanPaymentRepository payments,
            AppUserRepository users,
            WorkspaceImageStorage images,
            ApplicationEventPublisher events,
            BusinessAuditService audit
    ) {
        this.loans = loans;
        this.payments = payments;
        this.users = users;
        this.images = images;
        this.events = events;
        this.audit = audit;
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
        audit.record("LOAN", loan.getId(), "CREATED", actor, null, loanSnapshot(loan));
        return toResponse(loan, List.of());
    }

    @Transactional
    public LoanResponse updateLoan(Long loanId, UpdateLoanRequest request, Long userId) {
        if (request.borrowedOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The loan date cannot be in the future.");
        }
        LoanRecord loan = loans.findByIdForUpdate(loanId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loan not found."));
        BigDecimal totalPaid = payments.sumAmountsByLoanId(loanId);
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
        AppUser actor = findUser(userId);
        LoanAuditSnapshot before = loanSnapshot(loan);
        loan.updateDetails(
                request.lenderName().trim(),
                request.principalAmount(),
                request.borrowedOn(),
                normalize(request.note())
        );
        audit.record("LOAN", loanId, "UPDATED", actor, before, loanSnapshot(loan));
        return toResponse(loan, loanPayments);
    }

    @Transactional
    public void deleteLoan(Long loanId, Long userId) {
        LoanRecord loan = loans.findByIdForUpdate(loanId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loan not found."));
        AppUser actor = findUser(userId);
        LoanAuditSnapshot before = loanSnapshot(loan);
        List<LoanPayment> loanPayments = payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(loanId);
        for (LoanPayment payment : loanPayments) {
            audit.record("LOAN_PAYMENT", payment.getId(), "DELETED", actor, paymentSnapshot(payment), null);
            publishImageDeletion(payment.getImageKey());
        }
        payments.deleteAllByLoanId(loanId);
        loans.delete(loan);
        audit.record("LOAN", loanId, "DELETED", actor, before, null);
    }

    @Transactional
    public LoanResponse recordPayment(
            Long loanId,
            RecordLoanPaymentRequest request,
            MultipartFile image,
            Long userId
    ) throws IOException {
        LoanRecord loan = loans.findByIdForUpdate(loanId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loan not found."));
        validatePayment(request, loan);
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
        AppUser actor = findUser(userId);
        String imageKey = storeOptional(image);
        try {
            LoanPayment payment = payments.save(new LoanPayment(
                    loan,
                    request.amount(),
                    request.paidOn(),
                    normalize(request.note()),
                    imageKey,
                    actor
            ));
            payments.flush();
            audit.record("LOAN_PAYMENT", payment.getId(), "CREATED", actor, null, paymentSnapshot(payment));
        } catch (RuntimeException error) {
            deleteImmediately(imageKey, error);
            throw error;
        }
        List<LoanPayment> loanPayments = payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(loanId);
        return toResponse(loan, loanPayments);
    }

    @Transactional
    public LoanResponse updatePayment(
            Long paymentId,
            RecordLoanPaymentRequest request,
            MultipartFile image,
            boolean removeImage,
            Long userId
    ) throws IOException {
        LoanPayment initial = payments.findById(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
        LoanRecord loan = loans.findByIdForUpdate(initial.getLoan().getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loan not found."));
        validatePayment(request, loan);
        LoanPayment payment = payments.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
        BigDecimal otherPayments = payments.sumAmountsByLoanId(loan.getId()).subtract(payment.getAmount());
        if (request.amount().compareTo(loan.getPrincipalAmount().subtract(otherPayments)) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The payment cannot exceed the remaining loan balance."
            );
        }

        String oldImageKey = payment.getImageKey();
        LoanPaymentAuditSnapshot before = paymentSnapshot(payment);
        AppUser actor = findUser(userId);
        String newImageKey = image != null && !image.isEmpty()
                ? storeOptional(image)
                : removeImage ? null : oldImageKey;
        try {
            payment.update(request.amount(), request.paidOn(), normalize(request.note()), newImageKey);
            payments.save(payment);
            payments.flush();
            if (oldImageKey != null && !oldImageKey.equals(newImageKey)) {
                publishImageDeletion(oldImageKey);
            }
            audit.record("LOAN_PAYMENT", paymentId, "UPDATED", actor, before, paymentSnapshot(payment));
        } catch (RuntimeException error) {
            if (newImageKey != null && !newImageKey.equals(oldImageKey)) {
                deleteImmediately(newImageKey, error);
            }
            throw error;
        }
        return toResponse(loan, payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(loan.getId()));
    }

    @Transactional
    public LoanResponse deletePayment(Long paymentId, Long userId) {
        LoanPayment initial = payments.findById(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
        LoanRecord loan = loans.findByIdForUpdate(initial.getLoan().getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loan not found."));
        LoanPayment payment = payments.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
        AppUser actor = findUser(userId);
        LoanPaymentAuditSnapshot before = paymentSnapshot(payment);
        payments.delete(payment);
        publishImageDeletion(payment.getImageKey());
        audit.record("LOAN_PAYMENT", paymentId, "DELETED", actor, before, null);
        return toResponse(loan, payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(loan.getId()).stream()
                .filter(item -> !item.getId().equals(paymentId))
                .toList());
    }

    @Transactional(readOnly = true)
    public StoredLoanPaymentImage getPaymentImage(Long paymentId) {
        LoanPayment payment = payments.findById(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
        if (payment.getImageKey() == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment image not found.");
        }
        return new StoredLoanPaymentImage(
                images.resolve(payment.getImageKey()),
                images.contentType(payment.getImageKey())
        );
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
                payment.getRecordedBy().getDisplayName(),
                payment.getImageKey() == null ? null : "/api/loans/payments/" + payment.getId() + "/image"
        );
    }

    private LoanAuditSnapshot loanSnapshot(LoanRecord loan) {
        return new LoanAuditSnapshot(
                loan.getId(),
                loan.getLenderName(),
                loan.getPrincipalAmount(),
                loan.getBorrowedOn(),
                loan.getNote()
        );
    }

    private LoanPaymentAuditSnapshot paymentSnapshot(LoanPayment payment) {
        return new LoanPaymentAuditSnapshot(
                payment.getId(),
                payment.getLoan().getId(),
                payment.getAmount(),
                payment.getPaidOn(),
                payment.getNote(),
                payment.getImageKey() != null
        );
    }

    private void validatePayment(RecordLoanPaymentRequest request, LoanRecord loan) {
        BigDecimal amount = request.amount();
        if (amount == null
                || amount.signum() <= 0
                || amount.scale() > 3
                || amount.precision() - amount.scale() > 10) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The payment must be positive and have at most three decimal places."
            );
        }
        if (request.paidOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The payment date cannot be in the future.");
        }
        if (request.paidOn().isBefore(loan.getBorrowedOn())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The payment date cannot precede the loan date.");
        }
    }

    private String storeOptional(MultipartFile image) throws IOException {
        return image == null || image.isEmpty() ? null : images.store(image);
    }

    private void publishImageDeletion(String imageKey) {
        if (imageKey != null) events.publishEvent(new DeleteLoanPaymentImage(imageKey));
    }

    private void deleteImmediately(String imageKey, RuntimeException error) {
        if (imageKey == null) return;
        try {
            images.delete(imageKey);
        } catch (IOException cleanupError) {
            error.addSuppressed(cleanupError);
        }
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

    public record StoredLoanPaymentImage(java.nio.file.Path path, String contentType) {
    }

    public record LoanAuditSnapshot(
            Long id,
            String lenderName,
            BigDecimal principalAmount,
            LocalDate borrowedOn,
            String note
    ) {
    }

    public record LoanPaymentAuditSnapshot(
            Long id,
            Long loanId,
            BigDecimal amount,
            LocalDate paidOn,
            String note,
            boolean imageAttached
    ) {
    }

    public record DeleteLoanPaymentImage(String key) {
    }
}
