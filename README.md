# Smart Campus Complaint & Maintenance Management System

A full-stack campus operations platform built with **Flask**, **SQLAlchemy**, **SQLite**, **Three.js**, **Chart.js**, **Lucide Icons**, and **Docker**. Students submit facility complaints with optional image attachments, administrators triage and assign maintenance staff with full analytics, and maintenance staff accept, progress, and resolve their assigned tasks.

> **Presentation Demo Notice**: Authentication is simulated via Flask sessions for demonstration purposes only. There are no real passwords, OTPs, or external identity providers.

---

## Problem Statement

Campus maintenance requests are often scattered across emails, spreadsheets, and verbal reports. Students lack visibility into whether their issue is acknowledged, administrators struggle to balance technician workloads, and maintenance staff lack a single prioritized work queue.

**Smart Campus Ops** unifies all three roles into one responsive, glassmorphic operations platform with strict backend-enforced permissions and a timestamped audit trail.

---

## Key Features

### Student Portal (Blue + Cyan Identity)
- Personalized dashboard with live KPIs (Total, Pending, In Progress, Resolved)
- Submit new complaints with category, building, room number, priority, description, and optional drag-and-drop image upload (validated server-side)
- **My Complaints** table with search, status/priority/category filters, sorting, and pagination
- Interactive tracking timeline & status stepper inside each complaint modal
- Edit or withdraw own complaints while in `Submitted` status
- Role-scoped notifications feed and demo profile overview

### Admin Command Center (Purple + Blue Identity)
- Live 6-KPI command overview (Total, Pending, Assigned, In Progress, Resolved, Rejected)
- Interactive **Chart.js** visualizations: 14-day volume trend, status doughnut, category breakdown, staff workload, building hotspots, priority mix, and average resolution SLA
- Complete complaint management queue with search, multi-facet filters, and pagination
- Assign/reassign maintenance staff, change status/priority, add admin-only internal notes, and delete tickets
- Full CRUD for **Maintenance Staff** directory and **Complaint Categories**
- Filterable, paginated **Activity Audit Log**

### Maintenance Staff Workspace (Teal + Green Identity)
- Priority-ordered task queue displaying **only** complaints assigned to the logged-in staff member
- Accept assigned task, mark `In Progress`, append field work notes, and mark `Resolved` (requires resolution description)
- Personal **Work History** log, completion rate, average turnaround time, and category chart

### UI & UX Highlights
- Immersive full-screen **Three.js** 3D glass campus scene on the demo login page (with CSS 3D fallback when WebGL is unavailable)
- Subtle **Three.js** geometric accent inside each dashboard welcome banner
- Premium **glassmorphism** with crisp readability, collapsible desktop sidebar, and mobile slide-out drawer
- Toast notifications, reusable confirmation modals, loading skeletons, and empty states

---

## Technology Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12+, Flask 3.1, Flask REST APIs, Gunicorn |
| ORM & Database | SQLAlchemy 2.0, SQLite (foreign keys enabled) |
| File Handling | Werkzeug `secure_filename` + Pillow image verification |
| Frontend | HTML5, CSS3, Vanilla JS, Bootstrap 5 (grid/utilities) |
| Visuals & Charts | Three.js, Chart.js 4, Lucide Icons |
| Deployment | Docker, Docker Compose (persistent named volumes) |

---

## Architecture Overview

```text
smart-campus/
├── app.py                  # Flask application factory & error handlers
├── config.py               # Environment-aware configuration
├── extensions.py           # SQLAlchemy engine, scoped session, table init
├── models.py               # User, Category, Complaint, Assignment, ActivityLog
├── requirements.txt        # Pinned Python dependencies
├── Dockerfile              # Slim Python production container image
├── docker-compose.yml      # App + persistent instance & uploads volumes
├── routes/
│   ├── auth_routes.py      # Demo login page, role switching, logout
│   ├── page_routes.py      # RBAC-protected HTML views & protected /uploads/
│   ├── api_complaints.py   # Complaints CRUD, assign, accept, status, notes, stats
│   └── api_admin.py        # Admin analytics, audit log, staff & category CRUD
├── services/
│   ├── auth_service.py     # Session management & RBAC decorators
│   ├── complaint_service.py# Filtering, workflow logic, stats, analytics
│   ├── upload_service.py   # Safe image validation & cleanup
│   └── seed_service.py     # Idempotent demo data seeder
├── templates/              # Reusable layouts + student/, admin/, staff/, errors/
├── static/
│   ├── css/                # Design tokens, login 3D glass CSS, dashboard CSS
│   ├── js/                 # API client, layout, Three.js scenes, role modules
│   └── images/             # Vector decorative fallback
├── instance/               # Persistent SQLite database directory
└── uploads/                # Persistent complaint photo attachments
```

---

## Database Schema

- **`users`**: `id`, `name`, `email` (unique), `role` (`student` | `admin` | `staff`), `department`, `phone`, `specialty`, `is_active`, `created_at`
- **`categories`**: `id`, `name` (unique), `description`, `icon`, `created_at`
- **`complaints`**: `id`, `title`, `description`, `category_id` (FK), `student_id` (FK), `building`, `room_number`, `priority`, `status`, `image`, `resolution_note`, `internal_note`, `accepted_at`, `resolved_at`, `created_at`, `updated_at`
- **`assignments`**: `id`, `complaint_id` (FK), `staff_id` (FK), `assigned_by` (FK), `assigned_at`, `is_active`
- **`activity_logs`**: `id`, `complaint_id` (FK, nullable), `actor`, `actor_role`, `action`, `details`, `created_at`

On startup, the app automatically creates tables and idempotently seeds:
- **8 demo users** (3 students, 1 admin, 4 maintenance staff)
- **6 complaint categories**
- **14 realistic sample complaints** spanning every status (`Submitted`, `Assigned`, `In Progress`, `Resolved`, `Rejected`) and priority (`Low`, `Medium`, `High`, `Critical`)

---

## Demo Login Accounts

| Role | Email | Name | Theme |
|---|---|---|---|
| **Student** | `student@campus.demo` | Aarav Mehta | Blue + Cyan |
| **Admin** | `admin@campus.demo` | Dr. Kavita Nair | Purple + Blue |
| **Maintenance Staff** | `staff@campus.demo` | Vikram Singh | Teal + Green |

---

## Role-Based Access Control (RBAC)

All permissions are enforced server-side on **both** HTML pages and REST API routes:

| Action | Student | Admin | Staff |
|---|:---:|:---:|:---:|
| Submit complaint | ✅ | — | — |
| View complaints | Own only | All | Assigned only |
| Edit / withdraw `Submitted` complaint | Own only | All | — |
| Assign / reassign staff | — | ✅ | — |
| Manage staff & categories | — | ✅ | — |
| View analytics & full audit log | — | ✅ | — |
| Accept assigned task | — | — | Assigned only |
| Mark `In Progress` / `Resolved` | — | ✅ | Assigned only |
| Add internal admin notes | — | ✅ | — |
| Add technician work notes | — | ✅ | Assigned only |
| View uploaded complaint images | Own only | All | Assigned only |

Unauthorized access returns `403 Forbidden` (API JSON or styled 403 page).

---

## Local Setup (Without Docker)

```bash
cd smart-campus
pip install -r requirements.txt
python app.py
```

Open **http://localhost:5000** in your browser.

---

## Docker Deployment

### Build & Run Manually

```bash
cd smart-campus
docker build -t smart-campus .
docker run -d -p 5000:5000 --name campus-app smart-campus
docker ps
docker logs campus-app
```

### Run with Persistent Volumes (Recommended)

```bash
cd smart-campus
docker compose up --build -d
```

Database (`campus_instance` volume → `/app/instance`) and uploaded photos (`campus_uploads` volume → `/app/uploads`) persist across container restarts and replacements.

To stop without losing data:

```bash
docker compose down
```

---

## Suggested Presentation Flow (3-Role Walkthrough)

1. **Login Screen**: Highlight the Three.js 3D campus glass scene, `DEMO MODE` badge, and three role identities.
2. **Student (`student@campus.demo`)**: Show personal KPIs → submit a new High-priority complaint with a photo attachment → inspect it in **My Complaints** with status `Submitted`.
3. **Admin (`admin@campus.demo`)**: Open **Command Center** to showcase live Chart.js analytics → open the newly submitted complaint in **All Complaints** → add an internal note and assign **Vikram Singh** (`staff@campus.demo`).
4. **Maintenance Staff (`staff@campus.demo`)**: Show that only Vikram's assigned tickets are visible → **Accept Task** → **Mark In Progress** → add a field work note → enter a resolution description and **Mark Resolved**.
5. **Student (`student@campus.demo`)**: Switch back → refresh dashboard to confirm updated KPIs → open the complaint modal to show the complete tracking timeline and resolution notes (confirming the admin-only internal note remains hidden).
This is end of read me