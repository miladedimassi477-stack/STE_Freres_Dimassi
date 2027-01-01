package com.stedimassi.workspace.carrossage;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontFormatException;
import java.awt.Shape;
import java.awt.font.FontRenderContext;
import java.awt.font.TextLayout;
import java.awt.geom.AffineTransform;
import java.awt.geom.PathIterator;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import com.stedimassi.workspace.carrossage.CarrossagePdfLayout.Alignment;
import com.stedimassi.workspace.carrossage.CarrossagePdfLayout.Field;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

@Service
public class CarrossagePdfService {
    private static final String TEMPLATE_PATH = "templates/Annexe_B_certificat_montage_vierge.pdf";
    private static final String THIRD_PAGE_TEMPLATE_PATH = "templates/Carrossage_page_3.pdf";
    private static final String FONT_PATH = "fonts/FreeSerif.ttf";
    private static final Set<String> VALUE_KEYS = CarrossagePdfLayout.FIELDS.stream()
            .map(Field::valueKey)
            .collect(java.util.stream.Collectors.toUnmodifiableSet());
    private static final float MIN_FONT_SIZE = 3.5f;
    private static final FontRenderContext FONT_RENDER_CONTEXT =
            new FontRenderContext(new AffineTransform(), true, true);
    private final Font stampFont;

    public CarrossagePdfService() {
        try (InputStream fontInput = new ClassPathResource(FONT_PATH).getInputStream()) {
            stampFont = Font.createFont(Font.TRUETYPE_FONT, fontInput);
        } catch (IOException | FontFormatException error) {
            throw new IllegalStateException("Could not load the Carrossage PDF stamping font.", error);
        }
    }

    public byte[] generate(Map<String, String> values) {
        if (values == null) {
            throw new IllegalArgumentException("Carrossage PDF values are required.");
        }
        Set<String> unknownValues = new HashSet<>(values.keySet());
        unknownValues.removeAll(VALUE_KEYS);
        if (!unknownValues.isEmpty()) {
            throw new IllegalArgumentException("Unknown Carrossage PDF value keys: " + unknownValues);
        }
        values.forEach((key, value) -> {
            if (value != null && value.length() > 2000) {
                throw new IllegalArgumentException("Carrossage PDF values cannot exceed 2000 characters.");
            }
        });

        try {
            byte[] template = readResource(TEMPLATE_PATH);
            byte[] thirdPageTemplate = readResource(THIRD_PAGE_TEMPLATE_PATH);
            try (PDDocument document = Loader.loadPDF(template);
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                if (document.getNumberOfPages() != 3) {
                    throw new IllegalStateException("The Carrossage reference PDF must contain exactly three pages.");
                }
                replaceThirdPage(document, thirdPageTemplate);
                for (Field field : CarrossagePdfLayout.FIELDS) {
                    String value = normalize(values.get(field.valueKey()));
                    if (!value.isEmpty()) {
                        stamp(document, document.getPage(field.page() - 1), field, value);
                    }
                }
                document.save(output);
                return output.toByteArray();
            }
        } catch (IOException error) {
            throw new IllegalStateException("Could not generate the Carrossage PDF from its reference template.", error);
        }
    }

    private void replaceThirdPage(PDDocument document, byte[] thirdPageTemplate) throws IOException {
        try (PDDocument suppliedPage = Loader.loadPDF(thirdPageTemplate)) {
            if (suppliedPage.getNumberOfPages() != 1) {
                throw new IllegalStateException("The supplied Carrossage page 3 PDF must contain exactly one page.");
            }
            PDPage importedPage = document.importPage(suppliedPage.getPage(0));
            importedPage.setMediaBox(PDRectangle.A4);
            importedPage.setCropBox(PDRectangle.A4);
            document.removePage(2);
        }
    }

    public byte[] generateCalibration() {
        return generate(calibrationValues());
    }

    Map<String, String> calibrationValues() {
        Map<String, String> values = new java.util.LinkedHashMap<>();
        for (Field field : CarrossagePdfLayout.FIELDS) {
            values.putIfAbsent(field.valueKey(), field.valueKey());
        }
        return Map.copyOf(values);
    }

    private byte[] readResource(String path) throws IOException {
        try (InputStream input = new ClassPathResource(path).getInputStream()) {
            return input.readAllBytes();
        }
    }

    private void stamp(PDDocument document, PDPage page, Field field, String value) throws IOException {
        PDRectangle box = page.getCropBox();
        float scaleX = box.getWidth() / CarrossagePdfLayout.VIEWBOX_WIDTH;
        float scaleY = box.getHeight() / CarrossagePdfLayout.VIEWBOX_HEIGHT;
        float x = box.getLowerLeftX() + field.x() * scaleX;
        float baseline = box.getUpperRightY() - field.y() * scaleY;
        float maxWidth = field.maxWidth() * scaleX;
        TextLayout layout = fitLayout(value, maxWidth, field.fontSize() * scaleY);
        float measuredWidth = layout.getAdvance();
        float horizontalScale = measuredWidth <= maxWidth ? 100f : maxWidth / measuredWidth * 100f;
        float renderedWidth = measuredWidth * horizontalScale / 100f;
        float textX = switch (field.alignment()) {
            case CENTER -> x + (maxWidth - renderedWidth) / 2f;
            case END -> x + maxWidth - renderedWidth;
            case START -> layout.isLeftToRight() ? x : x + maxWidth - renderedWidth;
        };

        try (PDPageContentStream content = new PDPageContentStream(
                document,
                page,
                page.getContents() == null
                        ? PDPageContentStream.AppendMode.OVERWRITE
                        : PDPageContentStream.AppendMode.APPEND,
                true,
                true
        )) {
            content.setNonStrokingColor(Color.BLACK);
            AffineTransform transform = new AffineTransform();
            transform.translate(textX, baseline);
            transform.scale(horizontalScale / 100f, -1f);
            drawOutline(content, layout.getOutline(transform));
        }
    }

    private TextLayout fitLayout(String text, float maxWidth, float requestedSize) {
        int unsupportedIndex = stampFont.canDisplayUpTo(text);
        if (unsupportedIndex >= 0) {
            int codePoint = text.codePointAt(unsupportedIndex);
            throw new IllegalArgumentException(
                    "The Carrossage PDF font does not support U+" + String.format("%04X", codePoint) + "."
            );
        }
        float size = requestedSize;
        TextLayout layout = new TextLayout(
                text,
                stampFont.deriveFont(Font.BOLD, size),
                FONT_RENDER_CONTEXT
        );
        while (size > MIN_FONT_SIZE && layout.getAdvance() > maxWidth) {
            size = Math.max(MIN_FONT_SIZE, size - 0.25f);
            layout = new TextLayout(
                    text,
                    stampFont.deriveFont(Font.BOLD, size),
                    FONT_RENDER_CONTEXT
            );
        }
        return layout;
    }

    private void drawOutline(PDPageContentStream content, Shape outline) throws IOException {
        PathIterator iterator = outline.getPathIterator(null);
        float[] coordinates = new float[6];
        float currentX = 0;
        float currentY = 0;
        float startX = 0;
        float startY = 0;
        while (!iterator.isDone()) {
            switch (iterator.currentSegment(coordinates)) {
                case PathIterator.SEG_MOVETO -> {
                    currentX = coordinates[0];
                    currentY = coordinates[1];
                    startX = currentX;
                    startY = currentY;
                    content.moveTo(currentX, currentY);
                }
                case PathIterator.SEG_LINETO -> {
                    currentX = coordinates[0];
                    currentY = coordinates[1];
                    content.lineTo(currentX, currentY);
                }
                case PathIterator.SEG_QUADTO -> {
                    float controlX = coordinates[0];
                    float controlY = coordinates[1];
                    float endX = coordinates[2];
                    float endY = coordinates[3];
                    content.curveTo(
                            currentX + (controlX - currentX) * 2f / 3f,
                            currentY + (controlY - currentY) * 2f / 3f,
                            endX + (controlX - endX) * 2f / 3f,
                            endY + (controlY - endY) * 2f / 3f,
                            endX,
                            endY
                    );
                    currentX = endX;
                    currentY = endY;
                }
                case PathIterator.SEG_CUBICTO -> {
                    content.curveTo(
                            coordinates[0],
                            coordinates[1],
                            coordinates[2],
                            coordinates[3],
                            coordinates[4],
                            coordinates[5]
                    );
                    currentX = coordinates[4];
                    currentY = coordinates[5];
                }
                case PathIterator.SEG_CLOSE -> {
                    content.closePath();
                    currentX = startX;
                    currentY = startY;
                }
                default -> throw new IllegalStateException("Unsupported Carrossage font outline segment.");
            }
            iterator.next();
        }
        content.fill();
    }

    private String normalize(String value) {
        return value == null ? "" : value.replaceAll("\\s+", " ").trim();
    }
}
