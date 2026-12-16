import os

from dotenv import load_dotenv
from flask import Flask
from flask_cors import CORS
from sqlalchemy import event, text
from sqlalchemy.engine import Engine

from models import db, get_walk_in_customer
from routes import bp

load_dotenv()

PUBLIC_TABLES = ("customers", "sales", "payments", "daily_stock")


@event.listens_for(Engine, "connect")
def _enable_sqlite_foreign_keys(dbapi_connection, connection_record):
    # SQLite ignores ON DELETE CASCADE unless foreign keys are switched on.
    if dbapi_connection.__class__.__module__.startswith("sqlite3"):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def _lock_down_postgres_rls():
    """Enable RLS on public tables in Supabase so the anon Data API cannot read/write rows.
    The backend DATABASE_URL user (postgres) has BYPASSRLS and continues to work normally.
    """
    for table in PUBLIC_TABLES:
        db.session.execute(text(f'ALTER TABLE IF EXISTS "{table}" ENABLE ROW LEVEL SECURITY'))
    db.session.commit()


def create_app():
    app = Flask(__name__)

    origins = os.environ.get("CORS_ORIGINS", "*").strip()
    parsed_origins = [o.strip().rstrip("/") for o in origins.split(",") if o.strip()] if origins != "*" else "*"
    CORS(app, origins=parsed_origins)

    db_uri = os.environ.get("DATABASE_URL", "sqlite:///milk.db").strip()
    if db_uri.startswith("postgres://"):
        db_uri = db_uri.replace("postgres://", "postgresql://", 1)

    is_postgres = db_uri.startswith("postgresql")

    app.config["SQLALCHEMY_DATABASE_URI"] = db_uri
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    if is_postgres:
        # Sized safely for Supabase Session Pooler across multiple Gunicorn workers.
        app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
            "pool_pre_ping": True,
            "pool_recycle": 300,
            "pool_size": 3,
            "max_overflow": 2,
        }
    app.json.sort_keys = False

    db.init_app(app)
    app.register_blueprint(bp)

    @app.get("/")
    def index():
        return {
            "status": "ok",
            "service": "milk-tracker",
            "database": "postgresql" if is_postgres else "sqlite",
        }

    with app.app_context():
        db.create_all()
        if is_postgres:
            _lock_down_postgres_rls()
        get_walk_in_customer()

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_DEBUG", "0") == "1"
    app.run(host="0.0.0.0", debug=debug, port=port)
