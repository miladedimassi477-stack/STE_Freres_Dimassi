# STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE sign-in API

The API looks up company users in MySQL and checks submitted passwords against their BCrypt hashes. There is no public registration endpoint or token-based authentication.

## Run the full application with Docker Compose

From the repository root, copy `.env.example` to `.env` and replace both placeholder database passwords with strong values:

```powershell
Copy-Item .env.example .env
```

Then build and start the frontend, API, and MySQL database:

```powershell
docker compose up --build -d
```

Open `http://localhost:4200/login`. The API is available locally on port `8081`; MySQL stays on the private Compose network. The database is initialized from `database/schema.sql` on first start and persisted in the `mysql_data` volume. Stopping the services with `docker compose down` keeps the data; `docker compose down -v` deletes it.

Swagger UI is available at `http://localhost:4200/swagger-ui/index.html`, with the OpenAPI document at `http://localhost:4200/v3/api-docs`. When running the API directly, use the same paths on port `8081`.

To try an authenticated API operation in Swagger UI:

1. Execute `GET /api/auth/csrf` to initialize the CSRF cookie.
2. Execute `POST /api/auth/login` with the example request body shown in Swagger UI. The example credentials work only with the local demo database.
3. Execute an API operation such as `GET /api/hrms/workers`, supplying its required query parameters. Swagger UI keeps the session cookie and automatically sends the CSRF header for write operations.

If these ports are already in use, change `FRONTEND_HOST_PORT` and `API_HOST_PORT` in `.env`.

The schema includes `sami@stedimassi.local` / `sami123` and `zied@stedimassi.local` / `zied123` for local testing only. Change these before using real company data. Configure `APP_CORS_ALLOWED_ORIGINS` in `.env` if the frontend is served from another origin. This setup is intended for local use; use HTTPS and deployment-specific secrets outside development.

### Temporary HTTPS demo

The optional Cloudflare Quick Tunnel provides a temporary HTTPS URL without a domain. Start Docker Desktop, then from the repository root run:

```powershell
docker compose --profile https-demo up --build -d
docker compose logs -f tunnel
```

Open the `https://…trycloudflare.com` URL printed in the tunnel logs and share it. The URL is temporary and changes when the tunnel is recreated. You can stop following the logs with Ctrl+C without stopping the tunnel; stop it with `docker compose --profile https-demo stop tunnel`.

The URL is publicly reachable by anyone who has it. The app includes known development logins, so use only a database populated with demo data; do not expose real company records with this temporary setup.

## Database migrations and local setup

The database itself must exist before the API connects. The default XAMPP connection targets `ste_dimassi_prod`. For a fresh local database, run `database/schema.sql` once to create it and seed the local development accounts. Alternatively, create an empty `ste_dimassi_prod` database and let Flyway create its tables when the API starts. Set `DB_URL` to override the default JDBC URL.

Flyway runs the versioned SQL migrations in `src/main/resources/db/migration` automatically at API startup. Existing non-empty databases are baselined at version `0`; migrations that may encounter tables initialized by `database/schema.sql` use existence checks so the bootstrap schema and Flyway do not create the same tables twice. Keep the `mysql_data` volume when rebuilding or upgrading the Docker app; `docker compose down -v` deletes it. Legacy Plateau Spécial migrations and tables are retained so existing database records are not dropped, although the subsystem is no longer exposed by the application.

The schema seeds two local development accounts: `sami@stedimassi.local` / `sami123` and `zied@stedimassi.local` / `zied123`. Passwords are stored as BCrypt hashes. These short example passwords are for local testing only; change them before using the app with real company data.

To provision Miled as an administrator, set `APP_BOOTSTRAP_USER_NAME=Miled`, `APP_BOOTSTRAP_USER_EMAIL=miled@stedimassi.local`, `APP_BOOTSTRAP_USER_PASSWORD` to a unique password of at least 12 characters, and `APP_BOOTSTRAP_USER_ROLE=ADMIN` in the API process environment. For Docker Compose, add those values to the ignored `.env` file; `.env.example` shows the expected keys. Keep the password in an environment/secret manager, not in source control. The initializer creates the account only when the email is unused; it will not silently promote an existing regular account.
2. With XAMPP MySQL running on port `3306`, start the backend from the `backend` folder:

   ```powershell
   .\run-local.ps1
   ```

   The script defaults to XAMPP's `root` account with a blank password and port `8081`. If your MySQL root account has a password, set `$env:DB_PASSWORD` before starting.
3. From `frontend`, run `npm start` and open `http://localhost:4200/login`.

The API listens on port `8081` by default because Oracle Listener may already use port `8080`. The Angular app requests a CSRF token, then signs in through `POST /api/auth/login`; the API creates a server-side session cookie. Both seeded accounts may use HRMS. Configure `APP_CORS_ALLOWED_ORIGINS` for the deployed frontend origin and use HTTPS outside local development.

## HRMS

The HRMS stores worker profiles, Monday-to-Saturday attendance, advances, payroll settlements, advance deductions, and related company cash outflows in MySQL. Enter all six attendance states (including absences) before paying a worker. At payment time, either administrator can settle a week immediately; payroll is not approval-gated and the settlement is recorded in the audit history. A settled week is locked and its payment breakdown remains available in the payment history.

Administrators can create and edit advances, expenses, and income without a second-administrator approval step. New and edited records are included in payroll and finance totals immediately. The audit history records who created or changed each entry and retains historical review events. Only administrators can add old Sami/Zied expenses and settle their difference; this one-time adjustment does not move Bureau or personal-pocket money.

Payroll reports can be exported as CSV or printed as individual A4 weekly slips for one worker or all active workers. The slips use recorded attendance and payment data; the HRMS does not store work-hour totals. Finance exports follow the selected month/week filter; the ISUZU screen can export vehicle and check records separately and print the report view.

Amounts are stored with three decimal places and displayed in TND.

## ISUZU

The Accueil dashboard loads the ISUZU vehicle lifecycle, check history, and monthly analytics from `/api/isuzu`. Flyway creates and upgrades the ISUZU tables automatically. Recorded checks create pending income movements that require approval before being included in finance totals.

Add a vehicle with its unique chassis number, tonnage in tonnes, price, type, and entry date. Each vehicle receives one permanent `YYYYMMNN` document number when it is registered. The number is shared by its facture, devis, and bon de livraison; printing does not reserve or change it, and deleted numbers are never reused. Search by document number or chassis number to find the vehicle and its documents. Record its delivery with the driver and date, then record a check against one or more delivered vehicles. The check total must exactly match the selected vehicles’ prices; each vehicle can be paid only once. A successful check is recorded as one ISUZU income movement in the company finance ledger. Each paid vehicle has an individual invoice endpoint at `GET /api/isuzu/vehicles/{vehicleId}/invoice`, which the Accueil screen can preview and print.

## Factures reçues

Record supplier invoices with a JPG or PNG photo, amount, supplier, date, and note. Payments are stored individually; the API derives the paid, remaining, and status values using exact three-decimal TND arithmetic and rejects overpayments. In Docker, uploaded images are stored in the persistent `facture_uploads` volume, separate from the database volume. For local runs, set `APP_UPLOAD_DIRECTORY` to a persistent writable directory; the default is `backend/uploads/`, which is ignored by Git.

## Prêts reçus

Each borrowing is tracked as a separate loan record, including additional loans from the same lender after a previous record is paid off. Loans and repayments can be corrected or deleted. Repayment photos are optional JPG/PNG attachments stored in the same persistent image volume as received-invoice photos; they can be viewed and printed from the repayment history. Migration V25 adds nullable image keys to existing repayment records without changing their amounts or history.

## Sheep stock and breeding

The authenticated `/api/sheep` endpoints persist animal profiles and repeatable breeding records. Profiles include the tag number, breed, sex, birth and acquisition dates, weight, stock and health statuses, care notes, and general notes. Only ewes can have breeding records; each cycle stores the mating date, ram tag, outcome, lambing date/count, and notes. The API estimates the due date as 147 days after mating, an approximate gestation average, and enforces one active pregnancy per ewe. Migration V29 creates the sheep and pregnancy tables.

## Monitoring and email alerts

Configure SMTP and a recipient in the root `.env` to enable email alerts:

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`
- `SMTP_AUTH` and `SMTP_STARTTLS` (use the values required by your mail provider)
- `APP_ALERTS_EMAIL_FROM` and `APP_ALERTS_EMAIL_TO`

Alerts cover failed sign-ins, unexpected server-side API errors, and disk usage below `APP_ALERTS_DISK_MIN_FREE_PERCENT`. Repeated alerts of the same type are rate-limited. No email is sent until the SMTP host and recipient are configured. The API also exposes `/actuator/health` and `/actuator/info`.

`APP_ALERTS_DISK_PATH` selects the filesystem the API checks (default `/` in Docker). In container deployments, this checks the API container's visible filesystem, not an arbitrary Windows host path. To monitor another mounted filesystem, set this value to a path that is actually mounted and accessible inside the API container.

