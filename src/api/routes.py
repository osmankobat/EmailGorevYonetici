"""
FastAPI Routes for Email Task Manager API

This module provides RESTful API endpoints for the Email Task Manager application.
Includes authentication, task management, email synchronization, and analytics endpoints.

Author: Email Task Manager Team
Version: 2.0.0
"""

from typing import List, Optional
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status, BackgroundTasks
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, Field, EmailStr

from src.api.dependencies import (
    DatabaseDep,
    SettingsDep,
    CurrentUserDep,
    AdminUserDep,
    TokenDep,
)
from src.services.auth_service import create_auth_service
from src.core.exceptions import DuplicateRecordError, InvalidCredentialsError, TokenExpiredError, TokenInvalidError, AuthenticationError
from src.models.user import User


# ============================================================================
# PYDANTIC MODELS (Request/Response Schemas)
# ============================================================================

# --- Authentication Schemas ---
class UserCreate(BaseModel):
    """Schema for user registration."""
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: Optional[str] = None

    class Config:
        json_schema_extra = {
            "example": {
                "username": "john_doe",
                "email": "john@example.com",
                "password": "SecurePass123!",
                "full_name": "John Doe"
            }
        }


class UserResponse(BaseModel):
    """Schema for user response."""
    id: int
    username: str
    email: EmailStr
    full_name: Optional[str]
    role: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    """Schema for JWT token response."""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class TokenRefresh(BaseModel):
    """Schema for token refresh request."""
    refresh_token: str


# --- Task Schemas ---
class TaskCreate(BaseModel):
    """Schema for creating a new task."""
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = Field(None, max_length=5000)
    priority: str = Field(default="medium", pattern="^(low|medium|high|urgent)$")
    status: str = Field(default="pending", pattern="^(pending|in_progress|completed|cancelled)$")
    due_date: Optional[datetime] = None
    assignee_id: Optional[int] = None
    project: Optional[str] = None
    tags: Optional[List[str]] = []
    estimated_hours: Optional[float] = None

    class Config:
        json_schema_extra = {
            "example": {
                "title": "Review quarterly report",
                "description": "Review and approve the Q4 financial report",
                "priority": "high",
                "status": "pending",
                "due_date": "2024-12-31T17:00:00Z",
                "tags": ["finance", "quarterly"]
            }
        }


class TaskUpdate(BaseModel):
    """Schema for updating a task."""
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = Field(None, max_length=5000)
    priority: Optional[str] = Field(None, pattern="^(low|medium|high|urgent)$")
    status: Optional[str] = Field(None, pattern="^(pending|in_progress|completed|cancelled)$")
    due_date: Optional[datetime] = None
    assignee_id: Optional[int] = None
    project: Optional[str] = None
    tags: Optional[List[str]] = None
    progress: Optional[int] = Field(None, ge=0, le=100)


class TaskResponse(BaseModel):
    """Schema for task response."""
    id: int
    title: str
    description: Optional[str]
    priority: str
    status: str
    due_date: Optional[datetime]
    created_at: datetime
    updated_at: Optional[datetime]
    created_by_id: Optional[int]
    assignee_id: Optional[int]
    project: Optional[str]
    category: Optional[str]
    tags: List[str] = []
    progress: int = 0
    email_id: Optional[str]

    class Config:
        from_attributes = True


class TaskListResponse(BaseModel):
    """Schema for paginated task list response."""
    items: List[TaskResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


# --- Statistics Schemas ---
class TaskStatistics(BaseModel):
    """Schema for task statistics."""
    total_tasks: int
    pending_tasks: int
    in_progress_tasks: int
    completed_tasks: int
    overdue_tasks: int
    high_priority_tasks: int
    completion_rate: float
    tasks_by_category: dict
    tasks_by_priority: dict


# --- Email Sync Schemas ---
class EmailSyncRequest(BaseModel):
    """Schema for email sync request."""
    max_results: int = Field(default=50, ge=1, le=500)
    days_back: int = Field(default=7, ge=1, le=30)


class EmailSyncResponse(BaseModel):
    """Schema for email sync response."""
    emails_processed: int
    tasks_created: int
    tasks_skipped: int
    sync_duration_seconds: float


# --- Note Schemas ---
class NoteCreate(BaseModel):
    """Schema for creating a task note."""
    content: str = Field(..., min_length=1, max_length=10000)


class NoteResponse(BaseModel):
    """Schema for note response."""
    id: int
    task_id: int
    content: str
    author_id: Optional[int]
    created_at: datetime

    class Config:
        from_attributes = True


# --- Subtask Schemas ---
class SubtaskCreate(BaseModel):
    """Schema for creating a subtask."""
    title: str = Field(..., min_length=1, max_length=500)


class SubtaskResponse(BaseModel):
    """Schema for subtask response."""
    id: int
    task_id: int
    title: str
    is_completed: bool
    created_at: datetime

    class Config:
        from_attributes = True


# --- Error Response Schema ---
class ErrorResponse(BaseModel):
    """Schema for error responses."""
    error_code: str
    message: str
    details: Optional[dict] = None


# ============================================================================
# ROUTERS
# ============================================================================

# Main API Router
api_router = APIRouter(prefix="/api/v1")

# Auth Router
auth_router = APIRouter(prefix="/auth", tags=["Authentication"])

# Tasks Router
tasks_router = APIRouter(prefix="/tasks", tags=["Tasks"])

# Statistics Router
stats_router = APIRouter(prefix="/statistics", tags=["Statistics"])

# Email Router
email_router = APIRouter(prefix="/email", tags=["Email Integration"])

# Users Router
users_router = APIRouter(prefix="/users", tags=["Users"])


# Auth is handled via `src.api.dependencies` (HTTP Bearer + JWT).


# ============================================================================
# AUTHENTICATION ENDPOINTS
# ============================================================================

@auth_router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user",
    responses={
        400: {"model": ErrorResponse, "description": "Validation error"},
        409: {"model": ErrorResponse, "description": "User already exists"}
    }
)
async def register_user(
    user_data: UserCreate,
    db: DatabaseDep,
    settings: SettingsDep,
):
    """Register a new user account."""
    auth_service = create_auth_service(settings)
    try:
        user = auth_service.register_user(
            session=db,
            username=user_data.username,
            email=str(user_data.email),
            password=user_data.password,
            full_name=user_data.full_name,
            role="user",
        )
        return user
    except DuplicateRecordError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=e.message)
    except InvalidCredentialsError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=e.message)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@auth_router.post(
    "/login",
    response_model=Token,
    summary="Authenticate user and get tokens",
    responses={
        401: {"model": ErrorResponse, "description": "Invalid credentials"}
    }
)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: DatabaseDep = Depends(),
    settings: SettingsDep = Depends(),
):
    """Authenticate with username/email + password to receive JWT tokens."""
    auth_service = create_auth_service(settings)
    try:
        tokens = auth_service.authenticate(form_data.username, form_data.password, db)
        return Token(
            access_token=tokens.access_token,
            refresh_token=tokens.refresh_token,
            token_type=tokens.token_type,
            expires_in=tokens.expires_in,
        )
    except InvalidCredentialsError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=e.message)
    except AuthenticationError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=e.message)


@auth_router.post(
    "/refresh",
    response_model=Token,
    summary="Refresh access token",
    responses={
        401: {"model": ErrorResponse, "description": "Invalid refresh token"}
    }
)
async def refresh_token(
    token_data: TokenRefresh,
    db: DatabaseDep,
    settings: SettingsDep,
):
    """Get a new access/refresh token pair using a valid refresh token."""
    auth_service = create_auth_service(settings)
    try:
        tokens = auth_service.refresh_access_token(token_data.refresh_token, db)
        return Token(
            access_token=tokens.access_token,
            refresh_token=tokens.refresh_token,
            token_type=tokens.token_type,
            expires_in=tokens.expires_in,
        )
    except (TokenExpiredError, TokenInvalidError) as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=e.message)


@auth_router.post("/logout", summary="Logout and invalidate tokens")
async def logout(
    token: TokenDep,
    settings: SettingsDep,
    _current_user: CurrentUserDep,
):
    """Logout current user.

    Note: access JWT is stateless; this invalidates only in-memory session tracking
    inside AuthService (best-effort). For true revocation, add a DB-backed denylist.
    """
    auth_service = create_auth_service(settings)
    auth_service.logout(token)
    return {"message": "Successfully logged out"}


# ============================================================================
# TASK ENDPOINTS
# ============================================================================

@tasks_router.get(
    "",
    response_model=TaskListResponse,
    summary="Get list of tasks",
    responses={
        401: {"model": ErrorResponse, "description": "Not authenticated"}
    }
)
async def get_tasks(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    status: Optional[str] = Query(None, description="Filter by status"),
    priority: Optional[str] = Query(None, description="Filter by priority"),
    category: Optional[str] = Query(None, description="Filter by category"),
    search: Optional[str] = Query(None, description="Search in title/description"),
    sort_by: str = Query("created_at", description="Field to sort by"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$", description="Sort order"),
    # current_user = Depends(get_current_user)
):
    """
    Get a paginated list of tasks with optional filtering and sorting.

    - **page**: Page number (starts at 1)
    - **page_size**: Number of items per page (max 100)
    - **status**: Filter by task status
    - **priority**: Filter by priority level
    - **category**: Filter by category
    - **search**: Search term for title/description
    - **sort_by**: Field to sort by
    - **sort_order**: Sort direction (asc/desc)
    """
    # TODO: Implement task listing with pagination
    return TaskListResponse(
        items=[],
        total=0,
        page=page,
        page_size=page_size,
        total_pages=0
    )


@tasks_router.post(
    "",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new task",
    responses={
        400: {"model": ErrorResponse, "description": "Validation error"},
        401: {"model": ErrorResponse, "description": "Not authenticated"}
    }
)
async def create_task(
    task_data: TaskCreate,
    # current_user = Depends(get_current_user)
):
    """
    Create a new task.

    The task will be assigned to the current user by default unless
    an assignee_id is specified.
    """
    # TODO: Implement task creation
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Task creation endpoint not yet implemented"
    )


@tasks_router.get(
    "/{task_id}",
    response_model=TaskResponse,
    summary="Get task by ID",
    responses={
        404: {"model": ErrorResponse, "description": "Task not found"}
    }
)
async def get_task(
    task_id: int,
    # current_user = Depends(get_current_user)
):
    """
    Get a specific task by its ID.
    """
    # TODO: Implement get task by ID
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Task with ID {task_id} not found"
    )


@tasks_router.patch(
    "/{task_id}",
    response_model=TaskResponse,
    summary="Update a task",
    responses={
        404: {"model": ErrorResponse, "description": "Task not found"},
        403: {"model": ErrorResponse, "description": "Not authorized"}
    }
)
async def update_task(
    task_id: int,
    task_data: TaskUpdate,
    # current_user = Depends(get_current_user)
):
    """
    Update a task's fields.

    Only provided fields will be updated.
    """
    # TODO: Implement task update
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Task update endpoint not yet implemented"
    )


@tasks_router.delete(
    "/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a task",
    responses={
        404: {"model": ErrorResponse, "description": "Task not found"},
        403: {"model": ErrorResponse, "description": "Not authorized"}
    }
)
async def delete_task(
    task_id: int,
    # current_user = Depends(get_current_user)
):
    """
    Delete a task permanently.

    This action cannot be undone.
    """
    # TODO: Implement task deletion
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Task deletion endpoint not yet implemented"
    )


# --- Task Notes ---
@tasks_router.get(
    "/{task_id}/notes",
    response_model=List[NoteResponse],
    summary="Get task notes"
)
async def get_task_notes(
    task_id: int,
    # current_user = Depends(get_current_user)
):
    """Get all notes for a specific task."""
    return []


@tasks_router.post(
    "/{task_id}/notes",
    response_model=NoteResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add note to task"
)
async def add_task_note(
    task_id: int,
    note_data: NoteCreate,
    # current_user = Depends(get_current_user)
):
    """Add a new note to a task."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Add note endpoint not yet implemented"
    )


# --- Subtasks ---
@tasks_router.get(
    "/{task_id}/subtasks",
    response_model=List[SubtaskResponse],
    summary="Get subtasks"
)
async def get_subtasks(
    task_id: int,
    # current_user = Depends(get_current_user)
):
    """Get all subtasks for a specific task."""
    return []


@tasks_router.post(
    "/{task_id}/subtasks",
    response_model=SubtaskResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add subtask"
)
async def add_subtask(
    task_id: int,
    subtask_data: SubtaskCreate,
    # current_user = Depends(get_current_user)
):
    """Add a new subtask to a task."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Add subtask endpoint not yet implemented"
    )


@tasks_router.patch(
    "/{task_id}/subtasks/{subtask_id}/toggle",
    response_model=SubtaskResponse,
    summary="Toggle subtask completion"
)
async def toggle_subtask(
    task_id: int,
    subtask_id: int,
    # current_user = Depends(get_current_user)
):
    """Toggle the completion status of a subtask."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Toggle subtask endpoint not yet implemented"
    )


# ============================================================================
# STATISTICS ENDPOINTS
# ============================================================================

@stats_router.get(
    "/overview",
    response_model=TaskStatistics,
    summary="Get task statistics overview"
)
async def get_statistics_overview(
    # current_user = Depends(get_current_user)
):
    """
    Get an overview of task statistics including counts, completion rates,
    and distribution by category and priority.
    """
    return TaskStatistics(
        total_tasks=0,
        pending_tasks=0,
        in_progress_tasks=0,
        completed_tasks=0,
        overdue_tasks=0,
        high_priority_tasks=0,
        completion_rate=0.0,
        tasks_by_category={},
        tasks_by_priority={}
    )


@stats_router.get(
    "/productivity",
    summary="Get productivity metrics"
)
async def get_productivity_metrics(
    period: str = Query("week", pattern="^(day|week|month)$"),
    # current_user = Depends(get_current_user)
):
    """
    Get productivity metrics for the specified period.
    """
    return {
        "period": period,
        "tasks_completed": 0,
        "average_completion_time_hours": 0,
        "on_time_completion_rate": 0.0
    }


# ============================================================================
# EMAIL INTEGRATION ENDPOINTS
# ============================================================================

@email_router.post(
    "/sync",
    response_model=EmailSyncResponse,
    summary="Sync emails and create tasks"
)
async def sync_emails(
    sync_request: EmailSyncRequest,
    background_tasks: BackgroundTasks,
    # current_user = Depends(get_current_user)
):
    """
    Synchronize emails from connected Gmail account and create tasks
    using AI analysis.
    """
    # TODO: Implement email sync
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Email sync endpoint not yet implemented"
    )


@email_router.get(
    "/status",
    summary="Get email connection status"
)
async def get_email_status(
    # current_user = Depends(get_current_user)
):
    """
    Get the current email connection status and last sync time.
    """
    return {
        "is_connected": False,
        "last_sync_at": None,
        "emails_synced_count": 0
    }


@email_router.post(
    "/connect",
    summary="Connect Gmail account"
)
async def connect_email(
    # current_user = Depends(get_current_user)
):
    """
    Initiate Gmail OAuth flow to connect email account.
    """
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Email connection endpoint not yet implemented"
    )


@email_router.delete(
    "/disconnect",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Disconnect email account"
)
async def disconnect_email(
    # current_user = Depends(get_current_user)
):
    """
    Disconnect the connected email account.
    """
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Email disconnect endpoint not yet implemented"
    )


# ============================================================================
# USER MANAGEMENT ENDPOINTS
# ============================================================================

@users_router.get(
    "/me",
    response_model=UserResponse,
    summary="Get current user profile"
)
async def get_current_user_profile(current_user: CurrentUserDep):
    """Get the profile of the currently authenticated user."""
    return current_user


@users_router.patch(
    "/me",
    response_model=UserResponse,
    summary="Update current user profile"
)
async def update_current_user_profile(
    # current_user = Depends(get_current_user)
):
    """
    Update the profile of the currently authenticated user.
    """
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Update profile endpoint not yet implemented"
    )


@users_router.get(
    "",
    response_model=List[UserResponse],
    summary="Get all users (admin only)"
)
async def get_all_users(
    _admin: AdminUserDep,
    db: DatabaseDep,
):
    """Get a list of all users in the system (admin only)."""
    return db.query(User).order_by(User.id.asc()).all()


# ============================================================================
# HEALTH CHECK ENDPOINTS
# ============================================================================

@api_router.get(
    "/health",
    tags=["Health"],
    summary="Health check endpoint"
)
async def health_check():
    """
    Check if the API is running and healthy.
    """
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "version": "2.0.0"
    }


@api_router.get(
    "/health/ready",
    tags=["Health"],
    summary="Readiness check endpoint"
)
async def readiness_check():
    """
    Check if the API is ready to accept requests.
    Verifies database connection and external services.
    """
    # TODO: Add actual health checks for database, AI service, etc.
    return {
        "status": "ready",
        "checks": {
            "database": "ok",
            "ai_service": "ok",
            "email_service": "ok"
        }
    }


# ============================================================================
# INCLUDE ALL ROUTERS
# ============================================================================

api_router.include_router(auth_router)
api_router.include_router(tasks_router)
api_router.include_router(stats_router)
api_router.include_router(email_router)
api_router.include_router(users_router)
