"""
Example usage of request validation middleware.

This file demonstrates how to use the validation middleware with FastAPI
and Flask applications, including various validation scenarios.
"""

from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, validator, EmailStr
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from src.middleware.validation import (
    validate_request,
    validate_query_params,
    validate_headers,
    validate_data
)


# ============================================================================
# Define Pydantic Schemas
# ============================================================================

class TaskCreateSchema(BaseModel):
    """Schema for creating a new task."""
    title: str = Field(..., min_length=1, max_length=500, description="Task title")
    description: Optional[str] = Field(None, max_length=2000, description="Task description")
    priority: str = Field(
        default="medium",
        pattern="^(low|medium|high)$",
        description="Task priority level"
    )
    status: str = Field(
        default="pending",
        pattern="^(pending|in_progress|completed)$",
        description="Task status"
    )
    due_date: Optional[datetime] = Field(None, description="Task due date")
    tags: List[str] = Field(default_factory=list, max_items=10, description="Task tags")
    assigned_to: Optional[str] = Field(None, max_length=100, description="Assigned user")
    
    @validator('title')
    def title_not_empty(cls, v):
        """Ensure title is not just whitespace."""
        if not v or not v.strip():
            raise ValueError('Title cannot be empty or whitespace')
        return v.strip()
    
    @validator('due_date')
    def due_date_not_past(cls, v):
        """Ensure due date is not in the past."""
        if v and v < datetime.now():
            raise ValueError('Due date cannot be in the past')
        return v
    
    @validator('tags')
    def tags_not_empty(cls, v):
        """Ensure tags are not empty strings."""
        return [tag.strip() for tag in v if tag.strip()]


class TaskUpdateSchema(BaseModel):
    """Schema for updating an existing task."""
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = Field(None, max_length=2000)
    priority: Optional[str] = Field(None, pattern="^(low|medium|high)$")
    status: Optional[str] = Field(None, pattern="^(pending|in_progress|completed)$")
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = Field(None, max_items=10)
    assigned_to: Optional[str] = Field(None, max_length=100)


class TaskFilterSchema(BaseModel):
    """Schema for filtering tasks."""
    status: Optional[str] = Field(None, pattern="^(pending|in_progress|completed)$")
    priority: Optional[str] = Field(None, pattern="^(low|medium|high)$")
    assigned_to: Optional[str] = None
    tags: Optional[List[str]] = None
    limit: int = Field(default=10, ge=1, le=100, description="Number of results")
    offset: int = Field(default=0, ge=0, description="Pagination offset")
    sort_by: str = Field(
        default="created_at",
        pattern="^(created_at|updated_at|due_date|priority|title)$"
    )
    sort_order: str = Field(default="desc", pattern="^(asc|desc)$")


class BulkUpdateSchema(BaseModel):
    """Schema for bulk updating tasks."""
    task_ids: List[str] = Field(..., min_items=1, max_items=100)
    updates: TaskUpdateSchema
    
    @validator('task_ids')
    def task_ids_unique(cls, v):
        """Ensure task IDs are unique."""
        if len(v) != len(set(v)):
            raise ValueError('Task IDs must be unique')
        return v


class UserRegistrationSchema(BaseModel):
    """Schema for user registration."""
    username: str = Field(..., min_length=3, max_length=50, pattern="^[a-zA-Z0-9_-]+$")
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=100)
    full_name: Optional[str] = Field(None, max_length=200)
    
    @validator('password')
    def password_strength(cls, v):
        """Ensure password meets strength requirements."""
        if not any(c.isupper() for c in v):
            raise ValueError('Password must contain at least one uppercase letter')
        if not any(c.islower() for c in v):
            raise ValueError('Password must contain at least one lowercase letter')
        if not any(c.isdigit() for c in v):
            raise ValueError('Password must contain at least one digit')
        return v


class AuthHeaderSchema(BaseModel):
    """Schema for authentication headers."""
    authorization: str = Field(..., min_length=1, description="Bearer token")
    
    @validator('authorization')
    def validate_bearer_token(cls, v):
        """Ensure authorization header has Bearer prefix."""
        if not v.startswith('Bearer '):
            raise ValueError('Authorization header must start with "Bearer "')
        return v


# ============================================================================
# FastAPI Application Examples
# ============================================================================

app = FastAPI(title="Email Task Manager API", version="1.0.0")


@app.post("/api/v1/tasks", status_code=201)
@validate_request(TaskCreateSchema)
async def create_task(request: Request):
    """
    Create a new task.
    
    The request body is automatically validated against TaskCreateSchema.
    Validated data is available in request.validated_data.
    """
    task_data = request.validated_data
    
    # Simulate task creation
    task = {
        "id": "task_123",
        **task_data,
        "created_at": datetime.now().isoformat(),
        "updated_at": datetime.now().isoformat()
    }
    
    return {
        "success": True,
        "data": {"task": task},
        "message": "Task created successfully"
    }


@app.put("/api/v1/tasks/{task_id}")
@validate_request(TaskUpdateSchema)
async def update_task(task_id: str, request: Request):
    """
    Update an existing task.
    
    Only provided fields will be updated (partial update).
    """
    updates = request.validated_data
    
    # Simulate task update
    task = {
        "id": task_id,
        **updates,
        "updated_at": datetime.now().isoformat()
    }
    
    return {
        "success": True,
        "data": {"task": task},
        "message": "Task updated successfully"
    }


@app.get("/api/v1/tasks")
@validate_query_params(TaskFilterSchema)
async def get_tasks(request: Request):
    """
    Get tasks with optional filtering.
    
    Query parameters are validated against TaskFilterSchema.
    """
    filters = request.validated_data
    
    # Simulate task retrieval with filters
    tasks = [
        {
            "id": f"task_{i}",
            "title": f"Task {i}",
            "status": filters.get("status", "pending"),
            "priority": filters.get("priority", "medium")
        }
        for i in range(1, filters["limit"] + 1)
    ]
    
    return {
        "success": True,
        "data": {
            "tasks": tasks,
            "total": 100,
            "limit": filters["limit"],
            "offset": filters["offset"]
        }
    }


@app.post("/api/v1/tasks/bulk-update")
@validate_request(BulkUpdateSchema)
async def bulk_update_tasks(request: Request):
    """
    Update multiple tasks at once.
    
    Demonstrates validation of nested schemas.
    """
    bulk_data = request.validated_data
    
    # Simulate bulk update
    updated_count = len(bulk_data["task_ids"])
    
    return {
        "success": True,
        "data": {
            "updated_count": updated_count,
            "task_ids": bulk_data["task_ids"]
        },
        "message": f"Successfully updated {updated_count} tasks"
    }


@app.post("/api/v1/auth/register")
@validate_request(UserRegistrationSchema)
async def register_user(request: Request):
    """
    Register a new user.
    
    Demonstrates complex validation including email and password strength.
    """
    user_data = request.validated_data
    
    # Simulate user creation (password would be hashed in real app)
    user = {
        "id": "user_123",
        "username": user_data["username"],
        "email": user_data["email"],
        "full_name": user_data.get("full_name"),
        "created_at": datetime.now().isoformat()
    }
    
    return {
        "success": True,
        "data": {"user": user},
        "message": "User registered successfully"
    }


@app.get("/api/v1/protected")
@validate_headers(AuthHeaderSchema)
async def protected_endpoint(request: Request):
    """
    Protected endpoint requiring authentication.
    
    Demonstrates header validation.
    """
    headers = request.validated_data
    
    # Extract token from authorization header
    token = headers["authorization"].replace("Bearer ", "")
    
    return {
        "success": True,
        "data": {"message": "Access granted"},
        "token_preview": token[:10] + "..."
    }


# ============================================================================
# Manual Validation Example
# ============================================================================

def process_task_data(data: dict) -> dict:
    """
    Example of using manual validation outside of request context.
    
    Useful for validating data from other sources (files, queues, etc.)
    """
    is_valid, validated_data, error_response = validate_data(
        data,
        TaskCreateSchema
    )
    
    if not is_valid:
        print("Validation failed:")
        for error in error_response["details"]["validation_errors"]:
            print(f"  - {error['field']}: {error['message']}")
        return error_response
    
    print("Validation successful!")
    print(f"Validated data: {validated_data}")
    
    # Process the validated data
    return {
        "success": True,
        "data": validated_data
    }


# ============================================================================
# Error Handling Example
# ============================================================================

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """
    Global exception handler for unhandled errors.
    
    Validation errors are already handled by the middleware,
    but this catches any other exceptions.
    """
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": "Internal server error",
            "code": "INTERNAL_ERROR",
            "message": str(exc)
        }
    )


# ============================================================================
# Usage Examples
# ============================================================================

if __name__ == "__main__":
    import uvicorn
    
    print("=" * 70)
    print("Request Validation Middleware Examples")
    print("=" * 70)
    print()
    print("Starting FastAPI server with validation middleware...")
    print()
    print("Try these endpoints:")
    print()
    print("1. Create Task (POST /api/v1/tasks)")
    print("   curl -X POST http://localhost:8000/api/v1/tasks \\")
    print('     -H "Content-Type: application/json" \\')
    print('     -d \'{"title": "Test Task", "priority": "high"}\'')
    print()
    print("2. Get Tasks (GET /api/v1/tasks)")
    print("   curl http://localhost:8000/api/v1/tasks?status=pending&limit=5")
    print()
    print("3. Protected Endpoint (GET /api/v1/protected)")
    print("   curl http://localhost:8000/api/v1/protected \\")
    print('     -H "Authorization: Bearer your_token_here"')
    print()
    print("4. Invalid Request (will return 400 with validation errors)")
    print("   curl -X POST http://localhost:8000/api/v1/tasks \\")
    print('     -H "Content-Type: application/json" \\')
    print('     -d \'{"title": "", "priority": "invalid"}\'')
    print()
    print("=" * 70)
    print()
    
    # Manual validation example
    print("Manual Validation Example:")
    print("-" * 70)
    
    # Valid data
    print("\n1. Valid data:")
    valid_data = {
        "title": "Manual Task",
        "description": "Created manually",
        "priority": "high"
    }
    process_task_data(valid_data)
    
    # Invalid data
    print("\n2. Invalid data:")
    invalid_data = {
        "title": "",  # Empty title
        "priority": "invalid"  # Invalid priority
    }
    process_task_data(invalid_data)
    
    print()
    print("=" * 70)
    print()
    
    # Start server
    uvicorn.run(app, host="0.0.0.0", port=8000)
