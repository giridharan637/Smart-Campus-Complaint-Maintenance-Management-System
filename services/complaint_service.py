from collections import defaultdict
from datetime import datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import joinedload

from models import ActivityLog, Assignment, Category, Complaint, User, utcnow

VALID_STATUSES = ["Submitted", "Assigned", "In Progress", "Resolved", "Rejected"]
VALID_PRIORITIES = ["Low", "Medium", "High", "Critical"]
PRIORITY_ORDER = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}

CAMPUS_BUILDINGS = [
    "Academic Block A",
    "Academic Block B",
    "Engineering Lab Complex",
    "Central Library",
    "Hostel North",
    "Hostel South",
    "Student Union & Cafeteria",
    "Sports & Recreation Center",
    "Admin Tower",
    "Auditorium Hall",
]


def log_activity(
    db,
    actor: User | str,
    action: str,
    details: str = "",
    complaint_id: int | None = None,
    actor_role: str | None = None,
) -> ActivityLog:
    if isinstance(actor, User):
        actor_name = actor.name
        role = actor.role
    else:
        actor_name = str(actor)
        role = actor_role or "system"

    entry = ActivityLog(
        complaint_id=complaint_id,
        actor=actor_name,
        actor_role=role,
        action=action,
        details=details,
        created_at=utcnow(),
    )
    db.add(entry)
    return entry


def complaint_query():
    """Base SQLAlchemy query with eager-loaded relationships."""
    return select(Complaint).options(
        joinedload(Complaint.category),
        joinedload(Complaint.student),
        joinedload(Complaint.assignments).joinedload(Assignment.staff),
        joinedload(Complaint.assignments).joinedload(Assignment.assigner),
    )


def get_complaint_with_details(db, complaint_id: int) -> Complaint | None:
    stmt = (
        complaint_query()
        .options(joinedload(Complaint.activity_logs))
        .where(Complaint.id == complaint_id)
    )
    return db.execute(stmt).unique().scalar_one_or_none()


def can_view_complaint(user: User, complaint: Complaint) -> bool:
    if user.role == "admin":
        return True
    if user.role == "student":
        return complaint.student_id == user.id
    if user.role == "staff":
        active = complaint.current_assignment
        return active is not None and active.staff_id == user.id
    return False


def validate_complaint_fields(data: dict, db, partial: bool = False) -> tuple[dict, list[str]]:
    errors = []
    cleaned = {}

    def need(field: str) -> bool:
        return (not partial) or (field in data)

    if need("title"):
        title = (data.get("title") or "").strip()
        if len(title) < 5 or len(title) > 180:
            errors.append("Title must be between 5 and 180 characters.")
        else:
            cleaned["title"] = title

    if need("description"):
        desc = (data.get("description") or "").strip()
        if len(desc) < 10:
            errors.append("Description must be at least 10 characters.")
        else:
            cleaned["description"] = desc

    if need("category_id"):
        raw_cat = data.get("category_id")
        try:
            cat_id = int(raw_cat)
            cat = db.execute(select(Category).where(Category.id == cat_id)).scalar_one_or_none()
            if not cat:
                errors.append("Selected category does not exist.")
            else:
                cleaned["category_id"] = cat.id
        except (TypeError, ValueError):
            errors.append("Valid category is required.")

    if need("building"):
        building = (data.get("building") or "").strip()
        if len(building) < 2 or len(building) > 120:
            errors.append("Building name is required.")
        else:
            cleaned["building"] = building

    if need("room_number"):
        room = (data.get("room_number") or "").strip()
        if len(room) < 1 or len(room) > 60:
            errors.append("Room number is required.")
        else:
            cleaned["room_number"] = room

    if need("priority"):
        priority = (data.get("priority") or "Medium").strip()
        if priority not in VALID_PRIORITIES:
            errors.append(f"Priority must be one of: {', '.join(VALID_PRIORITIES)}.")
        else:
            cleaned["priority"] = priority

    return cleaned, errors


def apply_filters(stmt, user: User, params: dict):
    """Apply role-based scoping plus search/status/priority/category/building filters."""
    if user.role == "student":
        stmt = stmt.where(Complaint.student_id == user.id)
    elif user.role == "staff":
        active_subq = (
            select(Assignment.complaint_id)
            .where(Assignment.staff_id == user.id, Assignment.is_active.is_(True))
        )
        stmt = stmt.where(Complaint.id.in_(active_subq))

    search = (params.get("search") or "").strip()
    if search:
        like_term = f"%{search}%"
        # Support searching by ticket code like CMP-0005 or plain numeric ID
        num_id = None
        cleaned_code = search.upper().replace("CMP-", "").lstrip("0")
        if search.upper().startswith("CMP-") and cleaned_code.isdigit():
            num_id = int(cleaned_code)
        elif search.isdigit():
            num_id = int(search)

        conditions = [
            Complaint.title.ilike(like_term),
            Complaint.description.ilike(like_term),
            Complaint.building.ilike(like_term),
            Complaint.room_number.ilike(like_term),
        ]
        if num_id is not None:
            conditions.append(Complaint.id == num_id)
        stmt = stmt.where(or_(*conditions))

    status = (params.get("status") or "").strip()
    if status and status != "all":
        if status == "pending":
            stmt = stmt.where(Complaint.status.in_(["Submitted", "Assigned"]))
        else:
            stmt = stmt.where(Complaint.status == status)

    priority = (params.get("priority") or "").strip()
    if priority and priority != "all":
        stmt = stmt.where(Complaint.priority == priority)

    category_id = (params.get("category_id") or "").strip()
    if category_id and category_id != "all":
        try:
            stmt = stmt.where(Complaint.category_id == int(category_id))
        except ValueError:
            pass

    building = (params.get("building") or "").strip()
    if building and building != "all":
        stmt = stmt.where(Complaint.building == building)

    staff_id = (params.get("staff_id") or "").strip()
    if user.role == "admin" and staff_id and staff_id != "all":
        if staff_id == "unassigned":
            assigned_subq = select(Assignment.complaint_id).where(Assignment.is_active.is_(True))
            stmt = stmt.where(~Complaint.id.in_(assigned_subq))
        else:
            try:
                sid = int(staff_id)
                assigned_subq = select(Assignment.complaint_id).where(
                    Assignment.staff_id == sid, Assignment.is_active.is_(True)
                )
                stmt = stmt.where(Complaint.id.in_(assigned_subq))
            except ValueError:
                pass

    return stmt


def compute_stats(db, user: User) -> dict:
    """Compute live KPI counts scoped to the current user's role."""
    stmt = select(Complaint.status, func.count(Complaint.id)).group_by(Complaint.status)
    if user.role == "student":
        stmt = stmt.where(Complaint.student_id == user.id)
    elif user.role == "staff":
        active_subq = select(Assignment.complaint_id).where(
            Assignment.staff_id == user.id, Assignment.is_active.is_(True)
        )
        stmt = stmt.where(Complaint.id.in_(active_subq))

    rows = db.execute(stmt).all()
    counts = {status: 0 for status in VALID_STATUSES}
    for status, cnt in rows:
        counts[status] = cnt

    total = sum(counts.values())
    resolution_rate = round((counts["Resolved"] / total) * 100, 1) if total else 0.0

    result = {
        "total": total,
        "submitted": counts["Submitted"],
        "pending": counts["Submitted"] + counts["Assigned"],
        "assigned": counts["Assigned"],
        "in_progress": counts["In Progress"],
        "resolved": counts["Resolved"],
        "rejected": counts["Rejected"],
        "resolution_rate": resolution_rate,
    }

    if user.role == "staff":
        # Count accepted vs awaiting acceptance for staff
        active_subq = select(Assignment.complaint_id).where(
            Assignment.staff_id == user.id, Assignment.is_active.is_(True)
        )
        new_assigned = db.execute(
            select(func.count(Complaint.id)).where(
                Complaint.id.in_(active_subq),
                Complaint.status == "Assigned",
                Complaint.accepted_at.is_(None),
            )
        ).scalar() or 0
        critical_open = db.execute(
            select(func.count(Complaint.id)).where(
                Complaint.id.in_(active_subq),
                Complaint.priority.in_(["High", "Critical"]),
                Complaint.status.in_(["Assigned", "In Progress"]),
            )
        ).scalar() or 0
        result["new_assigned"] = new_assigned
        result["critical_open"] = critical_open

    if user.role == "admin":
        active_staff = db.execute(
            select(func.count(User.id)).where(User.role == "staff", User.is_active.is_(True))
        ).scalar() or 0
        category_count = db.execute(select(func.count(Category.id))).scalar() or 0
        result["active_staff"] = active_staff
        result["category_count"] = category_count

        # Average resolution time in hours
        resolved_items = db.execute(
            select(Complaint.created_at, Complaint.resolved_at).where(
                Complaint.status == "Resolved",
                Complaint.resolved_at.is_not(None),
            )
        ).all()
        if resolved_items:
            total_hours = sum(
                max(0.1, (res_at - cr_at).total_seconds() / 3600.0)
                for cr_at, res_at in resolved_items
            )
            result["avg_resolution_hours"] = round(total_hours / len(resolved_items), 1)
        else:
            result["avg_resolution_hours"] = 0.0

    return result


def compute_admin_analytics(db) -> dict:
    """Rich dataset for Chart.js visualizations in the Admin Command Center."""
    complaints = db.execute(
        select(Complaint).options(
            joinedload(Complaint.category),
            joinedload(Complaint.assignments).joinedload(Assignment.staff),
        )
    ).unique().scalars().all()

    by_status = {s: 0 for s in VALID_STATUSES}
    by_priority = {p: 0 for p in VALID_PRIORITIES}
    by_category = defaultdict(int)
    by_building = defaultdict(int)
    resolution_hours_by_cat = defaultdict(list)

    for c in complaints:
        by_status[c.status] = by_status.get(c.status, 0) + 1
        by_priority[c.priority] = by_priority.get(c.priority, 0) + 1
        cat_name = c.category.name if c.category else "Other"
        by_category[cat_name] += 1
        by_building[c.building] += 1
        if c.status == "Resolved" and c.resolved_at:
            hrs = max(0.5, (c.resolved_at - c.created_at).total_seconds() / 3600.0)
            resolution_hours_by_cat[cat_name].append(hrs)

    # Trend across the last 14 days
    today = utcnow().date()
    days = [(today - timedelta(days=i)) for i in range(13, -1, -1)]
    created_by_day = defaultdict(int)
    resolved_by_day = defaultdict(int)
    for c in complaints:
        if c.created_at:
            created_by_day[c.created_at.date()] += 1
        if c.resolved_at:
            resolved_by_day[c.resolved_at.date()] += 1

    trend = {
        "labels": [d.strftime("%b %d") for d in days],
        "created": [created_by_day[d] for d in days],
        "resolved": [resolved_by_day[d] for d in days],
    }

    # Staff workload breakdown
    staff_users = db.execute(select(User).where(User.role == "staff").order_by(User.name)).scalars().all()
    staff_load = []
    for s in staff_users:
        assigned_cnt = 0
        in_progress_cnt = 0
        resolved_cnt = 0
        for c in complaints:
            active = c.current_assignment
            if active and active.staff_id == s.id:
                if c.status == "Assigned":
                    assigned_cnt += 1
                elif c.status == "In Progress":
                    in_progress_cnt += 1
                elif c.status == "Resolved":
                    resolved_cnt += 1
        staff_load.append(
            {
                "id": s.id,
                "name": s.name,
                "specialty": s.specialty,
                "is_active": s.is_active,
                "assigned": assigned_cnt,
                "in_progress": in_progress_cnt,
                "resolved": resolved_cnt,
                "total": assigned_cnt + in_progress_cnt + resolved_cnt,
            }
        )

    avg_resolution_by_category = {
        cat: round(sum(vals) / len(vals), 1)
        for cat, vals in resolution_hours_by_cat.items()
        if vals
    }

    top_buildings = sorted(by_building.items(), key=lambda x: x[1], reverse=True)[:6]

    return {
        "by_status": by_status,
        "by_priority": by_priority,
        "by_category": dict(sorted(by_category.items(), key=lambda x: x[1], reverse=True)),
        "by_building": dict(top_buildings),
        "avg_resolution_by_category": avg_resolution_by_category,
        "trend": trend,
        "staff_workload": staff_load,
    }


def compute_staff_stats_breakdown(db, staff_user: User) -> dict:
    """Breakdown of completed vs active tasks for staff dashboard & history charts."""
    active_subq = select(Assignment.complaint_id).where(
        Assignment.staff_id == staff_user.id, Assignment.is_active.is_(True)
    )
    tasks = db.execute(
        select(Complaint)
        .options(joinedload(Complaint.category))
        .where(Complaint.id.in_(active_subq))
    ).unique().scalars().all()

    by_status = {s: 0 for s in ["Assigned", "In Progress", "Resolved"]}
    by_priority = {p: 0 for p in VALID_PRIORITIES}
    by_category = defaultdict(int)
    resolution_hours = []

    for t in tasks:
        if t.status in by_status:
            by_status[t.status] += 1
        by_priority[t.priority] = by_priority.get(t.priority, 0) + 1
        by_category[t.category.name if t.category else "Other"] += 1
        if t.status == "Resolved" and t.resolved_at:
            resolution_hours.append(max(0.5, (t.resolved_at - t.created_at).total_seconds() / 3600.0))

    avg_hours = round(sum(resolution_hours) / len(resolution_hours), 1) if resolution_hours else 0.0
    return {
        "by_status": by_status,
        "by_priority": by_priority,
        "by_category": dict(by_category),
        "avg_resolution_hours": avg_hours,
        "completed_count": by_status["Resolved"],
    }


def get_notifications_for_user(db, user: User, limit: int = 20) -> list[dict]:
    """Build role-scoped notification feed from ActivityLog entries."""
    stmt = (
        select(ActivityLog)
        .options(joinedload(ActivityLog.complaint))
        .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
    )

    if user.role == "student":
        own_ids = select(Complaint.id).where(Complaint.student_id == user.id)
        stmt = stmt.where(
            ActivityLog.complaint_id.in_(own_ids),
            ActivityLog.action != "Internal Note Added",
        )
    elif user.role == "staff":
        assigned_ids = select(Assignment.complaint_id).where(
            Assignment.staff_id == user.id, Assignment.is_active.is_(True)
        )
        stmt = stmt.where(
            ActivityLog.complaint_id.in_(assigned_ids),
            ActivityLog.action != "Internal Note Added",
        )

    logs = db.execute(stmt.limit(limit)).unique().scalars().all()
    return [log.to_dict() for log in logs]
