package com.stedimassi.workspace.gallery;

import static com.stedimassi.workspace.gallery.GalleryDtos.*;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;

import com.stedimassi.workspace.files.WorkspaceImageStorage;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GalleryService {
    private final GalleryFolderRepository folders;
    private final GalleryPhotoRepository photos;
    private final WorkspaceImageStorage images;
    private final ApplicationEventPublisher events;

    public GalleryService(
            GalleryFolderRepository folders,
            GalleryPhotoRepository photos,
            WorkspaceImageStorage images,
            ApplicationEventPublisher events
    ) {
        this.folders = folders;
        this.photos = photos;
        this.images = images;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<FolderResponse> getFolders() {
        return folders.findAllWithPhotos().stream().map(this::toFolderResponse).toList();
    }

    @Transactional(readOnly = true)
    public FolderDetailResponse getFolder(Long id) {
        return toFolderDetail(findFolder(id));
    }

    @Transactional
    public FolderDetailResponse createFolder(FolderRequest request) {
        GalleryFolder folder = folders.save(new GalleryFolder(normalize(request.name()), normalize(request.description())));
        return toFolderDetail(folder);
    }

    @Transactional
    public FolderDetailResponse updateFolder(Long id, FolderRequest request) {
        GalleryFolder folder = findFolder(id);
        folder.updateDetails(normalize(request.name()), normalize(request.description()));
        return toFolderDetail(folders.save(folder));
    }

    @Transactional
    public void deleteFolder(Long id) {
        GalleryFolder folder = findFolder(id);
        folders.delete(folder);
        folder.getPhotos().forEach(photo -> events.publishEvent(new DeleteGalleryImage(photo.getImageKey())));
    }

    @Transactional
    public PhotoResponse addPhoto(Long folderId, String title, String description, MultipartFile image) throws IOException {
        GalleryFolder folder = findFolder(folderId);
        String resolvedTitle = resolveTitle(title, image);
        String normalizedDescription = normalize(description);
        if (resolvedTitle.length() > 160 || (normalizedDescription != null && normalizedDescription.length() > 2000)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Les détails de la photo dépassent la longueur autorisée.");
        }
        String imageKey = images.store(image);
        try {
            GalleryPhoto photo = photos.save(new GalleryPhoto(
                    folder,
                    resolvedTitle,
                    normalizedDescription,
                    imageKey
            ));
            folder.addPhoto(photo);
            return toPhotoResponse(photo);
        } catch (RuntimeException error) {
            try {
                images.delete(imageKey);
            } catch (IOException cleanupError) {
                error.addSuppressed(cleanupError);
            }
            throw error;
        }
    }

    @Transactional
    public PhotoResponse updatePhoto(Long photoId, PhotoRequest request) {
        GalleryPhoto photo = findPhoto(photoId);
        photo.updateDetails(normalize(request.title()), normalize(request.description()));
        return toPhotoResponse(photos.save(photo));
    }

    @Transactional
    public void deletePhoto(Long photoId) {
        GalleryPhoto photo = findPhoto(photoId);
        String imageKey = photo.getImageKey();
        photo.getFolder().removePhoto(photo);
        photos.delete(photo);
        events.publishEvent(new DeleteGalleryImage(imageKey));
    }

    @Transactional(readOnly = true)
    public StoredGalleryImage getImage(Long photoId) {
        GalleryPhoto photo = findPhoto(photoId);
        return new StoredGalleryImage(images.resolve(photo.getImageKey()), images.contentType(photo.getImageKey()));
    }

    private GalleryFolder findFolder(Long id) {
        return folders.findByIdWithPhotos(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Collection introuvable."));
    }

    private GalleryPhoto findPhoto(Long id) {
        return photos.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo introuvable."));
    }

    private FolderResponse toFolderResponse(GalleryFolder folder) {
        return new FolderResponse(
                folder.getId(),
                folder.getName(),
                folder.getDescription(),
                folder.getPhotos().size(),
                coverImageUrl(folder),
                folder.getUpdatedAt()
        );
    }

    private FolderDetailResponse toFolderDetail(GalleryFolder folder) {
        return new FolderDetailResponse(
                folder.getId(),
                folder.getName(),
                folder.getDescription(),
                folder.getPhotos().size(),
                coverImageUrl(folder),
                folder.getUpdatedAt(),
                folder.getPhotos().stream().map(this::toPhotoResponse).toList()
        );
    }

    private String coverImageUrl(GalleryFolder folder) {
        if (folder.getPhotos().isEmpty()) return null;
        return imageUrl(folder.getPhotos().get(0).getId());
    }

    private PhotoResponse toPhotoResponse(GalleryPhoto photo) {
        return new PhotoResponse(
                photo.getId(),
                photo.getTitle(),
                photo.getDescription(),
                imageUrl(photo.getId()),
                photo.getCreatedAt()
        );
    }

    private String imageUrl(Long photoId) {
        return "/api/gallery/photos/" + photoId + "/image";
    }

    private String resolveTitle(String title, MultipartFile image) {
        String normalized = normalize(title);
        if (normalized != null) return normalized;
        String filename = image.getOriginalFilename();
        if (filename == null || filename.isBlank()) return "Photo produit";
        int extension = filename.lastIndexOf('.');
        String resolved = normalize(extension < 0 ? filename : filename.substring(0, extension));
        return resolved == null ? "Photo produit" : resolved;
    }

    private String normalize(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public record StoredGalleryImage(Path path, String contentType) {
    }

    public record DeleteGalleryImage(String key) {
    }
}
