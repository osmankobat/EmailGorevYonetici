"""
Email Task Manager - API Module

This module provides the REST API layer for the Email Task Manager application.
It includes FastAPI endpoints, middleware, and request/response schemas.

Author: Enterprise Development Team
Version: 2.0.0
"""

from .routes import router
from .middleware import (
    setup_middleware,
    RequestLoggingMiddleware,
    RateLimitMiddleware,
    ErrorHandlingMiddleware,
)
from .dependencies import (
    get_db,
    get_current_user,
    get_settings,
    require_auth,
)

__all__ = [
    # Router
    "router",
    # Middleware
    "setup_middleware",
    "RequestLoggingMiddleware",
    "RateLimitMiddleware",
    "ErrorHandlingMiddleware",
    # Dependencies
    "get_db",
    "get_current_user",
    "get_settings",
    "require_auth",
]

__version__ = "2.0.0"
