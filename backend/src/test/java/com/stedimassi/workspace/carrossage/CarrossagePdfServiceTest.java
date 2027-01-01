package com.stedimassi.workspace.carrossage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import javax.imageio.ImageIO;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.junit.jupiter.api.Test;

class CarrossagePdfServiceTest {
    private static final float RENDER_DPI = 300f;
    private static final String TEMPLATE = "/templates/Annexe_B_certificat_montage_vierge.pdf";
    private static final String THIRD_PAGE_TEMPLATE = "/templates/Carrossage_page_3.pdf";

    private final CarrossagePdfService service = new CarrossagePdfService();

    @Test
    void emptyValuesRenderPixelIdenticallyToTheReferenceAt300Dpi() throws Exception {
        byte[] generated = service.generate(Map.of());
        BufferedImage[] originalPages = renderReferencePages();
        BufferedImage[] generatedPages = render(generated);

        assertEquals(3, originalPages.length);
        assertEquals(originalPages.length, generatedPages.length);
        try (PDDocument generatedDocument = Loader.loadPDF(generated)) {
            assertEquals(3, generatedDocument.getNumberOfPages());
            for (var page : generatedDocument.getPages()) {
                assertEquals(PDRectangle.A4.getWidth(), page.getMediaBox().getWidth(), 0.1f);
                assertEquals(PDRectangle.A4.getHeight(), page.getMediaBox().getHeight(), 0.1f);
                assertEquals(PDRectangle.A4.getWidth(), page.getCropBox().getWidth(), 0.1f);
                assertEquals(PDRectangle.A4.getHeight(), page.getCropBox().getHeight(), 0.1f);
                assertEquals(0, page.getRotation());
            }
        }
        for (int page = 0; page < originalPages.length; page++) {
            assertPixelsEqual(originalPages[page], generatedPages[page], page + 1);
        }
    }

    @Test
    void filledValuesOnlyChangePixelsInsideMappedFieldAreas() throws Exception {
        Map<String, String> values = sampleValues();
        byte[] generated = service.generate(values);
        BufferedImage[] originalPages = renderReferencePages();
        BufferedImage[] generatedPages = render(generated);

        for (int pageIndex = 0; pageIndex < originalPages.length; pageIndex++) {
            long differences = assertDifferencesInsideFields(
                    originalPages[pageIndex],
                    generatedPages[pageIndex],
                    pageIndex + 1
            );
            assertTrue(differences > 0, "Expected stamped text on page " + (pageIndex + 1));
        }
        writePreviewPages(generatedPages, "carrossage-filled-page-");
    }

    @Test
    void calibrationPdfLabelsEveryMappedFieldAndOnlyChangesFieldPixels() throws Exception {
        Map<String, String> calibrationValues = service.calibrationValues();
        Set<String> expectedKeys = CarrossagePdfLayout.FIELDS.stream()
                .map(CarrossagePdfLayout.Field::valueKey)
                .collect(Collectors.toSet());
        assertEquals(expectedKeys, calibrationValues.keySet());
        calibrationValues.forEach((key, value) -> assertEquals(key, value));

        BufferedImage[] originalPages = renderReferencePages();
        BufferedImage[] calibrationPages = render(service.generateCalibration());
        assertEquals(3, calibrationPages.length);
        for (int pageIndex = 0; pageIndex < calibrationPages.length; pageIndex++) {
            long differences = assertDifferencesInsideFields(
                    originalPages[pageIndex],
                    calibrationPages[pageIndex],
                    pageIndex + 1
            );
            assertTrue(differences > 0, "Expected calibration labels on page " + (pageIndex + 1));
        }
        writePreviewPages(calibrationPages, "carrossage-calibration-page-");
    }

    @Test
    void layoutMapsEveryValueSourceAndBothPageTwoFractions() {
        Set<String> sources = CarrossagePdfLayout.FIELDS.stream()
                .map(CarrossagePdfLayout.Field::valueKey)
                .collect(Collectors.toSet());
        assertTrue(sources.containsAll(sampleValues().keySet()));
        assertFalse(CarrossagePdfLayout.FIELDS.stream()
                .filter(field -> field.page() == 2)
                .noneMatch(field -> field.valueKey().equals("frontNumerator")));
        assertTrue(CarrossagePdfLayout.FIELDS.stream()
                .anyMatch(field -> field.page() == 2 && field.valueKey().equals("frontDenominator")));
        assertTrue(CarrossagePdfLayout.FIELDS.stream()
                .anyMatch(field -> field.page() == 2 && field.valueKey().equals("rearNumerator")));
        assertTrue(CarrossagePdfLayout.FIELDS.stream()
                .anyMatch(field -> field.page() == 2 && field.valueKey().equals("rearDenominator")));
    }

    private Map<String, String> sampleValues() {
        Map<String, String> values = new HashMap<>();
        for (CarrossagePdfLayout.Field field : CarrossagePdfLayout.FIELDS) {
            values.putIfAbsent(field.valueKey(), "Essai " + field.valueKey());
        }
        values.put("builderName", "STE FRERES DIMASSI - TEST");
        values.put("builderAddress", "Zone Industrielle, Tunis");
        values.put("builderPhone", "+216 71 000 000");
        values.put("ownerName", "شركة النور للتجارة والنقل");
        values.put("bodyType", "Plateau renforcé");
        values.put("genre", "CAMION");
        values.put("brand", "ISUZU");
        values.put("vehicleType", "Camion benne");
        values.put("F", "4,20 m");
        values.put("vehicleIdentity", "MP1FRN8N9RT000001 / Immat. : 12345-A-6");
        values.put("energy", "Diesel");
        values.put("fiscalPower", "12 CV");
        values.put("seats", "3");
        values.put("PTC", "12,000 t");
        values.put("overallLength", "7,10 m");
        values.put("overallWidth", "2,40 m");
        values.put("surface", "14,64 m²");
        values.put("insideLength", "6,10 m");
        values.put("insideWidth", "2,40 m");
        values.put("sideHeight", "0,80 m");
        values.put("Y", "1,55 m");
        values.put("usefulOverhang", "1,50 m");
        values.put("maxOverhang", "1,62 m");
        values.put("PV", "7,000 t");
        values.put("pvFront", "3,000 t");
        values.put("pvRear", "4,000 t");
        values.put("P", "0,225 t");
        values.put("passengerFront", "0,225 t");
        values.put("passengerRear", "0,000 t");
        values.put("Ch", "4,775 t");
        values.put("FminusY", "2,65 m");
        values.put("frontNumerator", "1,55");
        values.put("frontDenominator", "4,20");
        values.put("ChFront", "1,763 t");
        values.put("rearNumerator", "2,65");
        values.put("rearDenominator", "4,20");
        values.put("ChRear", "3,012 t");
        values.put("PTFront", "4,988 t");
        values.put("PTRear", "7,012 t");
        values.put("allowedFront", "5,000 t");
        values.put("allowedRear", "8,000 t");
        values.put("articles", "Contrôle du montage et des fixations effectué.");
        values.put("place", "Tunis");
        values.put("documentDate", "01/01/2027");
        return values;
    }

    private byte[] resourceBytes(String path) throws Exception {
        try (InputStream input = getClass().getResourceAsStream(path)) {
            if (input == null) throw new IllegalStateException("Missing test PDF resource " + path);
            return input.readAllBytes();
        }
    }

    private BufferedImage[] render(byte[] pdfBytes) throws Exception {
        try (PDDocument document = Loader.loadPDF(pdfBytes)) {
            PDFRenderer renderer = new PDFRenderer(document);
            BufferedImage[] images = new BufferedImage[document.getNumberOfPages()];
            for (int page = 0; page < images.length; page++) {
                images[page] = renderer.renderImageWithDPI(page, RENDER_DPI, ImageType.RGB);
            }
            return images;
        }
    }

    private BufferedImage[] renderReferencePages() throws Exception {
        BufferedImage[] firstPages = render(resourceBytes(TEMPLATE));
        BufferedImage[] suppliedThirdPage = renderA4Page(resourceBytes(THIRD_PAGE_TEMPLATE));
        assertEquals(1, suppliedThirdPage.length);
        return new BufferedImage[] { firstPages[0], firstPages[1], suppliedThirdPage[0] };
    }

    private BufferedImage[] renderA4Page(byte[] pdfBytes) throws Exception {
        try (PDDocument document = Loader.loadPDF(pdfBytes);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            assertEquals(1, document.getNumberOfPages());
            var page = document.getPage(0);
            page.setMediaBox(PDRectangle.A4);
            page.setCropBox(PDRectangle.A4);
            document.save(output);
            return render(output.toByteArray());
        }
    }

    private void assertPixelsEqual(BufferedImage expected, BufferedImage actual, int page) {
        assertEquals(expected.getWidth(), actual.getWidth(), "Page " + page + " width differs");
        assertEquals(expected.getHeight(), actual.getHeight(), "Page " + page + " height differs");
        for (int y = 0; y < expected.getHeight(); y++) {
            for (int x = 0; x < expected.getWidth(); x++) {
                assertEquals(
                        expected.getRGB(x, y),
                        actual.getRGB(x, y),
                        "Unexpected blank-field pixel difference on page " + page + " at " + x + "," + y
                );
            }
        }
    }

    private long assertDifferencesInsideFields(BufferedImage expected, BufferedImage actual, int page) {
        assertEquals(expected.getWidth(), actual.getWidth(), "Page " + page + " width differs");
        assertEquals(expected.getHeight(), actual.getHeight(), "Page " + page + " height differs");
        boolean[] allowed = allowedFieldPixels(expected, page);
        long differences = 0;
        for (int y = 0; y < expected.getHeight(); y++) {
            for (int x = 0; x < expected.getWidth(); x++) {
                if (expected.getRGB(x, y) != actual.getRGB(x, y)) {
                    int index = y * expected.getWidth() + x;
                    assertTrue(allowed[index], "Difference outside field area on page " + page + " at " + x + "," + y);
                    differences++;
                }
            }
        }
        return differences;
    }

    private boolean[] allowedFieldPixels(BufferedImage image, int page) {
        boolean[] allowed = new boolean[image.getWidth() * image.getHeight()];
        String referencePath = page == 3 ? THIRD_PAGE_TEMPLATE : TEMPLATE;
        int referencePage = page == 3 ? 0 : page - 1;
        try (PDDocument document = Loader.loadPDF(resourceBytes(referencePath))) {
            var reference = document.getPage(referencePage);
            if (page == 3) {
                reference.setMediaBox(PDRectangle.A4);
                reference.setCropBox(PDRectangle.A4);
            }
            var box = reference.getCropBox();
            float scaleX = box.getWidth() / CarrossagePdfLayout.VIEWBOX_WIDTH;
            float scaleY = box.getHeight() / CarrossagePdfLayout.VIEWBOX_HEIGHT;
            for (CarrossagePdfLayout.Field field : CarrossagePdfLayout.FIELDS) {
                if (field.page() != page) continue;
                int left = Math.max(0, (int) Math.floor(field.x() * scaleX * RENDER_DPI / 72f) - 2);
                int right = Math.min(image.getWidth(), (int) Math.ceil(
                        (field.x() + field.maxWidth()) * scaleX * RENDER_DPI / 72f
                ) + 2);
                int top = Math.max(0, (int) Math.floor(
                        (field.y() - field.fontSize() * 2f - 3f) * scaleY * RENDER_DPI / 72f
                ) - 2);
                int bottom = Math.min(image.getHeight(), (int) Math.ceil(
                        (field.y() + 3f) * scaleY * RENDER_DPI / 72f
                ) + 2);
                for (int y = top; y < bottom; y++) {
                    int start = y * image.getWidth() + left;
                    java.util.Arrays.fill(allowed, start, y * image.getWidth() + right, true);
                }
            }
        } catch (Exception error) {
            throw new IllegalStateException("Could not measure the allowed field pixels.", error);
        }
        return allowed;
    }

    private void writePreviewPages(BufferedImage[] images, String filePrefix) throws Exception {
        String previewDirectory = System.getProperty("carrossage.preview.dir");
        if (previewDirectory == null || previewDirectory.isBlank()) return;
        Path directory = Path.of(previewDirectory);
        Files.createDirectories(directory);
        for (int page = 0; page < images.length; page++) {
            try (ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                ImageIO.write(images[page], "png", bytes);
                Files.write(directory.resolve(filePrefix + (page + 1) + ".png"), bytes.toByteArray());
            }
        }
    }
}
