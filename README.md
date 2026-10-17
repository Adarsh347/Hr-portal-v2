# HR Portal

A web-based HR and operations portal built with Django REST Framework and React. The application includes an internal employee portal and a separate client portal, backed by a PostgreSQL database and a JWT-authenticated API.

## Features

- Role-aware staff access for super admins, HR admins, managers, employees, finance, and recruiters
- Employee profiles, attendance tracking and management, leave requests, payroll, and reports
- Project management with milestones, tasks, recurring tasks, time entries, checklists, comments, labels, attachments, and project chat
- Client portal for projects, estimates and estimate requests, invoices, payments, proposals, contracts, and messages
- Event Calendar with personal/shared/project events, invitations, reminders, and optional Google Calendar sync
- JWT access and refresh tokens
- PDF/document workflows for estimates, invoices, proposals, and contracts

## Technology

- Backend: Python 3.9+, Django 4.2, Django REST Framework, Simple JWT
- Database: PostgreSQL
- Frontend: React 19, React Router, Vite 8, Axios, Lucide React
- Frontend linting: Oxlint

## Project Structure

```text
.
├── accounts/       # Custom user model, roles, and authentication
├── attendance/     # Attendance records and management
├── config/         # Django settings, URLs, ASGI, and WSGI configuration
├── contracts/      # Contract workflows and documents
├── dashboard/      # Dashboard and report APIs
├── employees/      # Employee records
├── events/         # Calendar events, invitations, reminders, and Google Calendar sync
├── estimates/      # Estimates and estimate requests
├── invoices/       # Invoice workflows
├── leave/          # Leave requests and balances
├── organization/   # Organization data
├── payments/       # Payment records
├── payroll/        # Payroll and payslips
├── project_chat/   # Internal project conversations
├── projects/       # Projects, milestones, tasks, time, and attachments
├── proposals/      # Proposal workflows
├── client_chat/    # Client conversations
├── frontend/       # React application
├── media/          # Development uploads
├── manage.py
└── requirements.txt
```

## Requirements

- Python 3.9 or newer
- Node.js 20.19+ or 22.12+
- PostgreSQL

## Local Development

### 1. Configure PostgreSQL

Create a PostgreSQL database named `hr_portal` (or update the database name in `config/settings.py`). The current Django settings use a local PostgreSQL server on `localhost:5432`; make sure the database user and password in `config/settings.py` match your local setup.

For example, if PostgreSQL is configured to create databases for your current user:

```bash
createdb hr_portal
```

### 2. Configure Django

From the repository root, create and activate a virtual environment, then install the backend requirements:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Django reads `DJANGO_SECRET_KEY` from the root `.env` file. Generate a key with:

```bash
python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

Add the generated value to `.env`:

```dotenv
DJANGO_SECRET_KEY=replace-with-a-generated-secret
DEFAULT_FROM_EMAIL=noreply@hrportal.local
```

`DEFAULT_FROM_EMAIL` is optional. The development email backend prints messages to the console.

### 3. Apply migrations and create a user

```bash
python manage.py migrate
python manage.py createsuperuser
```

The user model includes these roles: `SUPER_ADMIN`, `HR_ADMIN`, `MANAGER`, `EMPLOYEE`, `FINANCE`, `RECRUITER`, and `CLIENT`. The role controls which portal pages are available. Assign roles through the existing admin/user-management workflow as appropriate.

### 4. Start the Django API

Run Django on port `8006` to match the Vite development proxy:

```bash
python manage.py runserver 127.0.0.1:8006
```

The API is mounted under `/api/`. JWT token endpoints are `/api/auth/token/` and `/api/auth/token/refresh/`.

### 5. Start the React frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`. Requests to `/api` are proxied to `http://127.0.0.1:8006` by `frontend/vite.config.js`.

## Useful Commands

Run from the repository root with the Python virtual environment active:

```bash
python manage.py check
python manage.py test
python manage.py makemigrations
python manage.py migrate
```

Run from `frontend/`:

```bash
npm run lint
npm run build
npm run preview
```

## Configuration and Deployment Notes

- `config/settings.py` currently sets `DEBUG = True`, leaves `ALLOWED_HOSTS` empty, and defines PostgreSQL connection details directly in the settings file. These are local-development settings; move database configuration to environment variables and review Django's deployment checklist before production use.
- Keep `DJANGO_SECRET_KEY` and database credentials private. Do not commit `.env` files.
- Uploaded media is served by Django only while `DEBUG` is enabled. Production deployments need a persistent media-storage strategy and static-file configuration.
- The Vite proxy is intended for local development. Configure the production frontend/API origin and deployment routing separately.

## Event Calendar

Apply the event migrations after pulling the feature:

```bash
python manage.py migrate
```

The internal portal uses `/calendar`; client users use `/client-calendar`. Both views call the same permission-scoped API. Events are visible only to their organizer, invitees, or users with access to the related project. Client accounts only receive project events explicitly marked client-visible, and client responses omit internal participant names.

### Event API

All API endpoints below use the existing JWT bearer authentication except the signed OAuth callback.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/events/?start=<ISO>&end=<ISO>` | List events visible to the caller; accepts `category`, `organizer`, `participant`, and `visibility` filters |
| `POST` | `/api/events/` | Create an event and optional invitations using `participant_ids` |
| `GET`, `PATCH`, `PUT`, `DELETE` | `/api/events/<id>/` | Retrieve, edit, or cancel an accessible event; deletion is a sync-safe cancellation |
| `POST` | `/api/events/<id>/respond/` | Accept or decline with `{"status":"ACCEPTED"}` or `{"status":"DECLINED"}` |
| `GET` | `/api/events/options/` | Return inviteable users and projects scoped to the caller |
| `GET` | `/api/events/upcoming/` | Return up to eight authorized upcoming events for dashboard widgets |
| `POST` | `/api/events/google/connect/` | Return a Google OAuth authorization URL |
| `GET` | `/api/events/google/callback/` | Google OAuth redirect target; validates signed, expiring state |
| `GET` | `/api/events/google/status/` | Return connection and last-sync status without credentials |
| `POST` | `/api/events/google/sync/` | Incrementally import Google changes and export portal changes for the caller |
| `POST` | `/api/events/google/disconnect/` | Remove the portal's stored Google credentials |

Event create/update fields include `title`, `description`, `start_at`, `end_at`, `timezone` (IANA), `location`, `all_day`, `category`, `visibility`, `client_visible`, `reminder_minutes`, `project`, and `participant_ids`. Datetimes must be ISO 8601; `end_at` must be after `start_at`. Visibility values are `PRIVATE`, `SHARED`, and `PROJECT`.

### Reminders and Scheduled Sync

Reminders use the existing in-app notification feed. Run the command once per minute to deliver due reminders; a unique event/recipient record makes reruns idempotent:

```bash
* * * * * cd /path/to/Hr-portal-v2 && /path/to/venv/bin/python manage.py send_event_reminders
```

Google sync is available on demand in the calendar and can also be scheduled (for example, every five minutes):

```bash
*/5 * * * * cd /path/to/Hr-portal-v2 && /path/to/venv/bin/python manage.py sync_google_calendars
```

Google synchronization has not been activated against a real Google project in this repository environment. The implementation is covered with mocked API tests, but do not treat live synchronization as configured until OAuth setup is complete and an account has completed a real import/export smoke test.

### Google Cloud Setup

1. Create/select a Google Cloud project and enable the **Google Calendar API**.
2. Configure the OAuth consent screen and publish it or add the intended accounts as test users. Request only the `https://www.googleapis.com/auth/calendar.events` scope.
3. Create an OAuth client ID of type **Web application**. Add the backend callback as an authorized redirect URI, for example `http://localhost:8006/api/events/google/callback/`. Production must use its exact HTTPS callback URL.
4. Put the client ID, client secret, redirect URI, frontend origin, and a generated Fernet key in the server environment (never in frontend variables or source control):

```dotenv
GOOGLE_CALENDAR_CLIENT_ID=your-web-client-id
GOOGLE_CALENDAR_CLIENT_SECRET=your-web-client-secret
GOOGLE_CALENDAR_REDIRECT_URI=http://localhost:8006/api/events/google/callback/
EVENT_FRONTEND_URL=http://localhost:5173
# Optional when DJANGO_SECRET_KEY is set; a separate Fernet key overrides the derived key.
EVENT_TOKEN_ENCRYPTION_KEY=generated-fernet-key
```

When `EVENT_TOKEN_ENCRYPTION_KEY` is omitted, the backend derives a separate Fernet key from `DJANGO_SECRET_KEY` using HKDF. Keep `DJANGO_SECRET_KEY` stable and private. You may instead generate a Fernet key with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` and store it in the deployment secret manager. Losing or rotating the active key without re-encrypting stored credentials will require users to reconnect. Never expose either key to the browser or commit it.

The backend encrypts access and refresh tokens at rest, refreshes expired access tokens when possible, uses incremental Google sync tokens, imports remote cancellations, and avoids echoing its own writes back as new changes. A Google sync token rejected by Google is cleared and rebuilt. Disconnect clears the portal's stored credentials and sync token. Sync errors and last-sync time are visible in the calendar connection status.

### Event Checks

```bash
python manage.py test events
python manage.py check
python manage.py makemigrations --check
```
