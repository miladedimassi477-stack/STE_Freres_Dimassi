# Carrossage — Annexe B

The authenticated workspace route `/home/carrossage` manages Annex B bodywork
certificates. Drafts and printed certificates are stored through the
`/api/carrossage` API; Flyway creates the record and company-wide builder
settings tables.

The form accepts comma or dot decimal separators. Lengths are displayed to two
decimal places and weights to three. A manually entered `Y` replaces
`T/2 − X`; an empty `Y` uses the calculated value. Final printing is disabled
when a validation error is present. Draft printouts carry a `BROUILLON` mark.
Closing the browser print dialog saves the final status and print timestamp;
the browser does not report whether a physical printer completed the job.

The company-wide carrossier name, address, and phone are editable from
**Paramètres carrossier**. The client suggestion comes from the current
commercial-document default; other owners can be entered directly, including
Arabic names.

`Annexe_B_certificat_montage_vierge.pdf` and `annexe_b_schemas.svg` are the
provided reference files. The SVG is served to the printable page as a vector
asset. The print template uses three A4 portrait page containers.
