# MiledEddine-Dimassi-projet-angular

The project is a Docker Compose application with an Angular frontend, a Spring Boot API, and a MySQL database.

## Repository layout

```text
frontend/             Angular frontend and static web assets
backend/              Spring Boot API, Maven wrapper, and Flyway migrations
database/             MySQL bootstrap schema and legacy SQL migrations
docs/                 Project documentation
rapport/              Final project report
presentation/         Presentation slides and supporting files
assets/source/        Source/reference images (not served by the frontend)
docker-compose.yml    Local multi-container runtime
.env.example          Example environment variables
```

Flyway migrations are maintained in `backend/src/main/resources/db/migration`. `database/schema.sql` remains the MySQL bootstrap schema used by Docker and for local database initialization.

The authenticated workspace includes a product catalogue at **Catalogue produits** (`/home/gallery`), where staff can organize product photos into described collections.

## Run locally with Docker

1. Copy `.env.example` to `.env` and set strong database passwords.
2. From the repository root, run:

   ```powershell
   docker compose up --build -d
   ```

3. Open `http://localhost:4200/login`.

See [backend/README.md](backend/README.md) for database setup, local development, migrations, monitoring, and application details.

## Useful checks

Run backend tests:

```powershell
Set-Location backend
.\mvnw.cmd -B test
```

Run frontend tests:

```powershell
Set-Location frontend
npm test -- --watch=false
```
