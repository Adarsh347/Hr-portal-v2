# HR Portal

A web-based HR and operations portal built with Django REST Framework and React. The application includes an internal employee portal and a separate client portal, backed by a PostgreSQL database and a JWT-authenticated API.

## Features

- Role-aware staff access for super admins, HR admins, managers, employees, finance, and recruiters
- Employee profiles, attendance tracking and management, leave requests, payroll, and reports
- Project management with milestones, tasks, recurring tasks, time entries, checklists, comments, labels, attachments, and project chat
- Client portal for projects, estimates and estimate requests, invoices, payments, proposals, contracts, and messages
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
