"""
FCM Training Script
===================
Run this ONCE offline to generate /app/models/fcm_model.pkl.
The AnalyticsPipeline loads this file at startup. If it does not
exist, it falls back to live on-the-fly FCM per request (slower).

Usage:
  cd backend
  python train_fcm.py

Requirements:
  pip install scikit-fuzzy scikit-learn numpy asyncpg sqlalchemy asyncio

The script expects PostgreSQL to be running with songs already imported.
Train on your 10K subset first, then retrain on larger sets when ready.

Output:
  /app/models/fcm_model.pkl  — dict with keys:
    cluster_centers  : ndarray (K, 9)
    scaler           : StandardScaler fitted on the training data
    m                : fuzzifier (2.0)
    K                : number of clusters (10)
    fpc              : fuzzy partition coefficient (quality metric, 0-1)
    n_songs          : number of songs trained on
"""
import asyncio
import os
import pickle
from pathlib import Path

import numpy as np
from sklearn.preprocessing import StandardScaler

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+asyncpg://music_user:music_pass@localhost:5432/music_db",
)

OUTPUT_PATH = Path("/app/models/fcm_model.pkl")
OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)

FEATURE_KEYS = [
    "tempo", "energy", "danceability", "valence",
    "mfcc_1", "mfcc_2", "mfcc_3", "mfcc_4", "mfcc_5",
]

K   = 10    # number of clusters
M   = 2.0   # fuzzifier — 2.0 is standard
MAX_SONGS = 100_000   # increase to 1_000_000 when you have full MSD


async def fetch_features() -> np.ndarray:
    from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
    from sqlalchemy.ext.asyncio import async_sessionmaker
    from sqlalchemy import text

    engine = create_async_engine(DATABASE_URL, echo=False)
    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    print(f"Connecting to DB and fetching up to {MAX_SONGS:,} songs...")
    async with SessionLocal() as db:
        rows = (await db.execute(text(f"""
            SELECT tempo, energy, danceability, valence,
                   mfcc_1, mfcc_2, mfcc_3, mfcc_4, mfcc_5
            FROM song_features
            WHERE tempo        IS NOT NULL
              AND energy       IS NOT NULL
              AND danceability IS NOT NULL
              AND valence      IS NOT NULL
            ORDER BY RANDOM()
            LIMIT {MAX_SONGS}
        """))).fetchall()

    await engine.dispose()

    if not rows:
        raise RuntimeError("No songs with audio features found in the database. "
                           "Import songs first.")

    X = np.array([
        [
            row.tempo        or 0,
            row.energy       or 0,
            row.danceability or 0,
            row.valence      or 0,
            row.mfcc_1       or 0,
            row.mfcc_2       or 0,
            row.mfcc_3       or 0,
            row.mfcc_4       or 0,
            row.mfcc_5       or 0,
        ]
        for row in rows
    ], dtype=float)

    print(f"Loaded {len(X):,} songs.")
    return X


def train(X: np.ndarray) -> dict:
    try:
        import skfuzzy as fuzz
    except ImportError:
        raise ImportError("Install skfuzzy: pip install scikit-fuzzy")

    print(f"Scaling features...")
    scaler   = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    print(f"Running Fuzzy C-Means (K={K}, m={M}) on {len(X):,} songs...")
    print("This may take a few minutes on 10K songs, longer on 100K+.")

    cntr, u, u0, d, jm, p, fpc = fuzz.cluster.cmeans(
        X_scaled.T,    # skfuzzy expects (features, samples)
        K,
        M,
        error=0.005,
        maxiter=300,
        init=None,
        seed=42,
    )

    print(f"Training complete.")
    print(f"  Fuzzy Partition Coefficient (FPC): {fpc:.4f}  (higher = better, max=1.0)")
    print(f"  Iterations to converge: {p}")
    print(f"  Cluster centres shape: {cntr.shape}")

    # Show cluster summary
    print("\nCluster summary (dominant audio features):")
    centres_original = scaler.inverse_transform(cntr)
    for i, centre in enumerate(centres_original):
        print(f"  Cluster {i+1:2d}: "
              f"tempo={centre[0]:.0f}  "
              f"energy={centre[1]:.2f}  "
              f"dance={centre[2]:.2f}  "
              f"valence={centre[3]:.2f}")

    return {
        "cluster_centers": cntr,    # scaled space — used in cmeans_predict
        "scaler":          scaler,
        "m":               M,
        "K":               K,
        "fpc":             fpc,
        "n_songs":         len(X),
    }


def save(model: dict):
    with open(OUTPUT_PATH, "wb") as f:
        pickle.dump(model, f)
    size_kb = OUTPUT_PATH.stat().st_size // 1024
    print(f"\nModel saved to {OUTPUT_PATH}  ({size_kb} KB)")
    print("Restart the FastAPI server to load the new model.")


async def main():
    X     = await fetch_features()
    model = train(X)
    save(model)


if __name__ == "__main__":
    asyncio.run(main())
