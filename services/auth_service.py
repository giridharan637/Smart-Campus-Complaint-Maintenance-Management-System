from functools import wraps

from flask import g, jsonify, redirect, render_template, request, session, url_for
from sqlalchemy import select

from extensions import get_session
from models import User

DEMO_ACCOUNTS = {
    "student": "student@campus.demo",
    "admin": "admin@campus.demo",
}


def get_active_staff_accounts(db) -> list[User]:
    """Retrieve all active maintenance staff accounts dynamically from the database."""
    return (
        db.execute(
            select(User)
            .where(User.role == "staff", User.is_active.is_(True))
            .order_by(User.id.asc())
        )
        .scalars()
        .all()
    )

ROLE_HOME = {
    "student": "pages.student_dashboard",
    "admin": "pages.admin_dashboard",
    "staff": "pages.staff_dashboard",
}

ROLE_LABELS = {
    "student": "Student",
    "admin": "Administrator",
    "staff": "Maintenance Staff",
}


def load_current_user() -> User | None:
    """Resolve the active demo user from Flask session."""
    if hasattr(g, "_current_user"):
        return g._current_user

    user_id = session.get("user_id")
    role = session.get("role")
    if not user_id or not role:
        g._current_user = None
        return None

    db = get_session()
    user = db.execute(select(User).where(User.id == user_id, User.is_active.is_(True))).scalar_one_or_none()
    if not user or user.role != role:
        session.clear()
        g._current_user = None
        return None

    g._current_user = user
    return user


def set_demo_session(user: User) -> None:
    """Store selected demo account inside the Flask session."""
    session.clear()
    session["user_id"] = user.id
    session["role"] = user.role
    session["email"] = user.email
    session["name"] = user.name
    session["demo_mode"] = True
    g._current_user = user


def clear_demo_session() -> None:
    session.clear()
    g._current_user = None


def _is_api_request() -> bool:
    return request.path.startswith("/api/") or request.accept_mimetypes.best == "application/json"


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = load_current_user()
        if not user:
            if _is_api_request():
                return jsonify({"error": "Authentication required. Please select a demo role."}), 401
            return redirect(url_for("auth.login_page"))
        return fn(*args, **kwargs)

    return wrapper


def role_required(*allowed_roles: str):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = load_current_user()
            if not user:
                if _is_api_request():
                    return jsonify({"error": "Authentication required. Please select a demo role."}), 401
                return redirect(url_for("auth.login_page"))
            if user.role not in allowed_roles:
                if _is_api_request():
                    return (
                        jsonify(
                            {
                                "error": "Forbidden. Your current role does not have permission for this action.",
                                "required_roles": list(allowed_roles),
                                "current_role": user.role,
                            }
                        ),
                        403,
                    )
                return render_template("errors/403.html", user=user, required_roles=allowed_roles), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator
