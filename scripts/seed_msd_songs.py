"""
seed_msd_songs.py
=================
Seeds the database with real MSD songs from songs_features.csv,
cluster assignments from song_clusters.csv, and soft memberships
from cluster_membership.csv.

FIX: K is now read dynamically from fcm_model.pkl instead of being
     hardcoded as 10. Full MSD uses K=8; subset used K=10.
     Using the wrong K causes a KeyError when merging cluster columns.

FIX: Numeric-only genre values (e.g. "68.105" — a year that leaked
     into the genre column for one MSD song) are stripped before seeding.

Run inside the backend container:
  docker compose exec backend python scripts/seed_msd_songs.py
"""
import asyncio, sys, os, pickle
sys.path.insert(0, '/app')

import pandas as pd
import numpy as np
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy import text
from app.models.db_models import Artist, Genre, Album, Song, SongFeature
from app.database import Base

DATABASE_URL = "postgresql+asyncpg://music_user:music_pass@postgres:5432/music_db"
MODELS_DIR   = "/app/models"

def detect_K() -> int:
    """Read K from fcm_model.pkl so we never hardcode it."""
    pkl_path = f"{MODELS_DIR}/fcm_model.pkl"
    if os.path.exists(pkl_path):
        try:
            with open(pkl_path, "rb") as f:
                model = pickle.load(f)
            K = int(model.get("K", 8))
            print(f"  Detected K={K} from fcm_model.pkl")
            return K
        except Exception as e:
            print(f"  WARNING: could not read fcm_model.pkl ({e}), defaulting to K=8")
    else:
        print(f"  WARNING: fcm_model.pkl not found, defaulting to K=8")
    return 8

async def seed():
    K = detect_K()

    print("Loading CSVs...")
    songs_df    = pd.read_csv(f"{MODELS_DIR}/songs_features.csv", low_memory=False)
    clusters_df = pd.read_csv(f"{MODELS_DIR}/song_clusters.csv")
    member_df   = pd.read_csv(f"{MODELS_DIR}/cluster_membership.csv", index_col=0)

    # Strip rogue numeric-only genre values (e.g. "68.105")
    songs_df = songs_df[~songs_df['genre'].astype(str).str.match(r'^\d+\.?\d*$', na=False)]

    print(f"  songs_features rows : {len(songs_df):,}")
    print(f"  song_clusters rows  : {len(clusters_df):,}")
    print(f"  cluster_membership  : {len(member_df):,} × {len(member_df.columns)} cols")
    print(f"  cluster_membership cols: {list(member_df.columns)}")

    # Verify CSV has the expected number of cluster columns
    expected_cols = [f'cluster_{i}_prob' for i in range(K)]
    missing = [c for c in expected_cols if c not in member_df.columns]
    if missing:
        raise ValueError(
            f"cluster_membership.csv is missing columns: {missing}\n"
            f"  Available: {list(member_df.columns)}\n"
            f"  Detected K={K} — check that fcm_model.pkl matches the CSV."
        )

    # Merge memberships into clusters_df
    clusters_full = pd.concat(
        [clusters_df.reset_index(drop=True), member_df.reset_index(drop=True)],
        axis=1
    )

    merge_cols = ['track_id', 'cluster', 'cluster_confidence'] + expected_cols
    df = songs_df.merge(clusters_full[merge_cols], on='track_id', how='left')
    print(f"  Songs after merge   : {len(df):,}")

    engine = create_async_engine(DATABASE_URL, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    print("  DB schema recreated.")

    Session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with Session() as db:

        # ── Genres ────────────────────────────────────────────────
        print("Seeding genres...")
        genre_map = {}
        for name in df['genre'].dropna().unique():
            g = Genre(name=str(name))
            db.add(g)
            await db.flush()
            genre_map[str(name)] = g.id
        await db.flush()

        # ── Artists ───────────────────────────────────────────────
        print("Seeding artists...")
        artist_map = {}
        for name in df['artist_name'].dropna().unique():
            a = Artist(name=str(name))
            db.add(a)
            await db.flush()
            artist_map[str(name)] = a.id
        await db.flush()

        # ── Albums ────────────────────────────────────────────────
        print("Seeding albums...")
        album_map = {}
        for _, row in df[['album_title', 'artist_name', 'year']].drop_duplicates().iterrows():
            key = (str(row['album_title']), str(row['artist_name']))
            if key in album_map or pd.isna(row['album_title']):
                continue
            artist_id = artist_map.get(str(row['artist_name']))
            if not artist_id:
                continue
            yr = int(row['year']) if pd.notna(row.get('year')) and str(row['year']).replace('.','').isdigit() and float(row['year']) > 0 else None
            al = Album(title=str(row['album_title']), artist_id=artist_id, release_year=yr)
            db.add(al)
            await db.flush()
            album_map[key] = al.id
        await db.flush()

        # ── Songs + Features ──────────────────────────────────────
        print("Seeding songs and features...")
        # prob_cols: column names in the CSV  (cluster_0_prob … cluster_{K-1}_prob)
        # db_cols:   column names in the DB   (cluster_prob_0 … cluster_prob_{K-1})
        csv_prob_cols = [f'cluster_{i}_prob'  for i in range(K)]
        db_prob_cols  = [f'cluster_prob_{i}'  for i in range(K)]

        count = 0
        BATCH = 200

        for _, row in df.iterrows():
            artist_id = artist_map.get(str(row['artist_name']))
            if not artist_id:
                continue
            album_key = (str(row.get('album_title', '')), str(row['artist_name']))
            album_id  = album_map.get(album_key)
            genre_id  = genre_map.get(str(row.get('genre', '')))

            song = Song(
                title      = str(row['title']),
                artist_id  = artist_id,
                album_id   = album_id,
                genre_id   = genre_id,
                track_id   = str(row['track_id']),
                duration_s = int(row['duration']) if pd.notna(row.get('duration')) else None,
                play_count = 0,
            )
            db.add(song)
            await db.flush()

            def f(col):
                v = row.get(col)
                return float(v) if pd.notna(v) else None

            # Map CSV cluster prob columns → DB column names
            # Cluster probs 0..K-1 come from CSV; probs K..9 stay NULL (schema has 10 slots)
            probs = {db_col: f(csv_col)
                     for db_col, csv_col in zip(db_prob_cols, csv_prob_cols)}

            db.add(SongFeature(
                song_id        = song.id,
                tempo          = f('tempo'),
                loudness       = f('loudness'),
                key            = int(row['key']) if pd.notna(row.get('key')) else None,
                energy         = None,
                danceability   = None,
                valence        = None,
                mfcc_1         = f('mfcc_1'),
                mfcc_2         = f('mfcc_2'),
                mfcc_3         = f('mfcc_3'),
                mfcc_4         = f('mfcc_4'),
                mfcc_5         = f('mfcc_5'),
                fcm_cluster    = int(row['cluster'])    if pd.notna(row.get('cluster'))    else None,
                fcm_confidence = f('cluster_confidence'),
                **probs,
            ))

            count += 1
            if count % BATCH == 0:
                await db.flush()
                if count % 10_000 == 0:
                    print(f"  ... {count:,} songs inserted")

        await db.commit()
        print(f"\n✓ Done! {count:,} real MSD songs seeded with K={K} cluster memberships.")

asyncio.run(seed())
