"""
download_models.py
==================
Called during `docker build` to fetch the MusiCNN TensorFlow graph.
Kept as a separate script to avoid multi-line heredoc parse errors
in the Dockerfile (Docker misreads `from pathlib import Path` as a
FROM instruction when embedded in `RUN python -c "..."`).

Falls back gracefully — if the download fails the container still
starts and MixtapePipeline uses traditional DSP features instead.
"""
import urllib.request
import sys
from pathlib import Path

MODEL_DIR = Path("/app/models")
MODEL_URL = (
    "https://essentia.upf.edu/models/music-style-classification/"
    "musicnn/msd-musicnn-1.pb"
)
DEST = MODEL_DIR / "msd-musicnn-1.pb"


def main():
    MODEL_DIR.mkdir(parents=True, exist_ok=True)

    if DEST.exists():
        print(f"MusiCNN model already present ({DEST.stat().st_size // 1024} KB)")
        return

    print(f"Downloading MusiCNN model from {MODEL_URL} ...", flush=True)
    try:
        urllib.request.urlretrieve(MODEL_URL, DEST)
        size_kb = DEST.stat().st_size // 1024
        print(f"MusiCNN model saved → {DEST} ({size_kb} KB)", flush=True)
    except Exception as exc:
        print(f"WARNING: Model download failed: {exc}", flush=True)
        print("Container will start in DSP fallback mode.", flush=True)
        # Non-fatal — do not exit with error code
        sys.exit(0)


if __name__ == "__main__":
    main()
