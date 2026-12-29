"""In-memory WebSocket connection hub for broadcasting live state changes."""

from __future__ import annotations

import json
from typing import Any

from fastapi import WebSocket


class RealtimeHub:
    """Manages active WebSocket subscribers for web dashboard and mobile clients."""

    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.add(websocket)

    async def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)

    async def broadcast(self, event_type: str, payload: dict[str, Any]) -> None:
        """Broadcast a JSON event to all connected clients, dropping dead sockets."""
        targets = list(self._connections)
        if not targets:
            return
        message = json.dumps({"event": event_type, "data": payload}, default=str)
        dead: list[WebSocket] = []
        for ws in targets:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self._connections.discard(ws)

    @property
    def client_count(self) -> int:
        return len(self._connections)


realtime_hub = RealtimeHub()
