# STE Dimassi sign-in and HRMS API

The API looks up company users in MySQL and checks submitted passwords against their BCrypt hashes. Successful sign-in creates an HTTP-only server session; the app does not use JWTs. HRMS records are stored in MySQL, and all HRMS endpoints require that session.

## Setup

The backend requires JDK 25 or later to build and run. Ensure `JAVA_HOME` and `PATH` point to a compatible JDK before starting it.

1. Run `DB/schema.sql` against your MySQL server. It creates the user, worker, attendance, and company-money-movement tables if they do not already exist.
   The schema seeds two local development accounts: `sami@stedimassi.local` / `sami123` and `zied@stedimassi.local` / `zied123`. Passwords are stored as BCrypt hashes. These example passwords are for local testing only; replace them before using the app with real company data.
2. With XAMPP MySQL running on port `3306`, start the backend from the `back` folder:

   ```powershell
   .\run-local.ps1
   ```

   The script defaults to XAMPP's `root` account with a blank password and port `8081`. If your MySQL root account has a password, set `$env:DB_PASSWORD` before starting.
3. From `Front/app`, run `npm start` and open `http://localhost:4200/login`.

The API listens on port `8081` by default because Oracle Listener may already use port `8080`. If you change the backend port with `APP_PORT`, update the matching port in `API_BASE_URL` in `Front/app/src/app/auth.service.ts`. The frontend sends credentialed requests to the API on the same host as the page. The signed-in identity is kept in frontend memory, so a page refresh requires signing in again even while the server session cookie remains valid.

## Endpoints

- `POST /api/auth/login` — verify credentials and start a server session.
- `POST /api/auth/logout` — invalidate the current session.
- `/api/hrms/workers` — list workers for a Monday `weekStart`, create workers, and update worker profiles.
- `/api/hrms/workers/{id}/active` — archive or reactivate a worker without deleting history.
- `/api/hrms/workers/{id}/attendance/{yyyy-MM-dd}` — set or clear a day's attendance (`ABSENT`, `HALF_DAY`, or `FULL_DAY`).
- `/api/hrms/advances` — list advances and record a new advance as a company `OUTFLOW` in the money-movement ledger.

Configure `APP_CORS_ALLOWED_ORIGINS` for the deployed frontend origin. For HTTPS deployments, set `SESSION_COOKIE_SECURE=true`; the session cookie is HTTP-only and uses `SameSite=Lax`. The default session expires after 30 minutes of inactivity.

