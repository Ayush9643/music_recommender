FROM python:3.11-slim

WORKDIR /app

# System deps — ffmpeg and libsndfile needed by Essentia for audio I/O
RUN apt-get update && apt-get install -y \
    gcc \
    libpq-dev \
    curl \
    ffmpeg \
    libsndfile1 \
    libsndfile1-dev \
    && rm -rf /var/lib/apt/lists/*

# Install torch CPU-only first
RUN pip install --no-cache-dir torch==2.4.0 \
    --index-url https://download.pytorch.org/whl/cpu

# Install Essentia with TensorFlow Lite support (CPU-only, no GPU needed)
RUN pip install --no-cache-dir essentia-tensorflow

# Install remaining Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy app code
COPY . .

# Download MusiCNN model at build time so it's baked into the image.
# Using a helper script avoids multi-line heredoc parse errors in Docker.
RUN python scripts/download_models.py

EXPOSE 8000

# Production CMD — docker-compose overrides with --reload for dev
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
