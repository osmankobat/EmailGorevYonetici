"""
Redis-based Rate Limiting Middleware for Email Task Manager

This module implements rate limiting using Redis as specified in the design document.
It provides a decorator pattern for easy application to API endpoints.

Features:
- Redis-based distributed rate limiting
- Sliding window algorithm
- Configurable max_requests and window parameters
- Returns 429 status code when rate limit is exceeded
- Uses user_id or IP address as the rate limit key
- Proper error responses with rate limit information

Author: Email Task Manager Team
Version: 1.0.0
"""

import time
import logging
from functools import wraps
from typing import Callable, Optional, Union
from dataclasses import dataclass

try:
    import redis
    REDIS_AVAILABLE = True
except ImportError:
    REDIS_AVAILABLE = False
    redis = None

from flask import request, jsonify, Response
from fastapi import Request, HTTPException, status
from fastapi.responses import JSONResponse


logger = logging.getLogger(__name__)


@dataclass
class RateLimitConfig:
    """Configuration for rate limiting."""
    
    max_requests: int = 60  # Maximum requests allowed
    window: int = 60  # Time window in seconds
    redis_host: str = "localhost"
    redis_port: int = 6379
    redis_db: int = 0
    redis_password: Optional[str] = None
    key_prefix: str = "rate_limit"
    use_user_id: bool = True  # If True, use user_id; otherwise use IP
    
    def __post_init__(self):
        """Validate configuration after initialization."""
        if self.max_requests <= 0:
            raise ValueError("max_requests must be positive")
        if self.window <= 0:
            raise ValueError("window must be positive")


class RateLimiter:
    """
    Redis-based rate limiter using sliding window algorithm.
    
    This implementation uses Redis sorted sets to track requests within
    a sliding time window, providing accurate rate limiting across
    distributed systems.
    """
    
    def __init__(self, config: RateLimitConfig):
        """
        Initialize rate limiter with configuration.
        
        Args:
            config: RateLimitConfig instance with rate limiting settings
            
        Raises:
            RuntimeError: If Redis is not available
        """
        if not REDIS_AVAILABLE:
            raise RuntimeError(
                "Redis is not installed. Install it with: pip install redis"
            )
        
        self.config = config
        self._redis_client: Optional[redis.Redis] = None
        
    @property
    def redis_client(self) -> redis.Redis:
        """
        Lazy initialization of Redis client.
        
        Returns:
            redis.Redis: Redis client instance
            
        Raises:
            redis.ConnectionError: If unable to connect to Redis
        """
        if self._redis_client is None:
            try:
                self._redis_client = redis.Redis(
                    host=self.config.redis_host,
                    port=self.config.redis_port,
                    db=self.config.redis_db,
                    password=self.config.redis_password,
                    decode_responses=True,
                    socket_connect_timeout=5,
                    socket_timeout=5,
                )
                # Test connection
                self._redis_client.ping()
                logger.info(
                    f"Connected to Redis at {self.config.redis_host}:"
                    f"{self.config.redis_port}"
                )
            except redis.ConnectionError as e:
                logger.error(f"Failed to connect to Redis: {e}")
                raise
                
        return self._redis_client
    
    def _get_rate_limit_key(
        self,
        identifier: str,
        endpoint: Optional[str] = None
    ) -> str:
        """
        Generate Redis key for rate limiting.
        
        Args:
            identifier: User ID or IP address
            endpoint: Optional endpoint name for per-endpoint limits
            
        Returns:
            str: Redis key for rate limiting
        """
        if endpoint:
            return f"{self.config.key_prefix}:{identifier}:{endpoint}"
        return f"{self.config.key_prefix}:{identifier}"
    
    def is_allowed(
        self,
        identifier: str,
        endpoint: Optional[str] = None
    ) -> tuple[bool, dict]:
        """
        Check if request is allowed based on rate limit.
        
        Uses sliding window algorithm with Redis sorted sets:
        1. Remove expired entries (older than window)
        2. Count current requests in window
        3. If under limit, add new request and allow
        4. If over limit, reject request
        
        Args:
            identifier: User ID or IP address
            endpoint: Optional endpoint name
            
        Returns:
            Tuple of (is_allowed, rate_limit_info)
            - is_allowed: Boolean indicating if request is allowed
            - rate_limit_info: Dict with rate limit headers info
        """
        key = self._get_rate_limit_key(identifier, endpoint)
        now = time.time()
        window_start = now - self.config.window
        
        try:
            # Use Redis pipeline for atomic operations
            pipe = self.redis_client.pipeline()
            
            # Remove old entries outside the window
            pipe.zremrangebyscore(key, 0, window_start)
            
            # Count requests in current window
            pipe.zcard(key)
            
            # Execute pipeline
            results = pipe.execute()
            current_requests = results[1]
            
            # Calculate rate limit info
            rate_limit_info = {
                "limit": self.config.max_requests,
                "remaining": max(0, self.config.max_requests - current_requests),
                "reset": int(now + self.config.window),
                "window": self.config.window
            }
            
            # Check if under limit
            if current_requests < self.config.max_requests:
                # Add current request with timestamp as score
                self.redis_client.zadd(key, {str(now): now})
                
                # Set expiration on key (cleanup)
                self.redis_client.expire(key, self.config.window + 10)
                
                rate_limit_info["remaining"] = max(
                    0,
                    self.config.max_requests - current_requests - 1
                )
                
                return True, rate_limit_info
            else:
                # Rate limit exceeded
                # Calculate retry_after based on oldest request in window
                oldest_requests = self.redis_client.zrange(key, 0, 0, withscores=True)
                if oldest_requests:
                    oldest_timestamp = oldest_requests[0][1]
                    retry_after = int(oldest_timestamp + self.config.window - now)
                    rate_limit_info["retry_after"] = max(1, retry_after)
                else:
                    rate_limit_info["retry_after"] = self.config.window
                
                return False, rate_limit_info
                
        except redis.RedisError as e:
            logger.error(f"Redis error in rate limiting: {e}")
            # Fail open: allow request if Redis is down
            # In production, you might want to fail closed instead
            return True, {
                "limit": self.config.max_requests,
                "remaining": self.config.max_requests,
                "reset": int(now + self.config.window),
                "window": self.config.window,
                "error": "rate_limiter_unavailable"
            }
    
    def reset(self, identifier: str, endpoint: Optional[str] = None) -> bool:
        """
        Reset rate limit for a specific identifier.
        
        Useful for testing or administrative purposes.
        
        Args:
            identifier: User ID or IP address
            endpoint: Optional endpoint name
            
        Returns:
            bool: True if reset successful, False otherwise
        """
        key = self._get_rate_limit_key(identifier, endpoint)
        try:
            self.redis_client.delete(key)
            logger.info(f"Rate limit reset for key: {key}")
            return True
        except redis.RedisError as e:
            logger.error(f"Failed to reset rate limit: {e}")
            return False


# Global rate limiter instance (will be initialized on first use)
_rate_limiter: Optional[RateLimiter] = None


def get_rate_limiter(config: Optional[RateLimitConfig] = None) -> RateLimiter:
    """
    Get or create global rate limiter instance.
    
    Args:
        config: Optional RateLimitConfig. If not provided, uses default config.
        
    Returns:
        RateLimiter: Global rate limiter instance
    """
    global _rate_limiter
    
    if _rate_limiter is None:
        if config is None:
            config = RateLimitConfig()
        _rate_limiter = RateLimiter(config)
    
    return _rate_limiter


def rate_limit(
    max_requests: int = 60,
    window: int = 60,
    use_user_id: bool = True,
    endpoint_specific: bool = False
) -> Callable:
    """
    Decorator for rate limiting API endpoints.
    
    This decorator can be used with both Flask and FastAPI endpoints.
    It checks rate limits before executing the endpoint function and
    returns appropriate error responses when limits are exceeded.
    
    Args:
        max_requests: Maximum number of requests allowed in the window
        window: Time window in seconds
        use_user_id: If True, use user_id from request; otherwise use IP
        endpoint_specific: If True, apply rate limit per endpoint
        
    Returns:
        Callable: Decorated function with rate limiting
        
    Example:
        Flask:
        ```python
        @app.route('/api/tasks')
        @rate_limit(max_requests=100, window=60)
        def get_tasks():
            return jsonify(tasks)
        ```
        
        FastAPI:
        ```python
        @app.get('/api/tasks')
        @rate_limit(max_requests=100, window=60)
        async def get_tasks():
            return {"tasks": tasks}
        ```
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def async_wrapper(*args, **kwargs):
            """Async wrapper for FastAPI endpoints."""
            # Get request object from args or kwargs
            req = None
            for arg in args:
                if isinstance(arg, Request):
                    req = arg
                    break
            
            if req is None:
                req = kwargs.get('request')
            
            if req is None:
                # No request object found, skip rate limiting
                logger.warning("No request object found, skipping rate limiting")
                return await func(*args, **kwargs)
            
            # Get identifier (user_id or IP)
            if use_user_id and hasattr(req.state, 'user'):
                identifier = getattr(req.state.user, 'id', None) or \
                           getattr(req.state.user, 'user_id', None)
            else:
                identifier = None
            
            if not identifier:
                # Fall back to IP address
                identifier = req.client.host if req.client else "unknown"
            
            # Get endpoint name if endpoint_specific
            endpoint = func.__name__ if endpoint_specific else None
            
            # Get rate limiter
            config = RateLimitConfig(
                max_requests=max_requests,
                window=window,
                use_user_id=use_user_id
            )
            limiter = get_rate_limiter(config)
            
            # Check rate limit
            is_allowed, rate_info = limiter.is_allowed(identifier, endpoint)
            
            if not is_allowed:
                # Rate limit exceeded
                logger.warning(
                    f"Rate limit exceeded for {identifier} "
                    f"on endpoint {endpoint or 'global'}"
                )
                
                return JSONResponse(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    content={
                        "success": False,
                        "error": "Rate limit exceeded",
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": (
                            f"Too many requests. Maximum {max_requests} requests "
                            f"per {window} seconds allowed. "
                            f"Please retry after {rate_info.get('retry_after', window)} seconds."
                        ),
                        "details": {
                            "limit": rate_info["limit"],
                            "window": rate_info["window"],
                            "retry_after": rate_info.get("retry_after", window)
                        }
                    },
                    headers={
                        "X-RateLimit-Limit": str(rate_info["limit"]),
                        "X-RateLimit-Remaining": str(rate_info["remaining"]),
                        "X-RateLimit-Reset": str(rate_info["reset"]),
                        "Retry-After": str(rate_info.get("retry_after", window))
                    }
                )
            
            # Add rate limit headers to response
            response = await func(*args, **kwargs)
            
            # Add headers if response supports it
            if hasattr(response, 'headers'):
                response.headers["X-RateLimit-Limit"] = str(rate_info["limit"])
                response.headers["X-RateLimit-Remaining"] = str(rate_info["remaining"])
                response.headers["X-RateLimit-Reset"] = str(rate_info["reset"])
            
            return response
        
        @wraps(func)
        def sync_wrapper(*args, **kwargs):
            """Sync wrapper for Flask endpoints."""
            # Get identifier (user_id or IP)
            if use_user_id and hasattr(request, 'user'):
                identifier = getattr(request.user, 'id', None) or \
                           getattr(request.user, 'user_id', None)
            else:
                identifier = None
            
            if not identifier:
                # Fall back to IP address
                identifier = request.remote_addr or "unknown"
            
            # Get endpoint name if endpoint_specific
            endpoint = func.__name__ if endpoint_specific else None
            
            # Get rate limiter
            config = RateLimitConfig(
                max_requests=max_requests,
                window=window,
                use_user_id=use_user_id
            )
            limiter = get_rate_limiter(config)
            
            # Check rate limit
            is_allowed, rate_info = limiter.is_allowed(identifier, endpoint)
            
            if not is_allowed:
                # Rate limit exceeded
                logger.warning(
                    f"Rate limit exceeded for {identifier} "
                    f"on endpoint {endpoint or 'global'}"
                )
                
                response = jsonify({
                    "success": False,
                    "error": "Rate limit exceeded",
                    "code": "RATE_LIMIT_EXCEEDED",
                    "message": (
                        f"Too many requests. Maximum {max_requests} requests "
                        f"per {window} seconds allowed. "
                        f"Please retry after {rate_info.get('retry_after', window)} seconds."
                    ),
                    "details": {
                        "limit": rate_info["limit"],
                        "window": rate_info["window"],
                        "retry_after": rate_info.get("retry_after", window)
                    }
                })
                response.status_code = 429
                response.headers["X-RateLimit-Limit"] = str(rate_info["limit"])
                response.headers["X-RateLimit-Remaining"] = str(rate_info["remaining"])
                response.headers["X-RateLimit-Reset"] = str(rate_info["reset"])
                response.headers["Retry-After"] = str(rate_info.get("retry_after", window))
                
                return response
            
            # Execute function
            response = func(*args, **kwargs)
            
            # Add rate limit headers to response
            if isinstance(response, Response):
                response.headers["X-RateLimit-Limit"] = str(rate_info["limit"])
                response.headers["X-RateLimit-Remaining"] = str(rate_info["remaining"])
                response.headers["X-RateLimit-Reset"] = str(rate_info["reset"])
            
            return response
        
        # Return appropriate wrapper based on function type
        import inspect
        if inspect.iscoroutinefunction(func):
            return async_wrapper
        else:
            return sync_wrapper
    
    return decorator


# Convenience function for resetting rate limits
def reset_rate_limit(
    identifier: str,
    endpoint: Optional[str] = None,
    config: Optional[RateLimitConfig] = None
) -> bool:
    """
    Reset rate limit for a specific identifier.
    
    Args:
        identifier: User ID or IP address
        endpoint: Optional endpoint name
        config: Optional RateLimitConfig
        
    Returns:
        bool: True if reset successful, False otherwise
    """
    limiter = get_rate_limiter(config)
    return limiter.reset(identifier, endpoint)
