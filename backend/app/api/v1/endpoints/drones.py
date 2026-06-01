"""
Drone telemetry endpoints.

POST /drones/telemetry        — ingest live telemetry from a drone
GET  /drones/{drone_id}/telemetry — query historical records
"""

import logging
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.websocket_manager import connection_manager
from app.db.session import get_db
from app.models.drone import DroneTelemetry
from app.schemas.schemas import TelemetryCreate, TelemetryListResponse, TelemetryResponse

logger = logging.getLogger("asfs.drones")
router = APIRouter()


@router.post(
    "/telemetry",
    response_model=TelemetryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Ingest drone telemetry",
)
async def ingest_telemetry(
    payload: TelemetryCreate,
    db: AsyncSession = Depends(get_db),
) -> TelemetryResponse:
    """
    Called every ~1 s by each active drone.
    Persists the telemetry record and broadcasts GPS position via WebSocket.
    """
    record = DroneTelemetry(
        drone_id=payload.drone_id,
        latitude=payload.latitude,
        longitude=payload.longitude,
        altitude_m=payload.altitude_m,
        battery_pct=payload.battery_pct,
        speed_ms=payload.speed_ms,
        status=payload.status,
    )
    db.add(record)
    await db.flush()
    await db.refresh(record)

    # Real-time broadcast to dashboards
    await connection_manager.broadcast_telemetry(
        drone_id=payload.drone_id,
        lat=payload.latitude,
        lon=payload.longitude,
        altitude=payload.altitude_m,
        battery_pct=payload.battery_pct,
        speed_ms=payload.speed_ms,
        status=payload.status,
    )

    logger.debug("Telemetry stored for drone=%s", payload.drone_id)
    return TelemetryResponse.model_validate(record)


@router.get(
    "/{drone_id}/telemetry",
    response_model=TelemetryListResponse,
    summary="Query drone telemetry history",
)
async def get_drone_telemetry(
    drone_id: str,
    limit: int = Query(default=100, ge=1, le=1_000),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> TelemetryListResponse:
    stmt = (
        select(DroneTelemetry)
        .where(DroneTelemetry.drone_id == drone_id)
        .order_by(DroneTelemetry.recorded_at.desc())
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(stmt)
    rows = result.scalars().all()

    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No telemetry found for drone '{drone_id}'",
        )

    return TelemetryListResponse(
        total=len(rows),
        items=[TelemetryResponse.model_validate(r) for r in rows],
    )
