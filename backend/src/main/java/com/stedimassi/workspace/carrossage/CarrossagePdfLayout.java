package com.stedimassi.workspace.carrossage;

import java.util.List;

public final class CarrossagePdfLayout {
    public static final float VIEWBOX_WIDTH = 595.275591f;
    public static final float VIEWBOX_HEIGHT = 841.889764f;

    public static final List<Field> FIELDS = List.of(
            field("builderName", 1, 144.5f, 110f, 303.3f),
            field("builderAddress", 1, 47.5f, 128.4f, 300f),
            field("builderPhone", 1, 350f, 128.4f, 199.3f),
            field("ownerName", 1, 296.8f, 146.6f, 252.5f),
            field("bodyType", 1, 148.1f, 165f, 401.2f),
            field("genre", 1, 79f, 227f, 209.4f),
            field("brand", 1, 86.1f, 247f, 202.3f),
            field("vehicleType", 1, 74.2f, 266f, 214.2f),
            field("F", 1, 109.6f, 284f, 178.8f),
            field("vehicleIdentity", 1, 100.3f, 302f, 188.1f),
            field("energy", 1, 125f, 320f, 163.4f),
            field("fiscalPower", 1, 125.2f, 338f, 163.2f),
            field("seats", 1, 161f, 356f, 127.4f),
            field("PTC", 1, 73.2f, 394.6f, 215.2f),
            field("overallLength", 1, 134.9f, 464.2f, 153.5f),
            field("overallWidth", 1, 107.4f, 481.7f, 181f),
            field("surface", 1, 112.9f, 505.2f, 175.5f),
            field("insideLength", 1, 134.9f, 561.1f, 153.5f),
            field("insideWidth", 1, 128.9f, 580.6f, 159.5f),
            field("sideHeight", 1, 156.4f, 601.7f, 132f),
            field("Y", 1, 108f, 661.2f, 180.4f),
            field("usefulOverhang", 1, 225f, 682.3f, 63.4f),
            field("maxOverhang", 1, 225f, 714f, 63.4f),
            field("PTC", 1, 467f, 192f, 82.2f),
            field("PV", 1, 415f, 228f, 134.2f),
            field("pvFront", 1, 354.4f, 382f, 194.9f),
            field("pvRear", 1, 353.8f, 416f, 195.5f),
            field("P", 1, 339f, 491f, 210.3f),
            field("passengerFront", 1, 346.5f, 542f, 202.7f),
            field("passengerRear", 1, 348.5f, 639f, 200.8f),
            field("Ch", 1, 412f, 706f, 137.3f),
            field("F", 2, 148.6f, 469f, 400.7f),
            field("Y", 2, 422.9f, 489f, 126.4f),
            field("usefulOverhang", 2, 201f, 507f, 348.3f),
            field("insideLength", 2, 197.6f, 525f, 351.7f),
            field("FminusY", 2, 449.2f, 545f, 100f),
            field("frontNumerator", 2, 320f, 585f, 41f, 10.5f, Alignment.CENTER),
            field("frontDenominator", 2, 320f, 601f, 41f, 10.5f, Alignment.CENTER),
            field("ChFront", 2, 380f, 585f, 31f, 10.5f),
            field("rearNumerator", 2, 385f, 615f, 44f, 10.5f, Alignment.CENTER),
            field("rearDenominator", 2, 385f, 631f, 44f, 10.5f, Alignment.CENTER),
            field("ChRear", 2, 445f, 615f, 72f, 10.5f),
            field("pvFront", 2, 146.8f, 721f, 141.6f),
            field("passengerFront", 2, 79.3f, 741f, 209.1f),
            field("ChFront", 2, 87f, 758f, 201.4f),
            field("PTFront", 2, 107.6f, 778f, 180.8f),
            field("allowedFront", 2, 170.4f, 795f, 118f),
            field("pvRear", 2, 408.6f, 721f, 140.7f),
            field("passengerRear", 2, 341.1f, 741f, 208.1f),
            field("ChRear", 2, 348.8f, 758f, 200.5f),
            field("PTRear", 2, 369.5f, 778f, 179.8f),
            field("allowedRear", 2, 434.8f, 795f, 114.4f),
            field("articles", 3, 331f, 174f, 218.3f, 6.2f),
            field("place", 3, 330.7f, 674f, 101.8f, 6.2f),
            field("documentDate", 3, 447.5f, 674f, 101.8f, 6.2f)
    );

    private CarrossagePdfLayout() {
    }

    private static Field field(String valueKey, int page, float x, float y, float maxWidth) {
        return field(valueKey, page, x, y, maxWidth, 11f, Alignment.START);
    }

    private static Field field(String valueKey, int page, float x, float y, float maxWidth, float fontSize) {
        return field(valueKey, page, x, y, maxWidth, fontSize, Alignment.START);
    }

    private static Field field(
            String valueKey,
            int page,
            float x,
            float y,
            float maxWidth,
            float fontSize,
            Alignment alignment
    ) {
        return new Field(valueKey, page, x, y, maxWidth, fontSize, alignment);
    }

    public enum Alignment {
        START,
        CENTER,
        END
    }

    public record Field(
            String valueKey,
            int page,
            float x,
            float y,
            float maxWidth,
            float fontSize,
            Alignment alignment
    ) {
    }
}
