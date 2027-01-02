package com.stedimassi.workspace.isuzu;

import static com.stedimassi.workspace.isuzu.IsuzuDtos.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import com.stedimassi.workspace.hrms.CashDirection;
import com.stedimassi.workspace.hrms.BusinessAuditService;
import com.stedimassi.workspace.hrms.CompanyMoneyMovement;
import com.stedimassi.workspace.hrms.CompanyMoneyMovementRepository;
import com.stedimassi.workspace.hrms.MoneyPool;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class IsuzuService {
    private static final BigDecimal ZERO = new BigDecimal("0.000");
    private static final String CHECK_CATEGORY = "ISUZU_CHECK";

    private final IsuzuVehicleRepository vehicles;
    private final IsuzuCheckRepository checks;
    private final CompanyMoneyMovementRepository movements;
    private final AppUserRepository users;
    private final BusinessAuditService audit;
    private final IsuzuDocumentSequenceRepository documentSequences;

    @Autowired
    public IsuzuService(
            IsuzuVehicleRepository vehicles,
            IsuzuCheckRepository checks,
            CompanyMoneyMovementRepository movements,
            AppUserRepository users,
            BusinessAuditService audit,
            IsuzuDocumentSequenceRepository documentSequences
    ) {
        this.vehicles = vehicles;
        this.checks = checks;
        this.movements = movements;
        this.users = users;
        this.audit = audit;
        this.documentSequences = documentSequences;
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(LocalDate from, LocalDate to) {
        requireValidRange(from, to);
        List<IsuzuVehicle> vehicleList = vehicles.findAllByOrderByCreatedOnDescIdDesc();
        List<IsuzuCheck> checkList = checks.findAllByOrderByReceivedOnDescIdDesc();
        List<IsuzuCheck> monthlyChecks =
                checks.findAllByReceivedOnBetweenOrderByReceivedOnDescIdDesc(from, to);

        long inYardCount = vehicleList.stream()
                .filter(vehicle -> !vehicle.getCreatedOn().isAfter(to))
                .filter(vehicle -> vehicle.getDeliveredOn() == null || vehicle.getDeliveredOn().isAfter(to))
                .count();
        List<IsuzuVehicle> deliveredUnpaidVehicles = vehicleList.stream()
                .filter(vehicle -> vehicle.getDeliveredOn() != null && !vehicle.getDeliveredOn().isAfter(to))
                .filter(vehicle -> vehicle.getCheck() == null || vehicle.getCheck().getReceivedOn().isAfter(to))
                .toList();
        BigDecimal deliveredUnpaidAmount = deliveredUnpaidVehicles.stream()
                .map(IsuzuVehicle::getAmountDue)
                .reduce(ZERO, BigDecimal::add);
        BigDecimal outstandingAmount = vehicleList.stream()
                .filter(vehicle -> !vehicle.getCreatedOn().isAfter(to))
                .filter(vehicle -> vehicle.getCheck() == null || vehicle.getCheck().getReceivedOn().isAfter(to))
                .map(IsuzuVehicle::getAmountDue)
                .reduce(ZERO, BigDecimal::add);
        BigDecimal amountCollected = monthlyChecks.stream()
                .map(IsuzuCheck::getAmount)
                .reduce(ZERO, BigDecimal::add);

        AnalyticsResponse analytics = new AnalyticsResponse(
                inYardCount,
                deliveredUnpaidVehicles.size(),
                deliveredUnpaidAmount,
                monthlyChecks.size(),
                amountCollected,
                outstandingAmount
        );
        return new DashboardResponse(
                analytics,
                vehicleList.stream().map(this::toVehicleResponse).toList(),
                toCheckResponses(checkList)
        );
    }

    @Transactional
    public VehicleResponse createVehicle(VehicleRequest request, Long userId) {
        String reference = request.reference().trim();
        if (vehicles.existsByReferenceIgnoreCase(reference)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This vehicle reference already exists.");
        }
        if (request.createdOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The vehicle start date cannot be in the future.");
        }
        IsuzuVehicle vehicle = vehicles.save(new IsuzuVehicle(
                reference,
                nextVehicleDocumentCode(),
                normalize(request.description()),
                request.tonnage(),
                normalize(request.vehicleType()),
                request.amountDue(),
                request.createdOn(),
                findUser(userId)
        ));
        return toVehicleResponse(vehicle);
    }

    @Transactional
    public void deleteVehicle(Long vehicleId) {
        IsuzuVehicle vehicle = vehicles.findByIdForUpdate(vehicleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Vehicle not found."));
        vehicles.delete(vehicle);
    }

    @Transactional
    public VehicleResponse recordDelivery(Long vehicleId, DeliveryRequest request) {
        IsuzuVehicle vehicle = vehicles.findByIdForUpdate(vehicleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Vehicle not found."));
        if (vehicle.getStatus() != IsuzuVehicleStatus.IN_YARD) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only vehicles currently in the yard can be marked as delivered."
            );
        }
        if (request.deliveredOn().isBefore(vehicle.getCreatedOn())
                || request.deliveredOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The delivery date is invalid.");
        }
        vehicle.deliver(request.driverName().trim(), request.deliveredOn());
        return toVehicleResponse(vehicles.save(vehicle));
    }

    @Transactional
    public List<VehicleResponse> updateDocumentDetails(DocumentDetailsRequest request) {
        List<DocumentDetailsEntry> entries = request.vehicles();
        List<Long> vehicleIds = entries.stream().map(DocumentDetailsEntry::vehicleId).toList();
        if (new HashSet<>(vehicleIds).size() != vehicleIds.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A vehicle may only appear once.");
        }

        List<IsuzuVehicle> lockedVehicles = vehicles.findAllByIdInForUpdate(vehicleIds);
        if (lockedVehicles.size() != vehicleIds.size()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "A selected vehicle was not found.");
        }
        Map<Long, IsuzuVehicle> vehiclesById = lockedVehicles.stream()
                .collect(Collectors.toMap(IsuzuVehicle::getId, vehicle -> vehicle));
        HashSet<String> requestedNumbers = new HashSet<>();

        for (DocumentDetailsEntry entry : entries) {
            String documentNumber = entry.documentNumber().trim();
            String unit = entry.unit().trim();
            if (!requestedNumbers.add(documentNumber)
                    || vehicles.existsByDocumentNumberAndIdNotIn(documentNumber, vehicleIds)) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Ce numéro de document est déjà attribué à un autre véhicule."
                );
            }
            vehiclesById.get(entry.vehicleId()).changeDocumentDetails(documentNumber, unit);
        }

        Map<Long, IsuzuVehicle> savedVehicles = vehicles.saveAll(lockedVehicles).stream()
                .collect(Collectors.toMap(IsuzuVehicle::getId, vehicle -> vehicle));
        return vehicleIds.stream()
                .map(vehicleId -> toVehicleResponse(savedVehicles.get(vehicleId)))
                .toList();
    }

    @Transactional
    public CheckResponse receiveCheck(CheckRequest request, Long userId) {
        String checkNumber = request.checkNumber().trim();
        if (checks.existsByCheckNumberIgnoreCase(checkNumber)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This check number has already been recorded.");
        }
        if (request.receivedOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The check receipt date cannot be in the future.");
        }
        if (new HashSet<>(request.vehicleIds()).size() != request.vehicleIds().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A vehicle can only be selected once per check.");
        }

        List<IsuzuVehicle> selectedVehicles = vehicles.findAllByIdInForUpdate(request.vehicleIds());
        if (selectedVehicles.size() != request.vehicleIds().size()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "One or more selected vehicles were not found.");
        }
        if (selectedVehicles.stream().anyMatch(vehicle -> vehicle.getStatus() != IsuzuVehicleStatus.DELIVERED)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A check can only pay vehicles that have been delivered and are still unpaid."
            );
        }
        if (selectedVehicles.stream().anyMatch(vehicle -> vehicle.getDeliveredOn().isAfter(request.receivedOn()))) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "A check cannot be dated before the selected vehicles were delivered."
            );
        }

        BigDecimal allocationTotal = selectedVehicles.stream()
                .map(IsuzuVehicle::getAmountDue)
                .reduce(ZERO, BigDecimal::add);
        if (allocationTotal.compareTo(request.amount()) != 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The check amount must exactly match the total of the selected vehicles."
            );
        }

        AppUser recordedBy = findUser(userId);
        IsuzuCheck check = checks.save(new IsuzuCheck(
                checkNumber,
                request.bankName().trim(),
                request.receivedOn(),
                request.amount(),
                recordedBy
        ));
        selectedVehicles.forEach(vehicle -> vehicle.markPaid(check));
        vehicles.saveAll(selectedVehicles);
        CompanyMoneyMovement movement = movements.save(new CompanyMoneyMovement(
                CashDirection.INFLOW,
                MoneyPool.BANK,
                "BANK_CHEQUE",
                request.amount(),
                request.receivedOn(),
                "ISUZU check " + checkNumber + " (" + selectedVehicles.size() + " vehicles)",
                recordedBy
        ));
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "CREATED",
                recordedBy,
                null,
                new MoneyMovementAuditSnapshot(
                        movement.getDirection(),
                        movement.getCategory(),
                        movement.getAmount(),
                        movement.getOccurredOn(),
                        movement.getDescription(),
                        movement.getApprovalStatus()
                )
        );
        return toCheckResponse(check, selectedVehicles);
    }

    @Transactional(readOnly = true)
    public InvoiceResponse getInvoice(Long vehicleId) {
        IsuzuVehicle vehicle = vehicles.findById(vehicleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Vehicle not found."));
        if (vehicle.getStatus() == IsuzuVehicleStatus.IN_YARD) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A delivery note is available after the vehicle is delivered."
            );
        }
        IsuzuCheck check = vehicle.getCheck();
        if (vehicle.getStatus() == IsuzuVehicleStatus.PAID && check == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Payment details are unavailable.");
        }
        return new InvoiceResponse(
                "STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE",
                vehicle.getDocumentNumber(),
                vehicle.getReference(),
                vehicle.getDocumentCode(),
                vehicle.getDocumentNumber(),
                vehicle.getUnit(),
                vehicle.getDescription(),
                vehicle.getTonnage(),
                vehicle.getVehicleType(),
                vehicle.getAmountDue(),
                check == null ? null : check.getReceivedOn(),
                check == null ? null : check.getCheckNumber(),
                check == null ? null : check.getBankName(),
                vehicle.getDeliveryDriver(),
                vehicle.getDeliveredOn()
        );
    }

    private String nextVehicleDocumentCode() {
        LocalDate month = LocalDate.now().withDayOfMonth(1);
        documentSequences.incrementSequence(month);
        IsuzuDocumentSequence sequence = documentSequences.findBySequenceMonth(month)
                .orElseThrow(() -> new IllegalStateException("The ISUZU document sequence is unavailable."));
        return String.format(
                Locale.ROOT,
                "%04d%02d%02d",
                month.getYear(),
                month.getMonthValue(),
                sequence.getLastNumber()
        );
    }

    private List<CheckResponse> toCheckResponses(List<IsuzuCheck> checkList) {
        if (checkList.isEmpty()) return List.of();
        Map<Long, List<IsuzuVehicle>> vehiclesByCheck = vehicles.findAllByCheck_IdInOrderByCheck_ReceivedOnDescIdDescReferenceAsc(
                        checkList.stream().map(IsuzuCheck::getId).toList()
                ).stream()
                .collect(Collectors.groupingBy(vehicle -> vehicle.getCheck().getId()));
        return checkList.stream()
                .map(check -> toCheckResponse(
                        check,
                        vehiclesByCheck.getOrDefault(check.getId(), List.of())
                ))
                .toList();
    }

    private CheckResponse toCheckResponse(IsuzuCheck check, List<IsuzuVehicle> allocatedVehicles) {
        return new CheckResponse(
                check.getId(),
                check.getCheckNumber(),
                check.getBankName(),
                check.getReceivedOn(),
                check.getAmount(),
                check.getRecordedBy().getDisplayName(),
                allocatedVehicles.stream()
                        .map(vehicle -> new CheckVehicleResponse(
                                vehicle.getId(),
                                vehicle.getReference(),
                                vehicle.getDocumentNumber(),
                                vehicle.getAmountDue()
                        ))
                        .toList()
        );
    }

    private VehicleResponse toVehicleResponse(IsuzuVehicle vehicle) {
        IsuzuCheck check = vehicle.getCheck();
        return new VehicleResponse(
                vehicle.getId(),
                vehicle.getReference(),
                vehicle.getDocumentCode(),
                vehicle.getDocumentNumber(),
                vehicle.getUnit(),
                vehicle.getDescription(),
                vehicle.getTonnage(),
                vehicle.getVehicleType(),
                vehicle.getAmountDue(),
                vehicle.getStatus(),
                vehicle.getCreatedOn(),
                vehicle.getDeliveryDriver(),
                vehicle.getDeliveredOn(),
                check == null ? null : check.getId(),
                check == null ? null : check.getCheckNumber(),
                check == null ? null : check.getReceivedOn()
        );
    }

    private AppUser findUser(Long userId) {
        return users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User session is invalid."));
    }

    private void requireValidRange(LocalDate from, LocalDate to) {
        if (from == null || to == null || from.isAfter(to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The date range is invalid.");
        }
    }

    private String normalize(String value) {
        if (value == null || value.isBlank()) return null;
        return value.trim();
    }

    private record MoneyMovementAuditSnapshot(
            CashDirection direction,
            String category,
            BigDecimal amount,
            LocalDate occurredOn,
            String description,
            com.stedimassi.workspace.hrms.FinanceApprovalStatus approvalStatus
    ) {
    }
}
