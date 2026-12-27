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

The three `annexe_b_page-*.svg` files in this directory are the supplied page
references. The print view uses each page as a vector background and overlays
the filled fields as SVG text. Their served copies are under
`frontend/public/assets/carrossage/`; field coordinates are maintained in
`carrossage-print-layout.ts`.

Printing uses three A4 portrait SVG pages at 100% with zero page margins. Noto
Serif and Noto Naskh Arabic are self-hosted for embedded Latin and Arabic text;
their Open Font License notices are included alongside the references.
