package com.stedimassi.workspace.purchases;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Iterator;
import java.util.Locale;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Component
public class PurchaseImageStorage {
    private static final long MAX_BYTES = 10 * 1024 * 1024;
    private static final long MAX_PIXELS = 40_000_000L;

    private final Path root;

    public PurchaseImageStorage(@Value("${app.upload.directory:uploads}") String directory) {
        this.root = Paths.get(directory).toAbsolutePath().normalize();
    }

    public String store(MultipartFile image) throws IOException {
        if (image == null || image.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une photo de facture est obligatoire.");
        }
        if (image.getSize() > MAX_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "La photo ne doit pas dépasser 10 Mo.");
        }

        String extension = validateImage(image);
        String key = UUID.randomUUID() + extension;
        Files.createDirectories(root);
        Path destination = resolve(key);
        try (InputStream input = image.getInputStream()) {
            Files.copy(input, destination);
        } catch (IOException error) {
            try {
                Files.deleteIfExists(destination);
            } catch (IOException cleanupError) {
                error.addSuppressed(cleanupError);
            }
            throw error;
        }
        return key;
    }

    public Path resolve(String key) {
        if (key == null || !key.matches("[0-9a-fA-F-]{36}\\.(jpg|png)")) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "La photo est introuvable.");
        }
        Path resolved = root.resolve(key).normalize();
        if (!resolved.getParent().equals(root)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "La photo est introuvable.");
        }
        return resolved;
    }

    public void delete(String key) throws IOException {
        Files.deleteIfExists(resolve(key));
    }

    private String validateImage(MultipartFile image) throws IOException {
        try (InputStream input = image.getInputStream();
             ImageInputStream imageInput = ImageIO.createImageInputStream(input)) {
            if (imageInput == null) {
                throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Format de photo non pris en charge.");
            }
            Iterator<ImageReader> readers = ImageIO.getImageReaders(imageInput);
            if (!readers.hasNext()) {
                throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Format de photo non pris en charge.");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(imageInput, true, true);
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                if (!format.equals("jpeg") && !format.equals("jpg") && !format.equals("png")) {
                    throw new ResponseStatusException(
                            HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                            "Choisissez une image JPG ou PNG."
                    );
                }
                long pixels = (long) reader.getWidth(0) * reader.getHeight(0);
                if (pixels <= 0 || pixels > MAX_PIXELS) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "La résolution de la photo est trop élevée."
                    );
                }
                if (reader.read(0) == null) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La photo est illisible.");
                }
                return format.equals("png") ? ".png" : ".jpg";
            } finally {
                reader.dispose();
            }
        }
    }
}
