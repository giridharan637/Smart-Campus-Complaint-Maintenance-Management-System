from pathlib import Path

from flask import Blueprint, abort, current_app, render_template, send_from_directory
from sqlalchemy import select

from extensions import get_session
from models import Complaint
from services.auth_service import load_current_user, login_required, role_required
from services.complaint_service import CAMPUS_BUILDINGS, VALID_PRIORITIES, VALID_STATUSES, can_view_complaint

pages_bp = Blueprint("pages", __name__)


def _common_ctx(active_nav: str, page_title: str, page_subtitle: str = "") -> dict:
    return {
        "user": load_current_user(),
        "active_nav": active_nav,
        "page_title": page_title,
        "page_subtitle": page_subtitle,
        "buildings": CAMPUS_BUILDINGS,
        "priorities": VALID_PRIORITIES,
        "statuses": VALID_STATUSES,
    }


# ---------------- STUDENT PAGES ----------------
@pages_bp.get("/student")
@role_required("student")
def student_dashboard():
    return render_template(
        "student/dashboard.html",
        **_common_ctx("dashboard", "Student Hub", "Track your campus requests and report new facility issues."),
    )


@pages_bp.get("/student/submit")
@role_required("student")
def student_submit():
    return render_template(
        "student/submit.html",
        **_common_ctx("submit", "Submit Complaint", "Report a maintenance issue with location details and an optional photo."),
    )


@pages_bp.get("/student/complaints")
@role_required("student")
def student_complaints():
    return render_template(
        "student/complaints.html",
        **_common_ctx("complaints", "My Complaints", "Search, filter, and follow the live timeline of every ticket you submitted."),
    )


@pages_bp.get("/student/notifications")
@role_required("student")
def student_notifications():
    return render_template(
        "student/notifications.html",
        **_common_ctx("notifications", "Notifications", "Real-time updates when staff are assigned or tasks are resolved."),
    )


@pages_bp.get("/student/profile")
@role_required("student")
def student_profile():
    return render_template(
        "student/profile.html",
        **_common_ctx("profile", "Demo Profile", "Active student presentation account details and ticket summary."),
    )


# ---------------- ADMIN PAGES ----------------
@pages_bp.get("/admin")
@role_required("admin")
def admin_dashboard():
    return render_template(
        "admin/dashboard.html",
        **_common_ctx("dashboard", "Command Center", "Live campus maintenance operations, KPIs, and triage queue."),
    )


@pages_bp.get("/admin/complaints")
@role_required("admin")
def admin_complaints():
    return render_template(
        "admin/complaints.html",
        **_common_ctx("complaints", "All Complaints", "Assign staff, adjust priority, add internal notes, and update status."),
    )


@pages_bp.get("/admin/staff")
@role_required("admin")
def admin_staff():
    return render_template(
        "admin/staff.html",
        **_common_ctx("staff", "Maintenance Staff", "Manage demo technician records, specialties, and live workloads."),
    )


@pages_bp.get("/admin/categories")
@role_required("admin")
def admin_categories():
    return render_template(
        "admin/categories.html",
        **_common_ctx("categories", "Categories", "Organize complaint types and campus service classifications."),
    )


@pages_bp.get("/admin/analytics")
@role_required("admin")
def admin_analytics():
    return render_template(
        "admin/analytics.html",
        **_common_ctx("analytics", "Analytics & SLA", "Monitor resolution velocity, bottlenecks, and building hotspots."),
    )


@pages_bp.get("/admin/activity")
@role_required("admin")
def admin_activity():
    return render_template(
        "admin/activity.html",
        **_common_ctx("activity", "Activity Audit", "Chronological trail of every campus maintenance action."),
    )


# ---------------- STAFF PAGES ----------------
@pages_bp.get("/staff")
@role_required("staff")
def staff_dashboard():
    return render_template(
        "staff/dashboard.html",
        **_common_ctx("dashboard", "Maintenance Workspace", "Review your priority queue, accept jobs, and log progress."),
    )


@pages_bp.get("/staff/tasks")
@role_required("staff")
def staff_tasks():
    return render_template(
        "staff/tasks.html",
        **_common_ctx("tasks", "Assigned Tasks", "Accept work orders, update status, and submit resolution notes."),
    )


@pages_bp.get("/staff/history")
@role_required("staff")
def staff_history():
    return render_template(
        "staff/history.html",
        **_common_ctx("history", "Work History", "Completed resolutions and personal performance metrics."),
    )


@pages_bp.get("/staff/profile")
@role_required("staff")
def staff_profile():
    return render_template(
        "staff/profile.html",
        **_common_ctx("profile", "Technician Profile", "Active maintenance demo account information and workload summary."),
    )


# ---------------- AUTHORIZED UPLOADS ----------------
@pages_bp.get("/uploads/<path:filename>")
@login_required
def serve_upload(filename: str):
    safe_name = Path(filename).name
    if safe_name != filename:
        abort(404)

    db = get_session()
    user = load_current_user()
    complaint = db.execute(select(Complaint).where(Complaint.image == safe_name)).scalar_one_or_none()
    if not complaint:
        abort(404)

    if not can_view_complaint(user, complaint):
        abort(403)

    upload_dir = current_app.config["UPLOAD_FOLDER"]
    if not (upload_dir / safe_name).is_file():
        abort(404)

    return send_from_directory(str(upload_dir), safe_name)
