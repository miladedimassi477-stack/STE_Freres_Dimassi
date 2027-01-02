package com.stedimassi.workspace.gallery;

import static com.stedimassi.workspace.gallery.GalleryDtos.*;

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
@RequestMapping("/api/gallery")
public class GalleryController {
    private final GalleryService gallery;

    public GalleryController(GalleryService gallery) {
        this.gallery = gallery;
    }

    @GetMapping
    public List<FolderResponse> getFolders(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return gallery.getFolders();
    }

    @GetMapping("/{folderId}")
    public FolderDetailResponse getFolder(@PathVariable Long folderId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return gallery.getFolder(folderId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FolderDetailResponse createFolder(@Valid @RequestBody FolderRequest request, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        return gallery.createFolder(request);
    }

    @PutMapping("/{folderId}")
    public FolderDetailResponse updateFolder(
            @PathVariable Long folderId,
            @Valid @RequestBody FolderRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return gallery.updateFolder(folderId, request);
    }

    @DeleteMapping("/{folderId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteFolder(@PathVariable Long folderId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        gallery.deleteFolder(folderId);
    }

    @PostMapping(value = "/{folderId}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public PhotoResponse addPhoto(
            @PathVariable Long folderId,
            @RequestParam(required = false) String title,
            @RequestParam(required = false) String description,
            @RequestParam MultipartFile image,
            HttpSession session
    ) throws IOException {
        SessionAuthentication.requireUserId(session);
        return gallery.addPhoto(folderId, title, description, image);
    }

    @PutMapping("/photos/{photoId}")
    public PhotoResponse updatePhoto(
            @PathVariable Long photoId,
            @Valid @RequestBody PhotoRequest request,
            HttpSession session
    ) {
        SessionAuthentication.requireUserId(session);
        return gallery.updatePhoto(photoId, request);
    }

    @DeleteMapping("/photos/{photoId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePhoto(@PathVariable Long photoId, HttpSession session) {
        SessionAuthentication.requireUserId(session);
        gallery.deletePhoto(photoId);
    }

    @GetMapping("/photos/{photoId}/image")
    public ResponseEntity<Resource> image(@PathVariable Long photoId, HttpSession session) throws IOException {
        SessionAuthentication.requireUserId(session);
        GalleryService.StoredGalleryImage image = gallery.getImage(photoId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(image.contentType()))
                .body(new PathResource(image.path()));
    }
}
