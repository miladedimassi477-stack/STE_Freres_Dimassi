package com.stedimassi.workspace.carrossage;

import static com.stedimassi.workspace.carrossage.CarrossageDtos.*;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stedimassi.workspace.user.AppUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CarrossageService {
    private final CarrossageRecordRepository records;
    private final CarrossageSettingsRepository settings;
    private final AppUserRepository users;
    private final ObjectMapper objectMapper;
    private final CarrossagePdfService pdfService;

    public CarrossageService(
            CarrossageRecordRepository records,
            CarrossageSettingsRepository settings,
            AppUserRepository users,
            ObjectMapper objectMapper,
            CarrossagePdfService pdfService
    ) {
        this.records = records;
        this.settings = settings;
        this.users = users;
        this.objectMapper = objectMapper;
        this.pdfService = pdfService;
    }

    @Transactional(readOnly = true)
    public BuilderSettingsResponse getSettings() {
        return settings.findById(1)
                .map(value -> new BuilderSettingsResponse(
                        value.getBuilderName(),
                        value.getBuilderAddress(),
                        value.getBuilderPhone()
                ))
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.INTERNAL_SERVER_ERROR,
                        "Carrossage settings are not initialized."
                ));
    }

    @Transactional
    public BuilderSettingsResponse updateSettings(BuilderSettingsRequest request) {
        CarrossageSettings value = settings.findById(1)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.INTERNAL_SERVER_ERROR,
                        "Carrossage settings are not initialized."
                ));
        value.update(
                request.builderName().trim(),
                request.builderAddress() == null ? "" : request.builderAddress().trim(),
                request.builderPhone() == null ? "" : request.builderPhone().trim()
        );
        return getSettings();
    }

    @Transactional(readOnly = true)
    public List<CarrossageListItem> list(String search) {
        String query = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        return records.findAllByOrderByUpdatedAtDescIdDesc().stream()
                .filter(record -> query.isEmpty() || searchText(record).contains(query))
                .map(this::toListItem)
                .toList();
    }

    @Transactional(readOnly = true)
    public CarrossageResponse get(Long id) {
        return toResponse(findRecord(id));
    }

    @Transactional
    public CarrossageResponse create(SaveCarrossageRequest request, Long userId) {
        var user = users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
        CarrossageRecord record = records.save(toRecord(request.fields(), user));
        record.assignDocumentNumber();
        return toResponse(record);
    }

    @Transactional
    public CarrossageResponse update(Long id, SaveCarrossageRequest request) {
        CarrossageRecord record = findRecord(id);
        if ("FINAL".equals(record.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Finalized certificates cannot be edited.");
        }
        updateRecord(record, request.fields());
        return toResponse(record);
    }

    @Transactional
    public CarrossageResponse duplicate(Long id, Long userId) {
        CarrossageRecord source = findRecord(id);
        var user = users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
        try {
            Map<String, Object> fields = objectMapper.convertValue(
                    objectMapper.readTree(source.getFieldsJson()),
                    objectMapper.getTypeFactory().constructMapType(Map.class, String.class, Object.class)
            );
            CarrossageRecord copy = records.save(toRecord(fields, user));
            copy.assignDocumentNumber();
            return toResponse(copy);
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored certificate data is invalid.", error);
        }
    }

    @Transactional
    public void delete(Long id) {
        records.delete(findRecord(id));
    }

    @Transactional
    public CarrossageResponse markPrinted(Long id) {
        CarrossageRecord record = findRecord(id);
        record.markPrinted();
        return toResponse(record);
    }

    public ResponseEntity<byte[]> printPdf(Map<String, Object> fields) {
        byte[] pdf = pdfService.render(fields);
        return ResponseEntity.ok()
                .header("Content-Disposition", "inline; filename=\"annexe-b-carrossage.pdf\"")
                .header("Cache-Control", "no-store")
                .body(pdf);
    }

    public ResponseEntity<byte[]> printPdf(JsonNode fields) {
        Map<String, Object> values = objectMapper.convertValue(
                fields,
                new TypeReference<Map<String, Object>>() {}
        );
        return printPdf(values);
    }

    private CarrossageRecord toRecord(Map<String, Object> fields, com.stedimassi.workspace.user.AppUser user) {
        String status = "DRAFT";
        return new CarrossageRecord(
                status,
                value(fields, "builderName", "STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE"),
                value(fields, "ownerName", ""),
                value(fields, "vin", ""),
                value(fields, "registration", ""),
                dateValue(fields.get("documentDate")),
                toJson(fields),
                user
        );
    }

    private void updateRecord(CarrossageRecord record, Map<String, Object> fields) {
        record.updateFields(
                "DRAFT",
                value(fields, "builderName", "STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE"),
                value(fields, "ownerName", ""),
                value(fields, "vin", ""),
                value(fields, "registration", ""),
                dateValue(fields.get("documentDate")),
                toJson(fields)
        );
    }

    private String toJson(Map<String, Object> fields) {
        try {
            return objectMapper.writeValueAsString(fields);
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Certificate fields could not be saved.", error);
        }
    }

    private CarrossageResponse toResponse(CarrossageRecord record) {
        try {
            JsonNode fields = objectMapper.readTree(record.getFieldsJson());
            return new CarrossageResponse(
                    record.getId(),
                    record.getDocumentNumber(),
                    record.getStatus(),
                    fields,
                    record.getCreatedAt(),
                    record.getUpdatedAt(),
                    record.getPrintedAt()
            );
        } catch (JsonProcessingException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored certificate data is invalid.", error);
        }
    }

    private CarrossageListItem toListItem(CarrossageRecord record) {
        return new CarrossageListItem(
                record.getId(),
                record.getDocumentNumber(),
                record.getStatus(),
                record.getBuilderName(),
                record.getOwnerName(),
                record.getVin(),
                record.getRegistration(),
                record.getDocumentDate(),
                record.getUpdatedAt(),
                record.getPrintedAt()
        );
    }

    private CarrossageRecord findRecord(Long id) {
        return records.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Certificate not found."));
    }

    private String searchText(CarrossageRecord record) {
        return (record.getOwnerName() + " " + record.getVin() + " " + record.getRegistration() + " "
                + record.getDocumentDate() + " " + (
                record.getDocumentDate() == null
                        ? ""
                        : record.getDocumentDate().format(DateTimeFormatter.ofPattern("dd/MM/yyyy"))
        )).toLowerCase(Locale.ROOT);
    }

    private String value(Map<String, Object> fields, String key, String fallback) {
        Object value = fields.get(key);
        return value == null ? fallback : String.valueOf(value);
    }

    private LocalDate dateValue(Object value) {
        if (value == null || String.valueOf(value).isBlank()) return null;
        try {
            return LocalDate.parse(String.valueOf(value));
        } catch (java.time.format.DateTimeParseException error) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Certificate date must use YYYY-MM-DD.");
        }
    }
}
