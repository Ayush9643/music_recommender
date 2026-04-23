"""
Mixtape DNA — API Routes  (v2: real multi-song mixtape)
========================================================
POST /api/v1/mixtape/analyze
  Accepts 2-10 audio files. Extracts a MusiCNN deep embedding from each,
  averages them into a single "mixtape fingerprint", then recommends songs
  that match that blended sonic DNA. This is a genuine mixtape.

POST /api/v1/mixtape/save  —  save results as a playlist
GET  /api/v1/mixtape/history  —  past analyses

DB FIX: No explicit db.commit() — get_db auto-commits on exit.
        Double commit was causing InterfaceError cascade.

THREAD FIX: _run_pipeline_sync opens its own AsyncSessionLocal() so
        asyncpg never crosses event loop boundaries.
"""
import json
import structlog
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text

from app.database import get_db, AsyncSessionLocal
from app.core.security import get_current_user
from app.models.db_models import User
from app.api.routes.recommendations import get_redis

router = APIRouter()
logger = structlog.get_logger()

_MAX_FILE_BYTES = 50 * 1024 * 1024
_MAX_FILES      = 10
_MIN_FILES      = 2
_ALLOWED_EXT    = {"mp3", "wav", "flac", "m4a", "aac", "ogg", "opus"}


def _is_audio(f: UploadFile) -> bool:
    ct  = (f.content_type or "").lower()
    ext = (f.filename or "").rsplit(".", 1)[-1].lower()
    return ct.startswith("audio/") or ext in _ALLOWED_EXT


@router.post("/analyze", summary="Blend 2-10 songs into one Mixtape DNA fingerprint and get matched recommendations")
async def analyze_mixtape(
    files:        List[UploadFile] = File(...),
    count:        int              = Form(20, ge=5, le=50),
    current_user: User             = Depends(get_current_user),
    db:           AsyncSession     = Depends(get_db),
    redis                          = Depends(get_redis),
):
    if len(files) < _MIN_FILES:
        raise HTTPException(400, f"Upload at least {_MIN_FILES} songs to build a Mixtape DNA.")
    if len(files) > _MAX_FILES:
        raise HTTPException(400, f"Maximum {_MAX_FILES} songs per mixtape.")

    bad = [f.filename for f in files if not _is_audio(f)]
    if bad:
        raise HTTPException(415, f"Non-audio files: {', '.join(bad)}")

    songs: list[dict] = []
    for f in files:
        data = await f.read()
        if len(data) > _MAX_FILE_BYTES:
            raise HTTPException(413, f"'{f.filename}' exceeds 50 MB limit.")
        if len(data) < 4096:
            raise HTTPException(400, f"'{f.filename}' is too small to analyze.")
        songs.append({"bytes": data, "filename": f.filename or "track.mp3"})

    filenames = [s["filename"] for s in songs]
    logger.info("mixtape_upload", user_id=current_user.id, files=filenames)

    try:
        result = await run_in_threadpool(_run_pipeline_sync, songs, current_user.id, count)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    except Exception as exc:
        logger.error("mixtape_pipeline_error", error=str(exc), user_id=current_user.id)
        raise HTTPException(500, "Audio analysis failed. Try fewer files or a different format.")

    # Log to DB — non-fatal, NO explicit db.commit() (get_db handles it)
    try:
        await db.execute(text("""
            INSERT INTO mixtape_analyses
                (user_id, filename, method, embedding_dim, query_text,
                 features_json, rec_count, latency_ms)
            VALUES (:uid,:fname,:method,:edim,:query,:feats::jsonb,:rec_count,:latency)
        """), {
            "uid":       current_user.id,
            "fname":     ", ".join(filenames)[:255],
            "method":    result["method"],
            "edim":      result["embedding_dim"],
            "query":     result["query_text"],
            "feats":     json.dumps(result["features"]),
            "rec_count": len(result["recommendations"]),
            "latency":   result["latency_ms"],
        })
    except Exception as exc:
        logger.warning("mixtape_log_failed", error=str(exc))

    return {
        "filenames":       filenames,
        "song_count":      len(songs),
        "method":          result["method"],
        "embedding_dim":   result["embedding_dim"],
        "features":        result["features"],
        "query_text":      result["query_text"],
        "per_song_vibes":  result.get("per_song_vibes", []),
        "recommendations": result["recommendations"],
        "latency_ms":      result["latency_ms"],
    }


def _run_pipeline_sync(songs: list[dict], user_id: int, count: int) -> dict:
    import asyncio
    from app.pipelines.mixtape_pipeline import MixtapePipeline

    async def _inner():
        async with AsyncSessionLocal() as db:
            return await MixtapePipeline(db, redis=None).analyze_multi(songs, user_id, count)

    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(_inner())
    finally:
        loop.close()


@router.post("/save", summary="Save mixtape recommendations as a playlist")
async def save_mixtape_playlist(
    name:         str          = Form(..., min_length=1, max_length=100),
    song_ids:     str          = Form(...),
    is_public:    bool         = Form(False),
    current_user: User         = Depends(get_current_user),
    db:           AsyncSession = Depends(get_db),
):
    ids = [int(p) for p in song_ids.split(",") if p.strip().isdigit()]
    if not ids:
        raise HTTPException(400, "No valid song IDs provided.")
    if len(ids) > 100:
        raise HTTPException(400, "Maximum 100 songs per playlist.")

    playlist_id = (await db.execute(text("""
        INSERT INTO playlists (user_id, name, is_public)
        VALUES (:uid, :name, :pub) RETURNING id
    """), {"uid": current_user.id, "name": name.strip(), "pub": is_public})).scalar_one()

    for pos, sid in enumerate(ids, 1):
        try:
            await db.execute(text("""
                INSERT INTO playlist_songs (playlist_id, song_id, position)
                VALUES (:pid, :sid, :pos)
                ON CONFLICT (playlist_id, song_id) DO NOTHING
            """), {"pid": playlist_id, "sid": sid, "pos": pos})
        except Exception:
            pass

    return {"status": "saved", "playlist_id": playlist_id,
            "name": name.strip(), "song_count": len(ids)}


@router.get("/history")
async def get_mixtape_history(
    current_user: User         = Depends(get_current_user),
    db:           AsyncSession = Depends(get_db),
):
    rows = (await db.execute(text("""
        SELECT id, filename, method, embedding_dim, query_text,
               rec_count, latency_ms, analyzed_at
        FROM mixtape_analyses WHERE user_id=:uid
        ORDER BY analyzed_at DESC LIMIT 20
    """), {"uid": current_user.id})).fetchall()

    return {"history": [
        {"id": r.id, "filename": r.filename, "method": r.method,
         "embedding_dim": r.embedding_dim, "query_text": r.query_text,
         "rec_count": r.rec_count, "latency_ms": r.latency_ms,
         "analyzed_at": r.analyzed_at}
        for r in rows
    ]}
