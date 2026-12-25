import time
import threading
from collections import defaultdict
from functools import wraps
from flask import request, jsonify

class SlidingWindowLimiter:
    """
    Thread-safe in-memory sliding window rate limiter.
    Tracks timestamps per key and automatically purges expired entries.
    """
    def __init__(self):
        self._lock = threading.Lock()
        self._records = defaultdict(list)
        self._last_cleanup = time.time()

    def is_allowed(self, key: str, max_requests: int, window_seconds: int):
        now = time.time()
        with self._lock:
            # Perform periodic garbage collection every 5 minutes
            if now - self._last_cleanup > 300:
                self._cleanup(now)

            cutoff = now - window_seconds
            timestamps = self._records[key]
            # Keep only timestamps inside the current window
            valid_timestamps = [t for t in timestamps if t > cutoff]

            if len(valid_timestamps) >= max_requests:
                earliest = valid_timestamps[0]
                retry_after = max(1, int(earliest + window_seconds - now) + 1)
                self._records[key] = valid_timestamps
                return False, retry_after

            valid_timestamps.append(now)
            self._records[key] = valid_timestamps
            return True, 0

    def reset(self, key: str):
        with self._lock:
            if key in self._records:
                del self._records[key]

    def _cleanup(self, now: float):
        cutoff = now - 3600
        keys_to_remove = []
        for k, ts_list in self._records.items():
            valid = [t for t in ts_list if t > cutoff]
            if not valid:
                keys_to_remove.append(k)
            else:
                self._records[k] = valid
        for k in keys_to_remove:
            del self._records[k]
        self._last_cleanup = now

limiter = SlidingWindowLimiter()

import os
import ipaddress

def get_client_ip():
    """
    Extract client IP securely, preventing client-side header spoofing
    unless behind an explicitly configured reverse proxy.
    """
    trust_proxy = os.getenv('TRUST_PROXY', 'false').lower() in ('1', 'true', 'yes')
    remote_ip = request.remote_addr or '127.0.0.1'

    if trust_proxy:
        forwarded = request.headers.get('X-Forwarded-For')
        if forwarded:
            # First non-empty client IP
            candidate = forwarded.split(',')[0].strip()
            try:
                ipaddress.ip_address(candidate)
                return candidate
            except ValueError:
                pass
        real_ip = request.headers.get('X-Real-IP')
        if real_ip:
            candidate = real_ip.strip()
            try:
                ipaddress.ip_address(candidate)
                return candidate
            except ValueError:
                pass

    return remote_ip

def rate_limit(max_requests=5, window_seconds=60, key_prefix='rate_limit'):
    """
    Decorator for endpoints to prevent brute force or denial of service.
    Defaults to 5 requests per 60 seconds per IP.
    Returns HTTP 429 Too Many Requests with Retry-After header.
    """
    def decorator(f):
        @wraps(f)
        def wrapper(*args, **kwargs):
            ip = get_client_ip()
            key = f"{key_prefix}:{ip}"

            allowed, retry_after = limiter.is_allowed(key, max_requests, window_seconds)
            if not allowed:
                response = jsonify({
                    "success": False,
                    "message": f"Too many requests. Please wait {retry_after} seconds before trying again."
                })
                response.status_code = 429
                response.headers['Retry-After'] = str(retry_after)
                return response

            return f(*args, **kwargs)
        return wrapper
    return decorator
