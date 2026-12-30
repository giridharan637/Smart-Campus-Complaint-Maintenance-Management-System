FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    INSTANCE_DIR=/app/instance \
    UPLOAD_FOLDER=/app/uploads

WORKDIR /app

# Install dependencies first for efficient Docker layer caching
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source
COPY . .

# Ensure persistent volume mount points exist
RUN mkdir -p /app/instance /app/uploads

EXPOSE 5000

# Initialize database & run idempotent seeding ONCE before Gunicorn workers fork.
# `exec` promotes Gunicorn to PID 1 for clean signal handling on container stop.
CMD ["sh", "-c", "mkdir -p \"$INSTANCE_DIR\" \"$UPLOAD_FOLDER\" && python init_db.py && exec gunicorn --bind 0.0.0.0:5000 --workers 2 --threads 4 --timeout 60 app:app"]
