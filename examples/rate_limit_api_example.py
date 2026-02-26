"""
Rate Limiting API Example

This example demonstrates how to use the rate limiting middleware
with FastAPI endpoints to implement Property 23: Rate Limiting Enforcement.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4**

Author: Email Task Manager Team
Version: 1.0.0
"""

from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from src.middleware.rate_limit import rate_limit, RateLimitConfig, get_rate_limiter


# Create FastAPI app
app = FastAPI(
    title="Email Task Manager API",
    description="API with rate limiting middleware",
    version="1.0.0"
)


# =============================================================================
# BASIC RATE LIMITING EXAMPLES
# =============================================================================

@app.get("/api/v1/tasks")
@rate_limit(max_requests=100, window=60)
async def get_tasks(request: Request):
    """
    Get all tasks.
    
    Rate limit: 100 requests per 60 seconds (per user/IP)
    
    **Validates: Requirements 10.1, 10.2, 10.3**
    """
    return {
        "success": True,
        "data": {
            "tasks": [
                {"id": 1, "title": "Task 1", "status": "pending"},
                {"id": 2, "title": "Task 2", "status": "completed"},
            ]
        }
    }


@app.post("/api/v1/tasks")
@rate_limit(max_requests=50, window=60)
async def create_task(request: Request):
    """
    Create a new task.
    
    Rate limit: 50 requests per 60 seconds (stricter for write operations)
    
    **Validates: Requirements 10.1, 10.2, 10.3**
    """
    data = await request.json()
    return {
        "success": True,
        "data": {
            "task": {
                "id": 3,
                "title": data.get("title", "New Task"),
                "status": "pending"
            }
        }
    }


@app.get("/api/v1/public/status")
@rate_limit(max_requests=10, window=60, use_user_id=False)
async def public_status(request: Request):
    """
    Public status endpoint.
    
    Rate limit: 10 requests per 60 seconds (IP-based, no authentication)
    
    **Validates: Requirements 10.1, 10.2**
    """
    return {
        "success": True,
        "data": {
            "status": "operational",
            "version": "1.0.0"
        }
    }


# =============================================================================
# ENDPOINT-SPECIFIC RATE LIMITING
# =============================================================================

@app.get("/api/v1/search")
@rate_limit(max_requests=30, window=60, endpoint_specific=True)
async def search_tasks(request: Request, query: str = ""):
    """
    Search tasks.
    
    Rate limit: 30 requests per 60 seconds (per endpoint)
    This limit is independent of other endpoints.
    
    **Validates: Requirements 10.1, 10.2**
    """
    return {
        "success": True,
        "data": {
            "query": query,
            "results": []
        }
    }


@app.post("/api/v1/bulk-update")
@rate_limit(max_requests=10, window=60, endpoint_specific=True)
async def bulk_update(request: Request):
    """
    Bulk update tasks.
    
    Rate limit: 10 requests per 60 seconds (per endpoint)
    Stricter limit for expensive operations.
    
    **Validates: Requirements 10.1, 10.2**
    """
    data = await request.json()
    task_ids = data.get("task_ids", [])
    updates = data.get("updates", {})
    
    return {
        "success": True,
        "data": {
            "updated_count": len(task_ids),
            "message": f"Updated {len(task_ids)} tasks"
        }
    }


# =============================================================================
# TIER-BASED RATE LIMITING
# =============================================================================

def get_user_tier(request: Request) -> str:
    """
    Get user tier from request.
    In production, this would check the authenticated user's subscription.
    """
    # Mock implementation - in production, check user.tier from database
    return "premium"  # or "free", "enterprise"


@app.get("/api/v1/tiered/analytics")
async def tiered_analytics(request: Request):
    """
    Analytics endpoint with tier-based rate limiting.
    
    Rate limits by tier:
    - Free: 10 requests per 60 seconds
    - Premium: 100 requests per 60 seconds
    - Enterprise: 1000 requests per 60 seconds
    
    **Validates: Requirements 10.1, 10.2**
    """
    # Get user tier
    tier = get_user_tier(request)
    
    # Define tier limits
    tier_limits = {
        "free": (10, 60),
        "premium": (100, 60),
        "enterprise": (1000, 60)
    }
    
    max_requests, window = tier_limits.get(tier, tier_limits["free"])
    
    # Get rate limiter
    config = RateLimitConfig(max_requests=max_requests, window=window)
    limiter = get_rate_limiter(config)
    
    # Get identifier (user_id or IP)
    identifier = request.client.host if request.client else "unknown"
    if hasattr(request.state, 'user'):
        identifier = getattr(request.state.user, 'id', identifier)
    
    # Check rate limit
    is_allowed, rate_info = limiter.is_allowed(identifier, "tiered_analytics")
    
    if not is_allowed:
        return JSONResponse(
            status_code=429,
            content={
                "success": False,
                "error": "Rate limit exceeded",
                "code": "RATE_LIMIT_EXCEEDED",
                "message": (
                    f"Too many requests. Your {tier} tier allows "
                    f"{max_requests} requests per {window} seconds. "
                    f"Please retry after {rate_info.get('retry_after', window)} seconds."
                ),
                "details": {
                    "tier": tier,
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
    
    # Return analytics data with rate limit headers
    response = JSONResponse(
        content={
            "success": True,
            "data": {
                "tier": tier,
                "analytics": {
                    "total_tasks": 150,
                    "completed_tasks": 120,
                    "pending_tasks": 30
                }
            }
        }
    )
    
    # Add rate limit headers
    response.headers["X-RateLimit-Limit"] = str(rate_info["limit"])
    response.headers["X-RateLimit-Remaining"] = str(rate_info["remaining"])
    response.headers["X-RateLimit-Reset"] = str(rate_info["reset"])
    
    return response


# =============================================================================
# ADMIN ENDPOINTS
# =============================================================================

@app.post("/admin/rate-limit/reset")
async def admin_reset_rate_limit(request: Request):
    """
    Admin endpoint to reset rate limits.
    
    Requires admin authentication (not implemented in this example).
    
    **Validates: Requirements 10.1**
    """
    data = await request.json()
    user_id = data.get("user_id")
    endpoint = data.get("endpoint")
    
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")
    
    # Reset rate limit
    from src.middleware.rate_limit import reset_rate_limit
    success = reset_rate_limit(user_id, endpoint)
    
    return {
        "success": success,
        "message": f"Rate limit reset for user {user_id}" + 
                   (f" on endpoint {endpoint}" if endpoint else "")
    }


@app.get("/admin/rate-limit/status/{user_id}")
async def admin_get_rate_limit_status(request: Request, user_id: str):
    """
    Admin endpoint to check rate limit status for a user.
    
    Requires admin authentication (not implemented in this example).
    
    **Validates: Requirements 10.1, 10.4**
    """
    config = RateLimitConfig()
    limiter = get_rate_limiter(config)
    
    # Check current status
    is_allowed, rate_info = limiter.is_allowed(user_id)
    
    return {
        "success": True,
        "data": {
            "user_id": user_id,
            "is_allowed": is_allowed,
            "rate_limit_info": rate_info
        }
    }


# =============================================================================
# ERROR HANDLERS
# =============================================================================

@app.exception_handler(429)
async def rate_limit_exception_handler(request: Request, exc: HTTPException):
    """
    Custom handler for 429 Too Many Requests errors.
    
    **Validates: Requirements 10.3, 10.4**
    """
    return JSONResponse(
        status_code=429,
        content={
            "success": False,
            "error": "Rate limit exceeded",
            "code": "RATE_LIMIT_EXCEEDED",
            "message": "Too many requests. Please slow down and try again later.",
            "details": {
                "status_code": 429,
                "documentation": "https://docs.example.com/rate-limiting"
            }
        }
    )


# =============================================================================
# HEALTH CHECK
# =============================================================================

@app.get("/health")
async def health_check():
    """
    Health check endpoint (no rate limiting).
    
    Used by load balancers and monitoring systems.
    """
    return {
        "status": "healthy",
        "timestamp": "2024-01-01T00:00:00Z"
    }


# =============================================================================
# MAIN
# =============================================================================

if __name__ == "__main__":
    import uvicorn
    
    print("=" * 70)
    print("Email Task Manager API - Rate Limiting Example")
    print("=" * 70)
    print()
    print("Starting server on http://localhost:8000")
    print()
    print("Available endpoints:")
    print("  GET  /api/v1/tasks           - Get tasks (100 req/min)")
    print("  POST /api/v1/tasks           - Create task (50 req/min)")
    print("  GET  /api/v1/public/status   - Public status (10 req/min, IP-based)")
    print("  GET  /api/v1/search          - Search tasks (30 req/min, per endpoint)")
    print("  POST /api/v1/bulk-update     - Bulk update (10 req/min, per endpoint)")
    print("  GET  /api/v1/tiered/analytics - Tiered analytics (tier-based limits)")
    print()
    print("Admin endpoints:")
    print("  POST /admin/rate-limit/reset - Reset rate limit")
    print("  GET  /admin/rate-limit/status/{user_id} - Check rate limit status")
    print()
    print("=" * 70)
    print()
    print("NOTE: Make sure Redis is running on localhost:6379")
    print()
    
    uvicorn.run(app, host="0.0.0.0", port=8000)
