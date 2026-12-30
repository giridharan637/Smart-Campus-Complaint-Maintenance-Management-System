from flask import Blueprint, jsonify, redirect, render_template, request, url_for
from sqlalchemy import select

from extensions import get_session
from models import User
from services.auth_service import (
    DEMO_ACCOUNTS,
    ROLE_HOME,
    clear_demo_session,
    get_active_staff_accounts,
    load_current_user,
    set_demo_session,
)

auth_bp = Blueprint("auth", __name__)


@auth_bp.get("/")
def root():
    user = load_current_user()
    if user:
        return redirect(url_for(ROLE_HOME[user.role]))
    return redirect(url_for("auth.login_page"))


@auth_bp.get("/login")
def login_page():
    user = load_current_user()
    if user and request.args.get("switch") != "1":
        return redirect(url_for(ROLE_HOME[user.role]))

    db = get_session()
    demo_users = {}
    for role, email in DEMO_ACCOUNTS.items():
        u = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if u:
            demo_users[role] = u.to_dict()

    staff_accounts = [s.to_dict() for s in get_active_staff_accounts(db)]
    if staff_accounts:
        demo_users["staff"] = staff_accounts[0]

    return render_template(
        "login.html",
        demo_users=demo_users,
        staff_accounts=staff_accounts,
        current_user=user,
    )


@auth_bp.post("/api/auth/demo-login")
def demo_login():
    data = request.get_json(silent=True) or {}
    role = (data.get("role") or "").strip().lower()
    if role not in ("student", "admin", "staff"):
        return jsonify({"error": "Invalid demo role selected."}), 400

    db = get_session()
    if role == "staff":
        raw_user_id = data.get("user_id") if data.get("user_id") is not None else data.get("staff_id")
        raw_email = (data.get("email") or "").strip().lower()

        if raw_user_id is not None and str(raw_user_id).strip() != "":
            try:
                staff_id = int(raw_user_id)
            except (TypeError, ValueError):
                return jsonify({"error": "Invalid maintenance staff ID."}), 400
            user = db.execute(
                select(User).where(
                    User.id == staff_id,
                    User.role == "staff",
                    User.is_active.is_(True),
                )
            ).scalar_one_or_none()
            if not user:
                return jsonify({"error": "Selected maintenance staff account is unavailable."}), 404
        elif raw_email:
            user = db.execute(
                select(User).where(
                    User.email == raw_email,
                    User.role == "staff",
                    User.is_active.is_(True),
                )
            ).scalar_one_or_none()
            if not user:
                return jsonify({"error": f"Maintenance staff account {raw_email} is unavailable."}), 404
        else:
            staff_accounts = get_active_staff_accounts(db)
            user = staff_accounts[0] if staff_accounts else None
            if not user:
                return jsonify({"error": "No active maintenance staff accounts are available."}), 404
    else:
        email = DEMO_ACCOUNTS[role]
        user = db.execute(select(User).where(User.email == email, User.is_active.is_(True))).scalar_one_or_none()
        if not user:
            return jsonify({"error": f"Demo account {email} is unavailable."}), 404

    set_demo_session(user)
    return jsonify(
        {
            "message": f"Signed in as {user.name} ({role.title()} Demo Mode).",
            "user": user.to_dict(),
            "redirect_url": url_for(ROLE_HOME[user.role]),
        }
    )


@auth_bp.post("/api/auth/logout")
def api_logout():
    clear_demo_session()
    return jsonify({"message": "Exited demo session.", "redirect_url": url_for("auth.login_page")})


@auth_bp.route("/logout", methods=["GET", "POST"])
def logout():
    clear_demo_session()
    return redirect(url_for("auth.login_page"))


@auth_bp.get("/api/auth/me")
def current_user_info():
    user = load_current_user()
    if not user:
        return jsonify({"authenticated": False, "user": None}), 401
    return jsonify({"authenticated": True, "demo_mode": True, "user": user.to_dict()})
