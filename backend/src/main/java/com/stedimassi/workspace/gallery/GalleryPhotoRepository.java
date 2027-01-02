package com.stedimassi.workspace.gallery;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GalleryPhotoRepository extends JpaRepository<GalleryPhoto, Long> {
    Optional<GalleryPhoto> findByIdAndFolder_Id(Long id, Long folderId);
}
