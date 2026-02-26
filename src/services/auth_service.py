"""
Authentication Service

This module provides authentication and authorization services including:
- User registration and login
- JWT token generation and validation
- Password hashing and verification
- Session management
- Role-based access control

Author: Email Task Manager Team
Version: 2.0.0
"""

from datetime import datetime, timedelta
from typing import Optional, Dict, Any, Tuple, List
from dataclasses import dataclass
import secrets
import hashlib

import jwt
import bcrypt
from sqlalchemy.orm import Session

from src.core.logging_config import get_logger
from src.core.exceptions import (
    AuthenticationError,
    InvalidCredentialsError,
    TokenExpiredError,
    TokenInvalidError,
    AuthorizationError,
    DuplicateRecordError,
)

logger = get_logger(__name__)


# =============================================================================
# DATA CLASSES
# =============================================================================

@dataclass
class TokenPair:
    """Represents an access/refresh token pair."""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int = 0
    refresh_expires_in: int = 0


@dataclass
class UserSession:
    """Represents an active user session."""
    user_id: int
    username: str
    email: str
    role: str
    session_id: str
    created_at: datetime
    expires_at: datetime
    is_active: bool = True


# =============================================================================
# AUTHENTICATION SERVICE
# =============================================================================

class AuthService:
    """
    Authentication and authorization service.

    Provides comprehensive authentication functionality including:
    - User registration and validation
    - Login/logout handling
    - JWT token management
    - Password security
    - Session management

    Usage:
        auth_service = AuthService(
            secret_key="your-secret-key",
            access_token_expire_minutes=60,
            refresh_token_expire_days=7
        )

        # Register a new user
        user = auth_service.register_user(
            session, "username", "email@example.com", "password"
        )

        # Authenticate user
        tokens = auth_service.authenticate("username", "password", session)

        # Validate token
        payload = auth_service.validate_access_token(tokens.access_token)
    """

    # Password requirements
    MIN_PASSWORD_LENGTH = 8
    REQUIRE_UPPERCASE = True
    REQUIRE_LOWERCASE = True
    REQUIRE_DIGIT = True
    REQUIRE_SPECIAL = False

    # Role hierarchy (higher number = more privileges)
    ROLE_HIERARCHY = {
        "viewer": 1,
        "user": 2,
        "manager": 3,
        "admin": 4,
        "superadmin": 5,
    }

    def __init__(
        self,
        secret_key: str,
        algorithm: str = "HS256",
        access_token_expire_minutes: int = 60,
        refresh_token_expire_days: int = 7,
        max_login_attempts: int = 5,
        lockout_duration_minutes: int = 30,
    ):
        """
        Initialize the authentication service.

        Args:
            secret_key: Secret key for JWT encoding
            algorithm: JWT algorithm (default: HS256)
            access_token_expire_minutes: Access token lifetime
            refresh_token_expire_days: Refresh token lifetime
            max_login_attempts: Max failed attempts before lockout
            lockout_duration_minutes: Account lockout duration
        """
        self.secret_key = secret_key
        self.algorithm = algorithm
        self.access_token_expire_minutes = access_token_expire_minutes
        self.refresh_token_expire_days = refresh_token_expire_days
        self.max_login_attempts = max_login_attempts
        self.lockout_duration_minutes = lockout_duration_minutes

        # Track failed login attempts (in production, use Redis)
        self._failed_attempts: Dict[str, Tuple[int, datetime]] = {}
        # Track active sessions
        self._active_sessions: Dict[str, UserSession] = {}

        logger.info("AuthService initialized")

    # =========================================================================
    # PASSWORD MANAGEMENT
    # =========================================================================

    def hash_password(self, password: str) -> str:
        """
        Hash a password using bcrypt.

        Args:
            password: Plain text password

        Returns:
            Hashed password string
        """
        salt = bcrypt.gensalt(rounds=12)
        hashed = bcrypt.hashpw(password.encode('utf-8'), salt)
        return hashed.decode('utf-8')

    def verify_password(self, plain_password: str, hashed_password: str) -> bool:
        """
        Verify a password against its hash.

        Args:
            plain_password: Plain text password to verify
            hashed_password: Stored hashed password

        Returns:
            True if password matches, False otherwise
        """
        try:
            return bcrypt.checkpw(
                plain_password.encode('utf-8'),
                hashed_password.encode('utf-8')
            )
        except Exception as e:
            logger.error(f"Password verification error: {e}")
            return False

    def validate_password_strength(self, password: str) -> Tuple[bool, List[str]]:
        """
        Validate password meets security requirements.

        Args:
            password: Password to validate

        Returns:
            Tuple of (is_valid, list of error messages)
        """
        errors = []

        if len(password) < self.MIN_PASSWORD_LENGTH:
            errors.append(f"Password must be at least {self.MIN_PASSWORD_LENGTH} characters")

        if self.REQUIRE_UPPERCASE and not any(c.isupper() for c in password):
            errors.append("Password must contain at least one uppercase letter")

        if self.REQUIRE_LOWERCASE and not any(c.islower() for c in password):
            errors.append("Password must contain at least one lowercase letter")

        if self.REQUIRE_DIGIT and not any(c.isdigit() for c in password):
            errors.append("Password must contain at least one digit")

        if self.REQUIRE_SPECIAL:
            special_chars = "!@#$%^&*()_+-=[]{}|;':\",./<>?"
            if not any(c in special_chars for c in password):
                errors.append("Password must contain at least one special character")

        return len(errors) == 0, errors

    def generate_password_reset_token(self, user_id: int, email: str) -> str:
        """
        Generate a password reset token.

        Args:
            user_id: User ID
            email: User email

        Returns:
            Password reset token
        """
        payload = {
            "user_id": user_id,
            "email": email,
            "purpose": "password_reset",
            "exp": datetime.utcnow() + timedelta(hours=1),  # 1 hour expiry
            "iat": datetime.utcnow(),
            "jti": secrets.token_hex(16),
        }

        return jwt.encode(payload, self.secret_key, algorithm=self.algorithm)

    # =========================================================================
    # TOKEN MANAGEMENT
    # =========================================================================

    def create_access_token(
        self,
        user_id: int,
        username: str,
        email: str,
        role: str,
        additional_claims: Optional[Dict[str, Any]] = None
    ) -> str:
        """
        Create a JWT access token.

        Args:
            user_id: User ID
            username: Username
            email: User email
            role: User role
            additional_claims: Extra claims to include

        Returns:
            Encoded JWT access token
        """
        now = datetime.utcnow()
        expires = now + timedelta(minutes=self.access_token_expire_minutes)

        payload = {
            "user_id": user_id,
            "username": username,
            "email": email,
            "role": role,
            "type": "access",
            "iat": now,
            "exp": expires,
            "jti": secrets.token_hex(16),
        }

        if additional_claims:
            payload.update(additional_claims)

        return jwt.encode(payload, self.secret_key, algorithm=self.algorithm)

    def create_refresh_token(
        self,
        user_id: int,
        username: str,
    ) -> str:
        """
        Create a JWT refresh token.

        Args:
            user_id: User ID
            username: Username

        Returns:
            Encoded JWT refresh token
        """
        now = datetime.utcnow()
        expires = now + timedelta(days=self.refresh_token_expire_days)

        payload = {
            "user_id": user_id,
            "username": username,
            "type": "refresh",
            "iat": now,
            "exp": expires,
            "jti": secrets.token_hex(16),
        }

        return jwt.encode(payload, self.secret_key, algorithm=self.algorithm)

    def create_token_pair(
        self,
        user_id: int,
        username: str,
        email: str,
        role: str,
    ) -> TokenPair:
        """
        Create both access and refresh tokens.

        Args:
            user_id: User ID
            username: Username
            email: User email
            role: User role

        Returns:
            TokenPair with access and refresh tokens
        """
        access_token = self.create_access_token(user_id, username, email, role)
        refresh_token = self.create_refresh_token(user_id, username)

        return TokenPair(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=self.access_token_expire_minutes * 60,
            refresh_expires_in=self.refresh_token_expire_days * 24 * 60 * 60,
        )

    def validate_access_token(self, token: str) -> Dict[str, Any]:
        """
        Validate and decode an access token.

        Args:
            token: JWT access token

        Returns:
            Decoded token payload

        Raises:
            TokenExpiredError: If token is expired
            TokenInvalidError: If token is invalid
        """
        try:
            payload = jwt.decode(
                token,
                self.secret_key,
                algorithms=[self.algorithm]
            )

            if payload.get("type") != "access":
                raise TokenInvalidError(message="Invalid token type")

            return payload

        except jwt.ExpiredSignatureError:
            raise TokenExpiredError()
        except jwt.InvalidTokenError as e:
            raise TokenInvalidError(details={"error": str(e)})

    def validate_refresh_token(self, token: str) -> Dict[str, Any]:
        """
        Validate and decode a refresh token.

        Args:
            token: JWT refresh token

        Returns:
            Decoded token payload

        Raises:
            TokenExpiredError: If token is expired
            TokenInvalidError: If token is invalid
        """
        try:
            payload = jwt.decode(
                token,
                self.secret_key,
                algorithms=[self.algorithm]
            )

            if payload.get("type") != "refresh":
                raise TokenInvalidError(message="Invalid token type")

            return payload

        except jwt.ExpiredSignatureError:
            raise TokenExpiredError(message="Refresh token has expired")
        except jwt.InvalidTokenError as e:
            raise TokenInvalidError(details={"error": str(e)})

    def refresh_access_token(
        self,
        refresh_token: str,
        session: Session
    ) -> TokenPair:
        """
        Generate new tokens using a refresh token.

        Args:
            refresh_token: Valid refresh token
            session: Database session

        Returns:
            New TokenPair

        Raises:
            TokenExpiredError: If refresh token is expired
            TokenInvalidError: If refresh token is invalid
        """
        payload = self.validate_refresh_token(refresh_token)

        user_id = payload.get("user_id")
        username = payload.get("username")

        # Get user from database to ensure they still exist and are active
        user = self._get_user_by_id(session, user_id)

        if not user:
            raise TokenInvalidError(message="User not found")

        if hasattr(user, 'is_active') and not user.is_active:
            raise AuthenticationError(message="User account is deactivated")

        # Create new token pair
        return self.create_token_pair(
            user_id=user.id,
            username=user.username,
            email=user.email,
            role=getattr(user, 'role', 'user'),
        )

    # =========================================================================
    # USER REGISTRATION
    # =========================================================================

    def register_user(
        self,
        session: Session,
        username: str,
        email: str,
        password: str,
        full_name: Optional[str] = None,
        role: str = "user"
    ) -> Any:
        """
        Register a new user.

        Args:
            session: Database session
            username: Unique username
            email: User email
            password: User password
            full_name: Optional full name
            role: User role (default: user)

        Returns:
            Created user object

        Raises:
            DuplicateRecordError: If username/email already exists
            ValidationError: If password is too weak
        """
        # Validate password strength
        is_valid, errors = self.validate_password_strength(password)
        if not is_valid:
            raise InvalidCredentialsError(
                message="Password does not meet requirements",
                details={"errors": errors}
            )

        # Check for existing user
        from src.models.user import User

        existing = session.query(User).filter(
            (User.username == username) | (User.email == email)
        ).first()

        if existing:
            if existing.username == username:
                raise DuplicateRecordError("User", "username", username)
            else:
                raise DuplicateRecordError("User", "email", email)

        # Create user
        password_hash = self.hash_password(password)

        user = User(
            username=username,
            email=email,
            password_hash=password_hash,
            full_name=full_name,
            role=role,
            is_active=True,
            created_at=datetime.utcnow(),
        )

        session.add(user)
        session.commit()
        session.refresh(user)

        logger.info(f"New user registered: {username}")

        return user

    # =========================================================================
    # AUTHENTICATION
    # =========================================================================

    def authenticate(
        self,
        username: str,
        password: str,
        session: Session
    ) -> TokenPair:
        """
        Authenticate a user with username and password.

        Args:
            username: Username or email
            password: User password
            session: Database session

        Returns:
            TokenPair on successful authentication

        Raises:
            InvalidCredentialsError: If credentials are invalid
            AuthenticationError: If account is locked
        """
        # Check for account lockout
        if self._is_account_locked(username):
            raise AuthenticationError(
                message="Account is temporarily locked due to too many failed attempts",
                details={"lockout_minutes": self.lockout_duration_minutes}
            )

        # Find user by username or email
        user = self._get_user_by_username_or_email(session, username)

        if not user:
            self._record_failed_attempt(username)
            raise InvalidCredentialsError()

        # Check if user is active
        if hasattr(user, 'is_active') and not user.is_active:
            raise AuthenticationError(message="User account is deactivated")

        # Verify password
        if not self.verify_password(password, user.password_hash):
            self._record_failed_attempt(username)
            raise InvalidCredentialsError()

        # Clear failed attempts on successful login
        self._clear_failed_attempts(username)

        # Update last login time
        if hasattr(user, 'last_login'):
            user.last_login = datetime.utcnow()
            session.commit()

        logger.info(f"User authenticated: {username}")

        # Create and return tokens
        return self.create_token_pair(
            user_id=user.id,
            username=user.username,
            email=user.email,
            role=getattr(user, 'role', 'user'),
        )

    def logout(self, token: str) -> bool:
        """
        Logout user and invalidate session.

        Args:
            token: Access token to invalidate

        Returns:
            True if logout successful
        """
        try:
            payload = self.validate_access_token(token)
            session_id = payload.get("jti")

            if session_id and session_id in self._active_sessions:
                del self._active_sessions[session_id]

            logger.info(f"User logged out: {payload.get('username')}")
            return True

        except Exception as e:
            logger.warning(f"Logout error: {e}")
            return False

    # =========================================================================
    # AUTHORIZATION
    # =========================================================================

    def has_permission(self, user_role: str, required_role: str) -> bool:
        """
        Check if user has required permission level.

        Args:
            user_role: User's current role
            required_role: Required role for action

        Returns:
            True if user has sufficient permission
        """
        user_level = self.ROLE_HIERARCHY.get(user_role.lower(), 0)
        required_level = self.ROLE_HIERARCHY.get(required_role.lower(), 100)

        return user_level >= required_level

    def require_role(
        self,
        token: str,
        required_role: str
    ) -> Dict[str, Any]:
        """
        Validate token and check role permission.

        Args:
            token: Access token
            required_role: Required role

        Returns:
            Token payload if authorized

        Raises:
            AuthorizationError: If user lacks permission
        """
        payload = self.validate_access_token(token)

        user_role = payload.get("role", "viewer")

        if not self.has_permission(user_role, required_role):
            raise AuthorizationError(
                message=f"Role '{required_role}' or higher required",
                required_role=required_role,
                details={"user_role": user_role}
            )

        return payload

    # =========================================================================
    # HELPER METHODS
    # =========================================================================

    def _get_user_by_id(self, session: Session, user_id: int) -> Optional[Any]:
        """Get user by ID."""
        try:
            from src.models.user import User
            return session.query(User).filter(User.id == user_id).first()
        except ImportError:
            try:
                from models.database import User
                return session.query(User).filter(User.id == user_id).first()
            except ImportError:
                return None

    def _get_user_by_username_or_email(
        self,
        session: Session,
        identifier: str
    ) -> Optional[Any]:
        """Get user by username or email."""
        try:
            from src.models.user import User
        except ImportError:
            try:
                from models.database import User
            except ImportError:
                return None

        return session.query(User).filter(
            (User.username == identifier) | (User.email == identifier)
        ).first()

    def _is_account_locked(self, username: str) -> bool:
        """Check if account is locked due to failed attempts."""
        if username not in self._failed_attempts:
            return False

        attempts, last_attempt = self._failed_attempts[username]

        if attempts >= self.max_login_attempts:
            lockout_end = last_attempt + timedelta(minutes=self.lockout_duration_minutes)
            if datetime.utcnow() < lockout_end:
                return True
            else:
                # Lockout expired, clear attempts
                del self._failed_attempts[username]

        return False

    def _record_failed_attempt(self, username: str) -> None:
        """Record a failed login attempt."""
        if username in self._failed_attempts:
            attempts, _ = self._failed_attempts[username]
            self._failed_attempts[username] = (attempts + 1, datetime.utcnow())
        else:
            self._failed_attempts[username] = (1, datetime.utcnow())

        logger.warning(f"Failed login attempt for: {username}")

    def _clear_failed_attempts(self, username: str) -> None:
        """Clear failed login attempts for user."""
        if username in self._failed_attempts:
            del self._failed_attempts[username]


# =============================================================================
# FACTORY FUNCTION
# =============================================================================

def create_auth_service(settings) -> AuthService:
    """
    Create AuthService from settings.

    Args:
        settings: Application settings

    Returns:
        Configured AuthService instance
    """
    return AuthService(
        secret_key=settings.security.secret_key.get_secret_value(),
        algorithm=settings.security.algorithm,
        access_token_expire_minutes=settings.security.access_token_expire_minutes,
        refresh_token_expire_days=settings.security.refresh_token_expire_days,
        max_login_attempts=settings.security.max_login_attempts,
        lockout_duration_minutes=settings.security.lockout_duration_minutes,
    )
