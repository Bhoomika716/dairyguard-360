import os
import time
import threading
from collections import defaultdict, deque
from fastapi import HTTPException, Request


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by bucket + client identifier."""

    def __init__(self):
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._buckets[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= max_requests:
                retry_after = max(1, int(window_seconds - (now - q[0])))
                raise HTTPException(
                    status_code=429,
                    detail=f"Rate limit exceeded. Try again in {retry_after} seconds.",
                    headers={"Retry-After": str(retry_after)},
                )
            q.append(now)


rate_limiter = SlidingWindowRateLimiter()


def _client_key(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def check_auth_rate_limit(request: Request) -> None:
    max_req = int(os.getenv("AUTH_RATE_LIMIT_MAX", "20"))
    window_sec = int(os.getenv("AUTH_RATE_LIMIT_WINDOW_SEC", "60"))
    key = f"auth:{request.url.path}:{_client_key(request)}"
    rate_limiter.check(key, max_requests=max_req, window_seconds=window_sec)


def check_ai_rate_limit(request: Request) -> None:
    max_req = int(os.getenv("AI_RATE_LIMIT_MAX", "30"))
    window_sec = int(os.getenv("AI_RATE_LIMIT_WINDOW_SEC", "60"))
    key = f"ai:{request.url.path}:{_client_key(request)}"
    rate_limiter.check(key, max_requests=max_req, window_seconds=window_sec)
