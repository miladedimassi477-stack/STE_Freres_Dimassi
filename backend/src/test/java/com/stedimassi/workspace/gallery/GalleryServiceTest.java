package com.stedimassi.workspace.gallery;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.stedimassi.workspace.files.WorkspaceImageStorage;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

class GalleryServiceTest {
    private final GalleryFolderRepository folders = mock(GalleryFolderRepository.class);
    private final GalleryPhotoRepository photos = mock(GalleryPhotoRepository.class);
    private final WorkspaceImageStorage images = mock(WorkspaceImageStorage.class);
    private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    private final GalleryService service = new GalleryService(folders, photos, images, events);

    @Test
    void folderSummariesIncludePhotoCountsAndCoverImageUrls() {
        GalleryPhoto photo = mock(GalleryPhoto.class);
        when(photo.getId()).thenReturn(7L);
        GalleryFolder folder = folderWith(List.of(photo));
        when(folders.findAllWithPhotos()).thenReturn(List.of(folder));

        GalleryDtos.FolderResponse response = service.getFolders().get(0);

        assertThat(response.photoCount()).isEqualTo(1);
        assertThat(response.coverImageUrl()).isEqualTo("/api/gallery/photos/7/image");
        assertThat(response.name()).isEqualTo("Portails");
    }

    @Test
    void deletingFolderSchedulesEachPhotoForPostCommitCleanup() {
        GalleryPhoto first = mock(GalleryPhoto.class);
        GalleryPhoto second = mock(GalleryPhoto.class);
        when(first.getImageKey()).thenReturn("first.jpg");
        when(second.getImageKey()).thenReturn("second.png");
        GalleryFolder folder = folderWith(List.of(first, second));
        when(folders.findByIdWithPhotos(5L)).thenReturn(Optional.of(folder));

        service.deleteFolder(5L);

        verify(folders).delete(folder);
        verify(events).publishEvent(new GalleryService.DeleteGalleryImage("first.jpg"));
        verify(events).publishEvent(new GalleryService.DeleteGalleryImage("second.png"));
    }

    private GalleryFolder folderWith(List<GalleryPhoto> photos) {
        GalleryFolder folder = mock(GalleryFolder.class);
        when(folder.getId()).thenReturn(5L);
        when(folder.getName()).thenReturn("Portails");
        when(folder.getDescription()).thenReturn("Entrées");
        when(folder.getPhotos()).thenReturn(new ArrayList<>(photos));
        when(folder.getUpdatedAt()).thenReturn(Instant.parse("2026-01-01T12:00:00Z"));
        return folder;
    }
}
