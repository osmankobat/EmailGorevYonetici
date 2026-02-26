"""
Custom Exception Classes for Email Task Manager

This module provides a comprehensive hierarchy of custom exceptions
for professional error handling across the application.

Author: Email Task Manager Team
Version: 2.0.0
"""

from typing import Optional, Dict, Any
from datetime import datetime


class BaseApplicationError(Exception):
    """
    Base exception class for all application-specific errors.

    All custom exceptions should inherit from this class to ensure
    consistent error handling and logging throughout the application.

    Attributes:
        message: Human-readable error description
        error_code: Unique error identifier for tracking
        details: Additional context about the error
        timestamp: When the error occurred
    """

    def __init__(
        self,
        message: str,
        error_code: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        self.message = message
        self.error_code = error_code or self.__class__.__name__
        self.details = details or {}
        self.timestamp = datetime.utcnow()
        super().__init__(self.message)

    def to_dict(self) -> Dict[str, Any]:
        """Convert exception to dictionary for logging/API responses."""
        return {
            "error_type": self.__class__.__name__,
            "error_code": self.error_code,
            "message": self.message,
            "details": self.details,
            "timestamp": self.timestamp.isoformat()
        }

    def __str__(self) -> str:
        return f"[{self.error_code}] {self.message}"

    def __repr__(self) -> str:
        return f"{self.__class__.__name__}(message={self.message!r}, error_code={self.error_code!r})"


# =============================================================================
# Authentication & Authorization Exceptions
# =============================================================================

class AuthenticationError(BaseApplicationError):
    """Raised when authentication fails."""

    def __init__(
        self,
        message: str = "Authentication failed",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, "AUTH_001", details)


class InvalidCredentialsError(AuthenticationError):
    """Raised when provided credentials are invalid."""

    def __init__(
        self,
        message: str = "Invalid username or password",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "AUTH_002"


class TokenExpiredError(AuthenticationError):
    """Raised when an authentication token has expired."""

    def __init__(
        self,
        message: str = "Authentication token has expired",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "AUTH_003"


class TokenInvalidError(AuthenticationError):
    """Raised when an authentication token is invalid."""

    def __init__(
        self,
        message: str = "Invalid authentication token",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "AUTH_004"


class AuthorizationError(BaseApplicationError):
    """Raised when a user lacks permission for an action."""

    def __init__(
        self,
        message: str = "You don't have permission to perform this action",
        required_role: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if required_role:
            details["required_role"] = required_role
        super().__init__(message, "AUTH_005", details)


class SessionExpiredError(AuthenticationError):
    """Raised when user session has expired."""

    def __init__(
        self,
        message: str = "Your session has expired. Please log in again.",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "AUTH_006"


# =============================================================================
# Database Exceptions
# =============================================================================

class DatabaseError(BaseApplicationError):
    """Base exception for database-related errors."""

    def __init__(
        self,
        message: str = "A database error occurred",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, "DB_001", details)


class RecordNotFoundError(DatabaseError):
    """Raised when a requested record doesn't exist."""

    def __init__(
        self,
        resource_type: str,
        resource_id: Any,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["resource_type"] = resource_type
        details["resource_id"] = str(resource_id)

        message = message or f"{resource_type} with ID '{resource_id}' not found"
        super().__init__(message, details)
        self.error_code = "DB_002"


class DuplicateRecordError(DatabaseError):
    """Raised when attempting to create a duplicate record."""

    def __init__(
        self,
        resource_type: str,
        field: str,
        value: Any,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["resource_type"] = resource_type
        details["field"] = field
        details["value"] = str(value)

        message = message or f"{resource_type} with {field}='{value}' already exists"
        super().__init__(message, details)
        self.error_code = "DB_003"


class DatabaseConnectionError(DatabaseError):
    """Raised when database connection fails."""

    def __init__(
        self,
        message: str = "Failed to connect to the database",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "DB_004"


class TransactionError(DatabaseError):
    """Raised when a database transaction fails."""

    def __init__(
        self,
        message: str = "Database transaction failed",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "DB_005"


# =============================================================================
# Task Exceptions
# =============================================================================

class TaskError(BaseApplicationError):
    """Base exception for task-related errors."""

    def __init__(
        self,
        message: str = "A task error occurred",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, "TASK_001", details)


class TaskNotFoundError(TaskError):
    """Raised when a task is not found."""

    def __init__(
        self,
        task_id: Any,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["task_id"] = str(task_id)
        message = message or f"Task with ID '{task_id}' not found"
        super().__init__(message, details)
        self.error_code = "TASK_002"


class TaskValidationError(TaskError):
    """Raised when task data validation fails."""

    def __init__(
        self,
        message: str = "Task validation failed",
        validation_errors: Optional[Dict[str, str]] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if validation_errors:
            details["validation_errors"] = validation_errors
        super().__init__(message, details)
        self.error_code = "TASK_003"


class TaskStatusTransitionError(TaskError):
    """Raised when an invalid task status transition is attempted."""

    def __init__(
        self,
        current_status: str,
        target_status: str,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["current_status"] = current_status
        details["target_status"] = target_status

        message = message or f"Cannot transition task from '{current_status}' to '{target_status}'"
        super().__init__(message, details)
        self.error_code = "TASK_004"


class TaskAssignmentError(TaskError):
    """Raised when task assignment fails."""

    def __init__(
        self,
        message: str = "Failed to assign task",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "TASK_005"


# =============================================================================
# Email & Integration Exceptions
# =============================================================================

class EmailError(BaseApplicationError):
    """Base exception for email-related errors."""

    def __init__(
        self,
        message: str = "An email error occurred",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, "EMAIL_001", details)


class EmailConnectionError(EmailError):
    """Raised when email service connection fails."""

    def __init__(
        self,
        message: str = "Failed to connect to email service",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "EMAIL_002"


class EmailAuthenticationError(EmailError):
    """Raised when email authentication fails."""

    def __init__(
        self,
        message: str = "Email authentication failed",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "EMAIL_003"


class EmailSyncError(EmailError):
    """Raised when email synchronization fails."""

    def __init__(
        self,
        message: str = "Failed to synchronize emails",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "EMAIL_004"


class EmailParsingError(EmailError):
    """Raised when email parsing fails."""

    def __init__(
        self,
        message: str = "Failed to parse email content",
        email_id: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if email_id:
            details["email_id"] = email_id
        super().__init__(message, details)
        self.error_code = "EMAIL_005"


# =============================================================================
# AI Service Exceptions
# =============================================================================

class AIServiceError(BaseApplicationError):
    """Base exception for AI service errors."""

    def __init__(
        self,
        message: str = "AI service error occurred",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, "AI_001", details)


class AIConnectionError(AIServiceError):
    """Raised when AI service connection fails."""

    def __init__(
        self,
        provider: str,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["provider"] = provider
        message = message or f"Failed to connect to {provider} AI service"
        super().__init__(message, details)
        self.error_code = "AI_002"


class AIRateLimitError(AIServiceError):
    """Raised when AI service rate limit is exceeded."""

    def __init__(
        self,
        provider: str,
        retry_after: Optional[int] = None,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["provider"] = provider
        if retry_after:
            details["retry_after_seconds"] = retry_after

        message = message or f"{provider} rate limit exceeded"
        super().__init__(message, details)
        self.error_code = "AI_003"


class AIResponseParsingError(AIServiceError):
    """Raised when AI response cannot be parsed."""

    def __init__(
        self,
        message: str = "Failed to parse AI response",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, details)
        self.error_code = "AI_004"


class AIConfigurationError(AIServiceError):
    """Raised when AI service is not properly configured."""

    def __init__(
        self,
        message: str = "AI service is not properly configured",
        missing_config: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if missing_config:
            details["missing_config"] = missing_config
        super().__init__(message, details)
        self.error_code = "AI_005"


# =============================================================================
# Validation Exceptions
# =============================================================================

class ValidationError(BaseApplicationError):
    """Base exception for validation errors."""

    def __init__(
        self,
        message: str = "Validation failed",
        errors: Optional[Dict[str, str]] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if errors:
            details["errors"] = errors
        super().__init__(message, "VAL_001", details)


class InvalidInputError(ValidationError):
    """Raised when input data is invalid."""

    def __init__(
        self,
        field: str,
        reason: str,
        value: Optional[Any] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["field"] = field
        details["reason"] = reason
        if value is not None:
            details["provided_value"] = str(value)

        message = f"Invalid value for '{field}': {reason}"
        super().__init__(message, details=details)
        self.error_code = "VAL_002"


class MissingRequiredFieldError(ValidationError):
    """Raised when a required field is missing."""

    def __init__(
        self,
        field: str,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["field"] = field
        message = f"Required field '{field}' is missing"
        super().__init__(message, details=details)
        self.error_code = "VAL_003"


# =============================================================================
# Configuration Exceptions
# =============================================================================

class ConfigurationError(BaseApplicationError):
    """Base exception for configuration errors."""

    def __init__(
        self,
        message: str = "Configuration error",
        details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, "CONFIG_001", details)


class MissingConfigurationError(ConfigurationError):
    """Raised when required configuration is missing."""

    def __init__(
        self,
        config_key: str,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["config_key"] = config_key
        message = message or f"Required configuration '{config_key}' is missing"
        super().__init__(message, details)
        self.error_code = "CONFIG_002"


class InvalidConfigurationError(ConfigurationError):
    """Raised when configuration value is invalid."""

    def __init__(
        self,
        config_key: str,
        reason: str,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["config_key"] = config_key
        details["reason"] = reason
        message = f"Invalid configuration for '{config_key}': {reason}"
        super().__init__(message, details)
        self.error_code = "CONFIG_003"


# =============================================================================
# External Service Exceptions
# =============================================================================

class ExternalServiceError(BaseApplicationError):
    """Base exception for external service errors."""

    def __init__(
        self,
        service_name: str,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["service_name"] = service_name
        message = message or f"External service '{service_name}' error"
        super().__init__(message, "EXT_001", details)


class ServiceUnavailableError(ExternalServiceError):
    """Raised when an external service is unavailable."""

    def __init__(
        self,
        service_name: str,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        message = message or f"Service '{service_name}' is currently unavailable"
        super().__init__(service_name, message, details)
        self.error_code = "EXT_002"


class ServiceTimeoutError(ExternalServiceError):
    """Raised when an external service request times out."""

    def __init__(
        self,
        service_name: str,
        timeout_seconds: Optional[int] = None,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if timeout_seconds:
            details["timeout_seconds"] = timeout_seconds
        message = message or f"Request to '{service_name}' timed out"
        super().__init__(service_name, message, details)
        self.error_code = "EXT_003"


# =============================================================================
# File Operation Exceptions
# =============================================================================

class FileOperationError(BaseApplicationError):
    """Base exception for file operation errors."""

    def __init__(
        self,
        message: str = "File operation failed",
        file_path: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if file_path:
            details["file_path"] = file_path
        super().__init__(message, "FILE_001", details)


class FileNotFoundError(FileOperationError):
    """Raised when a file is not found."""

    def __init__(
        self,
        file_path: str,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        message = message or f"File not found: {file_path}"
        super().__init__(message, file_path, details)
        self.error_code = "FILE_002"


class FileUploadError(FileOperationError):
    """Raised when file upload fails."""

    def __init__(
        self,
        message: str = "File upload failed",
        file_name: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if file_name:
            details["file_name"] = file_name
        super().__init__(message, details=details)
        self.error_code = "FILE_003"


class FileSizeLimitError(FileOperationError):
    """Raised when file size exceeds limit."""

    def __init__(
        self,
        file_size: int,
        max_size: int,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        details["file_size_bytes"] = file_size
        details["max_size_bytes"] = max_size
        message = message or f"File size ({file_size} bytes) exceeds limit ({max_size} bytes)"
        super().__init__(message, details=details)
        self.error_code = "FILE_004"


# =============================================================================
# Rate Limiting Exceptions
# =============================================================================

class RateLimitError(BaseApplicationError):
    """Raised when rate limit is exceeded."""

    def __init__(
        self,
        message: str = "Rate limit exceeded",
        retry_after: Optional[int] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        details = details or {}
        if retry_after:
            details["retry_after_seconds"] = retry_after
        super().__init__(message, "RATE_001", details)
