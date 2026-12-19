package com.stedimassi.workspace.plateau;

import static com.stedimassi.workspace.plateau.PlateauDtos.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.stedimassi.workspace.hrms.CashDirection;
import com.stedimassi.workspace.hrms.BusinessAuditService;
import com.stedimassi.workspace.hrms.CompanyMoneyMovement;
import com.stedimassi.workspace.hrms.CompanyMoneyMovementRepository;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PlateauService {
    private static final BigDecimal ZERO = new BigDecimal("0.000");
    private static final String PAYMENT_CATEGORY = "PLATEAU_CARRIER_PAYMENT";
    private static final String COMPANY_NAME = "STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE";

    private final PlateauCarrierRepository carriers;
    private final PlateauGeneralDevisRepository devis;
    private final CompanyMoneyMovementRepository movements;
    private final AppUserRepository users;
    private final BusinessAuditService audit;

    public PlateauService(
            PlateauCarrierRepository carriers,
            PlateauGeneralDevisRepository devis,
            CompanyMoneyMovementRepository movements,
            AppUserRepository users,
            BusinessAuditService audit
    ) {
        this.carriers = carriers;
        this.devis = devis;
        this.movements = movements;
        this.users = users;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard() {
        List<PlateauCarrier> carrierList = carriers.findAllByOrderByCreatedOnDescIdDesc();
        List<CarrierResponse> responses = carrierList.stream().map(this::toCarrierResponse).toList();
        long inProgress = carrierList.stream()
                .filter(carrier -> carrier.getStatus() == PlateauCarrierStatus.IN_PROGRESS)
                .count();
        List<PlateauCarrier> deliveredUnpaid = carrierList.stream()
                .filter(carrier -> carrier.getStatus() == PlateauCarrierStatus.DELIVERED)
                .toList();
        BigDecimal deliveredAmount = deliveredUnpaid.stream()
                .map(PlateauCarrier::getAmountDue)
                .reduce(ZERO, BigDecimal::add);
        long paid = carrierList.stream()
                .filter(carrier -> carrier.getStatus() == PlateauCarrierStatus.PAID)
                .count();

        return new DashboardResponse(
                new CarrierSummary(carrierList.size(), inProgress, deliveredUnpaid.size(), deliveredAmount, paid),
                responses
        );
    }

    @Transactional
    public CarrierResponse createCarrier(CarrierRequest request, Long userId) {
        String reference = normalize(request.reference());
        if (reference != null && carriers.existsByReferenceIgnoreCase(reference)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This carrier reference already exists.");
        }
        if (request.desiredDeliveryOn() != null && request.desiredDeliveryOn().isBefore(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The requested delivery date cannot be in the past.");
        }

        String temporaryReference = reference == null ? "TMP-" + UUID.randomUUID() : reference;
        PlateauCarrier carrier = carriers.save(new PlateauCarrier(
                temporaryReference,
                request.clientName().trim(),
                normalize(request.clientPhone()),
                normalize(request.destination()),
                request.lengthMeters(),
                request.widthMeters(),
                request.heightMeters(),
                request.amountDue(),
                request.desiredDeliveryOn(),
                request.description().trim(),
                findUser(userId)
        ));
        if (reference == null) {
            carrier.setReference("PS-" + LocalDate.now().getYear() + "-" + String.format("%05d", carrier.getId()));
            carrier = carriers.save(carrier);
        }
        return toCarrierResponse(carrier);
    }

    @Transactional
    public void deleteCarrier(Long carrierId) {
        PlateauCarrier carrier = findCarrierForUpdate(carrierId);
        if (carrier.getStatus() != PlateauCarrierStatus.IN_PROGRESS) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only dossiers currently in fabrication can be deleted."
            );
        }
        carriers.delete(carrier);
    }

    @Transactional
    public CarrierResponse recordDelivery(Long carrierId, DeliveryRequest request) {
        PlateauCarrier carrier = findCarrierForUpdate(carrierId);
        if (carrier.getStatus() != PlateauCarrierStatus.IN_PROGRESS) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only a carrier in fabrication can be marked as delivered."
            );
        }
        if (request.deliveredOn().isBefore(carrier.getCreatedOn())
                || request.deliveredOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The delivery date is invalid.");
        }
        carrier.markDelivered(request.deliveredOn());
        return toCarrierResponse(carriers.save(carrier));
    }

    @Transactional
    public CarrierResponse recordPayment(Long carrierId, PaymentRequest request, Long userId) {
        PlateauCarrier carrier = findCarrierForUpdate(carrierId);
        if (carrier.getStatus() != PlateauCarrierStatus.DELIVERED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only a delivered and unpaid carrier can be paid."
            );
        }
        if (request.paidOn().isBefore(carrier.getDeliveredOn()) || request.paidOn().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The payment date is invalid.");
        }
        if (request.amount().compareTo(carrier.getAmountDue()) != 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The payment amount must match the carrier's agreed price."
            );
        }

        AppUser paidBy = findUser(userId);
        carrier.markPaid(request.paidOn(), request.method(), normalize(request.reference()), paidBy);
        PlateauCarrier paidCarrier = carriers.save(carrier);
        CompanyMoneyMovement movement = movements.save(new CompanyMoneyMovement(
                CashDirection.INFLOW,
                CompanyMoneyMovement.PLATEAU_CARRIER_PAYMENT_CATEGORY,
                null,
                null,
                carrier.getAmountDue(),
                request.paidOn(),
                "Plateau carrier " + carrier.getReference(),
                paidBy
        ));
        audit.record(
                "MONEY_MOVEMENT",
                movement.getId(),
                "CREATED",
                paidBy,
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
        return toCarrierResponse(paidCarrier);
    }

    @Transactional(readOnly = true)
    public CarrierInvoiceResponse getCarrierDevis(Long carrierId) {
        PlateauCarrier carrier = carriers.findById(carrierId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carrier not found."));
        if (carrier.getStatus() != PlateauCarrierStatus.PAID) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The carrier devis is available after payment.");
        }
        return new CarrierInvoiceResponse(
                COMPANY_NAME,
                "DEVIS ACQUITTÉ",
                carrier.getInvoiceNumber(),
                carrier.getReference(),
                carrier.getClientName(),
                carrier.getClientPhone(),
                carrier.getDestination(),
                carrier.getLengthMeters(),
                carrier.getWidthMeters(),
                carrier.getHeightMeters(),
                carrier.getDescription(),
                carrier.getAmountDue(),
                carrier.getDeliveredOn(),
                carrier.getPaidOn(),
                carrier.getPaymentMethod(),
                carrier.getPaymentReference()
        );
    }

    @Transactional
    public GeneralDevisResponse createGeneralDevis(GeneralDevisRequest request, Long userId) {
        String devisNumber = normalize(request.devisNumber());
        if (devisNumber != null && devis.existsByDevisNumberIgnoreCase(devisNumber)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This devis number already exists.");
        }
        if (request.devisDate().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The devis date cannot be in the future.");
        }

        BigDecimal totalHt = amount(request.quantity().multiply(request.unitPrice()));
        BigDecimal totalFodec = percentage(totalHt, request.fodecRate());
        BigDecimal totalHtva = amount(totalHt.add(totalFodec));
        BigDecimal totalVat = percentage(totalHtva, request.vatRate());
        BigDecimal totalTtc = amount(totalHtva.add(totalVat));
        String temporaryNumber = devisNumber == null ? "TMP-" + UUID.randomUUID() : devisNumber;

        PlateauGeneralDevis saved = devis.save(new PlateauGeneralDevis(
                temporaryNumber,
                request.devisDate(),
                request.sellerAddress().trim(),
                normalize(request.sellerTaxId()),
                normalize(request.sellerRib()),
                request.clientName().trim(),
                normalize(request.clientTaxId()),
                normalize(request.clientAddress()),
                normalize(request.itemReference()),
                request.itemDescription().trim(),
                request.quantity(),
                request.unitPrice(),
                request.fodecRate(),
                request.vatRate(),
                totalHt,
                totalFodec,
                totalHtva,
                totalVat,
                totalTtc,
                normalize(request.amountInWords()),
                normalize(request.notes()),
                findUser(userId)
        ));
        if (devisNumber == null) {
            saved.setDevisNumber("DEV-" + request.devisDate().getYear() + "-"
                    + String.format("%05d", saved.getId()));
            saved = devis.save(saved);
        }
        return toGeneralDevisResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<GeneralDevisResponse> getGeneralDevis() {
        return devis.findAllByOrderByDevisDateDescIdDesc().stream()
                .map(this::toGeneralDevisResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public GeneralDevisResponse getGeneralDevis(Long devisId) {
        PlateauGeneralDevis saved = devis.findById(devisId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Devis not found."));
        return toGeneralDevisResponse(saved);
    }

    private PlateauCarrier findCarrierForUpdate(Long carrierId) {
        return carriers.findByIdForUpdate(carrierId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carrier not found."));
    }

    private AppUser findUser(Long userId) {
        return users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User session is invalid."));
    }

    private CarrierResponse toCarrierResponse(PlateauCarrier carrier) {
        return new CarrierResponse(
                carrier.getId(),
                carrier.getReference(),
                carrier.getClientName(),
                carrier.getClientPhone(),
                carrier.getDestination(),
                carrier.getLengthMeters(),
                carrier.getWidthMeters(),
                carrier.getHeightMeters(),
                carrier.getAmountDue(),
                carrier.getDesiredDeliveryOn(),
                carrier.getDescription(),
                carrier.getStatus(),
                carrier.getCreatedOn(),
                carrier.getDeliveredOn(),
                carrier.getPaidOn(),
                carrier.getPaymentMethod(),
                carrier.getPaymentReference(),
                carrier.getInvoiceNumber()
        );
    }

    private GeneralDevisResponse toGeneralDevisResponse(PlateauGeneralDevis saved) {
        return new GeneralDevisResponse(
                saved.getId(),
                saved.getDevisNumber(),
                saved.getDevisDate(),
                saved.getSellerAddress(),
                saved.getSellerTaxId(),
                saved.getSellerRib(),
                saved.getClientName(),
                saved.getClientTaxId(),
                saved.getClientAddress(),
                saved.getItemReference(),
                saved.getItemDescription(),
                saved.getQuantity(),
                saved.getUnitPrice(),
                saved.getFodecRate(),
                saved.getVatRate(),
                saved.getTotalHt(),
                saved.getTotalFodec(),
                saved.getTotalHtva(),
                saved.getTotalVat(),
                saved.getTotalTtc(),
                saved.getAmountInWords(),
                saved.getNotes()
        );
    }

    private BigDecimal percentage(BigDecimal amount, BigDecimal rate) {
        return amount.multiply(rate).divide(BigDecimal.valueOf(100), 3, RoundingMode.HALF_UP);
    }

    private BigDecimal amount(BigDecimal value) {
        return value.setScale(3, RoundingMode.HALF_UP);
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

    private String normalize(String value) {
        if (value == null || value.isBlank()) return null;
        return value.trim();
    }
}
