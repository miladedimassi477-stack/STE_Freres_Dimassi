package com.stedimassi.workspace.purchases;

import java.io.IOException;
import java.nio.file.Path;

import com.stedimassi.workspace.files.WorkspaceImageStorage;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

@Component
public class PurchaseImageStorage {
    private final WorkspaceImageStorage images;

    public PurchaseImageStorage(WorkspaceImageStorage images) {
        this.images = images;
    }

    public String store(MultipartFile image) throws IOException {
        return images.store(image);
    }

    public Path resolve(String key) {
        return images.resolve(key);
    }

    public void delete(String key) throws IOException {
        images.delete(key);
    }

    public String contentType(String key) {
        return images.contentType(key);
    }
}
