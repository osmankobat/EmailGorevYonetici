"""
Enterprise Middleware Components for Email Task Manager API

This module provides middleware for:
- Request/Response logging
- Security headers
- Rate limiting
- Error handling
- Authentication validation
- Request ID tracking

Author: Email Task Manager Team
Version: 2.0.0
"""

import time
import uuid
import logging
from datetime import datetime, timedelta
from typing import Callable, Dict, Optional, List, Any
from functools import wraps
from collections import defaultdict
import asyncio

from fastapi import Request, Response, HTTPException, status
from fastapi.middleware.base import BaseHTTPMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import RequestResponseEndpoint

from src.core.exceptions import RateLimitError, AuthenticationError


# ============================================================================
# LOGGING CONFIGURATION
# ============================================================================

logger = logging.getLogger(__name__)


# ============================================================================
# REQUEST ID MIDDLEWARE
# ============================================================================

class RequestIDMiddleware(BaseHTTPMiddleware):
    """
    Middleware that adds a unique request ID to each request.

    The request ID is:
    - Added to the request state for use in the application
    - Added to response headers for client-side tracking
    - Used in all log messages for request correlation
    """

    HEADER_NAME = "X-Request-ID"

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint
    ) -> Response:
        # Check for existing request ID from client
        request_id = request.headers.get(self.HEADER_NAME)

        if not request_id:
            request_id = str(uuid.uuid4())

        # Store in request state
        request.state.request_id = request_id

        # Process request
        response = await call_next(request)

        # Add to response headers
        response.headers[self.HEADER_NAME] = request_id

        return response


# ============================================================================
# REQUEST LOGGING MIDDLEWARE
# ============================================================================

class RequestLoggingMiddleware(BaseHTTPMiddleware):
    """
    Middleware that logs all incoming requests and outgoing responses.

    Features:
    - Request method, path, and query parameters
    - Response status code and processing time
    - Client IP address and user agent
    - Request ID correlation
    """

    SENSITIVE_HEADERS = {
        "authorization", "cookie", "x-api-key",
        "x-auth-token", "x-access-token"
    }

    def __init__(
        self,
        app,
        log_request_body: bool = False,
        log_response_body: bool = False,
        exclude_paths: Optional[List[str]] = None
    ):
        super().__init__(app)
        self.log_request_body = log_request_body
        self.log_response_body = log_response_body
        self.exclude_paths = exclude_paths or ["/health", "/metrics", "/favicon.ico"]

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint
    ) -> Response:
        # Skip logging for excluded paths
        if request.url.path in self.exclude_paths:
            return await call_next(request)

        # Record start time
        start_time = time.perf_counter()

        # Get request ID
        request_id = getattr(request.state, "request_id", "unknown")

        # Log request
        logger.info(
            f"Request started",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "query_params": str(request.query_params),
                "client_ip": self._get_client_ip(request),
                "user_agent": request.headers.get("user-agent", "unknown"),
            }
        )

        # Process request
        try:
            response = await call_next(request)
        except Exception as exc:
            # Log exception
            elapsed_time = time.perf_counter() - start_time
            logger.error(
                f"Request failed with exception",
                extra={
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "elapsed_time": f"{elapsed_time:.4f}s",
                    "exception": str(exc),
                },
                exc_info=True
            )
            raise

        # Calculate processing time
        elapsed_time = time.perf_counter() - start_time

        # Log response
        log_level = logging.INFO if response.status_code < 400 else logging.WARNING
        logger.log(
            log_level,
            f"Request completed",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "elapsed_time": f"{elapsed_time:.4f}s",
            }
        )

        # Add timing header
        response.headers["X-Process-Time"] = f"{elapsed_time:.4f}"

        return response

    def _get_client_ip(self, request: Request) -> str:
        """Extract client IP from request, considering proxy headers."""
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            return forwarded.split(",")[0].strip()

        real_ip = request.headers.get("X-Real-IP")
        if real_ip:
            return real_ip

        return request.client.host if request.client else "unknown"


# ============================================================================
# SECURITY HEADERS MIDDLEWARE
# ============================================================================

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Middleware that adds security headers to all responses.

    Headers added:
    - X-Content-Type-Options
    - X-Frame-Options
    - X-XSS-Protection
    - Strict-Transport-Security
    - Content-Security-Policy
    - Referrer-Policy
    """

    DEFAULT_HEADERS = {
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "X-XSS-Protection": "1; mode=block",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": "geolocation=(), microphone=(), camera=()",
    }

    def __init__(
        self,
        app,
        enable_hsts: bool = False,
        hsts_max_age: int = 31536000,
        custom_headers: Optional[Dict[str, str]] = None
    ):
        super().__init__(app)
        self.headers = self.DEFAULT_HEADERS.copy()

        if enable_hsts:
            self.headers["Strict-Transport-Security"] = (
                f"max-age={hsts_max_age}; includeSubDomains"
            )

        if custom_headers:
            self.headers.update(custom_headers)

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint
    ) -> Response:
        response = await call_next(request)

        for header_name, header_value in self.headers.items():
            response.headers[header_name] = header_value

        return response


# ============================================================================
# RATE LIMITING MIDDLEWARE
# ============================================================================

class RateLimiter:
    """
    Token bucket rate limiter implementation.

    Features:
    - Per-client rate limiting
    - Configurable rate and burst capacity
    - Automatic cleanup of expired entries
    """

    def __init__(
        self,
        requests_per_minute: int = 60,
        burst_size: int = 10,
        cleanup_interval: int = 300
    ):
        self.rate = requests_per_minute / 60.0  # Convert to requests per second
        self.burst_size = burst_size
        self.cleanup_interval = cleanup_interval

        self._buckets: Dict[str, Dict[str, Any]] = defaultdict(
            lambda: {"tokens": burst_size, "last_update": time.time()}
        )
        self._last_cleanup = time.time()
        self._lock = asyncio.Lock()

    async def is_allowed(self, client_id: str) -> tuple[bool, Dict[str, Any]]:
        """
        Check if a request from the given client is allowed.

        Returns:
            Tuple of (is_allowed, rate_limit_info)
        """
        async with self._lock:
            now = time.time()

            # Periodic cleanup
            if now - self._last_cleanup > self.cleanup_interval:
                self._cleanup()
                self._last_cleanup = now

            bucket = self._buckets[client_id]

            # Add tokens based on time elapsed
            elapsed = now - bucket["last_update"]
            bucket["tokens"] = min(
                self.burst_size,
                bucket["tokens"] + elapsed * self.rate
            )
            bucket["last_update"] = now

            # Check if request is allowed
            if bucket["tokens"] >= 1:
                bucket["tokens"] -= 1
                return True, {
                    "remaining": int(bucket["tokens"]),
                    "limit": self.burst_size,
                    "reset": int(now + (self.burst_size - bucket["tokens"]) / self.rate)
                }
            else:
                retry_after = int((1 - bucket["tokens"]) / self.rate)
                return False, {
                    "remaining": 0,
                    "limit": self.burst_size,
                    "reset": int(now + retry_after),
                    "retry_after": retry_after
                }

    def _cleanup(self) -> None:
        """Remove stale entries from the bucket cache."""
        now = time.time()
        stale_threshold = 600  # 10 minutes

        stale_keys = [
            key for key, bucket in self._buckets.items()
            if now - bucket["last_update"] > stale_threshold
        ]

        for key in stale_keys:
            del self._buckets[key]


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Middleware that implements rate limiting for API requests.

    Features:
    - Configurable rate limits per minute
    - Burst allowance for temporary spikes
    - Rate limit headers in responses
    - Customizable client identification
    """

    def __init__(
        self,
        app,
        requests_per_minute: int = 60,
        burst_size: int = 10,
        exclude_paths: Optional[List[str]] = None,
        key_func: Optional[Callable[[Request], str]] = None
    ):
        super().__init__(app)
        self.limiter = RateLimiter(requests_per_minute, burst_size)
        self.exclude_paths = exclude_paths or ["/health", "/metrics"]
        self.key_func = key_func or self._default_key_func

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint
    ) -> Response:
        # Skip rate limiting for excluded paths
        if request.url.path in self.exclude_paths:
            return await call_next(request)

        # Get client identifier
        client_id = self.key_func(request)

        # Check rate limit
        is_allowed, rate_info = await self.limiter.is_allowed(client_id)

        if not is_allowed:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "error": "Rate limit exceeded",
                    "error_code": "RATE_001",
                    "retry_after": rate_info["retry_after"],
                    "message": f"Too many requests. Please retry after {rate_info['retry_after']} seconds."
                },
                headers={
                    "X-RateLimit-Limit": str(rate_info["limit"]),
                    "X-RateLimit-Remaining": str(rate_info["remaining"]),
                    "X-RateLimit-Reset": str(rate_info["reset"]),
                    "Retry-After": str(rate_info["retry_after"])
                }
            )

        # Process request
        response = await call_next(request)

        # Add rate limit headers
        response.headers["X-RateLimit-Limit"] = str(rate_info["limit"])
        response.headers["X-RateLimit-Remaining"] = str(rate_info["remaining"])
        response.headers["X-RateLimit-Reset"] = str(rate_info["reset"])

        return response

    @staticmethod
    def _default_key_func(request: Request) -> str:
        """Default client identification using IP address."""
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            return forwarded.split(",")[0].strip()
        return request.client.host if request.client else "unknown"


# ============================================================================
# ERROR HANDLING MIDDLEWARE
# ============================================================================

class ErrorHandlingMiddleware(BaseHTTPMiddleware):
    """
    Global error handling middleware.

    Features:
    - Catches all unhandled exceptions
    - Returns consistent error responses
    - Logs errors with full context
    - Hides implementation details in production
    """

    def __init__(self, app, debug: bool = False):
        super().__init__(app)
        self.debug = debug

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint
    ) -> Response:
        try:
            return await call_next(request)

        except HTTPException:
            # Let FastAPI handle HTTP exceptions
            raise

        except RateLimitError as exc:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content=exc.to_dict() if hasattr(exc, 'to_dict') else {
                    "error": str(exc),
                    "error_code": "RATE_001"
                }
            )

        except AuthenticationError as exc:
            return JSONResponse(
                status_code=status.HTTP_401_UNAUTHORIZED,
                content=exc.to_dict() if hasattr(exc, 'to_dict') else {
                    "error": str(exc),
                    "error_code": "AUTH_001"
                }
            )

        except Exception as exc:
            # Log the error
            request_id = getattr(request.state, "request_id", "unknown")
            logger.exception(
                f"Unhandled exception",
                extra={
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "exception_type": type(exc).__name__,
                }
            )

            # Build error response
            error_content = {
                "error": "Internal Server Error",
                "error_code": "INTERNAL_001",
                "message": "An unexpected error occurred. Please try again later.",
                "request_id": request_id
            }

            # Include details in debug mode
            if self.debug:
                error_content["debug"] = {
                    "exception_type": type(exc).__name__,
                    "exception_message": str(exc),
                }

            return JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content=error_content
            )


# ============================================================================
# AUTHENTICATION MIDDLEWARE
# ============================================================================

class AuthenticationMiddleware(BaseHTTPMiddleware):
    """
    Authentication validation middleware.

    Features:
    - JWT token validation
    - API key validation
    - Public path exclusion
    - User context injection
    """

    def __init__(
        self,
        app,
        public_paths: Optional[List[str]] = None,
        auth_header: str = "Authorization",
        api_key_header: str = "X-API-Key"
    ):
        super().__init__(app)
        self.public_paths = public_paths or [
            "/", "/health", "/metrics", "/docs",
            "/openapi.json", "/redoc"
        ]
        self.auth_header = auth_header
        self.api_key_header = api_key_header

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint
    ) -> Response:
        # Skip authentication for public paths
        if self._is_public_path(request.url.path):
            return await call_next(request)

        # Check for authentication
        auth_header = request.headers.get(self.auth_header)
        api_key = request.headers.get(self.api_key_header)

        if not auth_header and not api_key:
            return JSONResponse(
                status_code=status.HTTP_401_UNAUTHORIZED,
                content={
                    "error": "Authentication required",
                    "error_code": "AUTH_001",
                    "message": "Please provide valid authentication credentials."
                },
                headers={"WWW-Authenticate": "Bearer"}
            )

        # Validate authentication (placeholder - implement actual validation)
        try:
            if auth_header:
                user = await self._validate_bearer_token(auth_header)
            else:
                user = await self._validate_api_key(api_key)

            # Store user in request state
            request.state.user = user

        except AuthenticationError as exc:
            return JSONResponse(
                status_code=status.HTTP_401_UNAUTHORIZED,
                content=exc.to_dict() if hasattr(exc, 'to_dict') else {
                    "error": str(exc),
                    "error_code": "AUTH_002"
                },
                headers={"WWW-Authenticate": "Bearer"}
            )

        return await call_next(request)

    def _is_public_path(self, path: str) -> bool:
        """Check if path is public (no auth required)."""
        for public_path in self.public_paths:
            if path == public_path or path.startswith(f"{public_path}/"):
                return True
        return False

    async def _validate_bearer_token(self, auth_header: str) -> Dict[str, Any]:
        """Validate Bearer token and return user info."""
        if not auth_header.startswith("Bearer "):
            raise AuthenticationError("Invalid authorization header format")

        token = auth_header[7:]  # Remove "Bearer " prefix

        # TODO: Implement actual JWT validation
        # This is a placeholder - integrate with your auth system
        return {"user_id": None, "token": token}

    async def _validate_api_key(self, api_key: str) -> Dict[str, Any]:
        """Validate API key and return user info."""
        # TODO: Implement actual API key validation
        # This is a placeholder - integrate with your auth system
        return {"api_key": api_key}


# ============================================================================
# CORS MIDDLEWARE CONFIGURATION
# ============================================================================

def get_cors_config(
    origins: Optional[List[str]] = None,
    allow_credentials: bool = True,
    allow_methods: Optional[List[str]] = None,
    allow_headers: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Get CORS middleware configuration.

    Args:
        origins: Allowed origins (default: all)
        allow_credentials: Allow credentials in requests
        allow_methods: Allowed HTTP methods
        allow_headers: Allowed request headers

    Returns:
        Dictionary with CORS configuration
    """
    return {
        "allow_origins": origins or ["*"],
        "allow_credentials": allow_credentials,
        "allow_methods": allow_methods or ["*"],
        "allow_headers": allow_headers or ["*"],
        "expose_headers": [
            "X-Request-ID",
            "X-Process-Time",
            "X-RateLimit-Limit",
            "X-RateLimit-Remaining",
            "X-RateLimit-Reset"
        ]
    }


# ============================================================================
# MIDDLEWARE STACK CONFIGURATION
# ============================================================================

def configure_middleware(app, settings) -> None:
    """
    Configure all middleware for the application.

    Args:
        app: FastAPI application instance
        settings: Application settings
    """
    from fastapi.middleware.cors import CORSMiddleware

    # Order matters! First added = last executed (outermost)

    # Error handling (outermost - catches all errors)
    app.add_middleware(
        ErrorHandlingMiddleware,
        debug=settings.debug
    )

    # Security headers
    app.add_middleware(
        SecurityHeadersMiddleware,
        enable_hsts=settings.is_production
    )

    # CORS
    cors_config = get_cors_config(
        origins=settings.security.cors_origins,
        allow_credentials=settings.security.cors_allow_credentials
    )
    app.add_middleware(CORSMiddleware, **cors_config)

    # Rate limiting
    app.add_middleware(
        RateLimitMiddleware,
        requests_per_minute=settings.ai.rate_limit_requests,
        burst_size=10
    )

    # Request logging
    app.add_middleware(
        RequestLoggingMiddleware,
        log_request_body=settings.debug
    )

    # Request ID (innermost - first to execute)
    app.add_middleware(RequestIDMiddleware)
