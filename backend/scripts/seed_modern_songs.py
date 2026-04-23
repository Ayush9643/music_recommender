"""
seed_modern_songs.py — Modern Catalog Seeder
=============================================
Pulls top tracks from LastFM by genre tag and enriches each one with
30-second preview URLs + cover art from the iTunes Search API.

Usage (inside Docker container):
    docker exec music_backend python /app/scripts/seed_modern_songs.py

Requirements:
    - LASTFM_API_KEY set in environment (get a free key at last.fm/api)
    - Internet access from the container
    - Existing DB with genres table

What it seeds:
    - ~500–1000 modern songs across 10 genre tags
    - Each song gets a genre-appropriate 9D audio feature vector
      (same method as GenAI pipeline's _genre_features())
    - iTunes preview URL + cover art URL stored directly
    - Artists and genres upserted cleanly

Cost: free. LastFM API — 5 req/s allowed on free tier.
"""

import asyncio
import os
import sys
import time
import logging

import httpx
import asyncpg

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)

DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    "postgresql://music_user:music_pass@postgres:5432/music_db",
).replace("postgresql+asyncpg://", "postgresql://").replace("+asyncpg", "")

LASTFM_API_KEY = os.environ.get("LASTFM_API_KEY", "")
LASTFM_BASE    = "https://ws.audioscrobbler.com/2.0/"
ITUNES_BASE    = "https://itunes.apple.com/search"

# Genre tags to fetch — chosen for Gen Z relevance
GENRE_TAGS = [
    "pop",
    "hip-hop",
    "r&b",
    "indie",
    "electronic",
    "alternative",
    "soul",
    "latin",
    "k-pop",
    "afrobeats",
]

# Tracks per tag
TRACKS_PER_TAG = 100

# Audio feature centroids — same as GenAI pipeline
GENRE_FEATURES = {
    "pop":         dict(tempo=118, energy=0.72, danceability=0.74, valence=0.63, loudness=-6.0,  key=5,  mfcc_1=0.20, mfcc_2=0.10, mfcc_3=0.00, mfcc_4=0.10, mfcc_5=0.00),
    "hip-hop":     dict(tempo=95,  energy=0.65, danceability=0.82, valence=0.44, loudness=-7.0,  key=1,  mfcc_1=0.30, mfcc_2=0.20, mfcc_3=0.10, mfcc_4=0.00, mfcc_5=0.10),
    "r&b":         dict(tempo=90,  energy=0.55, danceability=0.76, valence=0.56, loudness=-8.0,  key=2,  mfcc_1=0.20, mfcc_2=0.30, mfcc_3=0.10, mfcc_4=0.10, mfcc_5=0.20),
    "indie":       dict(tempo=115, energy=0.52, danceability=0.55, valence=0.48, loudness=-9.0,  key=7,  mfcc_1=0.30, mfcc_2=0.10, mfcc_3=0.20, mfcc_4=0.20, mfcc_5=0.10),
    "electronic":  dict(tempo=128, energy=0.80, danceability=0.75, valence=0.53, loudness=-5.0,  key=0,  mfcc_1=0.10, mfcc_2=0.20, mfcc_3=0.30, mfcc_4=0.20, mfcc_5=0.10),
    "alternative": dict(tempo=125, energy=0.70, danceability=0.52, valence=0.40, loudness=-7.5,  key=9,  mfcc_1=0.35, mfcc_2=0.25, mfcc_3=0.15, mfcc_4=0.10, mfcc_5=0.05),
    "soul":        dict(tempo=88,  energy=0.50, danceability=0.68, valence=0.60, loudness=-9.5,  key=3,  mfcc_1=0.15, mfcc_2=0.25, mfcc_3=0.15, mfcc_4=0.20, mfcc_5=0.25),
    "latin":       dict(tempo=105, energy=0.68, danceability=0.85, valence=0.72, loudness=-6.5,  key=4,  mfcc_1=0.10, mfcc_2=0.15, mfcc_3=0.25, mfcc_4=0.15, mfcc_5=0.20),
    "k-pop":       dict(tempo=120, energy=0.75, danceability=0.78, valence=0.65, loudness=-5.5,  key=6,  mfcc_1=0.15, mfcc_2=0.20, mfcc_3=0.20, mfcc_4=0.25, mfcc_5=0.15),
    "afrobeats":   dict(tempo=100, energy=0.70, danceability=0.88, valence=0.75, loudness=-7.0,  key=8,  mfcc_1=0.10, mfcc_2=0.10, mfcc_3=0.20, mfcc_4=0.30, mfcc_5=0.20),
}

DEFAULT_FEATURES = dict(tempo=110, energy=0.60, danceability=0.65, valence=0.55,
                        loudness=-8.0, key=5, mfcc_1=0.20, mfcc_2=0.20,
                        mfcc_3=0.10, mfcc_4=0.10, mfcc_5=0.10)


async def fetch_lastfm_tracks(client: httpx.AsyncClient, tag: str, limit: int) -> list[dict]:
    """Fetch top tracks for a LastFM genre tag."""
    if not LASTFM_API_KEY:
        logger.warning("LASTFM_API_KEY not set — using dummy data for tag '%s'", tag)
        return []

    tracks = []
    page   = 1
    while len(tracks) < limit:
        try:
            resp = await client.get(LASTFM_BASE, params={
                "method":  "tag.gettoptracks",
                "tag":     tag,
                "api_key": LASTFM_API_KEY,
                "format":  "json",
                "limit":   min(50, limit - len(tracks)),
                "page":    page,
            }, timeout=10)
            data = resp.json()
            items = data.get("tracks", {}).get("track", [])
            if not items:
                break
            for t in items:
                artist = t.get("artist", {})
                tracks.append({
                    "title":  t.get("name", ""),
                    "artist": artist.get("name", "") if isinstance(artist, dict) else str(artist),
                    "tag":    tag,
                })
            page += 1
            await asyncio.sleep(0.25)   # LastFM rate limit — 4 req/s
        except Exception as exc:
            logger.warning("LastFM fetch error for tag '%s': %s", tag, exc)
            break

    return tracks[:limit]


async def enrich_with_itunes(client: httpx.AsyncClient, track: dict) -> dict | None:
    """Look up the track on iTunes to get preview URL, cover art, and genre."""
    query = f"{track['title']} {track['artist']}"
    try:
        resp = await client.get(ITUNES_BASE, params={
            "term":       query,
            "media":      "music",
            "entity":     "song",
            "limit":      1,
            "country":    "US",
        }, timeout=5)
        results = resp.json().get("results", [])
        if not results:
            return None
        r = results[0]
        return {
            "title":       r.get("trackName",        track["title"])[:255],
            "artist":      r.get("artistName",       track["artist"])[:255],
            "genre":       r.get("primaryGenreName", track["tag"]),
            "duration_s":  int(r.get("trackTimeMillis", 0) / 1000) or None,
            "preview_url": r.get("previewUrl"),
            "cover_url":   (r.get("artworkUrl100") or "").replace("100x100", "300x300"),
            "itunes_id":   str(r.get("trackId", "")),
        }
    except Exception as exc:
        logger.debug("iTunes lookup failed for '%s': %s", query, exc)
        return None


async def upsert_song(conn: asyncpg.Connection, song: dict, tag: str) -> int | None:
    """Insert song into DB, skipping duplicates. Returns song_id or None."""
    feats = GENRE_FEATURES.get(tag.lower(), DEFAULT_FEATURES)

    try:
        async with conn.transaction():
            # Genre
            genre_id = await conn.fetchval(
                "SELECT id FROM genres WHERE name=$1", song["genre"]
            )
            if not genre_id:
                genre_id = await conn.fetchval(
                    "INSERT INTO genres (name) VALUES ($1) RETURNING id", song["genre"]
                )

            # Artist
            artist_id = await conn.fetchval(
                "SELECT id FROM artists WHERE name=$1", song["artist"]
            )
            if not artist_id:
                artist_id = await conn.fetchval(
                    "INSERT INTO artists (name) VALUES ($1) RETURNING id", song["artist"]
                )

            # Song — skip if iTunes ID already exists
            if song.get("itunes_id"):
                existing = await conn.fetchval(
                    "SELECT id FROM songs WHERE mb_id=$1", song["itunes_id"]
                )
                if existing:
                    return existing

            song_id = await conn.fetchval("""
                INSERT INTO songs
                    (title, artist_id, genre_id, duration_s, mb_id, play_count)
                VALUES ($1, $2, $3, $4, $5, 0)
                RETURNING id
            """,
                song["title"], artist_id, genre_id,
                song.get("duration_s"), song.get("itunes_id"),
            )

            # Song features
            await conn.execute("""
                INSERT INTO song_features
                    (song_id, tempo, energy, danceability, valence, loudness, key,
                     mfcc_1, mfcc_2, mfcc_3, mfcc_4, mfcc_5)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
                ON CONFLICT (song_id) DO NOTHING
            """,
                song_id,
                feats["tempo"],    feats["energy"],       feats["danceability"],
                feats["valence"],  feats["loudness"],      feats["key"],
                feats["mfcc_1"],   feats["mfcc_2"],        feats["mfcc_3"],
                feats["mfcc_4"],   feats["mfcc_5"],
            )

            # Store preview and cover in a separate update if columns exist
            if song.get("preview_url") or song.get("cover_url"):
                try:
                    await conn.execute("""
                        UPDATE songs SET
                            preview_url = COALESCE($1, preview_url),
                            cover_url   = COALESCE($2, cover_url)
                        WHERE id = $3
                    """, song.get("preview_url"), song.get("cover_url"), song_id)
                except Exception:
                    pass  # Columns may not exist in older schema

            return song_id

    except Exception as exc:
        logger.debug("Upsert failed for '%s': %s", song.get("title"), exc)
        return None


async def main():
    if not LASTFM_API_KEY:
        print("\n⚠️  LASTFM_API_KEY is not set.")
        print("   Get a free API key at: https://www.last.fm/api/account/create")
        print("   Then add to .env:  LASTFM_API_KEY=your_key_here")
        print("   And docker-compose.yml backend environment section.\n")
        print("   Continuing with iTunes-only mode (no LastFM tag lookup)...\n")

    conn = await asyncpg.connect(DATABASE_URL)
    total_inserted = 0

    async with httpx.AsyncClient(headers={
        "User-Agent": "MusicRecommender/1.0 (academic project)"
    }) as client:
        for tag in GENRE_TAGS:
            logger.info("Processing tag: %s", tag)

            # Fetch from LastFM
            tracks = await fetch_lastfm_tracks(client, tag, TRACKS_PER_TAG)

            if not tracks:
                # LastFM unavailable — use a small hardcoded list per genre
                logger.info("Using fallback tracks for tag: %s", tag)
                tracks = _fallback_tracks(tag)

            inserted = 0
            for track in tracks:
                # Enrich with iTunes
                enriched = await enrich_with_itunes(client, track)
                if enriched is None:
                    enriched = {**track, "genre": tag.title(), "itunes_id": None}

                song_id = await upsert_song(conn, enriched, tag)
                if song_id:
                    inserted += 1

                await asyncio.sleep(0.05)  # gentle iTunes rate limiting

            logger.info("Tag '%s': %d/%d songs inserted", tag, inserted, len(tracks))
            total_inserted += inserted

    await conn.close()
    print(f"\n✅ Done — {total_inserted} modern songs added to the catalog.\n")


def _fallback_tracks(tag: str) -> list[dict]:
    """Minimal hardcoded fallback when LastFM API key is absent."""
    fallbacks = {
        "pop": [
            {"title": "Blinding Lights",        "artist": "The Weeknd",         "tag": "pop"},
            {"title": "Levitating",              "artist": "Dua Lipa",           "tag": "pop"},
            {"title": "Anti-Hero",               "artist": "Taylor Swift",       "tag": "pop"},
            {"title": "As It Was",               "artist": "Harry Styles",       "tag": "pop"},
            {"title": "Stay",                    "artist": "The Kid LAROI",      "tag": "pop"},
            {"title": "Flowers",                 "artist": "Miley Cyrus",        "tag": "pop"},
            {"title": "Unholy",                  "artist": "Sam Smith",          "tag": "pop"},
            {"title": "About Damn Time",         "artist": "Lizzo",              "tag": "pop"},
            {"title": "Bad Habit",               "artist": "Steve Lacy",         "tag": "pop"},
            {"title": "Golden Hour",             "artist": "JVKE",               "tag": "pop"},
        ],
        "hip-hop": [
            {"title": "God's Plan",              "artist": "Drake",              "tag": "hip-hop"},
            {"title": "HUMBLE.",                 "artist": "Kendrick Lamar",     "tag": "hip-hop"},
            {"title": "Rockstar",                "artist": "Post Malone",        "tag": "hip-hop"},
            {"title": "sicko mode",              "artist": "Travis Scott",       "tag": "hip-hop"},
            {"title": "Money In The Grave",      "artist": "Drake",              "tag": "hip-hop"},
            {"title": "Lottery",                 "artist": "K Camp",             "tag": "hip-hop"},
            {"title": "Lucid Dreams",            "artist": "Juice WRLD",         "tag": "hip-hop"},
            {"title": "Mask Off",                "artist": "Future",             "tag": "hip-hop"},
        ],
        "r&b": [
            {"title": "Good Days",               "artist": "SZA",                "tag": "r&b"},
            {"title": "Leave The Door Open",     "artist": "Bruno Mars",         "tag": "r&b"},
            {"title": "Essence",                 "artist": "Wizkid",             "tag": "r&b"},
            {"title": "Pick Up Your Feelings",   "artist": "Jazmine Sullivan",   "tag": "r&b"},
            {"title": "Superstar",               "artist": "Usher",              "tag": "r&b"},
        ],
        "indie": [
            {"title": "Heat Waves",              "artist": "Glass Animals",      "tag": "indie"},
            {"title": "drivers license",         "artist": "Olivia Rodrigo",     "tag": "indie"},
            {"title": "good 4 u",                "artist": "Olivia Rodrigo",     "tag": "indie"},
            {"title": "Motion Sickness",         "artist": "Phoebe Bridgers",    "tag": "indie"},
        ],
        "electronic": [
            {"title": "Happier",                 "artist": "Marshmello",         "tag": "electronic"},
            {"title": "Titanium",                "artist": "David Guetta",       "tag": "electronic"},
            {"title": "Wake Me Up",              "artist": "Avicii",             "tag": "electronic"},
            {"title": "Lean On",                 "artist": "Major Lazer",        "tag": "electronic"},
        ],
    }
    return fallbacks.get(tag, [
        {"title": f"Top {tag.title()} Song", "artist": "Various Artists", "tag": tag}
    ])


if __name__ == "__main__":
    asyncio.run(main())
