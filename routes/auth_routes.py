from flask import Blueprint, jsonify, redirect, render_template, request, url_for
from sqlalchemy import select

from extensions import get_session
from models import User
from services.auth_service import (
    DEMO_ACCOUNTS,
    ROLE_HOME,
    clear_demo_session,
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

    return render_template("login.html", demo_users=demo_users, current_user=user)


@auth_bp.post("/api/auth/demo-login")
def demo_login():
    data = request.get_json(silent=True) or {}
    role = (data.get("role") or "").strip().lower()
    if role not in DEMO_ACCOUNTS:
        return jsonify({"error": "Invalid demo role selected."}), 400

    db = get_session()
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
