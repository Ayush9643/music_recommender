"""
Recommendations Router — Mode Controller
=========================================

FIX B2: Redis connection leak
  Old _get_redis() created a client per-request, never closed in hot path.
  Fixed: FastAPI dependency with try/finally guaranteed teardown.

FIX B3: Like action incorrectly incremented play_count
  Separated like events from play events. New POST /liked endpoint.
  log_play_event now requires actual play duration to increment play_count.

FIX ARCH: Recommendations table never written to
  BackgroundTask fires _persist_recommendations after every response.
"""
from datetime import datetime

import redis.asyncio as aioredis
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
import structlog

from app.config import settings
from app.database import get_db
from app.schemas.recommendation import (
    RecommendationMode, RecommendationResponse,
    RecommendationRequest, PlayEvent,
)
from app.pipelines.analytics_pipeline import AnalyticsPipeline
from app.pipelines.genai_pipeline import GenAIPipeline
from app.pipelines.hybrid_pipeline import HybridPipeline
from app.core.security import get_current_user
from app.models.db_models import User, PlayHistory, Song, Recommendation

logger = structlog.get_logger()
router = APIRouter()


# ── FIX B2: Redis as a proper FastAPI dependency with guaranteed teardown ──
async def get_redis():
    """
    Yields a Redis client and ALWAYS closes it via try/finally.
    The old helper returned a bare client that was never closed in the
    get_recommendations hot path, exhausting the connection pool.
    """
    r = aioredis.from_url(settings.REDIS_URL, decode_responses=False)
    try:
        yield r
    finally:
        await r.aclose()


# ── FIX ARCH: Background persistence for recommendations table ─────────────
async def _persist_recommendations(db: AsyncSession, user_id: int, mode, recs):
    """Writes returned recommendations to the DB after the response is sent."""
    try:
        for rec in recs:
            db.add(Recommendation(
                user_id=user_id,
                song_id=rec.song_id,
                mode=mode.value,
                score=rec.score,
                explanation=rec.explanation,
            ))
        await db.commit()
        logger.info("recommendations_persisted", user_id=user_id, count=len(recs))
    except Exception as e:
        logger.warning("recommendations_persist_failed", error=str(e))
        await db.rollback()


@router.get(
    "",
    response_model=RecommendationResponse,
    summary="Get recommendations (Analytics | GenAI | Hybrid)",
)
async def get_recommendations(
    background_tasks: BackgroundTasks,
    mode: RecommendationMode = Query(RecommendationMode.ANALYTICS),
    count: int = Query(10, ge=1, le=50),
    query_text: str = Query(None, max_length=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),   # FIX B2: proper DI
):
    user_id = current_user.id
    logger.info("recommendation_request", user_id=user_id, mode=mode, count=count)

    if mode == RecommendationMode.ANALYTICS:
        result = await AnalyticsPipeline(db, redis).recommend(user_id=user_id, count=count)
    elif mode == RecommendationMode.GENAI:
        result = await GenAIPipeline(db, redis).recommend(
            user_id=user_id, count=count, query_text=query_text
        )
    else:  # HYBRID
        result = await HybridPipeline(db, redis).recommend(
            user_id=user_id, count=count, query_text=query_text
        )

    # FIX ARCH: persist to recommendations table asynchronously
    if result.recommendations:
        background_tasks.add_task(
            _persist_recommendations, db, user_id, mode, result.recommendations
        )

    return result


@router.post("/play", summary="Log a play event (updates user preferences)")
async def log_play_event(
    event: PlayEvent,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    FIX B3: play_count only increments for REAL plays (not like-only events).
    A like-only call has liked=True with no play_duration_s — this was
    incorrectly treated as a full play before, corrupting popularity scores.
    """
    song = await db.get(Song, event.song_id)
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    play = PlayHistory(
        user_id=current_user.id,
        song_id=event.song_id,
        skipped=event.skipped,
        liked=event.liked,
        replayed=event.replayed,
        play_duration_s=event.play_duration_s,
        played_at=datetime.utcnow(),
    )
    db.add(play)

    # FIX B3: Only increment play_count when song was actually played.
    # A pure like has liked=True and play_duration_s=None (no audio playback occurred).
    is_pure_like = event.liked and not event.skipped and event.play_duration_s is None
    if not event.skipped and not is_pure_like:
        song.play_count += 1

    await db.flush()

    # Invalidate cached user vector
    try:
        await redis.delete(f"uservec:{current_user.id}")
    except Exception:
        pass

    await db.commit()
    return {"status": "logged", "song_id": event.song_id}


@router.post("/liked", summary="Toggle like status without incrementing play_count")
async def toggle_like(
    song_id: int,
    liked: bool,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    FIX B3: Dedicated endpoint for explicit likes/unlikes.
    Frontend's toggleLike() calls this instead of logPlay() to avoid
    inflating play_count on songs the user only liked, never heard.
    """
    song = await db.get(Song, song_id)
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    play = PlayHistory(
        user_id=current_user.id,
        song_id=song_id,
        skipped=False,
        liked=liked,
        replayed=False,
        play_duration_s=None,
        played_at=datetime.utcnow(),
    )
    db.add(play)

    try:
        await redis.delete(f"uservec:{current_user.id}")
    except Exception:
        pass

    await db.commit()
    return {"status": "liked" if liked else "unliked", "song_id": song_id}


@router.get("/modes", summary="List available recommendation modes with metadata")
async def list_modes():
    return {
        "modes": [
            {
                "id": "analytics",
                "name": "Analytics Mode",
                "description": "Traditional ML: Fuzzy C-Means + Collaborative Filtering + Look-alike",
                "latency": "~50ms (cached), ~150ms (cold)",
                "best_for": "Users with listening history",
                "cold_start": False,
            },
            {
                "id": "genai",
                "name": "Generative AI Mode",
                "description": "Sentence Transformer embeddings + iTunes catalog search",
                "latency": "~200ms (cached), ~3s (cold)",
                "best_for": "New users, natural language queries",
                "cold_start": True,
            },
            {
                "id": "hybrid",
                "name": "Hybrid Fusion Mode",
                "description": "Both pipelines in parallel, weighted score fusion (α=0.55, β=0.35, γ=0.10)",
                "latency": "~200ms (cached), ~3s (cold)",
                "best_for": "Maximum quality, all user types",
                "cold_start": True,
            },
        ]
    }
