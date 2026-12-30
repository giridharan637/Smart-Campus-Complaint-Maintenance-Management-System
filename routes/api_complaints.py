
from flask import Blueprint, jsonify, request
from sqlalchemy import case, func, select

from extensions import get_session
from models import Assignment, Category, Complaint, User, utcnow
from services.auth_service import load_current_user, login_required, role_required
from services.complaint_service import (
    CAMPUS_BUILDINGS,
    VALID_PRIORITIES,
    VALID_STATUSES,
    apply_filters,
    can_view_complaint,
    complaint_query,
    compute_staff_stats_breakdown,
    compute_stats,
    get_complaint_with_details,
    get_notifications_for_user,
    log_activity,
    validate_complaint_fields,
)
from services.upload_service import remove_uploaded_image, save_uploaded_image

complaints_bp = Blueprint("api_complaints", __name__, url_prefix="/api")


@complaints_bp.get("/meta")
@login_required
def get_meta():
    db = get_session()
    cats = db.execute(select(Category).order_by(Category.name)).scalars().all()

    payload = {
        "categories": [c.to_dict() for c in cats],
        "buildings": CAMPUS_BUILDINGS,
        "priorities": VALID_PRIORITIES,
        "statuses": VALID_STATUSES,
    }

    user = load_current_user()

    if user.role == "admin":
        staff = db.execute(
            select(User).where(
                User.role == "staff",
                User.is_active.is_(True)
            ).order_by(User.name)
        ).scalars().all()

        payload["staff"] = [s.to_dict() for s in staff]

    return jsonify(payload)


@complaints_bp.get("/stats")
@login_required
def stats():
    db = get_session()
    user = load_current_user()
    return jsonify(compute_stats(db, user))


@complaints_bp.get("/notifications")
@login_required
def notifications():
    db = get_session()
    user = load_current_user()

    limit = min(50, max(1, request.args.get("limit", default=20, type=int)))
    items = get_notifications_for_user(db, user, limit=limit)

    return jsonify({
        "notifications": items,
        "count": len(items)
    })


@complaints_bp.get("/staff/stats")
@role_required("staff")
def staff_stats():
    db = get_session()
    user = load_current_user()
    return jsonify(compute_staff_stats_breakdown(db, user))


@complaints_bp.get("/complaints")
@login_required
def list_complaints():
    db = get_session()
    user = load_current_user()

    page = max(1, request.args.get("page", default=1, type=int))
    per_page = min(50, max(1, request.args.get("per_page", default=10, type=int)))
    sort = (request.args.get("sort") or "newest").strip()

    count_stmt = select(func.count(func.distinct(Complaint.id))).select_from(Complaint)
    count_stmt = apply_filters(count_stmt, user, request.args)

    total = db.execute(count_stmt).scalar() or 0

    stmt = apply_filters(complaint_query(), user, request.args)

    if sort == "priority":
        priority_rank = case(
            (Complaint.priority == "Critical", 0),
            (Complaint.priority == "High", 1),
            (Complaint.priority == "Medium", 2),
            else_=3,
        )
        stmt = stmt.order_by(
            priority_rank.asc(),
            Complaint.created_at.desc()
        )

    elif sort == "oldest":
        stmt = stmt.order_by(
            Complaint.created_at.asc(),
            Complaint.id.asc()
        )

    elif sort == "updated":
        stmt = stmt.order_by(
            Complaint.updated_at.desc(),
            Complaint.id.desc()
        )

    else:
        stmt = stmt.order_by(
            Complaint.created_at.desc(),
            Complaint.id.desc()
        )

    offset = (page - 1) * per_page
    items = db.execute(
        stmt.offset(offset).limit(per_page)
    ).unique().scalars().all()

    include_internal = user.role == "admin"
    total_pages = max(1, (total + per_page - 1) // per_page)

    return jsonify({
        "complaints": [
            c.to_dict(include_internal=include_internal)
            for c in items
        ],
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
            "has_prev": page > 1,
            "has_next": page < total_pages,
        },
    })


# NEW FEATURE: DUPLICATE COMPLAINT DETECTION

@complaints_bp.post("/complaints")
@role_required("student")
def create_complaint():

    db = get_session()
    user = load_current_user()

    if request.content_type and "multipart/form-data" in request.content_type:
        data = request.form.to_dict()
        image_file = request.files.get("image")
    else:
        data = request.get_json(silent=True) or {}
        image_file = None

    cleaned, errors = validate_complaint_fields(
        data, db, partial=False
    )

    if errors:
        return jsonify({
            "error": errors[0],
            "errors": errors
        }), 400

    # Check for duplicate complaint

    duplicate = db.execute(
        select(Complaint).where(
            Complaint.student_id == user.id,
            Complaint.category_id == cleaned["category_id"],
            Complaint.building == cleaned["building"],
            Complaint.room_number == cleaned["room_number"],
            Complaint.status.notin_(["Resolved", "Rejected"])
        ).order_by(Complaint.created_at.desc())
    ).scalars().first()

    if duplicate:
        return jsonify({
            "error": "Similar complaint already exists!",
            "existing_ticket": duplicate.id,
            "ticket_code": f"CMP-{duplicate.id:04d}",
            "message": "Please track your existing complaint."
        }), 409

    stored_image = None

    if image_file and image_file.filename:
        stored_image, img_err = save_uploaded_image(image_file)

        if img_err:
            return jsonify({"error": img_err}), 400

    complaint = Complaint(
        title=cleaned["title"],
        description=cleaned["description"],
        category_id=cleaned["category_id"],
        student_id=user.id,
        building=cleaned["building"],
        room_number=cleaned["room_number"],
        priority=cleaned["priority"],
        status="Submitted",
        image=stored_image,
        created_at=utcnow(),
        updated_at=utcnow(),
    )

    db.add(complaint)
    db.flush()

    log_activity(
        db,
        actor=user,
        action="Complaint Submitted",
        details=f"Reported {complaint.priority} priority issue in {complaint.building}, {complaint.room_number}.",
        complaint_id=complaint.id,
    )

    db.commit()

    saved = get_complaint_with_details(db, complaint.id)

    return (
        jsonify({
            "message": f"Complaint {saved.to_dict()['ticket_code']} submitted successfully.",
            "complaint": saved.to_dict(
                include_details=True,
                include_internal=False
            ),
        }),
        201,
    )


@complaints_bp.get("/complaints/<int:complaint_id>")
@login_required
def get_complaint(complaint_id: int):

    db = get_session()
    user = load_current_user()

    complaint = get_complaint_with_details(db, complaint_id)

    if not complaint:
        return jsonify({"error": "Complaint not found."}), 404

    if not can_view_complaint(user, complaint):
        return jsonify({
            "error": "You do not have permission to view this complaint."
        }), 403

    include_internal = user.role == "admin"

    return jsonify({
        "complaint": complaint.to_dict(
            include_details=True,
            include_internal=include_internal
        )
    })


@complaints_bp.put("/complaints/<int:complaint_id>")
@login_required
def update_complaint(complaint_id: int):

    db = get_session()
    user = load_current_user()

    complaint = get_complaint_with_details(db, complaint_id)

    if not complaint:
        return jsonify({"error": "Complaint not found."}), 404

    if user.role == "staff":
        return jsonify({
            "error": "Staff cannot edit complaint details. Use status or notes actions instead."
        }), 403

    if user.role == "student":

        if complaint.student_id != user.id:
            return jsonify({
                "error": "You can only edit your own complaints."
            }), 403

        if complaint.status != "Submitted":
            return jsonify({
                "error": "Only complaints in Submitted status can be edited by students."
            }), 400

    if request.content_type and "multipart/form-data" in request.content_type:
        data = request.form.to_dict()
        image_file = request.files.get("image")
    else:
        data = request.get_json(silent=True) or {}
        image_file = None

    cleaned, errors = validate_complaint_fields(
        data, db, partial=True
    )

    if errors:
        return jsonify({
            "error": errors[0],
            "errors": errors
        }), 400

    changed_fields = []

    for field, value in cleaned.items():
        if getattr(complaint, field) != value:
            setattr(complaint, field, value)
            changed_fields.append(field)

    if image_file and image_file.filename:

        new_img, img_err = save_uploaded_image(image_file)

        if img_err:
            return jsonify({"error": img_err}), 400

        old_img = complaint.image
        complaint.image = new_img

        remove_uploaded_image(old_img)
        changed_fields.append("image")

    if user.role == "admin":

        if "priority" in changed_fields:
            log_activity(
                db,
                actor=user,
                action="Priority Updated",
                details=f"Priority changed to {complaint.priority}.",
                complaint_id=complaint.id,
            )

        if "internal_note" in data:

            note = (data.get("internal_note") or "").strip()

            if note != complaint.internal_note:
                complaint.internal_note = note

                if note:
                    log_activity(
                        db,
                        actor=user,
                        action="Internal Note Added",
                        details=note,
                        complaint_id=complaint.id,
                    )

        if "status" in data and data["status"] in VALID_STATUSES and data["status"] != complaint.status:

            old_status = complaint.status
            complaint.status = data["status"]

            if complaint.status == "Resolved":
                complaint.resolved_at = utcnow()

            elif old_status == "Resolved":
                complaint.resolved_at = None

            log_activity(
                db,
                actor=user,
                action="Status Updated",
                details=f"Status changed from {old_status} to {complaint.status}.",
                complaint_id=complaint.id,
            )

    elif changed_fields:

        log_activity(
            db,
            actor=user,
            action="Complaint Updated",
            details=f"Student updated: {', '.join(changed_fields)}.",
            complaint_id=complaint.id,
        )

    complaint.updated_at = utcnow()
    db.commit()

    refreshed = get_complaint_with_details(db, complaint.id)

    return jsonify({
        "message": "Complaint updated successfully.",
        "complaint": refreshed.to_dict(
            include_details=True,
            include_internal=(user.role == "admin")
        ),
    })


@complaints_bp.delete("/complaints/<int:complaint_id>")
@login_required
def delete_complaint(complaint_id: int):

    db = get_session()
    user = load_current_user()

    complaint = get_complaint_with_details(db, complaint_id)

    if not complaint:
        return jsonify({"error": "Complaint not found."}), 404

    if user.role == "staff":
        return jsonify({
            "error": "Maintenance staff cannot delete complaints."
        }), 403

    if user.role == "student":

        if complaint.student_id != user.id:
            return jsonify({
                "error": "You can only delete your own complaints."
            }), 403

        if complaint.status != "Submitted":
            return jsonify({
                "error": "Only unreviewed Submitted complaints can be withdrawn."
            }), 400

    image_to_remove = complaint.image
    ticket_code = f"CMP-{complaint.id:04d}"

    db.delete(complaint)
    db.commit()

    remove_uploaded_image(image_to_remove)

    return jsonify({
        "message": f"Complaint {ticket_code} deleted."
    })


@complaints_bp.post("/complaints/<int:complaint_id>/assign")
@role_required("admin")
def assign_staff(complaint_id: int):

    db = get_session()
    admin = load_current_user()
    data = request.get_json(silent=True) or {}

    complaint = get_complaint_with_details(db, complaint_id)

    if not complaint:
        return jsonify({"error": "Complaint not found."}), 404

    try:
        staff_id = int(data.get("staff_id"))
    except (TypeError, ValueError):
        return jsonify({
            "error": "Valid maintenance staff member is required."
        }), 400

    staff_user = db.execute(
        select(User).where(
            User.id == staff_id,
            User.role == "staff",
            User.is_active.is_(True)
        )
    ).scalar_one_or_none()

    if not staff_user:
        return jsonify({
            "error": "Selected maintenance staff member is unavailable."
        }), 404

    current = complaint.current_assignment

    if current and current.staff_id == staff_user.id:
        return jsonify({
            "error": f"Already assigned to {staff_user.name}."
        }), 400

    is_reassign = current is not None

    for a in complaint.assignments:
        if a.is_active:
            a.is_active = False

    new_assignment = Assignment(
        complaint_id=complaint.id,
        staff_id=staff_user.id,
        assigned_by=admin.id,
        assigned_at=utcnow(),
        is_active=True,
    )

    db.add(new_assignment)

    complaint.status = "Assigned"
    complaint.accepted_at = None
    complaint.resolved_at = None
    complaint.updated_at = utcnow()

    action_label = "Staff Reassigned" if is_reassign else "Staff Assigned"

    note_extra = f" Note: {(data.get('note') or '').strip()}" if (data.get("note") or "").strip() else ""

    log_activity(
        db,
        actor=admin,
        action=action_label,
        details=f"{'Reassigned' if is_reassign else 'Assigned'} to {staff_user.name} ({staff_user.specialty}).{note_extra}",
        complaint_id=complaint.id,
    )

    db.commit()

    refreshed = get_complaint_with_details(db, complaint.id)

    return jsonify({
        "message": f"Complaint assigned to {staff_user.name}.",
        "complaint": refreshed.to_dict(
            include_details=True,
            include_internal=True
        ),
    })


@complaints_bp.post("/complaints/<int:complaint_id>/accept")
@role_required("staff")
def accept_task(complaint_id: int):

    db = get_session()
    staff = load_current_user()

    complaint = get_complaint_with_details(db, complaint_id)

    if not complaint:
        return jsonify({"error": "Complaint not found."}), 404

    active = complaint.current_assignment

    if not active or active.staff_id != staff.id:
        return jsonify({
            "error": "You can only accept tasks assigned to your account."
        }), 403

    if complaint.status not in ("Assigned", "In Progress"):
        return jsonify({
            "error": f"Cannot accept a task with status '{complaint.status}'."
        }), 400

    if complaint.accepted_at:
        return jsonify({
            "message": "Task was already accepted.",
            "complaint": complaint.to_dict(include_details=True)
        })

    complaint.accepted_at = utcnow()
    complaint.updated_at = utcnow()

    log_activity(
        db,
        actor=staff,
        action="Task Accepted",
        details=f"{staff.name} accepted the task and queued it for on-site inspection.",
        complaint_id=complaint.id,
    )

    db.commit()

    refreshed = get_complaint_with_details(db, complaint.id)

    return jsonify({
        "message": "Task accepted successfully.",
        "complaint": refreshed.to_dict(include_details=True),
    })


@complaints_bp.post("/complaints/<int:complaint_id>/status")
@role_required("admin", "staff")
def update_status(complaint_id: int):

    db = get_session()
    user = load_current_user()
    data = request.get_json(silent=True) or {}

    complaint = get_complaint_with_details(db, complaint_id)

    if not complaint:
        return jsonify({"error": "Complaint not found."}), 404

    new_status = (data.get("status") or "").strip()

    if new_status not in VALID_STATUSES:
        return jsonify({
            "error": f"Status must be one of: {', '.join(VALID_STATUSES)}."
        }), 400

    note = (data.get("note") or data.get("resolution_note") or "").strip()

    if user.role == "staff":

        active = complaint.current_assignment

        if not active or active.staff_id != user.id:
            return jsonify({
                "error": "You can only update status for tasks assigned to you."
            }), 403

        if new_status not in ("In Progress", "Resolved"):
            return jsonify({
                "error": "Staff can update status only to 'In Progress' or 'Resolved'."
            }), 403

        if new_status == "Resolved" and len(note) < 5:
            return jsonify({
                "error": "Please provide a clear resolution description (at least 5 characters)."
            }), 400

        if not complaint.accepted_at:
            complaint.accepted_at = utcnow()

    old_status = complaint.status
    complaint.status = new_status
    complaint.updated_at = utcnow()

    if new_status == "Resolved":

        complaint.resolved_at = utcnow()

        if note:
            complaint.resolution_note = note

        log_activity(
            db,
            actor=user,
            action="Task Resolved",
            details=note or f"Marked as Resolved by {user.name}.",
            complaint_id=complaint.id,
        )

    else:

        if old_status == "Resolved":
            complaint.resolved_at = None

        details = f"Status changed from {old_status} to {new_status}."

        if note:
            details += f" Note: {note}"

        log_activity(
            db,
            actor=user,
            action="Status Updated",
            details=details,
            complaint_id=complaint.id,
        )

    db.commit()

    refreshed = get_complaint_with_details(db, complaint.id)

    return jsonify({
        "message": f"Status updated to {new_status}",
        "complaint": refreshed.to_dict(
            include_details=True,
            include_internal=(user.role == "admin")
        ),
    })


@complaints_bp.post("/complaints/<int:complaint_id>/notes")
@role_required("admin", "staff")
def add_note(complaint_id: int):

    db = get_session()
    user = load_current_user()
    data = request.get_json(silent=True) or {}

    complaint = get_complaint_with_details(db, complaint_id)

    if not complaint:
        return jsonify({"error": "Complaint not found."}), 404

    note = (data.get("note") or "").strip()

    if len(note) < 3:
        return jsonify({"error": "Note must be at least 3 characters."}), 400

    note_type = (data.get("type") or ("internal" if user.role == "admin" else "work")).strip()

    if user.role == "staff":

        active = complaint.current_assignment

        if not active or active.staff_id != user.id:
            return jsonify({
                "error": "You can only add notes to tasks assigned to you."
            }), 403

        action = "Work Note Added"

    else:

        if note_type == "internal":
            complaint.internal_note = note
            action = "Internal Note Added"
        else:
            action = "Admin Update"

    complaint.updated_at = utcnow()

    log_activity(
        db,
        actor=user,
        action=action,
        details=note,
        complaint_id=complaint.id,
    )

    db.commit()

    refreshed = get_complaint_with_details(db, complaint.id)

    return jsonify({
        "message": "Note saved successfully.",
        "complaint": refreshed.to_dict(
            include_details=True,
            include_internal=(user.role == "admin")
        ),
    })
