"""Add mixtape_analyses table

Revision ID: 20260418_03
Revises: 20260418_02
Create Date: 2026-04-18
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision      = "20260418_03"
down_revision = "20260418_02"
branch_labels = None
depends_on    = None


def upgrade() -> None:
    op.create_table(
        "mixtape_analyses",
        sa.Column("id",            sa.Integer(),    primary_key=True),
        sa.Column("user_id",       sa.Integer(),    sa.ForeignKey("users.id"), nullable=False),
        sa.Column("filename",      sa.String(255),  nullable=False),
        sa.Column("method",        sa.String(20),   nullable=False, server_default="dsp"),
        sa.Column("embedding_dim", sa.Integer(),    nullable=True),
        sa.Column("query_text",    sa.Text(),       nullable=True),
        sa.Column("features_json", postgresql.JSONB(), nullable=True),
        sa.Column("rec_count",     sa.Integer(),    nullable=True),
        sa.Column("latency_ms",    sa.Integer(),    nullable=True),
        sa.Column(
            "analyzed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_mixtape_analyses_user_id", "mixtape_analyses", ["user_id"])
    op.create_index("ix_mixtape_analyses_analyzed_at", "mixtape_analyses", ["analyzed_at"])


def downgrade() -> None:
    op.drop_index("ix_mixtape_analyses_analyzed_at", table_name="mixtape_analyses")
    op.drop_index("ix_mixtape_analyses_user_id",     table_name="mixtape_analyses")
    op.drop_table("mixtape_analyses")
