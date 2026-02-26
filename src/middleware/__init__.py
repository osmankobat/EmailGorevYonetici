"""
Middleware package for Email Task Manager

This package provides middleware components including:
- Rate limiting with Redis
- Request validation
- API versioning
- Error handling
"""

from .rate_limit import rate_limit, RateLimitConfig
from .validation import (
    validate_request,
    validate_query_params,
    validate_headers,
    validate_data,
    ValidationErrorResponse
)

__all__ = [
    "rate_limit",
    "RateLimitConfig",
    "validate_request",
    "validate_query_params",
    "validate_headers",
    "validate_data",
    "ValidationErrorResponse"
]
