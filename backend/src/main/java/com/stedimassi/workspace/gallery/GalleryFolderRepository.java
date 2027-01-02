package com.stedimassi.workspace.gallery;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GalleryFolderRepository extends JpaRepository<GalleryFolder, Long> {
    @Query("""
            select distinct folder
            from GalleryFolder folder
            left join fetch folder.photos
            order by folder.updatedAt desc, folder.id desc
            """)
    List<GalleryFolder> findAllWithPhotos();

    @Query("""
            select distinct folder
            from GalleryFolder folder
            left join fetch folder.photos
            where folder.id = :id
            """)
    Optional<GalleryFolder> findByIdWithPhotos(@Param("id") Long id);
}
