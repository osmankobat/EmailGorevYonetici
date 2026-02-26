"""
Example usage of Redis-based rate limiting middleware.

This file demonstrates how to use the rate_limit decorator with
both Flask and FastAPI applications.
"""

# ============================================================================
# FASTAPI EXAMPLE
# ============================================================================

from fastapi import FastAPI, Request
from src.middleware.rate_limit import rate_limit, RateLimitConfig

app_fastapi = FastAPI()


@app_fastapi.get("/api/v1/tasks")
@rate_limit(max_requests=100, window=60)
async def get_tasks(request: Request):
    """
    Get all tasks with rate limiting.
    
    Rate limit: 100 requests per 60 seconds per user/IP.
    """
    return {
        "success": True,
        "data": {
            "tasks": [
                {"id": 1, "title": "Task 1"},
                {"id": 2, "title": "Task 2"}
            ]
        }
    }


@app_fastapi.post("/api/v1/tasks")
@rate_limit(max_requests=50, window=60, endpoint_specific=True)
async def create_task(request: Request):
    """
    Create a new task with stricter rate limiting.
    
    Rate limit: 50 requests per 60 seconds per user/IP per endpoint.
    """
    return {
        "success": True,
        "data": {
            "task": {"id": 3, "title": "New Task"}
        }
    }


@app_fastapi.get("/api/v1/public/status")
async def public_status():
    """
    Public endpoint without rate limiting.
    """
    return {"status": "ok"}


# ============================================================================
# FLASK EXAMPLE
# ============================================================================

from flask import Flask, jsonify, request

app_flask = Flask(__name__)


@app_flask.route("/api/v1/tasks", methods=["GET"])
@rate_limit(max_requests=100, window=60)
def flask_get_tasks():
    """
    Get all tasks with rate limiting (Flask).
    
    Rate limit: 100 requests per 60 seconds per user/IP.
    """
    return jsonify({
        "success": True,
        "data": {
            "tasks": [
                {"id": 1, "title": "Task 1"},
                {"id": 2, "title": "Task 2"}
            ]
        }
    })


@app_flask.route("/api/v1/tasks", methods=["POST"])
@rate_limit(max_requests=50, window=60, endpoint_specific=True)
def flask_create_task():
    """
    Create a new task with stricter rate limiting (Flask).
    
    Rate limit: 50 requests per 60 seconds per user/IP per endpoint.
    """
    return jsonify({
        "success": True,
        "data": {
            "task": {"id": 3, "title": "New Task"}
        }
    })


# ============================================================================
# CUSTOM CONFIGURATION
# ============================================================================

from src.middleware.rate_limit import get_rate_limiter

# Initialize rate limiter with custom Redis configuration
custom_config = RateLimitConfig(
    max_requests=1000,
    window=3600,  # 1 hour
    redis_host="redis.example.com",
    redis_port=6379,
    redis_db=0,
    redis_password="your-redis-password",
    key_prefix="myapp_rate_limit",
    use_user_id=True
)

limiter = get_rate_limiter(custom_config)


@app_fastapi.get("/api/v1/premium/tasks")
async def premium_tasks(request: Request):
    """
    Premium endpoint with custom rate limiting logic.
    """
    # Manual rate limit check
    user_id = getattr(request.state, 'user_id', request.client.host)
    is_allowed, rate_info = limiter.is_allowed(user_id, "premium_tasks")
    
    if not is_allowed:
        from fastapi.responses import JSONResponse
        from fastapi import status
        
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={
                "error": "Rate limit exceeded",
                "retry_after": rate_info.get("retry_after", 60)
            },
            headers={
                "X-RateLimit-Limit": str(rate_info["limit"]),
                "X-RateLimit-Remaining": str(rate_info["remaining"]),
                "X-RateLimit-Reset": str(rate_info["reset"]),
                "Retry-After": str(rate_info.get("retry_after", 60))
            }
        )
    
    return {
        "success": True,
        "data": {"premium_tasks": []}
    }


# ============================================================================
# ADMINISTRATIVE ENDPOINTS
# ============================================================================

from src.middleware.rate_limit import reset_rate_limit


@app_fastapi.post("/admin/rate-limit/reset")
async def admin_reset_rate_limit(request: Request):
    """
    Admin endpoint to reset rate limit for a user.
    
    Requires admin authentication (not shown in this example).
    """
    data = await request.json()
    user_id = data.get("user_id")
    endpoint = data.get("endpoint")  # Optional
    
    if not user_id:
        return {"error": "user_id required"}, 400
    
    success = reset_rate_limit(user_id, endpoint)
    
    if success:
        return {
            "success": True,
            "message": f"Rate limit reset for user {user_id}"
        }
    else:
        return {
            "success": False,
            "error": "Failed to reset rate limit"
        }, 500


# ============================================================================
# DIFFERENT RATE LIMITS FOR DIFFERENT USER TIERS
# ============================================================================

def get_user_rate_limit(user):
    """
    Get rate limit based on user tier.
    """
    tier_limits = {
        "free": (60, 60),      # 60 requests per minute
        "basic": (120, 60),    # 120 requests per minute
        "premium": (300, 60),  # 300 requests per minute
        "enterprise": (1000, 60)  # 1000 requests per minute
    }
    
    user_tier = getattr(user, 'tier', 'free')
    return tier_limits.get(user_tier, tier_limits['free'])


@app_fastapi.get("/api/v1/tiered/tasks")
async def tiered_tasks(request: Request):
    """
    Endpoint with tier-based rate limiting.
    """
    # Get user from request (authentication middleware should set this)
    user = getattr(request.state, 'user', None)
    
    if not user:
        return {"error": "Authentication required"}, 401
    
    # Get rate limit for user tier
    max_requests, window = get_user_rate_limit(user)
    
    # Check rate limit
    config = RateLimitConfig(max_requests=max_requests, window=window)
    limiter = get_rate_limiter(config)
    
    is_allowed, rate_info = limiter.is_allowed(user.id, "tiered_tasks")
    
    if not is_allowed:
        from fastapi.responses import JSONResponse
        from fastapi import status
        
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={
                "error": "Rate limit exceeded",
                "message": f"Upgrade your plan for higher limits",
                "current_tier": user.tier,
                "retry_after": rate_info.get("retry_after", window)
            },
            headers={
                "X-RateLimit-Limit": str(rate_info["limit"]),
                "X-RateLimit-Remaining": str(rate_info["remaining"]),
                "X-RateLimit-Reset": str(rate_info["reset"]),
                "Retry-After": str(rate_info.get("retry_after", window))
            }
        )
    
    return {
        "success": True,
        "data": {"tasks": []},
        "rate_limit": {
            "limit": rate_info["limit"],
            "remaining": rate_info["remaining"],
            "reset": rate_info["reset"]
        }
    }


# ============================================================================
# RUNNING THE EXAMPLES
# ============================================================================

if __name__ == "__main__":
    import uvicorn
    
    print("Starting FastAPI example server...")
    print("Endpoints:")
    print("  GET  /api/v1/tasks - Rate limited (100/min)")
    print("  POST /api/v1/tasks - Rate limited (50/min)")
    print("  GET  /api/v1/public/status - No rate limit")
    print("  GET  /api/v1/premium/tasks - Custom rate limit")
    print("  POST /admin/rate-limit/reset - Admin endpoint")
    print("  GET  /api/v1/tiered/tasks - Tier-based rate limit")
    print("\nMake sure Redis is running on localhost:6379")
    
    uvicorn.run(app_fastapi, host="0.0.0.0", port=8000)
