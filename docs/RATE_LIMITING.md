# Rate Limiting Middleware Documentation

## Overview

The Email Task Manager Pro implements Redis-based rate limiting middleware to protect API endpoints from abuse and ensure fair resource allocation. The implementation uses a sliding window algorithm for accurate rate limiting across distributed systems.

## Features

- ✅ **Redis-based distributed rate limiting** - Works across multiple server instances
- ✅ **Sliding window algorithm** - More accurate than fixed window
- ✅ **Configurable limits** - Set max_requests and window per endpoint
- ✅ **User or IP-based** - Rate limit by authenticated user or IP address
- ✅ **Decorator pattern** - Easy to apply to any endpoint
- ✅ **Proper HTTP responses** - Returns 429 with retry information
- ✅ **Rate limit headers** - X-RateLimit-* headers in all responses
- ✅ **Fail-open design** - Allows requests if Redis is unavailable
- ✅ **Framework agnostic** - Works with Flask and FastAPI

## Architecture

### Sliding Window Algorithm

The implementation uses Redis sorted sets to track requests within a sliding time window:

```
Time Window (60 seconds)
├─────────────────────────────────────────────────────────┤
│ Request 1 │ Request 2 │ Request 3 │ ... │ Request N    │
└─────────────────────────────────────────────────────────┘
  ^                                                       ^
  Window Start                                    Window End (now)
```

**Algorithm Steps:**
1. Remove expired entries (older than window)
2. Count current requests in window
3. If under limit, add new request and allow
4. If over limit, calculate retry_after and reject

### Redis Data Structure

```
Key: rate_limit:{user_id}:{endpoint}
Type: Sorted Set (ZSET)
Members: Request timestamps
Scores: Unix timestamps
TTL: window + 10 seconds (for cleanup)
```

## Installation

### Prerequisites

1. **Redis Server** - Install and run Redis:

```bash
# Ubuntu/Debian
sudo apt-get install redis-server
sudo systemctl start redis

# macOS
brew install redis
brew services start redis

# Windows
# Download from https://redis.io/download
# Or use Docker:
docker run -d -p 6379:6379 redis:latest
```

2. **Python Redis Client**:

```bash
pip install redis>=5.0.0
```

### Configuration

Add Redis configuration to your `.env` file:

```env
# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_DB=0
REDIS_PASSWORD=  # Optional

# Rate Limiting
RATE_LIMIT_MAX_REQUESTS=60
RATE_LIMIT_WINDOW=60
```

## Usage

### Basic Usage with Decorator

#### FastAPI Example

```python
from fastapi import FastAPI, Request
from src.middleware.rate_limit import rate_limit

app = FastAPI()

@app.get("/api/v1/tasks")
@rate_limit(max_requests=100, window=60)
async def get_tasks(request: Request):
    """
    Get all tasks.
    Rate limit: 100 requests per 60 seconds.
    """
    return {"tasks": [...]}
```

#### Flask Example

```python
from flask import Flask, jsonify
from src.middleware.rate_limit import rate_limit

app = Flask(__name__)

@app.route("/api/v1/tasks")
@rate_limit(max_requests=100, window=60)
def get_tasks():
    """
    Get all tasks.
    Rate limit: 100 requests per 60 seconds.
    """
    return jsonify({"tasks": [...]})
```

### Advanced Usage

#### Endpoint-Specific Rate Limits

```python
@app.post("/api/v1/tasks")
@rate_limit(max_requests=50, window=60, endpoint_specific=True)
async def create_task(request: Request):
    """
    Create task with stricter limit.
    Rate limit: 50 requests per 60 seconds per endpoint.
    """
    return {"task": {...}}
```

#### User-Based vs IP-Based

```python
# User-based (default) - requires authentication
@rate_limit(max_requests=100, window=60, use_user_id=True)
async def user_endpoint(request: Request):
    # Rate limited per authenticated user
    pass

# IP-based - for public endpoints
@rate_limit(max_requests=10, window=60, use_user_id=False)
async def public_endpoint(request: Request):
    # Rate limited per IP address
    pass
```

#### Manual Rate Limit Check

```python
from src.middleware.rate_limit import get_rate_limiter, RateLimitConfig

config = RateLimitConfig(max_requests=100, window=60)
limiter = get_rate_limiter(config)

@app.get("/api/v1/custom")
async def custom_endpoint(request: Request):
    user_id = request.state.user.id
    is_allowed, rate_info = limiter.is_allowed(user_id)
    
    if not is_allowed:
        return JSONResponse(
            status_code=429,
            content={"error": "Rate limit exceeded"},
            headers={
                "X-RateLimit-Limit": str(rate_info["limit"]),
                "X-RateLimit-Remaining": str(rate_info["remaining"]),
                "X-RateLimit-Reset": str(rate_info["reset"]),
                "Retry-After": str(rate_info["retry_after"])
            }
        )
    
    return {"data": [...]}
```

#### Tier-Based Rate Limits

```python
def get_user_rate_limit(user):
    tier_limits = {
        "free": (60, 60),       # 60 req/min
        "premium": (300, 60),   # 300 req/min
        "enterprise": (1000, 60) # 1000 req/min
    }
    return tier_limits.get(user.tier, tier_limits["free"])

@app.get("/api/v1/tiered")
async def tiered_endpoint(request: Request):
    user = request.state.user
    max_requests, window = get_user_rate_limit(user)
    
    config = RateLimitConfig(max_requests=max_requests, window=window)
    limiter = get_rate_limiter(config)
    
    is_allowed, rate_info = limiter.is_allowed(user.id)
    # ... handle rate limiting
```

## Configuration Options

### RateLimitConfig

```python
from src.middleware.rate_limit import RateLimitConfig

config = RateLimitConfig(
    max_requests=60,           # Maximum requests allowed
    window=60,                 # Time window in seconds
    redis_host="localhost",    # Redis server host
    redis_port=6379,           # Redis server port
    redis_db=0,                # Redis database number
    redis_password=None,       # Redis password (optional)
    key_prefix="rate_limit",   # Redis key prefix
    use_user_id=True          # Use user_id (True) or IP (False)
)
```

### Decorator Parameters

```python
@rate_limit(
    max_requests=60,          # Max requests in window
    window=60,                # Time window in seconds
    use_user_id=True,         # Use user_id or IP
    endpoint_specific=False   # Per-endpoint limits
)
```

## Response Format

### Successful Request (200 OK)

```json
{
  "success": true,
  "data": {...}
}
```

**Headers:**
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1704067200
```

### Rate Limit Exceeded (429 Too Many Requests)

```json
{
  "success": false,
  "error": "Rate limit exceeded",
  "code": "RATE_LIMIT_EXCEEDED",
  "message": "Too many requests. Maximum 100 requests per 60 seconds allowed. Please retry after 30 seconds.",
  "details": {
    "limit": 100,
    "window": 60,
    "retry_after": 30
  }
}
```

**Headers:**
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1704067200
Retry-After: 30
```

## Administrative Functions

### Reset Rate Limit

```python
from src.middleware.rate_limit import reset_rate_limit

# Reset all limits for a user
reset_rate_limit("user123")

# Reset limit for specific endpoint
reset_rate_limit("user123", "get_tasks")
```

### Admin Endpoint Example

```python
@app.post("/admin/rate-limit/reset")
async def admin_reset(request: Request):
    """Admin endpoint to reset rate limits."""
    data = await request.json()
    user_id = data.get("user_id")
    endpoint = data.get("endpoint")
    
    success = reset_rate_limit(user_id, endpoint)
    
    return {
        "success": success,
        "message": f"Rate limit reset for {user_id}"
    }
```

## Testing

### Unit Tests

Run the test suite:

```bash
pytest tests/unit/test_rate_limit.py -v
```

### Manual Testing

1. **Start Redis:**
```bash
redis-server
```

2. **Test rate limiting:**
```bash
# Make multiple requests
for i in {1..100}; do
  curl http://localhost:8000/api/v1/tasks
done

# Check rate limit headers
curl -I http://localhost:8000/api/v1/tasks
```

3. **Verify Redis data:**
```bash
redis-cli
> KEYS rate_limit:*
> ZRANGE rate_limit:192.168.1.1 0 -1 WITHSCORES
```

## Monitoring

### Redis Monitoring

```bash
# Monitor Redis commands
redis-cli MONITOR

# Check memory usage
redis-cli INFO memory

# Check key count
redis-cli DBSIZE
```

### Application Metrics

Track these metrics:
- Rate limit hits (429 responses)
- Rate limit by endpoint
- Rate limit by user/IP
- Average requests per user
- Peak request rates

### Logging

The rate limiter logs important events:

```python
# Rate limit exceeded
logger.warning(f"Rate limit exceeded for {identifier} on endpoint {endpoint}")

# Redis connection
logger.info(f"Connected to Redis at {host}:{port}")

# Redis errors
logger.error(f"Redis error in rate limiting: {error}")
```

## Performance Considerations

### Redis Performance

- **Memory usage:** ~100 bytes per request entry
- **Operations:** O(log N) for sorted set operations
- **Throughput:** 100,000+ ops/sec on modern hardware

### Optimization Tips

1. **Use connection pooling:**
```python
redis_client = redis.Redis(
    connection_pool=redis.ConnectionPool(
        host='localhost',
        port=6379,
        max_connections=50
    )
)
```

2. **Set appropriate TTLs:**
```python
# Cleanup old keys automatically
redis_client.expire(key, window + 10)
```

3. **Use Redis pipeline:**
```python
# Batch operations for better performance
pipe = redis_client.pipeline()
pipe.zremrangebyscore(key, 0, window_start)
pipe.zcard(key)
results = pipe.execute()
```

## Troubleshooting

### Common Issues

#### 1. Redis Connection Failed

**Error:** `redis.exceptions.ConnectionError: Error connecting to Redis`

**Solution:**
- Check if Redis is running: `redis-cli ping`
- Verify host and port in configuration
- Check firewall rules

#### 2. Rate Limit Not Working

**Symptoms:** Requests not being rate limited

**Checklist:**
- [ ] Redis is running and accessible
- [ ] Decorator is applied to endpoint
- [ ] User identification is working (user_id or IP)
- [ ] Check Redis keys: `redis-cli KEYS rate_limit:*`

#### 3. All Requests Blocked

**Symptoms:** All requests return 429

**Solution:**
- Check Redis data: `redis-cli ZRANGE rate_limit:{id} 0 -1`
- Reset rate limit: `reset_rate_limit(user_id)`
- Verify window and max_requests configuration

#### 4. Fail-Open Behavior

**Symptoms:** Rate limiting not enforced when Redis is down

**Note:** This is intentional (fail-open design). To fail-closed:

```python
# Modify is_allowed method
except redis.RedisError as e:
    logger.error(f"Redis error: {e}")
    # Fail closed: deny request
    return False, {"error": "rate_limiter_unavailable"}
```

## Security Considerations

### Best Practices

1. **Use authentication:** Always authenticate users before rate limiting by user_id
2. **Protect admin endpoints:** Secure rate limit reset endpoints
3. **Monitor abuse:** Track and alert on rate limit violations
4. **Use HTTPS:** Protect rate limit headers in transit
5. **Secure Redis:** Use password authentication and network isolation

### Redis Security

```bash
# Set Redis password
redis-cli CONFIG SET requirepass "your-strong-password"

# Bind to localhost only
redis-cli CONFIG SET bind "127.0.0.1"

# Disable dangerous commands
redis-cli CONFIG SET rename-command FLUSHDB ""
redis-cli CONFIG SET rename-command FLUSHALL ""
```

## Migration Guide

### From In-Memory to Redis

If migrating from the existing in-memory rate limiter:

1. **Install Redis:**
```bash
pip install redis>=5.0.0
```

2. **Update imports:**
```python
# Old
from src.api.middleware import RateLimitMiddleware

# New
from src.middleware.rate_limit import rate_limit
```

3. **Update decorators:**
```python
# Old (middleware-based)
app.add_middleware(RateLimitMiddleware, requests_per_minute=60)

# New (decorator-based)
@rate_limit(max_requests=60, window=60)
async def endpoint():
    pass
```

4. **Test thoroughly:** Verify rate limiting works as expected

## References

- [Redis Documentation](https://redis.io/documentation)
- [Rate Limiting Algorithms](https://en.wikipedia.org/wiki/Rate_limiting)
- [HTTP 429 Status Code](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429)
- [Design Document](../email-task-manager/.kiro/specs/email-task-manager-iyilestirmeler/design.md)

## Support

For issues or questions:
- Check logs: `tail -f logs/app.log`
- Check Redis: `redis-cli MONITOR`
- Review tests: `pytest tests/unit/test_rate_limit.py -v`
- Contact: Email Task Manager Team
