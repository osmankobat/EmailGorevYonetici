"""
Email Task Manager - Models Module

This module contains SQLAlchemy database models and Pydantic schemas
for the Email Task Manager application.

Models:
- User: User account and authentication
- Task: Task management
- TaskNote: Notes and comments on tasks
- TaskAttachment: File attachments
- TaskHistory: Change tracking
- SubTask: Sub-task management
- TimeEntry: Time tracking
- RecurringTask: Recurring task definitions
- TaskReminder: Task reminders
- Blocklist: Email sender blocklist

Author: Enterprise Development Team
Version: 2.0.0
"""

# Re-export from database module for backward compatibility
try:
    from models.database import (
        Task,
        TaskNote,
        TaskAttachment,
        TaskHistory,
        User,
        TaskTemplate,
        SubTask,
        TimeEntry,
        RecurringTask,
        TaskReminder,
        Blocklist,
        BlocklistAttempt,
        EmailSync,
        GoogleChatEvent,
        DatabaseManager,
    )
except ImportError:
    # Models may be imported from src.models in new structure
    pass

__all__ = [
    # Core Models
    "Task",
    "User",
    "TaskNote",
    "TaskAttachment",
    "TaskHistory",
    # Supporting Models
    "TaskTemplate",
    "SubTask",
    "TimeEntry",
    "RecurringTask",
    "TaskReminder",
    # Blocklist
    "Blocklist",
    "BlocklistAttempt",
    # Sync & Integration
    "EmailSync",
    "GoogleChatEvent",
    # Manager
    "DatabaseManager",
]

__version__ = "2.0.0"
