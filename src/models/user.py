"""Compatibility shim for legacy imports.

Some parts of the codebase import `User` from `src.models.user`, while the
canonical SQLAlchemy model currently lives in `models.database`.

This module keeps those imports working and provides a single place to
standardize later.
"""

from __future__ import annotations

try:
    # Preferred canonical location
    from models.database import User  # type: ignore
except Exception:  # pragma: no cover
    # Fallback for alternative packaging/layouts
    from email_task_manager.models.database import User  # type: ignore

__all__ = ["User"]
