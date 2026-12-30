from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, scoped_session, sessionmaker


class Base(DeclarativeBase):
    pass


engine = None
SessionLocal = None


def init_db(app, create_tables: bool = False):
    """Initialize SQLAlchemy engine and request-scoped session factory.

    Set ``create_tables=True`` only in the single startup initialization step
    (``init_db.py`` or local dev ``__main__``), never inside Gunicorn workers.
    """
    global engine, SessionLocal

    app.config["INSTANCE_DIR"].mkdir(parents=True, exist_ok=True)
    app.config["UPLOAD_FOLDER"].mkdir(parents=True, exist_ok=True)

    db_uri = app.config["SQLALCHEMY_DATABASE_URI"]
    is_sqlite = db_uri.startswith("sqlite")
    connect_args = {"check_same_thread": False, "timeout": 30} if is_sqlite else {}

    engine = create_engine(
        db_uri,
        connect_args=connect_args,
        future=True,
        pool_pre_ping=True,
    )

    # Configure SQLite pragmas for multi-worker safety and referential integrity
    if is_sqlite:
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=30000")
            try:
                cursor.execute("PRAGMA journal_mode=WAL")
            except Exception:
                # Fall back silently if filesystem does not support WAL
                pass
            cursor.close()

    session_factory = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    SessionLocal = scoped_session(session_factory)

    # Ensure ORM models are registered on Base.metadata
    import models  # noqa: F401
    if create_tables:
        Base.metadata.create_all(bind=engine)

    @app.teardown_appcontext
    def remove_session(exc=None):
        if SessionLocal is not None:
            if exc is not None:
                try:
                    SessionLocal.rollback()
                except Exception:
                    pass
            SessionLocal.remove()


def get_session():
    """Return the active request-scoped SQLAlchemy session."""
    return SessionLocal()


def dispose_db():
    """Cleanly close scoped sessions and dispose the engine (useful before fork)."""
    global engine, SessionLocal
    if SessionLocal is not None:
        SessionLocal.remove()
    if engine is not None:
        engine.dispose()
