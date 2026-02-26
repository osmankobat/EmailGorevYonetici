"""
Email Task Manager - Source Package

This is the main source package for the Email Task Manager application.
It provides enterprise-grade email synchronization and AI-powered task extraction.

Modules:
    - api: REST API endpoints and middleware
    - core: Core business logic and utilities
    - models: Database models and schemas
    - services: Business logic services
    - utils: Utility functions and helpers

Author: Enterprise Development Team
License: MIT
Version: 2.0.0
"""

__version__ = "2.0.0"
__author__ = "Enterprise Development Team"
__email__ = "dev@company.com"
__license__ = "MIT"

# Version info tuple
VERSION_INFO = tuple(int(x) for x in __version__.split("."))

# Package metadata
__all__ = [
    "__version__",
    "__author__",
    "__email__",
    "__license__",
    "VERSION_INFO",
]
