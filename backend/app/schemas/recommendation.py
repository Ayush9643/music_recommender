"""
Pydantic schemas for all recommendation-related API payloads.

FIX S2: UserCreate.password now requires ≥8 chars.
  Previously `password: str` accepted a single character — no validation.
FIX S2: UserCreate.username now requires 3–50 chars, alphanumeric+underscore only.
"""
from enum import Enum
from datetime import datetime
from typing import Optional
import re
from pydantic import BaseModel, EmailStr, field_validator, Field


class RecommendationMode(str, Enum):
    ANALYTICS = "analytics"
    GENAI     = "genai"
    HYBRID    = "hybrid"


# ── Auth ─────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email:    EmailStr
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def username_alphanumeric(cls, v: str) -> str:
        if not re.match(r"^[a-zA-Z0-9_]+$", v):
            raise ValueError("Username may only contain letters, numbers, and underscores")
        return v

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        if not any(c.isdigit() for c in v):
            raise ValueError("Password must contain at least one digit")
        if not any(c.isalpha() for c in v):
            raise ValueError("Password must contain at least one letter")
        return v


class UserResponse(BaseModel):
    id:         int
    username:   str
    email:      str
    is_active:  bool
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type:   str = "bearer"


class TokenData(BaseModel):
    user_id: Optional[int] = None


# ── Song / Play ───────────────────────────────────────────────────

class SongMeta(BaseModel):
    id:         int
    title:      str
    artist:     str
    album:      Optional[str] = None
    genre:      Optional[str] = None
    duration_s: Optional[int] = None

    class Config:
        from_attributes = True


class PlayEvent(BaseModel):
    song_id:        int
    skipped:        bool         = False
    liked:          bool         = False
    replayed:       bool         = False
    play_duration_s: Optional[int] = None


# ── Recommendations ───────────────────────────────────────────────

class RecommendedSong(BaseModel):
    song_id:     int
    title:       str
    artist:      str
    album:       Optional[str]   = None
    genre:       Optional[str]   = None
    score:       float
    explanation: str
    artist_id:   Optional[int]   = None

    preview_url: Optional[str]   = None
    cover_url:   Optional[str]   = None

    analytics_score: Optional[float] = None
    genai_score:     Optional[float] = None


class RecommendationResponse(BaseModel):
    mode:            RecommendationMode
    recommendations: list[RecommendedSong]
    latency_ms:      int
    timestamp:       datetime
    count:           int
    query_text:      Optional[str] = None
    fallback_used:   Optional[str] = None


class RecommendationRequest(BaseModel):
    mode:       RecommendationMode = RecommendationMode.ANALYTICS
    count:      int                = 10
    query_text: Optional[str]      = None


# ── Health ────────────────────────────────────────────────────────

class ServiceHealth(BaseModel):
    status:     str
    latency_ms: Optional[int] = None
    detail:     Optional[str] = None


class HealthResponse(BaseModel):
    overall:  str
    postgres: ServiceHealth
    redis:    ServiceHealth
