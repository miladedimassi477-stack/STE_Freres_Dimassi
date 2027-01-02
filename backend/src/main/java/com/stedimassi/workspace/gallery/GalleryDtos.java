package com.stedimassi.workspace.gallery;

import java.time.Instant;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class GalleryDtos {
    private GalleryDtos() {
    }

    public record FolderRequest(
            @NotBlank @Size(max = 120) String name,
            @Size(max = 2000) String description
    ) {
    }

    public record PhotoRequest(
            @NotBlank @Size(max = 160) String title,
            @Size(max = 2000) String description
    ) {
    }

    public record FolderResponse(
            Long id,
            String name,
            String description,
            int photoCount,
            String coverImageUrl,
            Instant updatedAt
    ) {
    }

    public record FolderDetailResponse(
            Long id,
            String name,
            String description,
            int photoCount,
            String coverImageUrl,
            Instant updatedAt,
            List<PhotoResponse> photos
    ) {
    }

    public record PhotoResponse(
            Long id,
            String title,
            String description,
            String imageUrl,
            Instant createdAt
    ) {
    }
}
