"""In-memory login rate limiting for single-process deployments.

Render's free/Starter web service runs a single Uvicorn process, so a small
thread-safe sliding-window limiter is enough to slow down password guessing
without adding an external dependency (Redis, etc.). If the service is ever
scaled to multiple instances, move these counters to a shared store.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict

LOGIN_WINDOW_SECONDS = 15 * 60
PER_ACCOUNT_LIMIT = 5  # failures per (IP + username) in the window
PER_IP_LIMIT = 20  # failures per IP across all usernames in the window


class SlidingWindowLimiter:
    def __init__(self, max_attempts: int, window_seconds: int) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._events: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> Deque[float]:
        events = self._events[key]
        cutoff = now - self.window_seconds
        while events and events[0] <= cutoff:
            events.popleft()
        return events

    def retry_after(self, key: str) -> int:
        """Return seconds until another attempt is allowed, or 0 if allowed."""
        now = time.monotonic()
        with self._lock:
            events = self._prune(key, now)
            if len(events) < self.max_attempts:
                return 0
            return max(1, int(events[0] + self.window_seconds - now) + 1)

    def record(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            self._prune(key, now)
            self._events[key].append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._events.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._events.clear()


_account_limiter = SlidingWindowLimiter(PER_ACCOUNT_LIMIT, LOGIN_WINDOW_SECONDS)
_ip_limiter = SlidingWindowLimiter(PER_IP_LIMIT, LOGIN_WINDOW_SECONDS)


def _account_key(ip: str, username: str) -> str:
    return f"{ip}|{(username or '').strip().lower()}"


def client_ip(request) -> str:
    """Best-effort client IP; Render proxies set X-Forwarded-For."""
    forwarded = request.headers.get("x-forwarded-for") or ""
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def check_login_allowed(ip: str, username: str) -> int:
    """Return 0 when login may proceed, else seconds to wait."""
    account_wait = _account_limiter.retry_after(_account_key(ip, username))
    ip_wait = _ip_limiter.retry_after(ip)
    return max(account_wait, ip_wait)


def record_login_failure(ip: str, username: str) -> None:
    _account_limiter.record(_account_key(ip, username))
    _ip_limiter.record(ip)


def reset_login_failures(ip: str, username: str) -> None:
    _account_limiter.reset(_account_key(ip, username))


def reset_login_rate_limiter() -> None:
    """Clear all counters (used by tests and operational tooling)."""
    _account_limiter.clear()
    _ip_limiter.clear()
