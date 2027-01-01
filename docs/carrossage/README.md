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

`annexe_b_page-1.svg`, `annexe_b_page-2.svg`, and `page 3.svg` are the supplied
page references. Carrossage printing is generated on the server: pages 1 and 2
use the reference PDF, while page 3 uses a print-ready PDF copy of `page 3.svg`
from `backend/src/main/resources/templates/Carrossage_page_3.pdf`. Filled
values are stamped over the original pages using the coordinate map in
`CarrossagePdfLayout.java`.

The generated PDF contains three A4 portrait pages without added margins.
Values are stamped as vector outlines using the bundled FreeSerif font; Arabic
text is shaped before it is drawn.
