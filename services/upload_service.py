import uuid
from pathlib import Path

from flask import current_app
from PIL import Image, UnidentifiedImageError
from werkzeug.utils import secure_filename


def allowed_file(filename: str) -> bool:
    if not filename or "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in current_app.config["ALLOWED_EXTENSIONS"]


def save_uploaded_image(file_storage) -> tuple[str | None, str | None]:
    """Validate and save an uploaded image safely.

    Returns (stored_filename, error_message).
    """
    if not file_storage or not file_storage.filename:
        return None, None

    original_name = secure_filename(file_storage.filename)
    if not allowed_file(original_name):
        allowed = ", ".join(sorted(current_app.config["ALLOWED_EXTENSIONS"]))
        return None, f"Unsupported image format. Allowed types: {allowed}."

    ext = original_name.rsplit(".", 1)[1].lower()
    # Verify actual image content with Pillow to prevent spoofed extensions
    try:
        file_storage.stream.seek(0)
        with Image.open(file_storage.stream) as img:
            img.verify()
        file_storage.stream.seek(0)
    except (UnidentifiedImageError, OSError, ValueError):
        return None, "Uploaded file is not a valid image."

    upload_dir: Path = current_app.config["UPLOAD_FOLDER"]
    upload_dir.mkdir(parents=True, exist_ok=True)

    stored_name = f"{uuid.uuid4().hex}.{ext}"
    target_path = upload_dir / stored_name
    file_storage.save(str(target_path))
    return stored_name, None


def remove_uploaded_image(filename: str | None) -> None:
    """Safely delete an uploaded image from disk if it exists."""
    if not filename:
        return
    # Guard against path traversal
    safe_name = Path(filename).name
    target = current_app.config["UPLOAD_FOLDER"] / safe_name
    if target.is_file():
        try:
            target.unlink()
        except OSError:
            pass
