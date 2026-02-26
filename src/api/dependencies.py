"""
FastAPI Dependencies for Dependency Injection

This module provides reusable dependencies for FastAPI endpoints including:
- Database session management
- Authentication and authorization
- Current user retrieval
- Rate limiting
- Settings injection

Author: Email Task Manager Team
Version: 2.0.0
"""

from typing import Optional, Generator, Annotated
from functools import lru_cache

from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from src.core.exceptions import (
    AuthenticationError,
    AuthorizationError,
    TokenExpiredError,
    TokenInvalidError,
    RateLimitError,
)
from src.core.logging_config import get_logger
from config.settings import AppSettings, get_settings

# Initialize logger
logger = get_logger(__name__)

# Security scheme for JWT tokens
security = HTTPBearer(auto_error=False)


# =============================================================================
# Settings Dependency
# =============================================================================

def get_app_settings() -> AppSettings:
    """
    Get application settings.

    Returns:
        AppSettings: The application settings instance.
    """
    return get_settings()


SettingsDep = Annotated[AppSettings, Depends(get_app_settings)]


# =============================================================================
# Database Dependencies
# =============================================================================

def get_database_session(
    settings: SettingsDep
) -> Generator[Session, None, None]:
    """
    Create and yield a database session.

    Ensures proper cleanup of database connections after request completion.

    Yields:
        Session: SQLAlchemy database session
    """
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    engine = create_engine(
        settings.database.url,
        pool_size=settings.database.pool_size,
        max_overflow=settings.database.max_overflow,
        echo=settings.database.echo,
    )

    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception as e:
        session.rollback()
        logger.error(f"Database session error: {e}")
        raise
    finally:
        session.close()


# Type alias for database session dependency
DatabaseDep = Annotated[Session, Depends(get_database_session)]


# =============================================================================
# Authentication Dependencies
# =============================================================================

class AuthManager:
    """Manager for authentication operations."""

    def __init__(self, settings: AppSettings):
        self.settings = settings
        self._secret_key = settings.security.secret_key.get_secret_value()
        self._algorithm = settings.security.algorithm

    def decode_token(self, token: str) -> dict:
        """Decode and validate a JWT token."""
        import jwt

        try:
            payload = jwt.decode(
                token,
                self._secret_key,
                algorithms=[self._algorithm]
            )
            return payload
        except jwt.ExpiredSignatureError:
            raise TokenExpiredError()
        except jwt.InvalidTokenError as e:
            raise TokenInvalidError(details={"error": str(e)})


def get_auth_manager(settings: SettingsDep) -> AuthManager:
    """Get authentication manager instance."""
    return AuthManager(settings)


AuthManagerDep = Annotated[AuthManager, Depends(get_auth_manager)]


async def get_current_token(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> str:
    """
    Extract and validate the current authentication token.

    Args:
        credentials: HTTP Bearer credentials

    Returns:
        str: The JWT token

    Raises:
        HTTPException: If no token is provided
    """
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return credentials.credentials


TokenDep = Annotated[str, Depends(get_current_token)]


async def get_current_user(
    token: TokenDep,
    auth_manager: AuthManagerDep,
    db: DatabaseDep,
):
    """
    Get the current authenticated user from the token.

    Args:
        token: JWT token from request
        auth_manager: Authentication manager
        db: Database session

    Returns:
        User: The authenticated user object

    Raises:
        HTTPException: If authentication fails
    """
    try:
        payload = auth_manager.decode_token(token)
        user_id = payload.get("user_id")
        username = payload.get("username")

        if not user_id:
            raise TokenInvalidError(details={"error": "Token missing user_id"})

        # Import here to avoid circular imports
        from src.models.user import User

        user = db.query(User).filter(User.id == user_id).first()

        if not user:
            raise AuthenticationError(
                message="User not found",
                details={"user_id": user_id}
            )

        if not user.is_active:
            raise AuthenticationError(
                message="User account is deactivated",
                details={"username": username}
            )

        logger.debug(f"Authenticated user: {username}")
        return user

    except (TokenExpiredError, TokenInvalidError) as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=e.message,
            headers={"WWW-Authenticate": "Bearer"},
        )
    except AuthenticationError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=e.message,
        )


CurrentUserDep = Annotated[object, Depends(get_current_user)]


async def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    settings: SettingsDep = Depends(get_app_settings),
    db: DatabaseDep = Depends(get_database_session),
) -> Optional[object]:
    """
    Get the current user if authenticated, otherwise return None.

    Useful for endpoints that work for both authenticated and anonymous users.

    Returns:
        Optional[User]: The authenticated user or None
    """
    if credentials is None:
        return None

    try:
        auth_manager = AuthManager(settings)
        payload = auth_manager.decode_token(credentials.credentials)
        user_id = payload.get("user_id")

        if not user_id:
            return None

        from src.models.user import User
        return db.query(User).filter(User.id == user_id).first()

    except Exception:
        return None


OptionalUserDep = Annotated[Optional[object], Depends(get_optional_current_user)]


# =============================================================================
# Authorization Dependencies
# =============================================================================

class RoleChecker:
    """
    Role-based access control checker.

    Usage:
        @router.get("/admin", dependencies=[Depends(RoleChecker(["admin"]))])
        async def admin_endpoint():
            pass
    """

    ROLE_HIERARCHY = {
        "admin": 100,
        "manager": 75,
        "user": 50,
        "viewer": 25,
    }

    def __init__(self, allowed_roles: list[str], require_all: bool = False):
        """
        Initialize role checker.

        Args:
            allowed_roles: List of roles that can access the endpoint
            require_all: If True, user must have ALL roles; if False, ANY role
        """
        self.allowed_roles = allowed_roles
        self.require_all = require_all

    async def __call__(self, current_user: CurrentUserDep) -> bool:
        """Check if user has required role."""
        user_role = getattr(current_user, 'role', None)

        if not user_role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User role not defined"
            )

        # Check if user's role level is sufficient
        user_level = self.ROLE_HIERARCHY.get(user_role.lower(), 0)

        for required_role in self.allowed_roles:
            required_level = self.ROLE_HIERARCHY.get(required_role.lower(), 100)

            if user_level >= required_level:
                return True

        logger.warning(
            f"Access denied for user {current_user.username} "
            f"with role {user_role} to endpoint requiring {self.allowed_roles}"
        )

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Required role: {', '.join(self.allowed_roles)}"
        )


async def require_admin(current_user: CurrentUserDep) -> object:
    """Dependency that requires admin role."""
    await RoleChecker(["admin"])(current_user)
    return current_user


async def require_manager(current_user: CurrentUserDep) -> object:
    """Dependency that requires at least manager role."""
    await RoleChecker(["admin", "manager"])(current_user)
    return current_user


AdminUserDep = Annotated[object, Depends(require_admin)]
ManagerUserDep = Annotated[object, Depends(require_manager)]


# =============================================================================
# Rate Limiting Dependencies
# =============================================================================

class RateLimiter:
    """
    Simple in-memory rate limiter.

    For production, consider using Redis-based rate limiting.

    Usage:
        @router.get("/api", dependencies=[Depends(RateLimiter(requests=100, window=60))])
        async def rate_limited_endpoint():
            pass
    """

    _requests: dict = {}

    def __init__(self, requests: int = 60, window: int = 60):
        """
        Initialize rate limiter.

        Args:
            requests: Maximum number of requests allowed
            window: Time window in seconds
        """
        self.max_requests = requests
        self.window = window

    async def __call__(self, request: Request) -> None:
        """Check rate limit for the request."""
        import time

        # Get client identifier (IP or user ID)
        client_ip = request.client.host if request.client else "unknown"

        current_time = time.time()
        key = f"{client_ip}:{request.url.path}"

        # Clean old entries
        self._cleanup(current_time)

        # Get request history for this client
        if key not in self._requests:
            self._requests[key] = []

        request_times = self._requests[key]

        # Remove requests outside the window
        request_times = [t for t in request_times if current_time - t < self.window]
        self._requests[key] = request_times

        # Check limit
        if len(request_times) >= self.max_requests:
            retry_after = int(self.window - (current_time - request_times[0]))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Retry after {retry_after} seconds.",
                headers={"Retry-After": str(retry_after)},
            )

        # Add current request
        request_times.append(current_time)

    def _cleanup(self, current_time: float) -> None:
        """Remove stale entries from the rate limiter."""
        stale_keys = []
        for key, times in self._requests.items():
            if not times or current_time - times[-1] > self.window:
                stale_keys.append(key)

        for key in stale_keys:
            del self._requests[key]


# Default rate limiters
default_rate_limit = RateLimiter(requests=60, window=60)
strict_rate_limit = RateLimiter(requests=10, window=60)
ai_rate_limit = RateLimiter(requests=30, window=60)


# =============================================================================
# Request Context Dependencies
# =============================================================================

async def get_request_id(request: Request) -> str:
    """
    Get or generate a unique request ID for tracing.

    Args:
        request: The incoming request

    Returns:
        str: Unique request identifier
    """
    import uuid

    # Try to get from header first
    request_id = request.headers.get("X-Request-ID")

    if not request_id:
        request_id = str(uuid.uuid4())

    # Store in request state for later use
    request.state.request_id = request_id

    return request_id


RequestIdDep = Annotated[str, Depends(get_request_id)]


# =============================================================================
# Pagination Dependencies
# =============================================================================

class PaginationParams:
    """Standard pagination parameters."""

    def __init__(
        self,
        page: int = 1,
        page_size: int = 20,
        max_page_size: int = 100,
    ):
        self.page = max(1, page)
        self.page_size = min(max(1, page_size), max_page_size)
        self.offset = (self.page - 1) * self.page_size

    @property
    def limit(self) -> int:
        return self.page_size


def get_pagination(
    page: int = 1,
    page_size: int = 20,
) -> PaginationParams:
    """Get pagination parameters from query string."""
    return PaginationParams(page=page, page_size=page_size)


PaginationDep = Annotated[PaginationParams, Depends(get_pagination)]
