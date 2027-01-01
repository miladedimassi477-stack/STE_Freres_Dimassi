# Carrossage — Annexe B

The authenticated workspace route `/home/carrossage` manages Annex B bodywork
certificates. Drafts and printed certificates are stored through the
`/api/carrossage` API; Flyway creates the record and company-wide builder
settings tables.

The print coordinate source is `carrossage_fields.json`, with positions
measured in the 595.276 × 841.89 viewBox. The backend stamps values directly
onto the supplied PDF template. Pages 1 and 2 use
`Annexe_B_certificat_montage_vierge.pdf`; page 3 uses the document-folder page
stored as `Carrossage_page_3.pdf`. The Arabic and Latin fonts are bundled
locally, and stamped text is slightly emboldened and shrinks to fit its mapped
width.

The form accepts comma or dot decimal separators. Lengths are printed to two
decimal places and weights to three. Surface is `L × l`; `Y` is `T/2 − X`
unless manually overridden; useful overhang is `T/2 − Y`; and maximum
overhang is `X + 0.12 m` using the editable increment. `PV` is the sum of the
two axle weights, passenger weight is 0.075 t per seat, and axle passenger
splits follow the selected cab type. `Ch` and both axle totals update live.
Required values and over-limit results block finalization.

The company-wide carrossier name, address, and phone are editable from
**Paramètres carrossier**. The client suggestion comes from the current
commercial-document default; other owners can be entered directly, including
Arabic names. Printing a draft, finalizing, and reprinting all use the same
SVG layout; final status and print time are saved through the existing API.
