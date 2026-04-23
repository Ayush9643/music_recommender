"""add mode and time_signature to song_features

Revision ID: 20260418_02
Revises: 20260418_01_add_playlist_position_constraint_and_indexes
Create Date: 2026-04-18

FIX DB1: library.py get_song_detail() queries sf.mode and sf.time_signature
but these columns were never created. This migration adds them.
"""
from alembic import op
import sqlalchemy as sa

revision = "20260418_02"
down_revision = "20260418_01"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "song_features",
        sa.Column("mode", sa.Integer(), nullable=True),
    )
    op.add_column(
        "song_features",
        sa.Column("time_signature", sa.Integer(), nullable=True),
    )
    # Add GIN index for playlist name search (pg_trgm already enabled in init.sql)
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_playlists_name_trgm "
        "ON playlists USING gin (name gin_trgm_ops)"
    )


def downgrade() -> None:
    op.drop_index("ix_playlists_name_trgm", table_name="playlists")
    op.drop_column("song_features", "time_signature")
    op.drop_column("song_features", "mode")
