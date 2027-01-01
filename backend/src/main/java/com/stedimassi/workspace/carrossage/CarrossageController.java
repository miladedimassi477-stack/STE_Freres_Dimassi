package com.stedimassi.workspace.carrossage;

import static com.stedimassi.workspace.carrossage.CarrossageDtos.*;

import java.util.List;

import com.stedimassi.workspace.security.SessionAuthentication;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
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

@RestController
@RequestMapping("/api/carrossage")
@Tag(name = "Carrossage", description = "Create, save, and print Annex B bodywork certificates.")
public class CarrossageController {
    private final CarrossageService carrossage;
    private final CarrossagePdfService pdf;

    public CarrossageController(CarrossageService carrossage, CarrossagePdfService pdf) {
        this.carrossage = carrossage;
        this.pdf = pdf;
    }

    @GetMapping
    public List<CarrossageListItem> list(
            @RequestParam(defaultValue = "") String search,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return carrossage.list(search);
    }

    @GetMapping("/settings")
    public BuilderSettingsResponse getSettings(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return carrossage.getSettings();
    }

    @PutMapping("/settings")
    public BuilderSettingsResponse updateSettings(
            @Valid @RequestBody BuilderSettingsRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return carrossage.updateSettings(request);
    }

    @GetMapping("/{id}")
    public CarrossageResponse get(@PathVariable Long id, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return carrossage.get(id);
    }

    @PostMapping(value = "/{id}/pdf", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> printPdf(
            @PathVariable Long id,
            @Valid @RequestBody CarrossagePdfRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        carrossage.get(id);
        return pdfResponse(id, pdf.generate(request.values()));
    }

    @PostMapping(value = "/{id}/pdf/calibration", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> printCalibrationPdf(@PathVariable Long id, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        carrossage.get(id);
        return pdfResponse(id, pdf.generateCalibration());
    }

    private ResponseEntity<byte[]> pdfResponse(Long id, byte[] document) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.APPLICATION_PDF)
                .header(
                        "Content-Disposition",
                        ContentDisposition.inline().filename("Annexe_B_" + id + ".pdf").build().toString()
                )
                .body(document);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CarrossageResponse create(
            @Valid @RequestBody SaveCarrossageRequest request,
            HttpSession session
    ) {
        return carrossage.create(request, SessionAuthentication.requireUserId(session));
    }

    @PutMapping("/{id}")
    public CarrossageResponse update(
            @PathVariable Long id,
            @Valid @RequestBody SaveCarrossageRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return carrossage.update(id, request);
    }

    @PostMapping("/{id}/duplicate")
    @ResponseStatus(HttpStatus.CREATED)
    public CarrossageResponse duplicate(@PathVariable Long id, HttpSession session) {
        return carrossage.duplicate(id, SessionAuthentication.requireUserId(session));
    }

    @PostMapping("/{id}/printed")
    public CarrossageResponse markPrinted(@PathVariable Long id, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return carrossage.markPrinted(id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        carrossage.delete(id);
    }
}
