# Project Management System

ProjectSphere is a role-based project management application for organizations. Administrators set up employees and projects, team leads coordinate project teams and tasks, and employees track and update their assigned work. The system combines a static web frontend with an asynchronous FastAPI REST API backed by PostgreSQL.

## Features by role

### Admin

- Create, search, update, and delete projects; assign or change each project's team lead.
- Manage employee accounts, search people by employee ID, email, and role, and restore deactivated accounts.
- Review project tasks and filter them by project, priority, and status.
- View project reports with team size, task totals, completion, and progress metrics.
- Deactivate an employee only when they have no unfinished tasks across all projects.

### Team lead

- View and update assigned projects, manage project team membership, and assign tasks to allotted employees.
- Search projects and tasks; filter tasks by project, priority, and status.
- Update task details and review project reports.
- Remove a team member only when that member has no unfinished tasks in that project.

### Employee

- View assigned projects and tasks, and filter tasks by project, priority, and status.
- Update task progress and remarks.
- Review a personal report and view their profile.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript ES modules, Bootstrap 5, jQuery Validation, Axios, SweetAlert2, Tabler Icons |
| Backend | Python, FastAPI, Pydantic, Pydantic Settings, SQLAlchemy async ORM |
| Database | PostgreSQL with `asyncpg` |
| Authentication | JWT access tokens, OAuth2 password form login, Argon2 password hashing through `pwdlib` |
| Migrations | Alembic |
| Tests and quality | pytest, pytest-asyncio, HTTPX, Ruff |
| Email | Mailjet-backed background email services |

The frontend loads its vendor libraries from CDNs. There is currently no frontend package manifest or build configuration.

## Project structure

```text
Project_Management_System/
├── frontend/
│   ├── asserts/images/                 # Landing-page artwork
│   ├── pages/                          # Admin, team-lead, and employee dashboards
│   ├── scripts/
│   │   ├── api/                        # Axios client and API modules
│   │   ├── pages/                      # Landing and role-specific page logic
│   │   ├── utils/
│   │   │   ├── components/             # Projects, tasks, reports, forms, team UI
│   │   │   └── state/                  # Dashboard data loading and state
│   │   └── config.js                   # API base URL
│   ├── styles/                         # Landing and dashboard stylesheets
│   └── index.html                      # ProjectSphere landing and sign-in
├── backend/
│   ├── alembic/                        # Alembic environment and revisions
│   │   └── versions/
│   ├── app/
│   │   ├── api/dependency/             # FastAPI dependencies
│   │   ├── api/routers/                # Auth, employees, projects, tasks, etc.
│   │   ├── core/                       # Settings, security, and JWT helpers
│   │   ├── database/                   # SQLAlchemy base and sessions
│   │   ├── exceptions/                 # Domain errors and exception handling
│   │   ├── middleware/                 # HTTP request logging
│   │   ├── models/                     # Employee, project, allotment, task
│   │   ├── repositories/
│   │   │   ├── implementation/
│   │   │   └── interfaces/
│   │   ├── schemas/                    # Pydantic request/response models
│   │   ├── scripts/                    # Startup admin setup
│   │   ├── services/                   # Business logic and email services
│   │   ├── utilites/                   # Logger (directory spelling as in source)
│   │   └── main.py                     # FastAPI application and router setup
│   ├── db/triggers.sql
│   ├── tests/
│   │   ├── api/
│   │   └── unit_tests/
│   ├── .env.example
│   ├── alembic.ini
│   ├── pytest.ini
│   └── requirements.txt
├── .gitignore
└── README.md
```

## Frontend pages and main components

- **Landing and sign-in** (`frontend/index.html`): ProjectSphere introduction and login modal.
- **Admin dashboard** (`frontend/pages/admin_dashboard.html`): Projects, tasks, people, and project reports. The people table supports ID, email, and role filters; inactive accounts can be restored.
- **Team-lead dashboard** (`frontend/pages/team_lead_dashboard.html`): Assigned projects, task management, project reports, and a team membership modal.
- **Employee dashboard** (`frontend/pages/employee_dashboard.html`): My projects, My tasks, personal report, and My profile.

Shared frontend modules include:

- `scripts/api/`: authentication, employee, project, allotment, task, and report API clients.
- `scripts/utils/components/project_list.js`: project cards and project forms.
- `scripts/utils/components/task_list.js`: task list, search, and filters.
- `scripts/utils/components/form_modal.js`: shared form generation and validation.
- `scripts/utils/components/team_modal.js`: project team management.
- `scripts/utils/components/report_view.js`: project report rendering.
- `scripts/utils/components/summary_cards.js` and `ui_helpers.js`: dashboard summaries and common UI helpers.
- `scripts/utils/state/dashboard_state.js` and `dashboard_utilities.js`: workspace state, API loading, and dashboard wiring.

The task filter row combines text search with optional project, priority, and status filters. Project lists have text search. The employee dashboard's report panel displays a personal report; project reports are available in the admin and team-lead dashboards.

## Database design

The database has four main ORM tables:

| Table | Purpose |
|---|---|
| `employee` | Employee identity, contact details, department, role, password hash, joining date, and active/deactivated state. |
| `projects` | Project name and description, team lead, creator, start and expected end dates, status, and timestamps. |
| `project_allotments` | Employee-to-project membership, active state, timestamps, and removal remark. A project/employee pair is unique. |
| `tasks` | Work assigned through a project allotment, including title, assigning employee, priority, dates, status, progress, and remarks. |

Main relationships:

- An employee can create projects and lead projects.
- Projects and employees are connected through `project_allotments` (many-to-many).
- A project allotment has many tasks; each task belongs to one allotment.
- A task also records the employee who assigned it.
- The database trigger created by Alembic automatically creates an allotment for a project's team lead.

Project statuses are `planning`, `started`, `pending`, `completed`, and `dropped`. Task statuses are `todo`, `in_progress`, `completed`, and `on_hold`; priorities are `low`, `medium`, `high`, and `urgent`. Database constraints enforce valid statuses, priorities, date order, and progress between 0 and 100.

## Environment configuration

Backend settings are read from **`backend/.env`**. Start with `backend/.env.example` and replace placeholders with local values. Do not commit the resulting `.env` or any real credentials.

```dotenv
APP_NAME=Project Management System

DB_HOST=localhost
DB_PORT=5432
DB_NAME=project_management
DB_USER=postgres
DB_PASSWORD=replace_with_local_database_password
TEST_DB_NAME=project_management_test

ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace_with_a_strong_local_password
ADMIN_EMAIL=admin@example.test
ADMIN_ROLE=admin

JWT_SECRET_KEY=replace_with_a_long_random_secret
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30

MAILJET_API_KEY=replace_with_mailjet_api_key
MAILJET_SECRET_KEY=replace_with_mailjet_secret
MAILJET_SENDER_EMAIL=verified-sender@example.test
MAILJET_SENDER_NAME=Project Management System
TEAM_LEAD_SENDER_EMAIL=verified-sender@example.test
```

Create both PostgreSQL databases before running migrations or tests. Keep `TEST_DB_NAME` separate from `DB_NAME`: API tests create and drop tables in the test database.

The frontend has **no `.env` file**. Its API URL is currently set in `frontend/scripts/config.js`:

```js
export const API_BASE_URL = "http://127.0.0.1:8000/api";
```

Change that value if the backend runs at another address. The backend CORS configuration currently allows frontend origins on ports `5500` and `8765`.

## Install and run

### Backend

Run these commands in PowerShell from the repository root:

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env`, create the configured development and test databases, then apply migrations and start the API:

```powershell
alembic upgrade head
uvicorn app.main:app --reload
```

The API is served at `http://127.0.0.1:8000`. Application startup also runs the initial administrator setup. Interactive API docs are available at `/docs` and `/redoc`.

### Frontend

There are no frontend packages to install and no frontend build command. The pages use HTML, CSS, ES modules, and CDN-hosted vendor libraries. With the backend running, start a static server in a separate terminal:

```powershell
Set-Location frontend
python -m http.server 5500
```

Open `http://127.0.0.1:5500/`. Ensure the `API_BASE_URL` in `frontend/scripts/config.js` matches the backend address. A network connection is needed to load the CDN assets.

## API endpoints

All endpoints below are implemented by the routers in `backend/app/api/routers/`. Protected endpoints require a bearer access token unless stated otherwise.

### Root

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/` | Public | API welcome response. |

### Authentication

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/login` | Public | Log in with form fields `username` (email) and `password`; returns a JWT access token. |
| `GET` | `/api/auth/me` | Authenticated | Return the current user's profile. |

### Employees

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/employees/registration` | Admin | Register an employee. |
| `GET` | `/api/employees/` | Authenticated roles | Paginated active employee list. |
| `GET` | `/api/employees/inactive` | Admin | List deactivated employees. |
| `GET` | `/api/employees/{employee_id}` | Authenticated roles | Get an employee. |
| `PATCH` | `/api/employees/{employee_id}` | Admin | Update employee details. |
| `DELETE` | `/api/employees/{employee_id}` | Admin | Deactivate an employee if they have no unfinished tasks in any project. |
| `PATCH` | `/api/employees/{employee_id}/restore` | Admin | Reactivate an employee. |

### Projects

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/projects/` | Admin | Create a project and assign a team lead. |
| `GET` | `/api/projects/` | Authenticated roles | List visible projects; visibility is role-dependent. |
| `GET` | `/api/projects/{project_id}` | Authenticated roles | Get project details. |
| `PATCH` | `/api/projects/{project_id}` | Admin or team lead | Update project details; team leads are checked against project ownership. |
| `PATCH` | `/api/projects/{project_id}/lead` | Admin | Change the team lead. |
| `DELETE` | `/api/projects/{project_id}` | Admin | Delete a project. |

### Project allotments

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/projects/{project_id}/allotments` | Team lead | Add an employee to a project. |
| `GET` | `/api/projects/{project_id}/allotments` | Authenticated roles | List active project members. |
| `GET` | `/api/projects/employees/{employee_id}/allotments` | Authenticated roles | List an employee's project allotments. |
| `DELETE` | `/api/projects/{project_id}/allotments/{employee_id}` | Team lead | Remove a member when they have no unfinished tasks in that project. |

### Tasks

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/projects/{project_id}/tasks` | Team lead | Create and assign a task. |
| `GET` | `/api/projects/{project_id}/tasks` | Authenticated roles | List tasks in a project, subject to service-level access checks. |
| `GET` | `/api/tasks/{task_id}` | Authenticated roles | Get a task, subject to service-level access checks. |
| `GET` | `/api/employees/me/tasks` | Employee or team lead | Get tasks assigned to the current user. |
| `GET` | `/api/projects/{project_id}/employees/{employee_id}/tasks` | Authenticated roles | Get an employee's tasks in a project, subject to service-level access checks. |
| `PATCH` | `/api/tasks/{task_id}` | Team lead | Update task details or assignment. |
| `PATCH` | `/api/tasks/{task_id}/progress` | Employee or team lead | Update task progress. |
| `DELETE` | `/api/tasks/{task_id}` | Team lead | Delete a task. |

### Reports and health

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/api/reports/projects/{project_id}` | Authenticated roles | Get project and task counts, completed task count, completion percentage, and average task progress. |
| `GET` | `/api/health/` | Public | Check that the API is running. |
| `GET` | `/api/health/db` | Public | Check PostgreSQL connectivity. |

FastAPI's OpenAPI documentation is available at `http://127.0.0.1:8000/docs`, with ReDoc at `http://127.0.0.1:8000/redoc`.

## Business rules and roles

- A project's expected end date must be on or after its start date; equal dates are allowed.
- A task's start date must be today or later when created or changed. Its due date must be on or after its start date.
- Progress updates must be at least 5, must increase the task's current progress, and cannot exceed 100. A completed task must be at 100%; 100% requires completed status.
- Employees can be deactivated only if all their tasks across all projects are completed or they have no tasks. Project membership removal checks tasks only in that project. Both rules are enforced by the backend.
- A project's current team lead cannot be removed through the project-allotment removal endpoint.
- Admins manage employees and projects. Team leads manage their assigned projects, memberships, and tasks. Employees update progress on their assigned tasks and see their own workspace.
- The lead assigned at project creation is automatically added as a project member by a PostgreSQL trigger.

## Tests and Ruff

Run pytest from `backend/`, where `pytest.ini` sets the Python path and asyncio mode:

```powershell
Set-Location backend
python -m pytest -v
python -m pytest tests\api\ -v
python -m pytest tests\unit_tests\ -v
```

API tests use HTTPX with an ASGI transport and the PostgreSQL database configured by `TEST_DB_NAME`. The test fixtures create and drop their schema, so the test database must be disposable.

With the backend virtual environment activated, run Ruff from `backend/`:

```powershell
Set-Location backend
ruff check app tests
ruff format --check app tests
```

## Migrations

Run Alembic commands from `backend/`:

```powershell
alembic current
alembic history
alembic upgrade head
```

To create a migration after changing ORM models:

```powershell
alembic revision --autogenerate -m "describe the schema change"
```

Review generated migrations before applying them. The current migration chain creates the ORM tables, installs the project-lead allotment trigger, and updates indexes and foreign keys.

## Logging, errors, and notes

- HTTP request logging records method, path, status, and duration. Unhandled request exceptions are logged with a traceback.
- The `project_management` logger writes to `backend/logs/app.log`, rotating at 5 MB and retaining three backups.
- Domain exceptions are handled centrally and return a status code with a JSON `message`. FastAPI/Pydantic request validation errors use FastAPI's validation response format.
- Employee registration, project allotment, and task assignment can schedule email notifications using Mailjet settings.
- Login uses OAuth2 form data: pass the email in the `username` field.
- There is no refresh-token endpoint in the current auth router.
- Keep `.env`, passwords, JWT secrets, and Mailjet credentials out of version control. Do not run API tests against a database containing data you need.