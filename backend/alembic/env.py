"""
Alembic environment — async-aware setup for SQLAlchemy 2.x + asyncpg.

env.py is the file Alembic always looks for first. It was missing entirely
from the project, which caused:
    ImportError: Can't find Python file alembic/env.py

How the URL is resolved (in priority order):
  1. DATABASE_URL environment variable  (set by docker-compose)
  2. sqlalchemy.url in alembic.ini      (fallback for manual runs)

asyncpg URLs (postgresql+asyncpg://...) are rewritten to the synchronous
psycopg2 driver (postgresql+psycopg2://...) because Alembic's standard
migration runner is synchronous. psycopg2-binary is already in
requirements.txt so this works in the container without any extra install.
"""
import os
import re
from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool
from alembic import context

# ── Load alembic.ini logging config ──────────────────────────────
config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# ── Import all models so autogenerate can detect schema changes ───
# Even if you never use --autogenerate, the import ensures the
# metadata object is populated when Alembic runs.
from app.database import Base          # noqa: E402  (import after sys.path set)
import app.models.db_models            # noqa: F401, E402  (registers all tables)

target_metadata = Base.metadata


def _get_sync_url() -> str:
    """
    Return a psycopg2-compatible connection URL.

    Alembic's standard run_migrations_online() uses a synchronous engine.
    The app's DATABASE_URL uses asyncpg; swapping the driver prefix makes
    it work with psycopg2 without any other changes.
    """
    url = (
        os.environ.get("DATABASE_URL")
        or config.get_main_option("sqlalchemy.url", "")
    )
    # postgresql+asyncpg://...  →  postgresql+psycopg2://...
    url = re.sub(r"^postgresql\+asyncpg", "postgresql+psycopg2", url)
    # plain postgresql://...  stays as-is (psycopg2 default)
    return url


def run_migrations_offline() -> None:
    """
    Run migrations without a live DB connection ('offline' mode).
    Useful for generating a SQL script instead of executing it directly.
    """
    url = _get_sync_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """
    Run migrations against a live database connection ('online' mode).
    This is the default when you run `alembic upgrade head`.
    """
    cfg = config.get_section(config.config_ini_section, {})
    cfg["sqlalchemy.url"] = _get_sync_url()

    connectable = engine_from_config(
        cfg,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,   # no connection pooling for one-shot migration runs
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,    # detect column type changes in --autogenerate
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
