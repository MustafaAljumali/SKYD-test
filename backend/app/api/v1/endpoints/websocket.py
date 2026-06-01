"""
WebSocket endpoint — live drone telemetry & spray alerts for mobile dashboard.
"""

import asyncio
import json
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.config import settings
from app.core.websocket_manager import connection_manager

logger = logging.getLogger("asfs.ws")
router = APIRouter()


@router.websocket("/dashboard")
async def dashboard_websocket(websocket: WebSocket) -> None:
    """
    Persistent WebSocket connection for the ASFS mobile dashboard.

    Events pushed to client:
      • TELEMETRY       — live GPS + battery + speed for every active drone
      • SPRAY_ALERT     — disease detected, precision spray initiated
      • IRRIGATION_COMMAND — zone irrigation action triggered
      • HEARTBEAT       — keep-alive ping every 30 s
    """
    await connection_manager.connect(websocket)
    logger.info("Dashboard client connected. Total: %d", connection_manager.connection_count)

    # Send initial greeting
    await websocket.send_text(
        json.dumps(
            {
                "event": "CONNECTED",
                "message": "ASFS Dashboard WebSocket active",
                "timestamp": datetime.now(tz=timezone.utc).isoformat(),
                "server_version": "1.0.0",
            }
        )
    )

    try:
        heartbeat_task = asyncio.create_task(_heartbeat_loop(websocket))
        while True:
            # Keep connection alive — client can send pings or commands
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
                event = msg.get("event", "").upper()
                if event == "PING":
                    await websocket.send_text(
                        json.dumps({"event": "PONG", "timestamp": datetime.now(tz=timezone.utc).isoformat()})
                    )
                else:
                    logger.debug("WS message from client: %s", msg)
            except json.JSONDecodeError:
                await websocket.send_text(
                    json.dumps({"event": "ERROR", "detail": "Invalid JSON"})
                )
    except WebSocketDisconnect:
        logger.info("Dashboard client disconnected normally")
    except Exception as exc:
        logger.warning("WebSocket error: %s", exc)
    finally:
        heartbeat_task.cancel()
        await connection_manager.disconnect(websocket)


async def _heartbeat_loop(websocket: WebSocket) -> None:
    """Send a heartbeat every HEARTBEAT_INTERVAL seconds to prevent proxy timeouts."""
    interval = settings.WS_HEARTBEAT_INTERVAL
    while True:
        await asyncio.sleep(interval)
        try:
            await websocket.send_text(
                json.dumps(
                    {
                        "event": "HEARTBEAT",
                        "timestamp": datetime.now(tz=timezone.utc).isoformat(),
                        "active_connections": connection_manager.connection_count,
                    }
                )
            )
        except Exception:
            break
