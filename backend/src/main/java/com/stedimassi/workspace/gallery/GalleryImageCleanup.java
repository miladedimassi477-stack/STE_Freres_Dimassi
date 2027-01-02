package com.stedimassi.workspace.gallery;

import java.io.IOException;

import com.stedimassi.workspace.files.WorkspaceImageStorage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class GalleryImageCleanup {
    private static final Logger LOGGER = LoggerFactory.getLogger(GalleryImageCleanup.class);

    private final WorkspaceImageStorage images;

    public GalleryImageCleanup(WorkspaceImageStorage images) {
        this.images = images;
    }

    @TransactionalEventListener
    public void deleteAfterCommit(GalleryService.DeleteGalleryImage event) {
        try {
            images.delete(event.key());
        } catch (IOException error) {
            LOGGER.error("Could not remove stored product gallery image {}", event.key(), error);
        }
    }
}
