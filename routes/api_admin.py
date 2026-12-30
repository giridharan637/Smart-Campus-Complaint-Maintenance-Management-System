from flask import Blueprint, jsonify, request
from sqlalchemy import func, select
from sqlalchemy.orm import joinedload

from extensions import get_session
from models import ActivityLog, Assignment, Category, Complaint, User
from services.auth_service import load_current_user, login_required, role_required
from services.complaint_service import compute_admin_analytics, log_activity

admin_bp = Blueprint("api_admin", __name__, url_prefix="/api")


@admin_bp.get("/categories")
@login_required
def list_categories_public():
    db = get_session()
    rows = db.execute(
        select(Category, func.count(Complaint.id))
        .outerjoin(Complaint, Complaint.category_id == Category.id)
        .group_by(Category.id)
        .order_by(Category.name)
    ).all()
    return jsonify({"categories": [cat.to_dict(complaint_count=cnt) for cat, cnt in rows]})


@admin_bp.get("/admin/analytics")
@role_required("admin")
def admin_analytics():
    db = get_session()
    return jsonify(compute_admin_analytics(db))


@admin_bp.get("/admin/activity")
@role_required("admin")
def admin_activity():
    db = get_session()
    page = max(1, request.args.get("page", default=1, type=int))
    per_page = min(50, max(5, request.args.get("per_page", default=20, type=int)))
    action_filter = (request.args.get("action") or "").strip()

    stmt = select(ActivityLog).options(joinedload(ActivityLog.complaint))
    count_stmt = select(func.count(ActivityLog.id))
    if action_filter and action_filter != "all":
        stmt = stmt.where(ActivityLog.action == action_filter)
        count_stmt = count_stmt.where(ActivityLog.action == action_filter)

    total = db.execute(count_stmt).scalar() or 0
    logs = db.execute(
        stmt.order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
    ).unique().scalars().all()

    return jsonify(
        {
            "logs": [l.to_dict() for l in logs],
            "pagination": {
                "page": page,
                "per_page": per_page,
                "total": total,
                "total_pages": max(1, (total + per_page - 1) // per_page),
            },
        }
    )


# ---------------- STAFF MANAGEMENT ----------------
@admin_bp.get("/admin/staff")
@role_required("admin")
def list_staff():
    db = get_session()
    staff_users = db.execute(select(User).where(User.role == "staff").order_by(User.id)).scalars().all()
    results = []
    for s in staff_users:
        active_assigned = db.execute(
            select(func.count(Assignment.id))
            .join(Complaint, Complaint.id == Assignment.complaint_id)
            .where(
                Assignment.staff_id == s.id,
                Assignment.is_active.is_(True),
                Complaint.status.in_(["Assigned", "In Progress"]),
            )
        ).scalar() or 0
        resolved_cnt = db.execute(
            select(func.count(Assignment.id))
            .join(Complaint, Complaint.id == Assignment.complaint_id)
            .where(
                Assignment.staff_id == s.id,
                Assignment.is_active.is_(True),
                Complaint.status == "Resolved",
            )
        ).scalar() or 0
        item = s.to_dict()
        item["active_tasks"] = active_assigned
        item["resolved_tasks"] = resolved_cnt
        results.append(item)
    return jsonify({"staff": results})


@admin_bp.post("/admin/staff")
@role_required("admin")
def create_staff():
    db = get_session()
    admin = load_current_user()
    data = request.get_json(silent=True) or {}

    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    specialty = (data.get("specialty") or "General Maintenance").strip()
    department = (data.get("department") or "Facilities Maintenance").strip()
    phone = (data.get("phone") or "").strip()

    if len(name) < 2:
        return jsonify({"error": "Staff name is required."}), 400
    if "@" not in email or "." not in email:
        return jsonify({"error": "Valid email address is required."}), 400

    exists = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if exists:
        return jsonify({"error": "A user with that email already exists."}), 409

    staff = User(
        name=name,
        email=email,
        role="staff",
        specialty=specialty,
        department=department,
        phone=phone,
        is_active=True,
    )
    db.add(staff)
    log_activity(db, actor=admin, action="Staff Added", details=f"Added technician {name} ({specialty}).")
    db.commit()

    payload = staff.to_dict()
    payload["active_tasks"] = 0
    payload["resolved_tasks"] = 0
    return jsonify({"message": f"Staff member {name} added.", "staff": payload}), 201


@admin_bp.put("/admin/staff/<int:staff_id>")
@role_required("admin")
def update_staff(staff_id: int):
    db = get_session()
    admin = load_current_user()
    data = request.get_json(silent=True) or {}

    staff = db.execute(select(User).where(User.id == staff_id, User.role == "staff")).scalar_one_or_none()
    if not staff:
        return jsonify({"error": "Staff member not found."}), 404

    if "name" in data:
        name = (data.get("name") or "").strip()
        if len(name) < 2:
            return jsonify({"error": "Staff name must be at least 2 characters."}), 400
        staff.name = name
    if "specialty" in data:
        staff.specialty = (data.get("specialty") or "").strip()
    if "department" in data:
        staff.department = (data.get("department") or "").strip()
    if "phone" in data:
        staff.phone = (data.get("phone") or "").strip()
    if "is_active" in data:
        if not bool(data["is_active"]) and staff.is_active:
            other_active = db.execute(
                select(func.count(User.id)).where(
                    User.role == "staff",
                    User.is_active.is_(True),
                    User.id != staff.id,
                )
            ).scalar() or 0
            if other_active == 0:
                return jsonify({"error": "At least one active maintenance staff account must remain active."}), 400
        staff.is_active = bool(data["is_active"])

    log_activity(db, actor=admin, action="Staff Updated", details=f"Updated technician profile: {staff.name}.")
    db.commit()
    return jsonify({"message": "Staff profile updated.", "staff": staff.to_dict()})


@admin_bp.delete("/admin/staff/<int:staff_id>")
@role_required("admin")
def delete_staff(staff_id: int):
    db = get_session()
    admin = load_current_user()

    staff = db.execute(select(User).where(User.id == staff_id, User.role == "staff")).scalar_one_or_none()
    if not staff:
        return jsonify({"error": "Staff member not found."}), 404
    if staff.is_active:
        other_active = db.execute(
            select(func.count(User.id)).where(
                User.role == "staff",
                User.is_active.is_(True),
                User.id != staff.id,
            )
        ).scalar() or 0
        if other_active == 0:
            return jsonify({"error": "Cannot remove the last active maintenance staff account."}), 400

    active_cnt = db.execute(
        select(func.count(Assignment.id))
        .join(Complaint, Complaint.id == Assignment.complaint_id)
        .where(
            Assignment.staff_id == staff.id,
            Assignment.is_active.is_(True),
            Complaint.status.in_(["Assigned", "In Progress"]),
        )
    ).scalar() or 0
    if active_cnt > 0:
        return jsonify({"error": f"Cannot remove {staff.name} while {active_cnt} active task(s) are assigned. Reassign them first."}), 400

    name = staff.name
    db.delete(staff)
    log_activity(db, actor=admin, action="Staff Removed", details=f"Removed technician record: {name}.")
    db.commit()
    return jsonify({"message": f"Staff member {name} removed."})


# ---------------- CATEGORY MANAGEMENT ----------------
@admin_bp.post("/admin/categories")
@role_required("admin")
def create_category():
    db = get_session()
    admin = load_current_user()
    data = request.get_json(silent=True) or {}

    name = (data.get("name") or "").strip()
    description = (data.get("description") or "").strip()
    icon = (data.get("icon") or "tag").strip()

    if len(name) < 2 or len(name) > 100:
        return jsonify({"error": "Category name must be between 2 and 100 characters."}), 400

    existing = db.execute(select(Category).where(func.lower(Category.name) == name.lower())).scalar_one_or_none()
    if existing:
        return jsonify({"error": "Category with that name already exists."}), 409

    cat = Category(name=name, description=description, icon=icon)
    db.add(cat)
    log_activity(db, actor=admin, action="Category Created", details=f"Created complaint category '{name}'.")
    db.commit()
    return jsonify({"message": f"Category '{name}' created.", "category": cat.to_dict(complaint_count=0)}), 201


@admin_bp.put("/admin/categories/<int:category_id>")
@role_required("admin")
def update_category(category_id: int):
    db = get_session()
    admin = load_current_user()
    data = request.get_json(silent=True) or {}

    cat = db.execute(select(Category).where(Category.id == category_id)).scalar_one_or_none()
    if not cat:
        return jsonify({"error": "Category not found."}), 404

    if "name" in data:
        name = (data.get("name") or "").strip()
        if len(name) < 2 or len(name) > 100:
            return jsonify({"error": "Category name must be between 2 and 100 characters."}), 400
        dup = db.execute(
            select(Category).where(func.lower(Category.name) == name.lower(), Category.id != category_id)
        ).scalar_one_or_none()
        if dup:
            return jsonify({"error": "Another category with that name already exists."}), 409
        cat.name = name

    if "description" in data:
        cat.description = (data.get("description") or "").strip()
    if "icon" in data:
        cat.icon = (data.get("icon") or "tag").strip()

    log_activity(db, actor=admin, action="Category Updated", details=f"Updated complaint category '{cat.name}'.")
    db.commit()
    cnt = db.execute(select(func.count(Complaint.id)).where(Complaint.category_id == cat.id)).scalar() or 0
    return jsonify({"message": "Category updated.", "category": cat.to_dict(complaint_count=cnt)})


@admin_bp.delete("/admin/categories/<int:category_id>")
@role_required("admin")
def delete_category(category_id: int):
    db = get_session()
    admin = load_current_user()

    cat = db.execute(select(Category).where(Category.id == category_id)).scalar_one_or_none()
    if not cat:
        return jsonify({"error": "Category not found."}), 404

    used = db.execute(select(func.count(Complaint.id)).where(Complaint.category_id == cat.id)).scalar() or 0
    if used > 0:
        return jsonify({"error": f"Cannot delete '{cat.name}' because {used} complaint(s) reference it."}), 400

    name = cat.name
    db.delete(cat)
    log_activity(db, actor=admin, action="Category Deleted", details=f"Deleted complaint category '{name}'.")
    db.commit()
    return jsonify({"message": f"Category '{name}' deleted."})
