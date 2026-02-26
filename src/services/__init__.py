"""
Email Task Manager - Services Module

This module contains business logic services that orchestrate
operations between the API layer and data access layer.

Services provide:
- Business logic encapsulation
- Transaction management
- Cross-cutting concerns (logging, validation)
- Integration with external systems

Author: Enterprise Development Team
Version: 2.0.0
"""

from .task_service import TaskService
from .email_service import EmailService
from .ai_service import AIService
from .auth_service import AuthService
from .notification_service import NotificationService
from .export_service import ExportService

__all__ = [
    "TaskService",
    "EmailService",
    "AIService",
    "AuthService",
    "NotificationService",
    "ExportService",
]

__version__ = "2.0.0"
