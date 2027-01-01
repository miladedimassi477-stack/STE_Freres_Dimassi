package com.stedimassi.workspace.carrossage;

import java.util.List;

public final class CarrossagePdfLayout {
    public static final float VIEWBOX_WIDTH = 595.275591f;
    public static final float VIEWBOX_HEIGHT = 841.889764f;

    public static final List<Field> FIELDS = List.of(
            field("builderName", 1, 144.5f, 103.5f, 303.3f),
            field("builderAddress", 1, 47.5f, 117f, 300f),
            field("builderPhone", 1, 350f, 117f, 199.3f),
            field("ownerName", 1, 296.8f, 130.4f, 252.5f),
            field("bodyType", 1, 148.1f, 162f, 401.2f),
            field("genre", 1, 79f, 227f, 209.4f),
            field("brand", 1, 86.1f, 247f, 202.3f),
            field("vehicleType", 1, 74.2f, 266f, 214.2f),
            field("F", 1, 109.6f, 284f, 178.8f),
            field("vehicleIdentity", 1, 100.3f, 302f, 188.1f),
            field("energy", 1, 125f, 320f, 163.4f),
            field("fiscalPower", 1, 125.2f, 338f, 163.2f),
            field("seats", 1, 161f, 356f, 127.4f),
            field("PTC", 1, 73.2f, 389f, 215.2f),
            field("overallLength", 1, 134.9f, 458f, 153.5f),
            field("overallWidth", 1, 107.4f, 477f, 181f),
            field("surface", 1, 112.9f, 496f, 175.5f),
            field("insideLength", 1, 134.9f, 559f, 153.5f),
            field("insideWidth", 1, 128.9f, 578f, 159.5f),
            field("sideHeight", 1, 156.4f, 597f, 132f),
            field("Y", 1, 108f, 660f, 180.4f),
            field("usefulOverhang", 1, 225f, 666f, 63.4f),
            field("maxOverhang", 1, 225f, 714f, 63.4f),
            field("PTC", 1, 448.4f, 190f, 100.8f),
            field("PV", 1, 398.6f, 222f, 150.6f),
            field("PC", 1, 360f, 262f, 189.3f, 6.5f),
            field("M", 1, 349f, 300f, 200.3f, 6.5f),
            field("Ca", 1, 368f, 340f, 181.3f, 6.5f),
            field("pvFront", 1, 348.4f, 376f, 200.9f),
            field("pvRear", 1, 349.8f, 414f, 199.5f),
            field("P", 1, 323.5f, 487f, 225.8f),
            field("passengerFront", 1, 341.1f, 538f, 208.1f),
            field("passengerRear", 1, 342.5f, 635f, 206.8f),
            field("Ch", 1, 397.7f, 701f, 151.6f),
            field("F", 2, 148.6f, 469f, 400.7f),
            field("Y", 2, 422.9f, 489f, 126.4f),
            field("usefulOverhang", 2, 201f, 507f, 348.3f),
            field("insideLength", 2, 197.6f, 525f, 351.7f),
            field("FminusY", 2, 449.2f, 545f, 100f),
            field("frontNumerator", 2, 319f, 585f, 40f, 6.5f, Alignment.CENTER),
            field("frontDenominator", 2, 319f, 601f, 40f, 6.5f, Alignment.CENTER),
            field("ChFront", 2, 366f, 585f, 45f, 6.5f),
            field("rearNumerator", 2, 327f, 615f, 48f, 6.5f, Alignment.CENTER),
            field("rearDenominator", 2, 327f, 631f, 48f, 6.5f, Alignment.CENTER),
            field("ChRear", 2, 374f, 615f, 45f, 6.5f),
            field("pvFront", 2, 146.8f, 701f, 141.6f),
            field("passengerFront", 2, 79.3f, 721f, 209.1f),
            field("ChFront", 2, 87f, 758f, 201.4f),
            field("PTFront", 2, 107.6f, 778f, 180.8f),
            field("allowedFront", 2, 170.4f, 795f, 118f),
            field("pvRear", 2, 408.6f, 701f, 140.7f),
            field("passengerRear", 2, 341.1f, 721f, 208.1f),
            field("ChRear", 2, 348.8f, 758f, 200.5f),
            field("PTRear", 2, 369.5f, 778f, 179.8f),
            field("allowedRear", 2, 434.8f, 795f, 114.4f),
            field("articles", 3, 331f, 174f, 218.3f, 6.7f),
            field("place", 3, 330.7f, 674f, 101.8f, 7f),
            field("documentDate", 3, 447.5f, 674f, 101.8f, 7f)
    );

    private CarrossagePdfLayout() {
    }

    private static Field field(String valueKey, int page, float x, float y, float maxWidth) {
        return field(valueKey, page, x, y, maxWidth, 7f, Alignment.START);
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
