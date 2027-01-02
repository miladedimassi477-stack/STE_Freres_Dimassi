package com.stedimassi.workspace.sheep;

import static com.stedimassi.workspace.sheep.SheepDtos.*;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SheepService {
    public static final int GESTATION_DAYS = 147;

    private final SheepRepository sheepRepository;
    private final SheepPregnancyRepository pregnancyRepository;

    public SheepService(SheepRepository sheepRepository, SheepPregnancyRepository pregnancyRepository) {
        this.sheepRepository = sheepRepository;
        this.pregnancyRepository = pregnancyRepository;
    }

    @Transactional(readOnly = true)
    public List<SheepResponse> list() {
        List<Sheep> sheep = sheepRepository.findAllByOrderByTagNumberAsc();
        if (sheep.isEmpty()) return List.of();
        List<Long> ids = sheep.stream().map(Sheep::getId).toList();
        Map<Long, List<PregnancyResponse>> pregnanciesBySheep = pregnancyRepository
                .findAllBySheep_IdInOrderByMatedOnDescIdDesc(ids)
                .stream()
                .collect(Collectors.groupingBy(
                        pregnancy -> pregnancy.getSheep().getId(),
                        Collectors.mapping(this::toResponse, Collectors.toList())
                ));
        return sheep.stream()
                .map(record -> toResponse(record, pregnanciesBySheep.getOrDefault(record.getId(), List.of())))
                .toList();
    }

    @Transactional
    public SheepResponse create(SaveSheepRequest request) {
        validateSheepDates(request);
        String tagNumber = request.tagNumber().trim();
        if (sheepRepository.existsByTagNumberIgnoreCase(tagNumber)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An animal with this tag number already exists.");
        }
        Sheep sheep = sheepRepository.save(toSheep(request, tagNumber));
        return toResponse(sheep, List.of());
    }

    @Transactional
    public SheepResponse update(Long id, SaveSheepRequest request) {
        validateSheepDates(request);
        Sheep sheep = findSheep(id);
        String tagNumber = request.tagNumber().trim();
        if (sheepRepository.existsByTagNumberIgnoreCaseAndIdNot(tagNumber, id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An animal with this tag number already exists.");
        }
        sheep.update(
                tagNumber,
                clean(request.name()),
                request.breed().trim(),
                request.sex(),
                request.birthDate(),
                request.acquiredOn(),
                request.weightKg(),
                request.lifeStatus(),
                request.healthStatus(),
                clean(request.healthNotes()),
                clean(request.notes())
        );
        return toResponse(sheep, pregnancyResponses(id));
    }

    @Transactional
    public void delete(Long id) {
        Sheep sheep = findSheep(id);
        pregnancyRepository.deleteAllBySheep_Id(id);
        sheepRepository.delete(sheep);
    }

    @Transactional
    public PregnancyResponse createPregnancy(Long sheepId, SavePregnancyRequest request) {
        Sheep sheep = findSheep(sheepId);
        validateCanBreed(sheep);
        validatePregnancy(request);
        if (request.status() == SheepPregnancy.Status.PREGNANT
                && pregnancyRepository.existsBySheep_IdAndStatus(sheepId, SheepPregnancy.Status.PREGNANT)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This ewe already has an active pregnancy record.");
        }
        SheepPregnancy pregnancy = pregnancyRepository.save(toPregnancy(sheep, request));
        return toResponse(pregnancy);
    }

    @Transactional
    public PregnancyResponse updatePregnancy(Long sheepId, Long pregnancyId, SavePregnancyRequest request) {
        Sheep sheep = findSheep(sheepId);
        validateCanBreed(sheep);
        validatePregnancy(request);
        SheepPregnancy pregnancy = pregnancyRepository.findById(pregnancyId)
                .filter(record -> record.getSheep().getId().equals(sheepId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pregnancy record not found."));
        if (request.status() == SheepPregnancy.Status.PREGNANT
                && pregnancyRepository.existsBySheep_IdAndStatusAndIdNot(
                        sheepId,
                        SheepPregnancy.Status.PREGNANT,
                        pregnancyId
                )) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This ewe already has another active pregnancy record.");
        }
        pregnancy.update(
                request.matedOn(),
                request.matedOn().plusDays(GESTATION_DAYS),
                clean(request.ramTag()),
                request.status(),
                request.status() == SheepPregnancy.Status.DELIVERED ? request.lambedOn() : null,
                request.status() == SheepPregnancy.Status.DELIVERED ? request.lambCount().shortValue() : null,
                clean(request.notes())
        );
        return toResponse(pregnancy);
    }

    @Transactional
    public void deletePregnancy(Long sheepId, Long pregnancyId) {
        findSheep(sheepId);
        SheepPregnancy pregnancy = pregnancyRepository.findById(pregnancyId)
                .filter(record -> record.getSheep().getId().equals(sheepId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pregnancy record not found."));
        pregnancyRepository.delete(pregnancy);
    }

    private Sheep toSheep(SaveSheepRequest request, String tagNumber) {
        return new Sheep(
                tagNumber,
                clean(request.name()),
                request.breed().trim(),
                request.sex(),
                request.birthDate(),
                request.acquiredOn(),
                request.weightKg(),
                request.lifeStatus(),
                request.healthStatus(),
                clean(request.healthNotes()),
                clean(request.notes())
        );
    }

    private SheepPregnancy toPregnancy(Sheep sheep, SavePregnancyRequest request) {
        return new SheepPregnancy(
                sheep,
                request.matedOn(),
                request.matedOn().plusDays(GESTATION_DAYS),
                clean(request.ramTag()),
                request.status(),
                request.status() == SheepPregnancy.Status.DELIVERED ? request.lambedOn() : null,
                request.status() == SheepPregnancy.Status.DELIVERED ? request.lambCount().shortValue() : null,
                clean(request.notes())
        );
    }

    private void validateSheepDates(SaveSheepRequest request) {
        if (request.birthDate() != null && request.acquiredOn() != null
                && request.birthDate().isAfter(request.acquiredOn())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Birth date cannot be after the acquisition date.");
        }
    }

    private void validateCanBreed(Sheep sheep) {
        if (sheep.getSex() != Sheep.Sex.EWE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pregnancy records can only be kept for ewes.");
        }
    }

    private void validatePregnancy(SavePregnancyRequest request) {
        if (request.status() == SheepPregnancy.Status.DELIVERED) {
            if (request.lambedOn() == null || request.lambCount() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Record the lambing date and number of lambs.");
            }
            if (request.lambedOn().isBefore(request.matedOn())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Lambing date cannot be before mating date.");
            }
        }
    }

    private Sheep findSheep(Long id) {
        return sheepRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sheep record not found."));
    }

    private List<PregnancyResponse> pregnancyResponses(Long sheepId) {
        return pregnancyRepository.findAllBySheep_IdOrderByMatedOnDescIdDesc(sheepId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private SheepResponse toResponse(Sheep sheep, List<PregnancyResponse> pregnancies) {
        return new SheepResponse(
                sheep.getId(),
                sheep.getTagNumber(),
                sheep.getName(),
                sheep.getBreed(),
                sheep.getSex(),
                sheep.getBirthDate(),
                sheep.getAcquiredOn(),
                sheep.getWeightKg(),
                sheep.getLifeStatus(),
                sheep.getHealthStatus(),
                sheep.getHealthNotes(),
                sheep.getNotes(),
                pregnancies
        );
    }

    private PregnancyResponse toResponse(SheepPregnancy pregnancy) {
        return new PregnancyResponse(
                pregnancy.getId(),
                pregnancy.getMatedOn(),
                pregnancy.getExpectedDeliveryOn(),
                pregnancy.getRamTag(),
                pregnancy.getStatus(),
                pregnancy.getLambedOn(),
                pregnancy.getLambCount() == null ? null : pregnancy.getLambCount().intValue(),
                pregnancy.getNotes()
        );
    }

    private String clean(String value) {
        if (value == null) return "";
        String trimmed = value.trim();
        return trimmed.isEmpty() ? "" : trimmed;
    }
}
