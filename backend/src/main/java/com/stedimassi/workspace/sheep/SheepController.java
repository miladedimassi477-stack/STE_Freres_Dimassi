package com.stedimassi.workspace.sheep;

import static com.stedimassi.workspace.sheep.SheepDtos.*;

import java.util.List;

import com.stedimassi.workspace.security.SessionAuthentication;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/sheep")
@Tag(name = "Sheep", description = "Manage sheep stock, breeding records, and lambing estimates.")
public class SheepController {
    private final SheepService sheep;

    public SheepController(SheepService sheep) {
        this.sheep = sheep;
    }

    @GetMapping
    public List<SheepResponse> list(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return sheep.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SheepResponse create(@Valid @RequestBody SaveSheepRequest request, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return sheep.create(request);
    }

    @PutMapping("/{id}")
    public SheepResponse update(
            @PathVariable Long id,
            @Valid @RequestBody SaveSheepRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return sheep.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        sheep.delete(id);
    }

    @PostMapping("/{id}/pregnancies")
    @ResponseStatus(HttpStatus.CREATED)
    public PregnancyResponse createPregnancy(
            @PathVariable Long id,
            @Valid @RequestBody SavePregnancyRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return sheep.createPregnancy(id, request);
    }

    @PutMapping("/{id}/pregnancies/{pregnancyId}")
    public PregnancyResponse updatePregnancy(
            @PathVariable Long id,
            @PathVariable Long pregnancyId,
            @Valid @RequestBody SavePregnancyRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return sheep.updatePregnancy(id, pregnancyId, request);
    }

    @DeleteMapping("/{id}/pregnancies/{pregnancyId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePregnancy(@PathVariable Long id, @PathVariable Long pregnancyId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        sheep.deletePregnancy(id, pregnancyId);
    }
}
