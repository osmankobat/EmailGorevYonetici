"""
Enterprise Logging Configuration

This module provides a centralized logging configuration with:
- Console and file handlers
- Log rotation with size and time-based policies
- JSON formatting for production environments
- Color-coded console output for development
- Context-aware logging with request IDs

Author: Email Task Manager Team
Version: 2.0.0
"""

import logging
import logging.handlers
import os
import sys
import json
from datetime import datetime
from pathlib import Path
from typing import Optional, Dict, Any
from functools import wraps
import traceback


# ============================================================================
# CONSTANTS
# ============================================================================

DEFAULT_LOG_FORMAT = (
    "%(asctime)s | %(levelname)-8s | %(name)s:%(funcName)s:%(lineno)d | %(message)s"
)
DEFAULT_DATE_FORMAT = "%Y-%m-%d %H:%M:%S"

LOG_LEVELS = {
    "DEBUG": logging.DEBUG,
    "INFO": logging.INFO,
    "WARNING": logging.WARNING,
    "ERROR": logging.ERROR,
    "CRITICAL": logging.CRITICAL,
}

# ANSI color codes for console output
COLORS = {
    "DEBUG": "\033[36m",      # Cyan
    "INFO": "\033[32m",       # Green
    "WARNING": "\033[33m",    # Yellow
    "ERROR": "\033[31m",      # Red
    "CRITICAL": "\033[35m",   # Magenta
    "RESET": "\033[0m",       # Reset
}


# ============================================================================
# CUSTOM FORMATTERS
# ============================================================================

class ColoredFormatter(logging.Formatter):
    """
    Custom formatter that adds color coding to log levels for console output.
    Only applies colors when output is a TTY (terminal).
    """

    def __init__(
        self,
        fmt: Optional[str] = None,
        datefmt: Optional[str] = None,
        use_colors: bool = True
    ):
        super().__init__(fmt or DEFAULT_LOG_FORMAT, datefmt or DEFAULT_DATE_FORMAT)
        self.use_colors = use_colors and sys.stdout.isatty()

    def format(self, record: logging.LogRecord) -> str:
        if self.use_colors:
            color = COLORS.get(record.levelname, COLORS["RESET"])
            record.levelname = f"{color}{record.levelname}{COLORS['RESET']}"
        return super().format(record)


class JSONFormatter(logging.Formatter):
    """
    JSON formatter for structured logging in production environments.
    Useful for log aggregation systems like ELK, Splunk, etc.
    """

    def __init__(self, include_extra: bool = True):
        super().__init__()
        self.include_extra = include_extra

    def format(self, record: logging.LogRecord) -> str:
        log_data: Dict[str, Any] = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
            "process_id": record.process,
            "thread_id": record.thread,
        }

        # Add exception info if present
        if record.exc_info:
            log_data["exception"] = {
                "type": record.exc_info[0].__name__ if record.exc_info[0] else None,
                "message": str(record.exc_info[1]) if record.exc_info[1] else None,
                "traceback": traceback.format_exception(*record.exc_info)
            }

        # Add extra fields from record
        if self.include_extra:
            extra_keys = set(record.__dict__.keys()) - {
                'name', 'msg', 'args', 'created', 'filename', 'funcName',
                'levelname', 'levelno', 'lineno', 'module', 'msecs',
                'pathname', 'process', 'processName', 'relativeCreated',
                'stack_info', 'exc_info', 'exc_text', 'thread', 'threadName',
                'taskName', 'message'
            }
            if extra_keys:
                log_data["extra"] = {key: record.__dict__[key] for key in extra_keys}

        return json.dumps(log_data, default=str, ensure_ascii=False)


# ============================================================================
# CUSTOM FILTERS
# ============================================================================

class ContextFilter(logging.Filter):
    """
    Filter that adds contextual information to log records.
    Useful for adding request IDs, user IDs, etc.
    """

    def __init__(self, context: Optional[Dict[str, Any]] = None):
        super().__init__()
        self.context = context or {}

    def filter(self, record: logging.LogRecord) -> bool:
        for key, value in self.context.items():
            setattr(record, key, value)
        return True

    def update_context(self, **kwargs):
        """Update the context with new values."""
        self.context.update(kwargs)

    def clear_context(self):
        """Clear all context values."""
        self.context.clear()


class SensitiveDataFilter(logging.Filter):
    """
    Filter that masks sensitive data in log messages.
    Masks passwords, API keys, tokens, etc.
    """

    SENSITIVE_PATTERNS = [
        ("password", "***MASKED***"),
        ("api_key", "***MASKED***"),
        ("apikey", "***MASKED***"),
        ("secret", "***MASKED***"),
        ("token", "***MASKED***"),
        ("authorization", "***MASKED***"),
        ("credential", "***MASKED***"),
    ]

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            msg_lower = record.msg.lower()
            for pattern, replacement in self.SENSITIVE_PATTERNS:
                if pattern in msg_lower:
                    # Simple masking - in production, use regex for better accuracy
                    record.msg = f"[SENSITIVE DATA FILTERED] {record.msg[:50]}..."
                    break
        return True


# ============================================================================
# LOGGING CONFIGURATION CLASS
# ============================================================================

class LoggingConfig:
    """
    Centralized logging configuration manager.

    Usage:
        # Initialize logging
        LoggingConfig.setup(
            level="INFO",
            log_dir="logs",
            enable_console=True,
            enable_file=True,
            json_format=False
        )

        # Get a logger
        logger = LoggingConfig.get_logger(__name__)
        logger.info("Application started")
    """

    _initialized: bool = False
    _loggers: Dict[str, logging.Logger] = {}
    _log_dir: Optional[Path] = None
    _context_filter: Optional[ContextFilter] = None

    @classmethod
    def setup(
        cls,
        level: str = "INFO",
        log_dir: str = "logs",
        enable_console: bool = True,
        enable_file: bool = True,
        json_format: bool = False,
        max_bytes: int = 10 * 1024 * 1024,  # 10 MB
        backup_count: int = 5,
        app_name: str = "email-task-manager"
    ) -> None:
        """
        Configure the logging system.

        Args:
            level: Logging level (DEBUG, INFO, WARNING, ERROR, CRITICAL)
            log_dir: Directory for log files
            enable_console: Whether to output logs to console
            enable_file: Whether to write logs to files
            json_format: Whether to use JSON format for logs
            max_bytes: Maximum size of each log file before rotation
            backup_count: Number of backup files to keep
            app_name: Application name for log file naming
        """
        if cls._initialized:
            return

        # Create log directory
        cls._log_dir = Path(log_dir)
        cls._log_dir.mkdir(parents=True, exist_ok=True)

        # Get root logger
        root_logger = logging.getLogger()
        root_logger.setLevel(LOG_LEVELS.get(level.upper(), logging.INFO))

        # Clear existing handlers
        root_logger.handlers.clear()

        # Create context filter
        cls._context_filter = ContextFilter()

        # Console handler
        if enable_console:
            console_handler = logging.StreamHandler(sys.stdout)
            console_handler.setLevel(LOG_LEVELS.get(level.upper(), logging.INFO))

            if json_format:
                console_handler.setFormatter(JSONFormatter())
            else:
                console_handler.setFormatter(ColoredFormatter())

            console_handler.addFilter(cls._context_filter)
            console_handler.addFilter(SensitiveDataFilter())
            root_logger.addHandler(console_handler)

        # File handlers
        if enable_file:
            # General application log
            app_log_file = cls._log_dir / f"{app_name}.log"
            app_handler = logging.handlers.RotatingFileHandler(
                app_log_file,
                maxBytes=max_bytes,
                backupCount=backup_count,
                encoding="utf-8"
            )
            app_handler.setLevel(logging.DEBUG)

            if json_format:
                app_handler.setFormatter(JSONFormatter())
            else:
                app_handler.setFormatter(logging.Formatter(
                    DEFAULT_LOG_FORMAT,
                    DEFAULT_DATE_FORMAT
                ))

            app_handler.addFilter(cls._context_filter)
            app_handler.addFilter(SensitiveDataFilter())
            root_logger.addHandler(app_handler)

            # Error-only log
            error_log_file = cls._log_dir / f"{app_name}-error.log"
            error_handler = logging.handlers.RotatingFileHandler(
                error_log_file,
                maxBytes=max_bytes,
                backupCount=backup_count,
                encoding="utf-8"
            )
            error_handler.setLevel(logging.ERROR)

            if json_format:
                error_handler.setFormatter(JSONFormatter())
            else:
                error_handler.setFormatter(logging.Formatter(
                    DEFAULT_LOG_FORMAT,
                    DEFAULT_DATE_FORMAT
                ))

            error_handler.addFilter(SensitiveDataFilter())
            root_logger.addHandler(error_handler)

            # Daily rotating log for audit purposes
            audit_log_file = cls._log_dir / f"{app_name}-audit.log"
            audit_handler = logging.handlers.TimedRotatingFileHandler(
                audit_log_file,
                when="midnight",
                interval=1,
                backupCount=30,  # Keep 30 days of audit logs
                encoding="utf-8"
            )
            audit_handler.setLevel(logging.INFO)
            audit_handler.setFormatter(JSONFormatter())
            audit_handler.addFilter(SensitiveDataFilter())
            root_logger.addHandler(audit_handler)

        # Suppress noisy third-party loggers
        for logger_name in [
            "urllib3", "httpx", "httpcore", "openai",
            "google", "googleapiclient", "tornado",
            "asyncio", "watchfiles"
        ]:
            logging.getLogger(logger_name).setLevel(logging.WARNING)

        cls._initialized = True

    @classmethod
    def get_logger(cls, name: str) -> logging.Logger:
        """
        Get or create a logger with the given name.

        Args:
            name: Logger name (usually __name__)

        Returns:
            Configured logger instance
        """
        if name not in cls._loggers:
            cls._loggers[name] = logging.getLogger(name)
        return cls._loggers[name]

    @classmethod
    def set_context(cls, **kwargs) -> None:
        """
        Set context values that will be added to all log records.

        Args:
            **kwargs: Key-value pairs to add to log context
        """
        if cls._context_filter:
            cls._context_filter.update_context(**kwargs)

    @classmethod
    def clear_context(cls) -> None:
        """Clear all context values."""
        if cls._context_filter:
            cls._context_filter.clear_context()

    @classmethod
    def shutdown(cls) -> None:
        """Shutdown the logging system and flush all handlers."""
        logging.shutdown()
        cls._initialized = False
        cls._loggers.clear()


# ============================================================================
# DECORATORS
# ============================================================================

def log_function_call(logger: Optional[logging.Logger] = None):
    """
    Decorator that logs function entry, exit, and any exceptions.

    Args:
        logger: Logger to use (defaults to function's module logger)

    Usage:
        @log_function_call()
        def my_function(arg1, arg2):
            pass
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            _logger = logger or logging.getLogger(func.__module__)

            # Log entry
            func_name = func.__qualname__
            _logger.debug(
                f"Entering {func_name}",
                extra={"args": str(args)[:100], "kwargs": str(kwargs)[:100]}
            )

            try:
                result = func(*args, **kwargs)
                _logger.debug(f"Exiting {func_name} successfully")
                return result
            except Exception as e:
                _logger.exception(
                    f"Exception in {func_name}: {type(e).__name__}: {str(e)}"
                )
                raise

        return wrapper
    return decorator


def log_execution_time(logger: Optional[logging.Logger] = None):
    """
    Decorator that logs the execution time of a function.

    Args:
        logger: Logger to use (defaults to function's module logger)
    """
    import time

    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            _logger = logger or logging.getLogger(func.__module__)

            start_time = time.perf_counter()
            try:
                return func(*args, **kwargs)
            finally:
                elapsed = time.perf_counter() - start_time
                _logger.info(
                    f"{func.__qualname__} executed in {elapsed:.4f} seconds"
                )

        return wrapper
    return decorator


# ============================================================================
# CONVENIENCE FUNCTIONS
# ============================================================================

def get_logger(name: str) -> logging.Logger:
    """
    Convenience function to get a logger.

    Args:
        name: Logger name (usually __name__)

    Returns:
        Configured logger instance
    """
    return LoggingConfig.get_logger(name)


def setup_logging(**kwargs) -> None:
    """
    Convenience function to setup logging.

    Args:
        **kwargs: Arguments passed to LoggingConfig.setup()
    """
    LoggingConfig.setup(**kwargs)


# ============================================================================
# MODULE INITIALIZATION
# ============================================================================

# Create a logs/.gitkeep to ensure the directory exists in version control
_logs_dir = Path(__file__).parent.parent.parent / "logs"
_logs_dir.mkdir(parents=True, exist_ok=True)
_gitkeep = _logs_dir / ".gitkeep"
if not _gitkeep.exists():
    _gitkeep.touch()
