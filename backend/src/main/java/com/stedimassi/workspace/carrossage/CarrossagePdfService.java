package com.stedimassi.workspace.carrossage;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.graphics.state.RenderingMode;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CarrossagePdfService {
    private static final String THIRD_PAGE_TEMPLATE_PATH = "templates/Carrossage_page_3.pdf";
    private static final float BASE_FONT_SIZE = 9.5f;
    private static final float TEXT_STROKE_WIDTH = 0.2f;

    private final ObjectMapper objectMapper;

    public CarrossagePdfService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public byte[] render(Map<String, Object> fields) {
        byte[] templateBytes;
        try (InputStream template = new ClassPathResource(
                "templates/Annexe_B_certificat_montage_vierge.pdf").getInputStream()) {
            templateBytes = template.readAllBytes();
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Unable to load the carrossage template.", exception);
        }

        try (PDDocument document = Loader.loadPDF(templateBytes)) {
            if (document.getNumberOfPages() != 3) {
                throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                        "The carrossage template must contain exactly three pages.");
            }
            replaceThirdPage(document);

            JsonNode layout = objectMapper.readTree(
                    new ClassPathResource("carrossage_fields.json").getInputStream());
            PDFont latinFont;
            PDFont arabicFont;
            try (
                    InputStream arabicStream = new ClassPathResource(
                            "fonts/NotoSansArabic-Variable.ttf").getInputStream()
            ) {
                arabicFont = PDType0Font.load(document, arabicStream, true);
            }
            try (
                    InputStream latinStream = new ClassPathResource(
                            "fonts/FreeSerif.ttf").getInputStream()
            ) {
                latinFont = PDType0Font.load(document, latinStream, true);
            }

            Map<String, String> values = printValues(fields);
            JsonNode fieldLayout = layout.path("fields");
            if (Boolean.parseBoolean(String.valueOf(fields.get("calibration")))) {
                for (var entry : fieldLayout.properties()) {
                    values.put(entry.getKey(), entry.getKey());
                }
            }
            for (int pageIndex = 0; pageIndex < document.getNumberOfPages(); pageIndex++) {
                try (PDPageContentStream stream = new PDPageContentStream(
                        document,
                        document.getPage(pageIndex),
                        PDPageContentStream.AppendMode.APPEND,
                        true,
                        true
                )) {
                    for (var entry : fieldLayout.properties()) {
                        if (entry.getValue().path("page").asInt() != pageIndex + 1) continue;
                        String name = entry.getKey();
                        JsonNode position = entry.getValue();
                        String value = values.getOrDefault(name, "");
                        if (value.isBlank()) continue;

                        boolean arabic = containsArabic(value);
                        PDFont font = arabic ? arabicFont : latinFont;
                        String rendered = arabic ? shapeArabic(value) : value;
                        float width = position.path("w").floatValue();
                        float fontSize = fittedFontSize(font, rendered, width, BASE_FONT_SIZE);
                        float x = position.path("x").floatValue();
                        float y = document.getPage(pageIndex).getMediaBox().getHeight()
                                - position.path("y").floatValue();
                        float textWidth = fontSize / 1000f * font.getStringWidth(rendered);

                        stream.beginText();
                        stream.setFont(font, fontSize);
                        stream.setNonStrokingColor(java.awt.Color.BLACK);
                        stream.setStrokingColor(java.awt.Color.BLACK);
                        stream.setLineWidth(TEXT_STROKE_WIDTH);
                        stream.setRenderingMode(RenderingMode.FILL_STROKE);
                        if (arabic) {
                            stream.newLineAtOffset(Math.max(x, x + width - textWidth), y);
                        } else {
                            stream.newLineAtOffset(x, y);
                        }
                        stream.showText(rendered);
                        stream.endText();
                    }
                }
            }

            try (ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                document.save(output);
                return output.toByteArray();
            }
        } catch (IOException exception) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Unable to render the carrossage certificate.",
                    exception
            );
        }
    }

    private void replaceThirdPage(PDDocument document) throws IOException {
        try (InputStream template = new ClassPathResource(THIRD_PAGE_TEMPLATE_PATH).getInputStream();
             PDDocument suppliedPage = Loader.loadPDF(template.readAllBytes())) {
            if (suppliedPage.getNumberOfPages() != 1) {
                throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                        "The supplied Carrossage page 3 template must contain exactly one page.");
            }
            PDPage importedPage = document.importPage(suppliedPage.getPage(0));
            importedPage.setMediaBox(PDRectangle.A4);
            importedPage.setCropBox(PDRectangle.A4);
            document.removePage(2);
        }
    }

    private float fittedFontSize(PDFont font, String value, float maxWidth, float initialSize)
            throws IOException {
        float size = initialSize;
        float textWidth = size / 1000f * font.getStringWidth(value);
        if (textWidth <= maxWidth) return size;
        return Math.max(1f, initialSize * maxWidth / textWidth);
    }

    private Map<String, String> printValues(Map<String, Object> fields) {
        Map<String, String> values = new LinkedHashMap<>();
        String builderName = text(fields, "builderName");
        put(values, "carrossier_nom", builderName);
        put(values, "carrossier_adresse", text(fields, "builderAddress"));
        put(values, "proprietaire", text(fields, "ownerName"));
        put(values, "carrosserie", text(fields, "bodyType"));
        put(values, "genre", text(fields, "genre"));
        put(values, "marque", text(fields, "brand"));
        put(values, "type", text(fields, "vehicleType"));
        put(values, "empattement", length(fields, "F"));
        put(values, "vin", text(fields, "vin"));
        put(values, "energie", text(fields, "energy"));
        put(values, "puissance", text(fields, "fiscalPower"));
        put(values, "places", text(fields, "seats"));
        put(values, "ptc_veh", weight(fields, "PTC"));

        put(values, "L", length(fields, "overallLength"));
        put(values, "l", length(fields, "overallWidth"));
        put(values, "T", length(fields, "insideLength"));
        put(values, "l_utile", length(fields, "insideWidth"));
        put(values, "S", length(fields, "sideHeight"));

        double length = number(fields, "overallLength");
        double width = number(fields, "overallWidth");
        double T = number(fields, "insideLength");
        double X = number(fields, "X");
        double F = number(fields, "F");
        double ptc = number(fields, "PTC");
        double pvAv = number(fields, "pvFront");
        double pvAr = number(fields, "pvRear");
        double seats = number(fields, "seats");
        double yOverride = number(fields, "yOverride");
        double increment = number(fields, "maxOverhangIncrement");
        if (Double.isNaN(increment)) increment = 0.12;

        double surface = valid(length) && valid(width) ? length * width : Double.NaN;
        double Y = valid(yOverride) ? yOverride : (valid(T) && valid(X) ? T / 2 - X : Double.NaN);
        double useful = valid(T) && valid(Y) ? T / 2 - Y : Double.NaN;
        double maxOverhang = valid(X) ? X + increment : Double.NaN;
        double FminusY = valid(F) && valid(Y) ? F - Y : Double.NaN;
        double PV = valid(pvAv) && valid(pvAr) ? pvAv + pvAr : Double.NaN;
        double P = valid(seats) ? seats * 0.075 : Double.NaN;
        boolean advancedCab = "avancée".equalsIgnoreCase(text(fields, "cabType"));
        double PAv = valid(P) ? (advancedCab ? P : P * 2 / 3) : Double.NaN;
        double PAr = valid(P) ? (advancedCab ? 0 : P / 3) : Double.NaN;
        double Ch = valid(ptc) && valid(PV) && valid(P) ? ptc - PV - P : Double.NaN;
        double ChAv = valid(Ch) && valid(Y) && valid(F) && F != 0 ? Ch * Y / F : Double.NaN;
        double ChAr = valid(ChAv) ? Ch - ChAv : Double.NaN;
        double PTAv = valid(pvAv) && valid(PAv) && valid(ChAv) ? pvAv + PAv + ChAv : Double.NaN;
        double PTAr = valid(pvAr) && valid(PAr) && valid(ChAr) ? pvAr + PAr + ChAr : Double.NaN;

        put(values, "surface", surface(surface));
        put(values, "Y", length(Y));
        put(values, "paf_utile", length(useful));
        put(values, "paf_max", length(maxOverhang));
        put(values, "ptc", weight(ptc));
        put(values, "pv", weight(PV));
        put(values, "pv_av", weight(pvAv));
        put(values, "pv_ar", weight(pvAr));
        put(values, "P", weight(P));
        put(values, "P_av", weight(PAv));
        put(values, "P_ar", weight(PAr));
        put(values, "Ch", weight(Ch));

        put(values, "p2_F", length(F));
        put(values, "p2_Y", length(Y));
        put(values, "p2_paf", length(useful));
        put(values, "p2_T", length(T));
        put(values, "p2_F_Y", length(FminusY));
        put(values, "av_pv", weight(pvAv));
        put(values, "av_P", weight(PAv));
        put(values, "av_Ch", weight(ChAv));
        put(values, "av_PT", weight(PTAv));
        put(values, "av_max", weight(fields, "allowedFront"));
        put(values, "ar_pv", weight(pvAr));
        put(values, "ar_P", weight(PAr));
        put(values, "ar_Ch", weight(ChAr));
        put(values, "ar_PT", weight(PTAr));
        put(values, "ar_max", weight(fields, "allowedRear"));

        put(values, "fait_a", text(fields, "place"));
        String date = text(fields, "documentDate");
        if (!date.isBlank()) {
            try {
                date = LocalDate.parse(date).format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
            } catch (Exception ignored) {
            }
        }
        put(values, "date", date);
        put(values, "frac_av_Ch", weight(Ch));
        put(values, "frac_av_num", length(Y));
        put(values, "frac_av_den", length(F));
        put(values, "frac_av_res", weight(ChAv));
        put(values, "frac_ar_Ch", weight(Ch));
        put(values, "frac_ar_num", length(FminusY));
        put(values, "frac_ar_den", length(F));
        put(values, "frac_ar_res", weight(ChAr));
        put(values, "articles", text(fields, "articles"));
        return values;
    }

    private static boolean valid(double value) {
        return !Double.isNaN(value) && Double.isFinite(value);
    }

    private static double number(Map<String, Object> fields, String name) {
        Object value = fields.get(name);
        if (value == null) return Double.NaN;
        try {
            return Double.parseDouble(String.valueOf(value).trim().replace(',', '.'));
        } catch (Exception exception) {
            return Double.NaN;
        }
    }

    private static String text(Map<String, Object> fields, String name) {
        Object value = fields.get(name);
        return value == null ? "" : String.valueOf(value).trim().replaceAll("\\s+", " ");
    }

    private static String text(Map<String, Object> fields, String name, String defaultValue) {
        String value = text(fields, name);
        return value.isBlank() ? defaultValue : value;
    }

    private static void put(Map<String, String> values, String name, String value) {
        values.put(name, value == null ? "" : value);
    }

    private static String length(Map<String, Object> fields, String name) {
        return formatted(number(fields, name), 2);
    }

    private static String weight(Map<String, Object> fields, String name) {
        return formatted(number(fields, name), 3);
    }

    private static String length(double value) {
        return formatted(value, 2);
    }

    private static String weight(double value) {
        return formatted(value, 3);
    }

    private static String surface(double value) {
        return formatted(value, 2);
    }

    private static String formatted(double value, int places) {
        if (!valid(value)) return "";
        return BigDecimal.valueOf(value).setScale(places, RoundingMode.HALF_UP)
                .toPlainString();
    }

    private static boolean containsArabic(String value) {
        return value.codePoints().anyMatch(codePoint ->
                (codePoint >= 0x0600 && codePoint <= 0x06ff)
                        || (codePoint >= 0x0750 && codePoint <= 0x077f)
                        || (codePoint >= 0x08a0 && codePoint <= 0x08ff)
                        || (codePoint >= 0xfb50 && codePoint <= 0xfdff)
                        || (codePoint >= 0xfe70 && codePoint <= 0xfeff));
    }

    private static String shapeArabic(String value) {
        char[] chars = value.toCharArray();
        StringBuilder shaped = new StringBuilder();
        for (int i = 0; i < chars.length; i++) {
            char arabic = chars[i];
            if (arabic < 0x0621 || arabic > 0x064a) {
                shaped.append(arabic);
                continue;
            }
            char previous = i > 0 ? chars[i - 1] : '\0';
            char next = i + 1 < chars.length ? chars[i + 1] : '\0';
            boolean joinsPrevious = joinsPrevious(arabic) && joiningLetter(previous);
            boolean joinsNext = joiningLetter(arabic) && joiningLetter(next);
            shaped.append(arabicPresentation(arabic, joinsNext, joinsPrevious));
        }
        return shaped.reverse().toString();
    }

    private static boolean joiningLetter(char value) {
        if (value == '\0') return false;
        return (value >= 0x0621 && value <= 0x064a)
                && value != 'ا' && value != 'د' && value != 'ذ'
                && value != 'ر' && value != 'ز' && value != 'و';
    }

    private static boolean joinsPrevious(char value) {
        return value != 'ا' && value != 'د' && value != 'ذ'
                && value != 'ر' && value != 'ز' && value != 'و';
    }

    private static char arabicPresentation(char arabic, boolean joinsNext, boolean joinsPrevious) {
        int[] forms = switch (arabic) {
            case 'ا' -> new int[]{0xfe8d, 0xfe8d, 0xfe8e, 0xfe8e};
            case 'ب' -> new int[]{0xfe8f, 0xfe91, 0xfe92, 0xfe90};
            case 'ت' -> new int[]{0xfe95, 0xfe97, 0xfe98, 0xfe96};
            case 'ث' -> new int[]{0xfe99, 0xfe9b, 0xfe9c, 0xfe9a};
            case 'ج' -> new int[]{0xfe9d, 0xfe9f, 0xfea0, 0xfe9e};
            case 'ح' -> new int[]{0xfea1, 0xfea3, 0xfea4, 0xfea2};
            case 'خ' -> new int[]{0xfea5, 0xfea7, 0xfea8, 0xfea6};
            case 'د' -> new int[]{0xfea9, 0xfea9, 0xfeaa, 0xfeaa};
            case 'ذ' -> new int[]{0xfeab, 0xfeab, 0xfeac, 0xfeac};
            case 'ر' -> new int[]{0xfead, 0xfead, 0xfeae, 0xfeae};
            case 'ز' -> new int[]{0xfeaf, 0xfeaf, 0xfeb0, 0xfeb0};
            case 'س' -> new int[]{0xfeb1, 0xfeb3, 0xfeb4, 0xfeb2};
            case 'ش' -> new int[]{0xfeb5, 0xfeb7, 0xfeb8, 0xfeb6};
            case 'ص' -> new int[]{0xfeb9, 0xfebb, 0xfebc, 0xfeba};
            case 'ض' -> new int[]{0xfebd, 0xfebf, 0xfec0, 0xfebe};
            case 'ط' -> new int[]{0xfec1, 0xfec3, 0xfec4, 0xfec2};
            case 'ظ' -> new int[]{0xfec5, 0xfec7, 0xfec8, 0xfec6};
            case 'ع' -> new int[]{0xfec9, 0xfecb, 0xfecc, 0xfeca};
            case 'غ' -> new int[]{0xfecd, 0xfecf, 0xfed0, 0xfece};
            case 'ف' -> new int[]{0xfed1, 0xfed3, 0xfed4, 0xfed2};
            case 'ق' -> new int[]{0xfed5, 0xfed7, 0xfed8, 0xfed6};
            case 'ك' -> new int[]{0xfed9, 0xfedb, 0xfedc, 0xfeda};
            case 'ل' -> new int[]{0xfedd, 0xfedf, 0xfee0, 0xfede};
            case 'م' -> new int[]{0xfee1, 0xfee3, 0xfee4, 0xfee2};
            case 'ن' -> new int[]{0xfee5, 0xfee7, 0xfee8, 0xfee6};
            case 'ه' -> new int[]{0xfee9, 0xfeeb, 0xfeec, 0xfeea};
            case 'و' -> new int[]{0xfeed, 0xfeed, 0xfeee, 0xfeee};
            case 'ي' -> new int[]{0xfef1, 0xfef3, 0xfef4, 0xfef2};
            default -> new int[]{arabic, arabic, arabic, arabic};
        };
        int index = joinsNext && joinsPrevious ? 2
                : joinsPrevious ? 3
                : joinsNext ? 1
                : 0;
        return (char) forms[index];
    }
}
