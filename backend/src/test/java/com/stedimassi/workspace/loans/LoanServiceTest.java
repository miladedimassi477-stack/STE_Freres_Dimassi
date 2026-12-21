package com.stedimassi.workspace.loans;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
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

import com.stedimassi.workspace.loans.LoanDtos.UpdateLoanRequest;
import com.stedimassi.workspace.loans.LoanDtos.RecordLoanPaymentRequest;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class LoanServiceTest {
    private static final Long LOAN_ID = 4L;
    private static final Long USER_ID = 8L;

    private final LoanRecordRepository loans = mock(LoanRecordRepository.class);
    private final LoanPaymentRepository payments = mock(LoanPaymentRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final LoanService service = new LoanService(loans, payments, users);

    @Test
    void recordsPartialPaymentAndReturnsUpdatedOutstandingBalance() {
        LoanRecord loan = loan();
        LoanPayment previousPayment = payment(loan, "200.000", "2026-11-01");
        List<LoanPayment> history = new ArrayList<>(List.of(previousPayment));
        AppUser actor = user();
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

        service.updateLoan(
                LOAN_ID,
                new UpdateLoanRequest(
                        "Amina Ben Ali",
                        new BigDecimal("1200.000"),
                        LocalDate.of(2026, 10, 5),
                        "Nouvelle note"
                )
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
    void refusesToEditFullyRepaidLoan() {
        LoanRecord loan = loan();
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("1000.000"));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.updateLoan(
                        LOAN_ID,
                        new UpdateLoanRequest(
                                "Amina",
                                new BigDecimal("1200.000"),
                                LocalDate.of(2026, 10, 1),
                                null
                        )
                )
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(loan, never()).updateDetails(any(), any(), any(), any());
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
                        )
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(loan, never()).updateDetails(any(), any(), any(), any());
    }

    @Test
    void deletesFullyRepaidLoanAndItsPaymentsInOneTransaction() {
        LoanRecord loan = loan();
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("1000.000"));

        service.deleteLoan(LOAN_ID);

        var deletionOrder = inOrder(payments, loans);
        deletionOrder.verify(payments).deleteAllByLoanId(LOAN_ID);
        deletionOrder.verify(loans).delete(loan);
    }

    @Test
    void refusesToDeleteLoanWithOutstandingBalance() {
        LoanRecord loan = loan();
        when(loans.findByIdForUpdate(LOAN_ID)).thenReturn(Optional.of(loan));
        when(payments.sumAmountsByLoanId(LOAN_ID)).thenReturn(new BigDecimal("200.000"));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> service.deleteLoan(LOAN_ID)
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(payments, never()).deleteAllByLoanId(LOAN_ID);
        verify(loans, never()).delete(loan);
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
        LoanPayment payment = mock(LoanPayment.class);
        when(payment.getLoan()).thenReturn(loan);
        when(payment.getAmount()).thenReturn(new BigDecimal(amount));
        when(payment.getPaidOn()).thenReturn(LocalDate.parse(paidOn));
        when(payment.getNote()).thenReturn(null);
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
