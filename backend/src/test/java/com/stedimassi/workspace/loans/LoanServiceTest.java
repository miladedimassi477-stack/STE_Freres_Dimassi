package com.stedimassi.workspace.loans;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.stedimassi.workspace.files.WorkspaceImageStorage;
import com.stedimassi.workspace.hrms.BusinessAuditService;
import com.stedimassi.workspace.loans.LoanDtos.UpdateLoanRequest;
import com.stedimassi.workspace.loans.LoanDtos.RecordLoanPaymentRequest;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

class LoanServiceTest {
    private static final Long LOAN_ID = 4L;
    private static final Long USER_ID = 8L;

    private final LoanRecordRepository loans = mock(LoanRecordRepository.class);
    private final LoanPaymentRepository payments = mock(LoanPaymentRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final WorkspaceImageStorage images = mock(WorkspaceImageStorage.class);
    private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    private final BusinessAuditService audit = mock(BusinessAuditService.class);
    private final LoanService service = new LoanService(loans, payments, users, images, events, audit);

    @Test
    void recordsPartialPaymentAndReturnsUpdatedOutstandingBalance() throws Exception {
        LoanRecord loan = loan();
        LoanPayment previousPayment = payment(loan, "200.000", "2026-11-01");
        List<LoanPayment> history = new ArrayList<>(List.of(previousPayment));
        user();
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("200.000"));
        when(payments.save(any(LoanPayment.class))).thenAnswer(invocation -> {
            LoanPayment payment = invocation.getArgument(0);
            history.add(payment);
            return payment;
        });
        when(payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(LOAN_ID)).thenReturn(history);

        var result = service.recordPayment(
                LOAN_ID,
                new RecordLoanPaymentRequest(
                        new BigDecimal("300.000"),
                        LocalDate.of(2026, 12, 1),
                        "Virement"
                ),
                null,
                USER_ID
        );

        assertEquals(new BigDecimal("500.000"), result.totalPaid());
        assertEquals(new BigDecimal("500.000"), result.outstandingAmount());
        assertEquals(2, result.payments().size());
        verify(payments).save(any(LoanPayment.class));
    }

    @Test
    void rejectsPaymentThatExceedsOutstandingBalance() {
        LoanRecord loan = loan();
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("200.000"));
        user();

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.recordPayment(
                        LOAN_ID,
                        new RecordLoanPaymentRequest(
                                new BigDecimal("800.001"),
                                LocalDate.of(2026, 12, 1),
                                null
                        ),
                        null,
                        USER_ID
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(payments, never()).save(any(LoanPayment.class));
    }

    @Test
    void updatesAnUnpaidLoanAndPreservesItsPaymentHistory() {
        LoanRecord loan = loan();
        LoanPayment previousPayment = payment(loan, "200.000", "2026-11-01");
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("200.000"));
        when(payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(LOAN_ID))
                .thenReturn(List.of(previousPayment));
        user();

        service.updateLoan(
                LOAN_ID,
                new UpdateLoanRequest(
                        "Amina Ben Ali",
                        new BigDecimal("1200.000"),
                        LocalDate.of(2026, 10, 5),
                        "Nouvelle note"
                ),
                USER_ID
        );

        verify(loan).updateDetails(
                "Amina Ben Ali",
                new BigDecimal("1200.000"),
                LocalDate.of(2026, 10, 5),
                "Nouvelle note"
        );
        verify(payments, never()).deleteAllByLoanId(LOAN_ID);
    }

    @Test
    void allowsEditingFullyRepaidLoanWithoutReducingItsPrincipalBelowPayments() {
        LoanRecord loan = loan();
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("1000.000"));
        when(payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(LOAN_ID)).thenReturn(List.of());
        user();

        service.updateLoan(
                LOAN_ID,
                new UpdateLoanRequest(
                        "Amina",
                        new BigDecimal("1200.000"),
                        LocalDate.of(2026, 10, 1),
                        null
                ),
                USER_ID
        );

        verify(loan).updateDetails(any(), any(), any(), any());
    }

    @Test
    void refusesToReducePrincipalBelowAlreadyRecordedPayments() {
        LoanRecord loan = loan();
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("200.000"));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.updateLoan(
                        LOAN_ID,
                        new UpdateLoanRequest(
                                "Amina",
                                new BigDecimal("150.000"),
                                LocalDate.of(2026, 10, 1),
                                null
                        ),
                        USER_ID
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(loan, never()).updateDetails(any(), any(), any(), any());
    }

    @Test
    void deletesLoanAndPaymentsAndSchedulesImageCleanupInOneTransaction() {
        LoanRecord loan = loan();
        LoanPayment firstPayment = payment(
                loan,
                "200.000",
                "2026-11-01",
                "123e4567-e89b-12d3-a456-426614174000.jpg"
        );
        LoanPayment secondPayment = payment(
                loan,
                "100.000",
                "2026-11-02",
                "123e4567-e89b-12d3-a456-426614174001.png"
        );
        when(secondPayment.getId()).thenReturn(3L);
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(LOAN_ID))
                .thenReturn(List.of(firstPayment, secondPayment));
        AppUser actor = user();

        service.deleteLoan(LOAN_ID, USER_ID);

        var deletionOrder = inOrder(payments, loans);
        deletionOrder.verify(payments).deleteAllByLoanId(LOAN_ID);
        deletionOrder.verify(loans).delete(loan);
        verify(events).publishEvent(new LoanService.DeleteLoanPaymentImage(
                "123e4567-e89b-12d3-a456-426614174000.jpg"
        ));
        verify(events).publishEvent(new LoanService.DeleteLoanPaymentImage(
                "123e4567-e89b-12d3-a456-426614174001.png"
        ));
        verify(audit).record(
                eq("LOAN_PAYMENT"),
                eq(2L),
                eq("DELETED"),
                eq(actor),
                any(LoanService.LoanPaymentAuditSnapshot.class),
                isNull()
        );
        verify(audit).record(
                eq("LOAN_PAYMENT"),
                eq(3L),
                eq("DELETED"),
                eq(actor),
                any(LoanService.LoanPaymentAuditSnapshot.class),
                isNull()
        );
        verify(audit).record(
                eq("LOAN"),
                eq(LOAN_ID),
                eq("DELETED"),
                eq(actor),
                any(LoanService.LoanAuditSnapshot.class),
                isNull()
        );
    }

    @Test
    void allowsDeletingLoanWithOutstandingBalance() {
        LoanRecord loan = loan();
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(LOAN_ID)).thenReturn(List.of());
        user();

        service.deleteLoan(LOAN_ID, USER_ID);

        verify(payments).deleteAllByLoanId(LOAN_ID);
        verify(loans).delete(loan);
    }

    @Test
    void recordsOptionalPaymentImageAndReturnsItsAuthenticatedImageUrl() throws Exception {
        LoanRecord loan = loan();
        AppUser actor = user();
        MockMultipartFile image = new MockMultipartFile(
                "image",
                "receipt.png",
                "image/png",
                new byte[] {1}
        );
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(BigDecimal.ZERO);
        when(images.store(image)).thenReturn("123e4567-e89b-12d3-a456-426614174000.png");
        when(payments.save(any(LoanPayment.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(LOAN_ID)).thenAnswer(invocation ->
                List.of(payment(loan, "100.000", "2026-12-01", "123e4567-e89b-12d3-a456-426614174000.png"))
        );

        var result = service.recordPayment(
                LOAN_ID,
                new RecordLoanPaymentRequest(
                        new BigDecimal("100.000"),
                        LocalDate.of(2026, 12, 1),
                        null
                ),
                image,
                USER_ID
        );

        assertEquals("/api/loans/payments/2/image", result.payments().getFirst().imageUrl());
        verify(images).store(image);
        verify(payments).save(any(LoanPayment.class));
    }

    @Test
    void updatesPaymentAmountWhilePreservingExistingImageWhenNoReplacementIsProvided() throws Exception {
        LoanRecord loan = loan();
        LoanPayment payment = payment(loan, "200.000", "2026-11-01", "123e4567-e89b-12d3-a456-426614174000.jpg");
        when(payments.findById(2L)).thenReturn(Optional.of(payment));
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.findByIdForUpdate(2L)).thenReturn(Optional.of(payment));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("200.000"));
        when(payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(LOAN_ID)).thenReturn(List.of(payment));
        user();

        service.updatePayment(
                2L,
                new RecordLoanPaymentRequest(
                        new BigDecimal("700.000"),
                        LocalDate.of(2026, 12, 1),
                        "Corrigé"
                ),
                null,
                false,
                USER_ID
        );

        verify(payment).update(
                new BigDecimal("700.000"),
                LocalDate.of(2026, 12, 1),
                "Corrigé",
                "123e4567-e89b-12d3-a456-426614174000.jpg"
        );
        verify(images, never()).store(any());
    }

    @Test
    void deletingPaymentRemovesItFromHistoryAndSchedulesItsImageCleanup() {
        LoanRecord loan = loan();
        LoanPayment payment = payment(loan, "200.000", "2026-11-01", "123e4567-e89b-12d3-a456-426614174000.jpg");
        when(payments.findById(2L)).thenReturn(Optional.of(payment));
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.findByIdForUpdate(2L)).thenReturn(Optional.of(payment));
        when(payments.findAllByLoan_IdOrderByPaidOnDescIdDesc(LOAN_ID)).thenReturn(List.of());
        user();

        var result = service.deletePayment(2L, USER_ID);

        assertEquals(0, result.payments().size());
        verify(payments).delete(payment);
        verify(events).publishEvent(new LoanService.DeleteLoanPaymentImage(
                "123e4567-e89b-12d3-a456-426614174000.jpg"
        ));
    }

    private LoanRecord loan() {
        LoanRecord loan = mock(LoanRecord.class);
        when(loan.getId()).thenReturn(LOAN_ID);
        when(loan.getLenderName()).thenReturn("Amina");
        when(loan.getPrincipalAmount()).thenReturn(new BigDecimal("1000.000"));
        when(loan.getBorrowedOn()).thenReturn(LocalDate.of(2026, 10, 1));
        when(loan.getNote()).thenReturn(null);
        AppUser recordedBy = user();
        when(loan.getRecordedBy()).thenReturn(recordedBy);
        return loan;
    }

    private LoanPayment payment(LoanRecord loan, String amount, String paidOn) {
        return payment(loan, amount, paidOn, null);
    }

    private LoanPayment payment(LoanRecord loan, String amount, String paidOn, String imageKey) {
        LoanPayment payment = mock(LoanPayment.class);
        when(payment.getId()).thenReturn(2L);
        when(payment.getLoan()).thenReturn(loan);
        when(payment.getAmount()).thenReturn(new BigDecimal(amount));
        when(payment.getPaidOn()).thenReturn(LocalDate.parse(paidOn));
        when(payment.getNote()).thenReturn(null);
        when(payment.getImageKey()).thenReturn(imageKey);
        AppUser recordedBy = user();
        when(payment.getRecordedBy()).thenReturn(recordedBy);
        return payment;
    }

    private AppUser user() {
        AppUser user = mock(AppUser.class);
        when(user.getDisplayName()).thenReturn("Sami");
        when(users.findById(USER_ID)).thenReturn(Optional.of(user));
        return user;
    }
}
