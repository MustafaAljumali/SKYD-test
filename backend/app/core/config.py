"""
Central configuration — all settings read from environment / .env file.
"""

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # ── Project ───────────────────────────────────────────────────────────
    PROJECT_NAME: str = "ASFS — Adaptive Sovereign Farm System"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"
    DEBUG: bool = False

    # ── Security ──────────────────────────────────────────────────────────
    SECRET_KEY: str = "change-me-in-production-use-openssl-rand-hex-32"
    ALLOWED_ORIGINS: List[str] = ["*"]

    # ── Database ──────────────────────────────────────────────────────────
    POSTGRES_USER: str = "asfs"
    POSTGRES_PASSWORD: str = "asfs_secret"
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_DB: str = "asfs_db"

    @property
    def DATABASE_URL(self) -> str:
        return (
            f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )

    # ── AI / YOLOv8 ───────────────────────────────────────────────────────
    YOLO_MODEL_PATH: str = "models/yolov8_crop_disease.pt"
    YOLO_CONFIDENCE_THRESHOLD: float = 0.45
    YOLO_IOU_THRESHOLD: float = 0.45
    MAX_IMAGE_SIZE_MB: int = 10

    # ── WebSocket ─────────────────────────────────────────────────────────
    WS_HEARTBEAT_INTERVAL: int = 30   # seconds

    # ── Logging ───────────────────────────────────────────────────────────
    LOG_LEVEL: str = "INFO"
    LOG_FILE: str = "logs/asfs.log"

    # ── Uvicorn workers (used by Docker CMD) ──────────────────────────────
    WORKERS: int = 4


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
