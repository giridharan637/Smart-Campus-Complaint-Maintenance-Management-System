"""One-time database initialization & idempotent seeding script.

Run once before launching Gunicorn workers so workers never race on DDL or seeding.
"""

from app import create_app
from config import Config
from extensions import dispose_db


def initialize_database(config_class=Config) -> None:
    try:
        create_app(config_class=config_class, initialize_db=True)
        print("[init_db] Database tables verified and demo seed ensured idempotently.")
    finally:
        dispose_db()


if __name__ == "__main__":
    initialize_database()
