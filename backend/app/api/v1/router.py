"""
API v1 Router — aggregates all endpoint modules.
"""

from fastapi import APIRouter

from app.api.v1.endpoints import (
    detections,
    drones,
    health,
    irrigation,
    sensors,
    websocket,
)

api_router = APIRouter()

api_router.include_router(health.router, prefix="/health", tags=["Health"])
api_router.include_router(drones.router, prefix="/drones", tags=["Drone Telemetry"])
api_router.include_router(sensors.router, prefix="/sensors", tags=["Sensors & VSE"])
api_router.include_router(detections.router, prefix="/detections", tags=["AI Disease Detection"])
api_router.include_router(irrigation.router, prefix="/irrigation", tags=["Predictive Irrigation"])
api_router.include_router(websocket.router, prefix="/ws", tags=["WebSocket"])
