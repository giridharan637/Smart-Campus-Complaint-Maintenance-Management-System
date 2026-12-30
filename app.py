from flask import Flask, jsonify, render_template, request
from werkzeug.exceptions import RequestEntityTooLarge

from config import Config
from extensions import get_session, init_db
from routes.api_admin import admin_bp
from routes.api_complaints import complaints_bp
from routes.auth_routes import auth_bp
from routes.page_routes import pages_bp
from services.auth_service import load_current_user
from services.seed_service import seed_demo_data


def create_app(config_class=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Initialize database & idempotent demo data
    init_db(app)
    with app.app_context():
        db = get_session()
        seed_demo_data(db)

    # Register blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(pages_bp)
    app.register_blueprint(complaints_bp)
    app.register_blueprint(admin_bp)

    @app.get("/health")
    def health_check():
        return jsonify({"status": "ok", "service": "smart-campus"})

    @app.errorhandler(404)
    def handle_404(_err):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Endpoint or resource not found."}), 404
        return render_template("errors/404.html", user=load_current_user()), 404

    @app.errorhandler(403)
    def handle_403(_err):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Forbidden."}), 403
        return render_template("errors/403.html", user=load_current_user(), required_roles=[]), 403

    @app.errorhandler(RequestEntityTooLarge)
    def handle_large_file(_err):
        return jsonify({"error": "Uploaded image exceeds the 5 MB size limit."}), 413

    @app.errorhandler(500)
    def handle_500(_err):
        if request.path.startswith("/api/"):
            return jsonify({"error": "An internal server error occurred."}), 500
        return render_template("errors/404.html", user=load_current_user(), error_code=500), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
