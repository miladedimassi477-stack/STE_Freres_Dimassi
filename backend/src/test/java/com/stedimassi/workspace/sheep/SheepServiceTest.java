package com.stedimassi.workspace.sheep;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.Optional;

import com.stedimassi.workspace.sheep.SheepDtos.SavePregnancyRequest;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class SheepServiceTest {
    @Test
    void estimatesDeliveryDateFromMatingDate() {
        SheepRepository sheepRepository = mock(SheepRepository.class);
        SheepPregnancyRepository pregnancyRepository = mock(SheepPregnancyRepository.class);
        Sheep ewe = sheep(Sheep.Sex.EWE);
        when(sheepRepository.findById(7L)).thenReturn(Optional.of(ewe));
        when(pregnancyRepository.save(any(SheepPregnancy.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        SheepService service = new SheepService(sheepRepository, pregnancyRepository);

        var result = service.createPregnancy(
                7L,
                new SavePregnancyRequest(
                        LocalDate.of(2026, 1, 1),
                        "RAM-4",
                        SheepPregnancy.Status.PREGNANT,
                        null,
                        null,
                        ""
                )
        );

        assertEquals(LocalDate.of(2026, 5, 28), result.expectedDeliveryOn());
    }

    @Test
    void rejectsPregnancyRecordsForRams() {
        SheepRepository sheepRepository = mock(SheepRepository.class);
        SheepPregnancyRepository pregnancyRepository = mock(SheepPregnancyRepository.class);
        when(sheepRepository.findById(7L)).thenReturn(Optional.of(sheep(Sheep.Sex.RAM)));
        SheepService service = new SheepService(sheepRepository, pregnancyRepository);

        assertThrows(
                ResponseStatusException.class,
                () -> service.createPregnancy(
                        7L,
                        new SavePregnancyRequest(
                                LocalDate.of(2026, 1, 1),
                                null,
                                SheepPregnancy.Status.PREGNANT,
                                null,
                                null,
                                ""
                        )
                )
        );
        verify(pregnancyRepository, never()).save(any(SheepPregnancy.class));
    }

    private Sheep sheep(Sheep.Sex sex) {
        return new Sheep(
                "TAG-7",
                "Brebis test",
                "Barbarine",
                sex,
                null,
                null,
                null,
                Sheep.LifeStatus.ACTIVE,
                Sheep.HealthStatus.GOOD,
                "",
                ""
        );
    }
}
