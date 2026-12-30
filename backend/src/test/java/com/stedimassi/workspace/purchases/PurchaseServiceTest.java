package com.stedimassi.workspace.purchases;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import com.stedimassi.workspace.user.AppUserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.web.server.ResponseStatusException;

class PurchaseServiceTest {
    private final PurchaseInvoiceRepository invoices = mock(PurchaseInvoiceRepository.class);
    private final PurchasePaymentRepository payments = mock(PurchasePaymentRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final PurchaseImageStorage images = mock(PurchaseImageStorage.class);
    private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    private final PurchaseService service = new PurchaseService(invoices, payments, users, images, events);

    @BeforeEach
    void setUp() {
        PurchaseInvoice invoice = invoiceWithPaidAmount("1.000");
        when(invoices.findByIdForUpdate(1L)).thenReturn(Optional.of(invoice));
    }

    @Test
    void rejectsNegativePaymentsBeforeLoadingTheInvoice() {
        assertThatThrownBy(() -> service.addPayment(
                1L,
                new PurchaseDtos.PaymentRequest(new BigDecimal("-0.001"), LocalDate.now(), null),
                2L
        ))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode().value())
                        .isEqualTo(400));

        verify(invoices, never()).findByIdForUpdate(1L);
        verify(payments, never()).save(org.mockito.ArgumentMatchers.any(PurchasePayment.class));
    }

    @Test
    void rejectsOverpaymentAtMillimePrecision() {
        assertThatThrownBy(() -> service.addPayment(
                1L,
                new PurchaseDtos.PaymentRequest(new BigDecimal("0.001"), LocalDate.now(), null),
                2L
        ))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode().value())
                        .isEqualTo(400));

        verify(payments, never()).save(org.mockito.ArgumentMatchers.any(PurchasePayment.class));
    }

    private PurchaseInvoice invoiceWithPaidAmount(String paidAmount) {
        PurchaseInvoice invoice = mock(PurchaseInvoice.class);
        when(invoice.getTotalAmount()).thenReturn(new BigDecimal("1.000"));
        when(invoice.getPayments()).thenReturn(List.of(new PurchasePayment(
                invoice,
                new BigDecimal(paidAmount),
                LocalDate.now(),
                null,
                null
        )));
        return invoice;
    }
}
