"""
Centralized Configuration Management for Email Task Manager

This module provides environment-based configuration using Pydantic Settings.
Supports development, staging, and production environments.
"""

from functools import lru_cache
from typing import Optional, List, Literal
from pathlib import Path
from pydantic import Field, field_validator, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


# Base directory of the project
BASE_DIR = Path(__file__).resolve().parent.parent


class DatabaseSettings(BaseSettings):
    """Database configuration settings."""

    model_config = SettingsConfigDict(env_prefix="DB_")

    driver: str = Field(default="sqlite", description="Database driver")
    host: str = Field(default="localhost", description="Database host")
    port: int = Field(default=5432, description="Database port")
    name: str = Field(default="tasks.db", description="Database name")
    user: Optional[str] = Field(default=None, description="Database user")
    password: Optional[SecretStr] = Field(default=None, description="Database password")
    pool_size: int = Field(default=5, description="Connection pool size")
    max_overflow: int = Field(default=10, description="Max pool overflow")
    echo: bool = Field(default=False, description="Echo SQL queries")

    @property
    def url(self) -> str:
        """Generate database URL from settings."""
        if self.driver == "sqlite":
            db_path = BASE_DIR / "data" / self.name
            return f"sqlite:///{db_path}"
        elif self.driver == "postgresql":
            password = self.password.get_secret_value() if self.password else ""
            return f"postgresql://{self.user}:{password}@{self.host}:{self.port}/{self.name}"
        elif self.driver == "mysql":
            password = self.password.get_secret_value() if self.password else ""
            return f"mysql+pymysql://{self.user}:{password}@{self.host}:{self.port}/{self.name}"
        else:
            raise ValueError(f"Unsupported database driver: {self.driver}")


class AISettings(BaseSettings):
    """AI Provider configuration settings."""

    model_config = SettingsConfigDict(env_prefix="AI_")

    provider: Literal["openai", "gemini", "azure", "local"] = Field(
        default="openai",
        description="AI provider to use"
    )

    # OpenAI Settings
    openai_api_key: Optional[SecretStr] = Field(default=None, alias="OPENAI_API_KEY")
    openai_model: str = Field(default="gpt-4", description="OpenAI model to use")
    openai_max_tokens: int = Field(default=2000, description="Max tokens for response")
    openai_temperature: float = Field(default=0.7, description="Temperature for generation")

    # Google Gemini Settings
    gemini_api_key: Optional[SecretStr] = Field(default=None, alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-pro", description="Gemini model to use")

    # Azure OpenAI Settings
    azure_api_key: Optional[SecretStr] = Field(default=None, alias="AZURE_OPENAI_API_KEY")
    azure_endpoint: Optional[str] = Field(default=None, alias="AZURE_OPENAI_ENDPOINT")
    azure_deployment: Optional[str] = Field(default=None, description="Azure deployment name")
    azure_api_version: str = Field(default="2024-02-01", description="Azure API version")

    # Rate limiting
    rate_limit_requests: int = Field(default=60, description="Max requests per minute")
    rate_limit_tokens: int = Field(default=100000, description="Max tokens per minute")

    # Retry settings
    max_retries: int = Field(default=3, description="Max retry attempts")
    retry_delay: float = Field(default=1.0, description="Delay between retries in seconds")


class EmailSettings(BaseSettings):
    """Email/Gmail configuration settings."""

    model_config = SettingsConfigDict(env_prefix="EMAIL_")

    credentials_path: Path = Field(
        default=BASE_DIR / "credentials.json",
        description="Path to Google OAuth credentials"
    )
    token_path: Path = Field(
        default=BASE_DIR / "token.json",
        description="Path to stored OAuth token"
    )
    scopes: List[str] = Field(
        default=[
            "https://www.googleapis.com/auth/gmail.readonly",
            "https://www.googleapis.com/auth/gmail.send",
            "https://www.googleapis.com/auth/chat.messages.readonly",
            "https://www.googleapis.com/auth/chat.spaces.readonly",
        ],
        description="Gmail API scopes"
    )
    max_results: int = Field(default=50, description="Max emails to fetch per sync")
    days_back: int = Field(default=7, description="Days to look back for emails")
    sync_interval_minutes: int = Field(default=15, description="Auto-sync interval")


class SecuritySettings(BaseSettings):
    """Security and authentication settings."""

    model_config = SettingsConfigDict(env_prefix="SECURITY_")

    secret_key: SecretStr = Field(
        default=SecretStr("change-this-in-production-immediately"),
        alias="JWT_SECRET_KEY",
        description="Secret key for JWT encoding"
    )
    algorithm: str = Field(default="HS256", description="JWT algorithm")
    access_token_expire_minutes: int = Field(
        default=1440,  # 24 hours
        description="Access token expiration in minutes"
    )
    refresh_token_expire_days: int = Field(
        default=7,
        description="Refresh token expiration in days"
    )
    password_min_length: int = Field(default=8, description="Minimum password length")
    password_require_uppercase: bool = Field(default=True)
    password_require_lowercase: bool = Field(default=True)
    password_require_digit: bool = Field(default=True)
    password_require_special: bool = Field(default=False)
    max_login_attempts: int = Field(default=5, description="Max failed login attempts")
    lockout_duration_minutes: int = Field(default=30, description="Account lockout duration")

    # CORS settings
    cors_origins: List[str] = Field(
        default=["http://localhost:8501", "http://localhost:8000"],
        description="Allowed CORS origins"
    )
    cors_allow_credentials: bool = Field(default=True)
    cors_allow_methods: List[str] = Field(default=["*"])
    cors_allow_headers: List[str] = Field(default=["*"])


class LoggingSettings(BaseSettings):
    """Logging configuration settings."""

    model_config = SettingsConfigDict(env_prefix="LOG_")

    level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = Field(
        default="INFO",
        description="Logging level"
    )
    format: str = Field(
        default="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
        description="Log format string"
    )
    date_format: str = Field(
        default="%Y-%m-%d %H:%M:%S",
        description="Date format for logs"
    )
    log_dir: Path = Field(
        default=BASE_DIR / "logs",
        description="Directory for log files"
    )
    file_name: str = Field(default="app.log", description="Log file name")
    max_bytes: int = Field(default=10_485_760, description="Max log file size (10MB)")
    backup_count: int = Field(default=5, description="Number of backup files to keep")
    log_to_console: bool = Field(default=True, description="Log to console")
    log_to_file: bool = Field(default=True, description="Log to file")
    json_format: bool = Field(default=False, description="Use JSON format for logs")


class AppSettings(BaseSettings):
    """Main application settings."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore"
    )

    # Application info
    app_name: str = Field(default="Email Task Manager", description="Application name")
    app_version: str = Field(default="2.0.0", description="Application version")
    environment: Literal["development", "staging", "production"] = Field(
        default="development",
        alias="ENV",
        description="Runtime environment"
    )
    debug: bool = Field(default=False, description="Debug mode")

    # Server settings
    host: str = Field(default="0.0.0.0", description="Server host")
    port: int = Field(default=8501, description="Server port")
    api_port: int = Field(default=8000, description="API server port")
    workers: int = Field(default=4, description="Number of workers")

    # Feature flags
    enable_ai_analysis: bool = Field(default=True, description="Enable AI task analysis")
    enable_pomodoro: bool = Field(default=True, description="Enable Pomodoro timer")
    enable_google_chat: bool = Field(default=True, description="Enable Google Chat integration")
    enable_github_copilot: bool = Field(default=False, description="Enable GitHub Copilot")
    enable_notifications: bool = Field(default=True, description="Enable notifications")
    enable_export: bool = Field(default=True, description="Enable export functionality")

    # Sub-settings
    database: DatabaseSettings = Field(default_factory=DatabaseSettings)
    ai: AISettings = Field(default_factory=AISettings)
    email: EmailSettings = Field(default_factory=EmailSettings)
    security: SecuritySettings = Field(default_factory=SecuritySettings)
    logging: LoggingSettings = Field(default_factory=LoggingSettings)

    @field_validator("environment", mode="before")
    @classmethod
    def validate_environment(cls, v: str) -> str:
        """Validate and normalize environment value."""
        v = v.lower().strip()
        if v in ("dev", "develop"):
            return "development"
        if v in ("stage", "stg"):
            return "staging"
        if v in ("prod", "prd"):
            return "production"
        return v

    @property
    def is_development(self) -> bool:
        """Check if running in development environment."""
        return self.environment == "development"

    @property
    def is_production(self) -> bool:
        """Check if running in production environment."""
        return self.environment == "production"

    @property
    def is_staging(self) -> bool:
        """Check if running in staging environment."""
        return self.environment == "staging"


class DevelopmentSettings(AppSettings):
    """Development environment settings."""

    environment: Literal["development"] = "development"
    debug: bool = True

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.database.echo = True
        self.logging.level = "DEBUG"


class StagingSettings(AppSettings):
    """Staging environment settings."""

    environment: Literal["staging"] = "staging"
    debug: bool = False


class ProductionSettings(AppSettings):
    """Production environment settings."""

    environment: Literal["production"] = "production"
    debug: bool = False

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.logging.level = "WARNING"
        self.logging.json_format = True


@lru_cache()
def get_settings() -> AppSettings:
    """
    Get application settings based on environment.

    Uses LRU cache to ensure settings are only loaded once.

    Returns:
        AppSettings: The appropriate settings instance for the current environment.

    Example:
        >>> settings = get_settings()
        >>> print(settings.app_name)
        'Email Task Manager'
    """
    import os

    env = os.getenv("ENV", "development").lower()

    settings_map = {
        "development": DevelopmentSettings,
        "staging": StagingSettings,
        "production": ProductionSettings,
    }

    settings_class = settings_map.get(env, DevelopmentSettings)
    return settings_class()


def reload_settings() -> AppSettings:
    """
    Force reload of settings.

    Clears the LRU cache and returns fresh settings.

    Returns:
        AppSettings: Fresh settings instance.
    """
    get_settings.cache_clear()
    return get_settings()


# Convenience export
settings = get_settings()


# Example .env file content
ENV_EXAMPLE = """
# Application Environment
ENV=development
DEBUG=true

# Database Configuration
DB_DRIVER=sqlite
DB_NAME=tasks.db
# For PostgreSQL:
# DB_DRIVER=postgresql
# DB_HOST=localhost
# DB_PORT=5432
# DB_NAME=email_tasks
# DB_USER=postgres
# DB_PASSWORD=your_password

# AI Provider Configuration
AI_PROVIDER=openai
OPENAI_API_KEY=sk-your-openai-key
GEMINI_API_KEY=your-gemini-key

# Security
JWT_SECRET_KEY=your-super-secret-key-change-in-production

# Logging
LOG_LEVEL=INFO
LOG_TO_FILE=true

# Email Settings
EMAIL_MAX_RESULTS=50
EMAIL_DAYS_BACK=7
"""


if __name__ == "__main__":
    # Print current settings for debugging
    import json

    current_settings = get_settings()
    print(f"Environment: {current_settings.environment}")
    print(f"Debug Mode: {current_settings.debug}")
    print(f"Database URL: {current_settings.database.url}")
    print(f"AI Provider: {current_settings.ai.provider}")
    print(f"Log Level: {current_settings.logging.level}")
