package com.stedimassi.workspace.purchases;

import static com.stedimassi.workspace.purchases.PurchaseDtos.*;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PurchaseService {
    private final PurchaseInvoiceRepository factures;
    private final PurchasePaymentRepository payments;
    private final AppUserRepository users;
    private final PurchaseImageStorage images;
    private final ApplicationEventPublisher events;

    public PurchaseService(
            PurchaseInvoiceRepository factures,
            PurchasePaymentRepository payments,
            AppUserRepository users,
            PurchaseImageStorage images,
            ApplicationEventPublisher events
    ) {
        this.factures = factures;
        this.payments = payments;
        this.users = users;
        this.images = images;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<InvoiceResponse> getFactures() {
        return factures.findAllWithPayments().stream()
                .map(this::toResponse)
                .sorted(Comparator
                        .comparing((InvoiceResponse invoice) -> invoice.status().equals("PAID"))
                        .thenComparing(InvoiceResponse::factureDate, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(InvoiceResponse::id, Comparator.reverseOrder()))
                .toList();
    }

    @Transactional
    public InvoiceResponse create(
            String supplierName,
            LocalDate factureDate,
            BigDecimal totalAmount,
            String description,
            MultipartFile image,
            Long userId
    ) throws IOException {
        validateDetails(totalAmount, factureDate);
        AppUser user = findUser(userId);
        String imageKey = images.store(image);
        try {
            PurchaseInvoice facture = factures.save(new PurchaseInvoice(
                    normalize(supplierName),
                    factureDate,
                    totalAmount,
                    normalize(description),
                    imageKey,
                    user
            ));
            return toResponse(facture);
        } catch (RuntimeException error) {
            try {
                images.delete(imageKey);
            } catch (IOException cleanupError) {
                error.addSuppressed(cleanupError);
            }
            throw error;
        }
    }

    @Transactional
    public InvoiceResponse update(
            Long factureId,
            String supplierName,
            LocalDate factureDate,
            BigDecimal totalAmount,
            String description,
            MultipartFile image
    ) throws IOException {
        validateDetails(totalAmount, factureDate);
        PurchaseInvoice facture = findFactureForUpdate(factureId);
        BigDecimal paid = PurchaseCalculations.paid(facture.getPayments());
        if (totalAmount.compareTo(paid) < 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Le montant total ne peut pas être inférieur aux paiements déjà enregistrés."
            );
        }
        String oldImageKey = facture.getImageKey();
        String newImageKey = image == null || image.isEmpty() ? null : images.store(image);
        facture.updateDetails(normalize(supplierName), factureDate, totalAmount, normalize(description));
        if (newImageKey != null) facture.replaceImageKey(newImageKey);
        PurchaseInvoice saved = factures.save(facture);
        if (newImageKey != null) events.publishEvent(new DeletePurchaseImage(oldImageKey));
        return toResponse(saved);
    }

    @Transactional
    public void delete(Long factureId) {
        PurchaseInvoice facture = findFactureForUpdate(factureId);
        String imageKey = facture.getImageKey();
        factures.delete(facture);
        events.publishEvent(new DeletePurchaseImage(imageKey));
    }

    @Transactional
    public InvoiceResponse addPayment(Long factureId, PaymentRequest request, Long userId) {
        validatePayment(request);
        PurchaseInvoice facture = findFactureForUpdate(factureId);
        BigDecimal remaining = PurchaseCalculations.remaining(
                facture.getTotalAmount(),
                PurchaseCalculations.paid(facture.getPayments())
        );
        if (request.amount().compareTo(remaining) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le paiement dépasse le montant restant.");
        }
        PurchasePayment payment = new PurchasePayment(
                facture,
                request.amount(),
                request.paidOn(),
                normalize(request.note()),
                findUser(userId)
        );
        payments.save(payment);
        facture.addPayment(payment);
        factures.flush();
        return toResponse(facture);
    }

    @Transactional
    public InvoiceResponse updatePayment(Long paymentId, PaymentRequest request) {
        validatePayment(request);
        PurchasePayment payment = payments.findById(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement introuvable."));
        PurchaseInvoice facture = findFactureForUpdate(payment.getFacture().getId());
        PurchasePayment lockedPayment = payments.findByIdAndFacture_Id(paymentId, facture.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement introuvable."));
        BigDecimal otherPayments = PurchaseCalculations.paid(facture.getPayments()).subtract(lockedPayment.getAmount());
        if (request.amount().compareTo(facture.getTotalAmount().subtract(otherPayments)) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le paiement dépasse le montant restant.");
        }
        lockedPayment.update(request.amount(), request.paidOn(), normalize(request.note()));
        payments.save(lockedPayment);
        factures.flush();
        return toResponse(facture);
    }

    @Transactional
    public InvoiceResponse deletePayment(Long paymentId) {
        PurchasePayment payment = payments.findById(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement introuvable."));
        PurchaseInvoice facture = findFactureForUpdate(payment.getFacture().getId());
        PurchasePayment lockedPayment = payments.findByIdAndFacture_Id(paymentId, facture.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement introuvable."));
        payments.delete(lockedPayment);
        facture.removePayment(lockedPayment);
        factures.flush();
        return toResponse(facture);
    }

    @Transactional(readOnly = true)
    public StoredPurchaseImage getImage(Long factureId) {
        PurchaseInvoice facture = factures.findById(factureId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Facture introuvable."));
        var path = images.resolve(facture.getImageKey());
        String contentType = facture.getImageKey().endsWith(".png") ? "image/png" : "image/jpeg";
        return new StoredPurchaseImage(path, contentType);
    }

    private InvoiceResponse toResponse(PurchaseInvoice facture) {
        BigDecimal paid = PurchaseCalculations.paid(facture.getPayments());
        BigDecimal remaining = PurchaseCalculations.remaining(facture.getTotalAmount(), paid);
        return new InvoiceResponse(
                facture.getId(),
                facture.getSupplierName(),
                facture.getFactureDate(),
                facture.getTotalAmount(),
                paid,
                remaining,
                PurchaseCalculations.status(facture.getTotalAmount(), paid),
                facture.getDescription(),
                "/api/purchases/" + facture.getId() + "/image",
                facture.getPayments().stream().map(payment -> new PaymentResponse(
                        payment.getId(),
                        payment.getAmount(),
                        payment.getPaidOn(),
                        payment.getNote(),
                        payment.getRecordedBy().getDisplayName()
                )).toList(),
                facture.getRecordedBy().getDisplayName()
        );
    }

    private PurchaseInvoice findFactureForUpdate(Long factureId) {
        return factures.findByIdForUpdate(factureId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Facture introuvable."));
    }

    private AppUser findUser(Long userId) {
        return users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Votre session a expiré."));
    }

    private void validateDetails(BigDecimal total, LocalDate date) {
        if (total == null || total.signum() <= 0 || total.scale() > 3 || total.precision() - total.scale() > 10) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Le montant doit être supérieur à zéro et comporter au plus trois décimales."
            );
        }
        if (date != null && date.isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La date de facture ne peut pas être future.");
        }
    }

    private void validatePayment(PaymentRequest request) {
        if (request.amount() == null
                || request.amount().signum() <= 0
                || request.amount().scale() > 3
                || request.amount().precision() - request.amount().scale() > 10) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Le paiement doit être supérieur à zéro et comporter au plus trois décimales."
            );
        }
        if (request.paidOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La date du paiement ne peut pas être future.");
        }
    }

    private String normalize(String value) {
        if (value == null || value.isBlank()) return null;
        return value.trim();
    }

    public record StoredPurchaseImage(java.nio.file.Path path, String contentType) {
    }

    public record DeletePurchaseImage(String key) {
    }
}
