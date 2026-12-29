"""SmartGlow FastAPI entry point: REST API, WebSocket live updates, and offline local scheduler."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.api import devices, lights, scenes, schedules, zones
from backend.database.connection import SessionLocal, init_db
from backend.database.seed import seed_database
from backend.services import monitoring_service
from backend.services.mqtt_service import mqtt_service
from backend.services.realtime_hub import realtime_hub
from backend.services.scheduler_service import scheduler_runner


async def _telemetry_sampler_loop() -> None:
    """Periodically record system energy telemetry into the database."""
    while True:
        await asyncio.sleep(30)
        try:
            with SessionLocal() as db:
                monitoring_service.record_telemetry_point(db)
                overview = monitoring_service.get_system_overview(db)
                await realtime_hub.broadcast("telemetry_tick", overview)
        except Exception:
            pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize DB, seed defaults, start MQTT bridge, local scheduler, and telemetry loop."""
    init_db()
    with SessionLocal() as db:
        seed_database(db)

    mqtt_service.connect()
    scheduler_runner.start()
    telemetry_task = asyncio.create_task(_telemetry_sampler_loop())
    try:
        yield
    finally:
        telemetry_task.cancel()
        try:
            await telemetry_task
        except asyncio.CancelledError:
            pass
        await scheduler_runner.stop()
        mqtt_service.disconnect()


app = FastAPI(
    title="SmartGlow Centralized Lighting Automation API",
    version="2.4.0",
    description="Central control server for 100-500 AC/DC decorative light endpoints across 10 zones.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(lights.router)
app.include_router(zones.router)
app.include_router(schedules.router)
app.include_router(scenes.router)
app.include_router(devices.router)


@app.get("/api/health")
def health_check():
    """Server health and connected live client count."""
    return {
        "status": "ok",
        "service": "SmartGlow Central Server",
        "ws_clients": realtime_hub.client_count,
        "mqtt_broker_connected": mqtt_service._connected,
    }


@app.websocket("/ws/live")
async def websocket_endpoint(websocket: WebSocket):
    """Bidirectional live telemetry & state stream for Web Dashboard and Flutter Mobile App."""
    await realtime_hub.connect(websocket)
    try:
        with SessionLocal() as db:
            await websocket.send_json({"event": "initial_state", "data": monitoring_service.get_system_overview(db)})
        while True:
            message = await websocket.receive_text()
            if message == "ping":
                await websocket.send_json({"event": "pong", "data": {}})
    except WebSocketDisconnect:
        await realtime_hub.disconnect(websocket)
    except Exception:
        await realtime_hub.disconnect(websocket)


FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
