# Middleware Package

## Overview

This package provides middleware components for the Email Task Manager Pro API, including rate limiting and request validation.

## Components

### 1. Rate Limiting Middleware

Redis-based distributed rate limiting using a sliding window algorithm.

**Features:**
- ✅ Redis-based distributed rate limiting
- ✅ Sliding window algorithm
- ✅ Configurable per endpoint
- ✅ User or IP-based limiting
- ✅ Proper HTTP 429 responses
- ✅ Rate limit headers

**Quick Start:**

```python
from src.middleware import rate_limit

@app.get("/api/v1/tasks")
@rate_limit(max_requests=100, window=60)
async def get_tasks(request: Request):
    return {"tasks": [...]}
```

**Documentation:** See [docs/RATE_LIMITING.md](../../docs/RATE_LIMITING.md)

### 2. Request Validation Middleware

Pydantic-based request validation with detailed error messages.

**Features:**
- ✅ Pydantic-based schema validation
- ✅ Decorator pattern for easy use
- ✅ Returns 400 status code with validation errors
- ✅ Detailed field-level error messages
- ✅ Support for JSON request bodies, query params, and headers
- ✅ Works with both Flask and FastAPI

**Quick Start:**

```python
from pydantic import BaseModel, Field
from src.middleware import validate_request

class TaskCreateSchema(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    priority: str = Field(default="medium", pattern="^(low|medium|high)$")

@app.post("/api/v1/tasks")
@validate_request(TaskCreateSchema)
async def create_task(request: Request):
    task_data = request.validated_data
    return {"task": task_data}
```

**Documentation:** See [docs/VALIDATION.md](../../docs/VALIDATION.md)

## Installation

```bash
# Install dependencies
pip install redis>=5.0.0 pydantic>=2.0.0 fastapi>=0.100.0

# Start Redis server (for rate limiting)
redis-server
```

## Files

- `rate_limit.py` - Rate limiting implementation
- `validation.py` - Request validation implementation
- `__init__.py` - Package exports
- `README.md` - This file

## Testing

```bash
# Run all middleware tests
pytest tests/unit/test_rate_limit.py tests/unit/test_validation.py -v

# Run with coverage
pytest tests/unit/ --cov=src.middleware --cov-report=html
```

## Examples

- Rate limiting: [examples/rate_limit_usage.py](../../examples/rate_limit_usage.py)
- Validation: [examples/validation_usage.py](../../examples/validation_usage.py)

## Support

For issues or questions, see the main documentation or contact the Email Task Manager Team.
