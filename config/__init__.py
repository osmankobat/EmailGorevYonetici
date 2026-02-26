"""
Email Task Manager - Configuration Module

This module provides centralized configuration management
for the application using Pydantic Settings.

Author: Enterprise Development Team
Version: 2.0.0
"""

from .settings import (
    AppSettings,
    DatabaseSettings,
    AISettings,
    EmailSettings,
    SecuritySettings,
    LoggingSettings,
    get_settings,
    reload_settings,
    settings,
)

__all__ = [
    # Settings Classes
    "AppSettings",
    "DatabaseSettings",
    "AISettings",
    "EmailSettings",
    "SecuritySettings",
    "LoggingSettings",
    # Functions
    "get_settings",
    "reload_settings",
    # Singleton
    "settings",
]

__version__ = "2.0.0"
