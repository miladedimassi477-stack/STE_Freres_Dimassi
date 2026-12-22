package com.stedimassi.workspace.isuzu;

import java.time.LocalDate;

import com.stedimassi.workspace.isuzu.IsuzuDtos.CheckRequest;
import com.stedimassi.workspace.isuzu.IsuzuDtos.CheckResponse;
import com.stedimassi.workspace.isuzu.IsuzuDtos.DashboardResponse;
import com.stedimassi.workspace.isuzu.IsuzuDtos.DeliveryRequest;
import com.stedimassi.workspace.isuzu.IsuzuDtos.DocumentNumberRequest;
import com.stedimassi.workspace.isuzu.IsuzuDtos.DocumentNumberResponse;
import com.stedimassi.workspace.isuzu.IsuzuDtos.InvoiceResponse;
import com.stedimassi.workspace.isuzu.IsuzuDtos.VehicleRequest;
import com.stedimassi.workspace.isuzu.IsuzuDtos.VehicleResponse;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/isuzu")
public class IsuzuController {
    private final IsuzuService isuzu;

    public IsuzuController(IsuzuService isuzu) {
        this.isuzu = isuzu;
    }

    @GetMapping("/dashboard")
    public DashboardResponse getDashboard(
            @RequestParam LocalDate from,
            @RequestParam LocalDate to,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return isuzu.getDashboard(from, to);
    }

    @PostMapping("/vehicles")
    @ResponseStatus(HttpStatus.CREATED)
    public VehicleResponse createVehicle(
            @Valid @RequestBody VehicleRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return isuzu.createVehicle(request, userId);
    }

    @DeleteMapping("/vehicles/{vehicleId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteVehicle(
            @PathVariable Long vehicleId,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        isuzu.deleteVehicle(vehicleId);
    }

    @PutMapping("/vehicles/{vehicleId}/delivery")
    public VehicleResponse recordDelivery(
            @PathVariable Long vehicleId,
            @Valid @RequestBody DeliveryRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return isuzu.recordDelivery(vehicleId, request);
    }

    @PostMapping("/checks")
    @ResponseStatus(HttpStatus.CREATED)
    public CheckResponse receiveCheck(
            @Valid @RequestBody CheckRequest request,
            HttpSession session
    ) {
        Long userId = SessionAuthentication.requireUserId(session);
        return isuzu.receiveCheck(request, userId);
    }

    @GetMapping("/vehicles/{vehicleId}/invoice")
    public InvoiceResponse getInvoice(@PathVariable Long vehicleId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return isuzu.getInvoice(vehicleId);
    }

    @PostMapping("/documents/number")
    @ResponseStatus(HttpStatus.CREATED)
    public DocumentNumberResponse reserveDocumentNumber(
            @Valid @RequestBody DocumentNumberRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return isuzu.reserveDocumentNumber(request.documentType());
    }
}
