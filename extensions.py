from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, scoped_session, sessionmaker


class Base(DeclarativeBase):
    pass


engine = None
SessionLocal = None


def init_db(app):
    """Initialize SQLAlchemy engine, scoped session, and create tables."""
    global engine, SessionLocal

    app.config["INSTANCE_DIR"].mkdir(parents=True, exist_ok=True)
    app.config["UPLOAD_FOLDER"].mkdir(parents=True, exist_ok=True)

    db_uri = app.config["SQLALCHEMY_DATABASE_URI"]
    connect_args = {"check_same_thread": False} if db_uri.startswith("sqlite") else {}

    engine = create_engine(
        db_uri,
        connect_args=connect_args,
        future=True,
        pool_pre_ping=True,
    )

    # Enable foreign key constraints on SQLite connections
    if db_uri.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    SessionLocal = scoped_session(session_factory)

    # Import models so metadata knows every table
    import models  # noqa: F401
    Base.metadata.create_all(bind=engine)

    @app.teardown_appcontext
    def remove_session(_exc=None):
        if SessionLocal is not None:
            SessionLocal.remove()


def get_session():
    """Return the active request-scoped SQLAlchemy session."""
    return SessionLocal()
