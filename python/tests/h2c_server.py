"""A tiny in-process HTTP/2 server that, like the i6 proxy, only speaks h2c.

It accepts plain TCP connections that start with the HTTP/2 preface (prior
knowledge) and drops anything else, so an HTTP/1.1 client fails against it the
way it fails against the real proxy. Requests are answered by a handler
function, which keeps the protocol plumbing here and the fake API in the tests.
"""

from __future__ import annotations

import socket
import threading
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Self

import h2.config
import h2.connection
import h2.events
import h2.exceptions


@dataclass
class Request:
    """A request as the server saw it."""

    method: str
    path: str
    headers: dict[str, str]
    body: bytes = b""


@dataclass
class Response:
    """What the handler wants sent back."""

    status: int
    body: bytes = b""
    headers: dict[str, str] = field(default_factory=dict)


Handler = Callable[[Request], Response]


class H2cServer:
    """Serve ``handler`` on ``127.0.0.1`` at an ephemeral port in a thread."""

    def __init__(self, handler: Handler) -> None:
        """Bind the listening socket; :meth:`__enter__` starts serving."""
        self._handler = handler
        self._listener = socket.create_server(("127.0.0.1", 0))
        # accept() wakes up regularly to notice the stop request.
        self._listener.settimeout(0.05)
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._serve, daemon=True)
        self.requests: list[Request] = []

    @property
    def url(self) -> str:
        """Base URL of the server."""
        host, port = self._listener.getsockname()[:2]
        return f"http://{host}:{port}"

    def __enter__(self) -> Self:
        """Start accepting connections."""
        self._thread.start()
        return self

    def __exit__(self, *_: object) -> None:
        """Stop accepting connections."""
        self._stop.set()
        self._thread.join(timeout=5)
        self._listener.close()

    def _serve(self) -> None:
        while not self._stop.is_set():
            try:
                conn, _ = self._listener.accept()
            except TimeoutError:
                continue
            conn.settimeout(None)
            threading.Thread(target=self._connection, args=(conn,), daemon=True).start()

    def _connection(self, sock: socket.socket) -> None:
        config = h2.config.H2Configuration(client_side=False, header_encoding="utf-8")
        conn = h2.connection.H2Connection(config=config)
        conn.initiate_connection()
        pending: dict[int, Request] = {}
        with sock:
            sock.sendall(conn.data_to_send())
            while data := sock.recv(65536):
                try:
                    events = conn.receive_data(data)
                except h2.exceptions.ProtocolError:
                    # Not HTTP/2 prior knowledge (e.g. an HTTP/1.1 request line).
                    sock.sendall(conn.data_to_send())
                    return
                for event in events:
                    self._on_event(conn, event, pending)
                sock.sendall(conn.data_to_send())

    def _on_event(
        self, conn: h2.connection.H2Connection, event: h2.events.Event, pending: dict[int, Request]
    ) -> None:
        if isinstance(event, h2.events.RequestReceived) and event.stream_id is not None:
            headers = {str(k): str(v) for k, v in event.headers or []}
            pending[event.stream_id] = Request(
                method=headers.pop(":method"), path=headers.pop(":path"), headers=headers
            )
        elif isinstance(event, h2.events.DataReceived) and event.stream_id is not None:
            data = event.data or b""
            pending[event.stream_id].body += data
            conn.acknowledge_received_data(event.flow_controlled_length or 0, event.stream_id)
        elif isinstance(event, h2.events.StreamEnded) and event.stream_id is not None:
            request = pending.pop(event.stream_id)
            self.requests.append(request)
            response = self._handler(request)
            fields = [
                (":status", str(response.status)),
                ("content-length", str(len(response.body))),
                *response.headers.items(),
            ]
            conn.send_headers(event.stream_id, fields)
            conn.send_data(event.stream_id, response.body, end_stream=True)
