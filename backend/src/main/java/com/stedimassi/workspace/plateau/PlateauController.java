package com.stedimassi.workspace.plateau;

import static com.stedimassi.workspace.plateau.PlateauDtos.*;

import java.util.List;

import com.stedimassi.workspace.security.SessionAuthentication;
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
@RequestMapping("/api/plateau-special")
public class PlateauController {
    private final PlateauService plateau;

    public PlateauController(PlateauService plateau) {
        this.plateau = plateau;
    }

    @GetMapping("/dashboard")
    public DashboardResponse getDashboard(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return plateau.getDashboard();
    }

    @PostMapping("/carriers")
    @ResponseStatus(HttpStatus.CREATED)
    public CarrierResponse createCarrier(
            @Valid @RequestBody CarrierRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return plateau.createCarrier(request, userId);
    }

    @DeleteMapping("/carriers/{carrierId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCarrier(
            @PathVariable Long carrierId,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        plateau.deleteCarrier(carrierId);
    }

    @PutMapping("/carriers/{carrierId}/delivery")
    public CarrierResponse recordDelivery(
            @PathVariable Long carrierId,
            @Valid @RequestBody DeliveryRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return plateau.recordDelivery(carrierId, request);
    }

    @PostMapping("/carriers/{carrierId}/payment")
    public CarrierResponse recordPayment(
            @PathVariable Long carrierId,
            @Valid @RequestBody PaymentRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return plateau.recordPayment(carrierId, request, userId);
    }

    @GetMapping("/carriers/{carrierId}/devis")
    public CarrierInvoiceResponse getCarrierDevis(
            @PathVariable Long carrierId,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return plateau.getCarrierDevis(carrierId);
    }

    @GetMapping("/general-devis")
    public List<GeneralDevisResponse> getGeneralDevis(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return plateau.getGeneralDevis();
    }

    @GetMapping("/general-devis/{devisId}")
    public GeneralDevisResponse getGeneralDevis(
            @PathVariable Long devisId,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return plateau.getGeneralDevis(devisId);
    }

    @PostMapping("/general-devis")
    @ResponseStatus(HttpStatus.CREATED)
    public GeneralDevisResponse createGeneralDevis(
            @Valid @RequestBody GeneralDevisRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return plateau.createGeneralDevis(request, userId);
    }
}
