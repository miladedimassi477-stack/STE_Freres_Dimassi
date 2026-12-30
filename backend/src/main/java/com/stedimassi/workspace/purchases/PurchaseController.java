package com.stedimassi.workspace.purchases;

import static com.stedimassi.workspace.purchases.PurchaseDtos.*;

import java.io.IOException;
import java.util.List;

import com.stedimassi.workspace.security.SessionAuthentication;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.core.io.PathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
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
@RequestMapping("/api/purchases")
public class PurchaseController {
    private final PurchaseService purchases;

    public PurchaseController(PurchaseService purchases) {
        this.purchases = purchases;
    }

    @GetMapping
    public List<InvoiceResponse> getFactures(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return purchases.getFactures();
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public InvoiceResponse create(
            @RequestParam(required = false) String supplierName,
            @RequestParam(required = false) java.time.LocalDate factureDate,
            @RequestParam java.math.BigDecimal totalAmount,
            @RequestParam(required = false) String description,
            @RequestParam MultipartFile image,
            HttpSession session
    ) throws IOException {
        return purchases.create(
                supplierName,
                factureDate,
                totalAmount,
                description,
                image,
                SessionAuthentication.requireUserId(session)
        );
    }

    @PutMapping(value = "/{factureId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public InvoiceResponse update(
            @PathVariable Long factureId,
            @RequestParam(required = false) String supplierName,
            @RequestParam(required = false) java.time.LocalDate factureDate,
            @RequestParam java.math.BigDecimal totalAmount,
            @RequestParam(required = false) String description,
            @RequestParam(required = false) MultipartFile image,
            HttpSession session
    ) throws IOException {
        SessionAuthentication.requireUserId(session);
        return purchases.update(factureId, supplierName, factureDate, totalAmount, description, image);
    }

    @DeleteMapping("/{factureId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long factureId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        purchases.delete(factureId);
    }

    @GetMapping("/{factureId}/image")
    public ResponseEntity<Resource> image(@PathVariable Long factureId, HttpSession session) throws IOException {
        SessionAuthentication.requireUserId(session);
        PurchaseService.StoredPurchaseImage image = purchases.getImage(factureId);
        Resource resource = new PathResource(image.path());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(image.contentType()))
                .body(resource);
    }

    @PostMapping("/{factureId}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    public InvoiceResponse addPayment(
            @PathVariable Long factureId,
            @Valid @RequestBody PaymentRequest request,
            HttpSession session
    ) {
        return purchases.addPayment(factureId, request, SessionAuthentication.requireUserId(session));
    }

    @PutMapping("/payments/{paymentId}")
    public InvoiceResponse updatePayment(
            @PathVariable Long paymentId,
            @Valid @RequestBody PaymentRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        SessionAuthentication.requireUserId(session);
        return purchases.updatePayment(paymentId, request);
    }

    @DeleteMapping("/payments/{paymentId}")
    public InvoiceResponse deletePayment(@PathVariable Long paymentId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return purchases.deletePayment(paymentId);
    }
}
