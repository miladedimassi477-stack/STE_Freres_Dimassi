package com.stedimassi.workspace.carrossage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import javax.imageio.ImageIO;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.junit.jupiter.api.Test;

class CarrossagePdfServiceTest {
    @Test
    void rendersExactlyThreeStampedTemplatePages() throws Exception {
        CarrossagePdfService service = new CarrossagePdfService(new ObjectMapper());
        Map<String, Object> fields = sampleFields();

        byte[] pdf = service.render(fields);
        Path preview = Path.of("target", "carrossage-preview.pdf");
        Files.write(preview, pdf);
        try (var document = Loader.loadPDF(pdf)) {
            assertEquals(3, document.getNumberOfPages());
            assertEquals(595.2756f, document.getPage(0).getMediaBox().getWidth(), 0.01f);
            assertEquals(841.8898f, document.getPage(0).getMediaBox().getHeight(), 0.01f);
            PDFRenderer renderer = new PDFRenderer(document);
            Path previewDir = Path.of("target", "carrossage-preview");
            Files.createDirectories(previewDir);
            for (int page = 0; page < document.getNumberOfPages(); page++) {
                ImageIO.write(
                        renderer.renderImageWithDPI(page, 300, ImageType.RGB),
                        "png",
                        previewDir.resolve("page-" + (page + 1) + ".png").toFile()
                );
            }
        }
        assertNotEquals(0, pdf.length);
    }

    @Test
    void blankStampRendersNoText() throws Exception {
        CarrossagePdfService service = new CarrossagePdfService(new ObjectMapper());
        byte[] pdf = service.render(new HashMap<>());
        try (var stamped = Loader.loadPDF(pdf);
             var template = Loader.loadPDF(
                     Path.of("src", "main", "resources", "templates",
                             "Annexe_B_certificat_montage_vierge.pdf").toFile());
             var thirdPageTemplate = Loader.loadPDF(
                     Path.of("src", "main", "resources", "templates",
                             "Carrossage_page_3.pdf").toFile())) {
            assertEquals(3, stamped.getNumberOfPages());
            thirdPageTemplate.getPage(0).setMediaBox(org.apache.pdfbox.pdmodel.common.PDRectangle.A4);
            thirdPageTemplate.getPage(0).setCropBox(org.apache.pdfbox.pdmodel.common.PDRectangle.A4);
            PDFRenderer templateRenderer = new PDFRenderer(template);
            PDFRenderer thirdPageRenderer = new PDFRenderer(thirdPageTemplate);
            PDFRenderer stampedRenderer = new PDFRenderer(stamped);
            for (int page = 0; page < 3; page++) {
                var expected = page == 2
                        ? thirdPageRenderer.renderImageWithDPI(0, 300, ImageType.RGB)
                        : templateRenderer.renderImageWithDPI(page, 300, ImageType.RGB);
                var actual = stampedRenderer.renderImageWithDPI(page, 300, ImageType.RGB);
                assertEquals(expected.getWidth(), actual.getWidth(), "blank page " + (page + 1) + " width");
                assertEquals(expected.getHeight(), actual.getHeight(), "blank page " + (page + 1) + " height");
                int differences = 0;
                int minX = expected.getWidth();
                int minY = expected.getHeight();
                int maxX = -1;
                int maxY = -1;
                for (int y = 0; y < expected.getHeight(); y++) {
                    for (int x = 0; x < expected.getWidth(); x++) {
                        if (expected.getRGB(x, y) != actual.getRGB(x, y)) {
                            differences++;
                            minX = Math.min(minX, x);
                            minY = Math.min(minY, y);
                            maxX = Math.max(maxX, x);
                            maxY = Math.max(maxY, y);
                        }
                    }
                }
                System.out.printf(
                        "blank page %d differences=%d bounds=(%d,%d)-(%d,%d)%n",
                        page + 1, differences, minX, minY, maxX, maxY
                );
                assertEquals(0, differences, "blank page " + (page + 1) + " has stamped pixels");
            }
        }
    }

    private static Map<String, Object> sampleFields() {
        return Map.ofEntries(
                Map.entry("builderName", "STE FRERES DIMASSI"),
                Map.entry("builderAddress", "Zone industrielle"),
                Map.entry("ownerName", "شركة النور للنقل"),
                Map.entry("bodyType", "Plateau"),
                Map.entry("genre", "CAMION"),
                Map.entry("brand", "ISUZU"),
                Map.entry("vehicleType", "Camion"),
                Map.entry("vin", "MP1FRN8N9RT000001"),
                Map.entry("energy", "Diesel"),
                Map.entry("fiscalPower", "12"),
                Map.entry("seats", "2"),
                Map.entry("cabType", "avancée"),
                Map.entry("F", "5.85"),
                Map.entry("overallLength", "8"),
                Map.entry("overallWidth", "2.50"),
                Map.entry("insideLength", "7.50"),
                Map.entry("insideWidth", "2.40"),
                Map.entry("sideHeight", "0.80"),
                Map.entry("X", "2.58"),
                Map.entry("yOverride", ""),
                Map.entry("maxOverhangIncrement", "0.12"),
                Map.entry("PTC", "18"),
                Map.entry("pvFront", "4.620"),
                Map.entry("pvRear", "4.200"),
                Map.entry("allowedFront", "7"),
                Map.entry("allowedRear", "12"),
                Map.entry("articles", "Contrôle du montage"),
                Map.entry("place", "Tunis"),
                Map.entry("documentDate", "2027-01-02")
        );
    }
}
