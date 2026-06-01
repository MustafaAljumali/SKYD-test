"""
Sensor endpoints.

POST /sensors/readings          — ingest physical sensor data
GET  /sensors/{zone_id}/readings — query readings by zone
POST /sensors/virtual/infer     — Synthetic Virtual Sensing Engine
"""

import logging

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.sensor import SensorReading
from app.schemas.schemas import (
    SensorListResponse,
    SensorReadingCreate,
    SensorReadingResponse,
    VirtualSensorRequest,
    VirtualSensorResponse,
)
from app.services.virtual_sensor_service import virtual_sensing_engine

logger = logging.getLogger("asfs.sensors")
router = APIRouter()


@router.post(
    "/readings",
    response_model=SensorReadingResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Ingest physical sensor reading",
)
async def ingest_sensor_reading(
    payload: SensorReadingCreate,
    db: AsyncSession = Depends(get_db),
) -> SensorReadingResponse:
    record = SensorReading(
        zone_id=payload.zone_id,
        moisture_pct=payload.moisture_pct,
        salinity_ds_m=payload.salinity_ds_m,
        temperature_c=payload.temperature_c,
        latitude=payload.latitude,
        longitude=payload.longitude,
        is_virtual=payload.is_virtual,
        inference_confidence=payload.inference_confidence,
        ndvi=payload.ndvi,
    )
    db.add(record)
    await db.flush()
    await db.refresh(record)
    logger.debug("Sensor reading stored for zone=%s", payload.zone_id)
    return SensorReadingResponse.model_validate(record)


@router.get(
    "/{zone_id}/readings",
    response_model=SensorListResponse,
    summary="Query sensor readings for a zone",
)
async def get_zone_readings(
    zone_id: str,
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> SensorListResponse:
    stmt = (
        select(SensorReading)
        .where(SensorReading.zone_id == zone_id)
        .order_by(SensorReading.recorded_at.desc())
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(stmt)
    rows = result.scalars().all()
    return SensorListResponse(
        total=len(rows),
        zone_id=zone_id,
        items=[SensorReadingResponse.model_validate(r) for r in rows],
    )


@router.post(
    "/virtual/infer",
    response_model=VirtualSensorResponse,
    summary="Synthetic Virtual Sensing Engine — infer soil conditions at unmeasured GPS points",
)
async def infer_virtual_sensors(
    payload: VirtualSensorRequest,
) -> VirtualSensorResponse:
    """
    Core ASFS innovation: given 3–5 physical anchor readings,
    infer soil moisture / salinity / temperature at any number
    of target GPS coordinates using IDW interpolation + soil physics.
    """
    return virtual_sensing_engine.infer(payload)
