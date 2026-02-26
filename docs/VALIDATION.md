# Request Validation Middleware

## Overview

The request validation middleware provides automatic validation of API request data using Pydantic schemas. It ensures data integrity, provides detailed error messages, and follows the standardized error response format defined in the Email Task Manager Pro design document.

## Features

- ✅ **Pydantic-based validation** - Leverages Pydantic's powerful validation capabilities
- ✅ **Decorator pattern** - Easy to apply to any endpoint
- ✅ **Multiple data sources** - Validates body, query parameters, or headers
- ✅ **Detailed error messages** - Field-level validation errors with context
- ✅ **Standardized responses** - Consistent error format across all endpoints
- ✅ **Framework agnostic** - Works with both Flask and FastAPI
- ✅ **Type coercion** - Automatic type conversion where appropriate
- ✅ **Custom validators** - Support for complex validation logic

## Installation

```bash
# Install required dependencies
pip install pydantic>=2.0.0 fastapi>=0.100.0
```

## Quick Start

### 1. Define a Pydantic Schema

```python
from pydantic import BaseModel, Field
from typing import Optional

class TaskCreateSchema(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    priority: str = Field(default="medium", pattern="^(low|medium|high)$")
    status: str = Field(default="pending", pattern="^(pending|in_progress|completed)$")
```

### 2. Apply Validation to Endpoint

```python
from fastapi import FastAPI, Request
from src.middleware.validation import validate_request

app = FastAPI()

@app.post("/api/v1/tasks")
@validate_request(TaskCreateSchema)
async def create_task(request: Request):
    # Access validated data
    task_data = request.validated_data
    return {"task": task_data}
```

### 3. Test the Endpoint

```bash
# Valid request
curl -X POST http://localhost:8000/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title": "Test Task", "priority": "high"}'

# Response: 200 OK
{
  "task": {
    "title": "Test Task",
    "priority": "high",
    "status": "pending",
    "description": null
  }
}

# Invalid request
curl -X POST http://localhost:8000/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title": "", "priority": "invalid"}'

# Response: 400 Bad Request
{
  "success": false,
  "error": "Request validation failed",
  "code": "VALIDATION_ERROR",
  "details": {
    "validation_errors": [
      {
        "field": "title",
        "message": "Title cannot be empty or whitespace",
        "type": "value_error"
      },
      {
        "field": "priority",
        "message": "String should match pattern '^(low|medium|high)$'",
        "type": "string_pattern_mismatch"
      }
    ],
    "error_count": 2
  }
}
```

## Usage Guide

### Body Validation

Validate JSON request body:

```python
from src.middleware.validation import validate_request

@app.post("/api/v1/tasks")
@validate_request(TaskCreateSchema)
async def create_task(request: Request):
    task_data = request.validated_data
    return {"task": task_data}
```

### Query Parameter Validation

Validate URL query parameters:

```python
from src.middleware.validation import validate_query_params
from pydantic import BaseModel, Field

class TaskFilterSchema(BaseModel):
    status: Optional[str] = None
    limit: int = Field(default=10, ge=1, le=100)
    offset: int = Field(default=0, ge=0)

@app.get("/api/v1/tasks")
@validate_query_params(TaskFilterSchema)
async def get_tasks(request: Request):
    filters = request.validated_data
    return {"filters": filters}
```

### Header Validation

Validate request headers:

```python
from src.middleware.validation import validate_headers

class AuthHeaderSchema(BaseModel):
    authorization: str = Field(..., min_length=1)
    x_api_key: Optional[str] = None

@app.get("/api/v1/protected")
@validate_headers(AuthHeaderSchema)
async def protected_endpoint(request: Request):
    headers = request.validated_data
    return {"authenticated": True}
```

### Manual Validation

Validate data outside of request context:

```python
from src.middleware.validation import validate_data

def process_task_data(data: dict):
    is_valid, validated_data, error_response = validate_data(
        data,
        TaskCreateSchema
    )
    
    if not is_valid:
        # Handle validation errors
        print(error_response)
        return None
    
    # Use validated data
    return validated_data
```

## Advanced Usage

### Custom Validators

Add custom validation logic:

```python
from pydantic import BaseModel, validator
from datetime import datetime

class TaskCreateSchema(BaseModel):
    title: str
    due_date: Optional[datetime] = None
    
    @validator('title')
    def title_not_empty(cls, v):
        if not v or not v.strip():
            raise ValueError('Title cannot be empty or whitespace')
        return v.strip()
    
    @validator('due_date')
    def due_date_not_past(cls, v):
        if v and v < datetime.now():
            raise ValueError('Due date cannot be in the past')
        return v
```

### Nested Schemas

Validate complex nested structures:

```python
class TaskUpdateSchema(BaseModel):
    title: Optional[str] = None
    priority: Optional[str] = None

class BulkUpdateSchema(BaseModel):
    task_ids: List[str] = Field(..., min_items=1, max_items=100)
    updates: TaskUpdateSchema
    
    @validator('task_ids')
    def task_ids_unique(cls, v):
        if len(v) != len(set(v)):
            raise ValueError('Task IDs must be unique')
        return v

@app.post("/api/v1/tasks/bulk-update")
@validate_request(BulkUpdateSchema)
async def bulk_update_tasks(request: Request):
    bulk_data = request.validated_data
    return {"updated": len(bulk_data["task_ids"])}
```

### Email Validation

Use Pydantic's built-in email validator:

```python
from pydantic import EmailStr

class UserRegistrationSchema(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr  # Automatically validates email format
    password: str = Field(..., min_length=8)
```

### Password Strength Validation

Implement custom password validation:

```python
class UserRegistrationSchema(BaseModel):
    password: str = Field(..., min_length=8, max_length=100)
    
    @validator('password')
    def password_strength(cls, v):
        if not any(c.isupper() for c in v):
            raise ValueError('Password must contain at least one uppercase letter')
        if not any(c.islower() for c in v):
            raise ValueError('Password must contain at least one lowercase letter')
        if not any(c.isdigit() for c in v):
            raise ValueError('Password must contain at least one digit')
        return v
```

## Error Response Format

All validation errors follow this standardized format:

```json
{
  "success": false,
  "error": "Request validation failed",
  "code": "VALIDATION_ERROR",
  "details": {
    "validation_errors": [
      {
        "field": "field_name",
        "message": "Error message",
        "type": "error_type",
        "input": "invalid_value",
        "context": {}
      }
    ],
    "error_count": 1
  }
}
```

### Error Fields

- **field**: The field path that failed validation (e.g., "title", "updates -> priority")
- **message**: Human-readable error message
- **type**: Pydantic error type (e.g., "missing", "string_pattern_mismatch", "value_error")
- **input**: The invalid input value (when available)
- **context**: Additional context about the error (when available)

## Common Validation Patterns

### Required Fields

```python
class Schema(BaseModel):
    required_field: str = Field(...)  # ... means required
    optional_field: Optional[str] = None
```

### String Constraints

```python
class Schema(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: str = Field(..., pattern=r'^[\w\.-]+@[\w\.-]+\.\w+$')
    status: str = Field(..., pattern="^(active|inactive)$")
```

### Numeric Constraints

```python
class Schema(BaseModel):
    age: int = Field(..., ge=0, le=150)  # Greater than or equal, less than or equal
    price: float = Field(..., gt=0)  # Greater than
    quantity: int = Field(..., ge=1, le=1000)
```

### List Constraints

```python
class Schema(BaseModel):
    tags: List[str] = Field(..., min_items=1, max_items=10)
    ids: List[int] = Field(default_factory=list)
```

### Date/Time Validation

```python
from datetime import datetime, date

class Schema(BaseModel):
    created_at: datetime
    due_date: Optional[date] = None
```

## Testing

### Unit Tests

```python
import pytest
from fastapi.testclient import TestClient

def test_valid_request(client: TestClient):
    response = client.post(
        "/api/v1/tasks",
        json={"title": "Test Task", "priority": "high"}
    )
    assert response.status_code == 200

def test_invalid_request(client: TestClient):
    response = client.post(
        "/api/v1/tasks",
        json={"title": "", "priority": "invalid"}
    )
    assert response.status_code == 400
    data = response.json()
    assert data["code"] == "VALIDATION_ERROR"
    assert len(data["details"]["validation_errors"]) > 0
```

### Run Tests

```bash
# Run validation tests
pytest tests/unit/test_validation.py -v

# Run with coverage
pytest tests/unit/test_validation.py --cov=src.middleware.validation
```

## Best Practices

### 1. Use Descriptive Field Names

```python
# Good
class TaskCreateSchema(BaseModel):
    title: str = Field(..., description="Task title")
    priority: str = Field(..., description="Task priority level")

# Avoid
class TaskCreateSchema(BaseModel):
    t: str
    p: str
```

### 2. Provide Clear Error Messages

```python
@validator('email')
def validate_email(cls, v):
    if not v.endswith('@company.com'):
        raise ValueError('Email must be from company domain (@company.com)')
    return v
```

### 3. Use Appropriate Constraints

```python
# Be specific about constraints
class Schema(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern="^[a-zA-Z0-9_-]+$")
    age: int = Field(..., ge=0, le=150)
```

### 4. Document Your Schemas

```python
class TaskCreateSchema(BaseModel):
    """
    Schema for creating a new task.
    
    Fields:
        title: Task title (required, 1-500 characters)
        description: Task description (optional, max 2000 characters)
        priority: Task priority (low, medium, or high)
        status: Task status (pending, in_progress, or completed)
    """
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = Field(None, max_length=2000)
    priority: str = Field(default="medium", pattern="^(low|medium|high)$")
    status: str = Field(default="pending", pattern="^(pending|in_progress|completed)$")
```

### 5. Reuse Common Schemas

```python
# Define common schemas
class BaseTaskSchema(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    priority: str = Field(default="medium", pattern="^(low|medium|high)$")

# Extend for specific use cases
class TaskCreateSchema(BaseTaskSchema):
    status: str = Field(default="pending")

class TaskUpdateSchema(BaseTaskSchema):
    status: Optional[str] = None
```

## Troubleshooting

### Issue: Validation Not Working

**Problem**: Decorator doesn't seem to validate requests.

**Solution**: Ensure Pydantic is installed and the decorator is applied correctly:

```bash
pip install pydantic>=2.0.0
```

```python
# Correct order: validation decorator before route decorator
@app.post("/api/v1/tasks")
@validate_request(TaskCreateSchema)
async def create_task(request: Request):
    ...
```

### Issue: Cannot Access Validated Data

**Problem**: `request.validated_data` is not available.

**Solution**: Ensure you're using the correct request object:

```python
# FastAPI
async def create_task(request: Request):
    data = request.validated_data  # ✓ Correct

# Flask
def create_task():
    data = flask_request.validated_data  # ✓ Correct
```

### Issue: Extra Fields Causing Errors

**Problem**: Extra fields in request are causing validation to fail.

**Solution**: Pydantic ignores extra fields by default. If you want to forbid them:

```python
class Schema(BaseModel):
    class Config:
        extra = 'forbid'  # Raise error on extra fields
```

### Issue: Type Coercion Not Working

**Problem**: String "10" not being converted to integer.

**Solution**: Pydantic performs type coercion by default. Ensure your schema is correct:

```python
class Schema(BaseModel):
    limit: int  # Will coerce "10" to 10
```

## Performance Considerations

- **Schema Compilation**: Pydantic compiles schemas on first use. Consider pre-compiling for better performance.
- **Validation Overhead**: Validation adds minimal overhead (~1-2ms per request).
- **Caching**: Validated data is stored in request object to avoid re-validation.

## API Reference

### `validate_request(schema, location="body")`

Decorator for validating request data.

**Parameters:**
- `schema` (Type[BaseModel]): Pydantic schema class
- `location` (str): Data location - "body", "query", or "headers"

**Returns:** Decorated function with validation

### `validate_query_params(schema)`

Convenience decorator for query parameter validation.

**Parameters:**
- `schema` (Type[BaseModel]): Pydantic schema class

**Returns:** Decorated function with validation

### `validate_headers(schema)`

Convenience decorator for header validation.

**Parameters:**
- `schema` (Type[BaseModel]): Pydantic schema class

**Returns:** Decorated function with validation

### `validate_data(data, schema)`

Manual validation function.

**Parameters:**
- `data` (Dict[str, Any]): Data to validate
- `schema` (Type[BaseModel]): Pydantic schema class

**Returns:** Tuple of (is_valid, validated_data, error_response)

### `ValidationErrorResponse`

Class for formatting validation error responses.

**Methods:**
- `format_error(message, errors, code)`: Format error response
- `from_pydantic_error(error)`: Convert Pydantic error to response format

## Related Documentation

- [Rate Limiting Middleware](./RATE_LIMITING.md)
- [API Documentation](../API_DOCS.md)
- [Design Document](../.kiro/specs/email-task-manager-iyilestirmeler/design.md)
- [Pydantic Documentation](https://docs.pydantic.dev/)

## Support

For issues or questions:
- Check the [examples](../examples/validation_usage.py)
- Review the [test suite](../tests/unit/test_validation.py)
- Contact the Email Task Manager Team

## Version History

- **1.0.0** (2024-01-20): Initial implementation
  - Pydantic-based validation
  - Support for body, query, and header validation
  - Standardized error responses
  - Flask and FastAPI support
