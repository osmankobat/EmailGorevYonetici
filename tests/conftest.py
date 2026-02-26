"""
Pytest Configuration and Fixtures

This module provides shared fixtures and configuration for the test suite.
It includes database fixtures, mock services, and test utilities.

Author: Email Task Manager Team
Version: 2.0.0
"""

import os
import sys
from pathlib import Path
from datetime import datetime, timedelta
from typing import Generator, Dict, Any
from unittest.mock import MagicMock, AsyncMock, patch
import json

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session

# Add project root to path
PROJECT_ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(PROJECT_ROOT))


# =============================================================================
# ENVIRONMENT CONFIGURATION
# =============================================================================

# Set test environment
os.environ["ENV"] = "testing"
os.environ["DEBUG"] = "true"
os.environ["DB_DRIVER"] = "sqlite"
os.environ["DB_NAME"] = ":memory:"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-for-testing-only"


# =============================================================================
# DATABASE FIXTURES
# =============================================================================

@pytest.fixture(scope="session")
def engine():
    """Create test database engine."""
    engine = create_engine(
        "sqlite:///:memory:",
        echo=False,
        connect_args={"check_same_thread": False}
    )
    yield engine
    engine.dispose()


@pytest.fixture(scope="function")
def db_session(engine) -> Generator[Session, None, None]:
    """Create a new database session for each test."""
    # Create all tables
    try:
        from models.database import Base
        Base.metadata.create_all(bind=engine)
    except ImportError:
        pass  # Models may not be available in all test contexts

    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = SessionLocal()

    try:
        yield session
    finally:
        session.rollback()
        session.close()


@pytest.fixture(scope="function")
def clean_db(engine):
    """Provide a clean database for each test."""
    try:
        from models.database import Base
        Base.metadata.drop_all(bind=engine)
        Base.metadata.create_all(bind=engine)
    except ImportError:
        pass
    yield


# =============================================================================
# MOCK SETTINGS
# =============================================================================

@pytest.fixture
def test_settings() -> Dict[str, Any]:
    """Provide test configuration settings."""
    return {
        "app_name": "Email Task Manager Test",
        "environment": "testing",
        "debug": True,
        "database": {
            "driver": "sqlite",
            "name": ":memory:",
        },
        "ai": {
            "provider": "local",
            "openai_api_key": None,
            "gemini_api_key": None,
        },
        "security": {
            "secret_key": "test-secret-key",
            "algorithm": "HS256",
            "access_token_expire_minutes": 60,
        },
        "logging": {
            "level": "DEBUG",
            "log_to_file": False,
        },
    }


@pytest.fixture
def mock_settings(test_settings):
    """Mock the settings module."""
    with patch("config.settings.get_settings") as mock:
        settings_mock = MagicMock()
        for key, value in test_settings.items():
            setattr(settings_mock, key, value)
        mock.return_value = settings_mock
        yield settings_mock


# =============================================================================
# USER FIXTURES
# =============================================================================

@pytest.fixture
def test_user_data() -> Dict[str, Any]:
    """Provide test user data."""
    return {
        "username": "testuser",
        "email": "test@example.com",
        "password": "TestPassword123!",
        "full_name": "Test User",
        "role": "user",
        "is_active": True,
    }


@pytest.fixture
def test_admin_data() -> Dict[str, Any]:
    """Provide test admin user data."""
    return {
        "username": "admin",
        "email": "admin@example.com",
        "password": "AdminPassword123!",
        "full_name": "Admin User",
        "role": "admin",
        "is_active": True,
    }


@pytest.fixture
def mock_user(test_user_data):
    """Create a mock user object."""
    user = MagicMock()
    user.id = 1
    user.username = test_user_data["username"]
    user.email = test_user_data["email"]
    user.full_name = test_user_data["full_name"]
    user.role = test_user_data["role"]
    user.is_active = test_user_data["is_active"]
    user.created_at = datetime.utcnow()
    return user


@pytest.fixture
def mock_admin(test_admin_data):
    """Create a mock admin user object."""
    admin = MagicMock()
    admin.id = 2
    admin.username = test_admin_data["username"]
    admin.email = test_admin_data["email"]
    admin.full_name = test_admin_data["full_name"]
    admin.role = test_admin_data["role"]
    admin.is_active = test_admin_data["is_active"]
    admin.created_at = datetime.utcnow()
    return admin


# =============================================================================
# TASK FIXTURES
# =============================================================================

@pytest.fixture
def test_task_data() -> Dict[str, Any]:
    """Provide test task data."""
    return {
        "title": "Test Task",
        "description": "This is a test task description",
        "priority": "medium",
        "status": "pending",
        "category": "general",
        "due_date": datetime.utcnow() + timedelta(days=7),
        "created_by": 1,
        "assignee_id": 1,
        "project": "Test Project",
        "tags": ["test", "fixture"],
        "estimated_hours": 2.0,
    }


@pytest.fixture
def mock_task(test_task_data):
    """Create a mock task object."""
    task = MagicMock()
    task.id = 1
    task.title = test_task_data["title"]
    task.description = test_task_data["description"]
    task.priority = test_task_data["priority"]
    task.status = test_task_data["status"]
    task.category = test_task_data["category"]
    task.due_date = test_task_data["due_date"]
    task.created_by = test_task_data["created_by"]
    task.assignee_id = test_task_data["assignee_id"]
    task.project = test_task_data["project"]
    task.progress = 0
    task.created_at = datetime.utcnow()
    task.updated_at = None
    task.completed_at = None
    task.get_tags = MagicMock(return_value=test_task_data["tags"])
    return task


@pytest.fixture
def sample_tasks():
    """Generate a list of sample tasks for testing."""
    tasks = []
    statuses = ["pending", "in_progress", "completed", "cancelled"]
    priorities = ["low", "medium", "high", "urgent"]
    categories = ["general", "meeting", "development", "review"]

    for i in range(10):
        task = MagicMock()
        task.id = i + 1
        task.title = f"Sample Task {i + 1}"
        task.description = f"Description for task {i + 1}"
        task.status = statuses[i % len(statuses)]
        task.priority = priorities[i % len(priorities)]
        task.category = categories[i % len(categories)]
        task.due_date = datetime.utcnow() + timedelta(days=i)
        task.created_at = datetime.utcnow()
        task.progress = (i * 10) % 100
        tasks.append(task)

    return tasks


# =============================================================================
# EMAIL FIXTURES
# =============================================================================

@pytest.fixture
def test_email_data() -> Dict[str, Any]:
    """Provide test email data."""
    return {
        "id": "email123",
        "thread_id": "thread123",
        "subject": "Test Email Subject",
        "sender": "John Doe",
        "sender_email": "john@example.com",
        "from": "john@example.com",
        "recipients": ["recipient@example.com"],
        "date": datetime.utcnow(),
        "body": "This is a test email body with some actionable content. Please review the attached document by Friday.",
        "snippet": "This is a test email...",
        "labels": ["INBOX", "UNREAD"],
        "attachments_count": 0,
    }


@pytest.fixture
def sample_emails():
    """Generate a list of sample emails for testing."""
    emails = []

    subjects = [
        "Meeting scheduled for tomorrow",
        "Invoice #12345 attached",
        "Code review needed for PR #42",
        "Weekly status update",
        "Urgent: Server maintenance tonight",
    ]

    for i, subject in enumerate(subjects):
        email = {
            "id": f"email{i+1}",
            "thread_id": f"thread{i+1}",
            "subject": subject,
            "sender": f"sender{i+1}@example.com",
            "from": f"sender{i+1}@example.com",
            "date": datetime.utcnow() - timedelta(days=i),
            "body": f"Body content for email {i+1}",
            "snippet": f"Snippet for email {i+1}",
        }
        emails.append(email)

    return emails


# =============================================================================
# SERVICE MOCKS
# =============================================================================

@pytest.fixture
def mock_gmail_client():
    """Create a mock Gmail client."""
    client = MagicMock()
    client.is_authenticated = True
    client.authenticate = MagicMock(return_value=True)
    client.get_recent_emails = MagicMock(return_value=[])
    client.search_emails = MagicMock(return_value=[])
    client.get_email_by_id = MagicMock(return_value=None)
    return client


@pytest.fixture
def mock_ai_analyzer():
    """Create a mock AI analyzer."""
    analyzer = AsyncMock()
    analyzer.analyze_email_for_tasks = AsyncMock(return_value=[])
    analyzer.parse_free_text_task = AsyncMock(return_value=None)
    analyzer.get_provider_info = MagicMock(return_value={
        "provider": "mock",
        "available": True,
    })
    return analyzer


@pytest.fixture
def mock_database_manager():
    """Create a mock database manager."""
    db = MagicMock()
    db.add_task = MagicMock(return_value=MagicMock(id=1))
    db.get_task = MagicMock(return_value=None)
    db.get_all_tasks = MagicMock(return_value=[])
    db.update_task = MagicMock(return_value=True)
    db.delete_task = MagicMock(return_value=True)
    db.get_task_statistics = MagicMock(return_value={
        "total": 0,
        "pending": 0,
        "in_progress": 0,
        "completed": 0,
    })
    return db


# =============================================================================
# AUTH FIXTURES
# =============================================================================

@pytest.fixture
def valid_jwt_token():
    """Generate a valid JWT token for testing."""
    return "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoxLCJ1c2VybmFtZSI6InRlc3R1c2VyIiwiZXhwIjo5OTk5OTk5OTk5fQ.test_signature"


@pytest.fixture
def expired_jwt_token():
    """Generate an expired JWT token for testing."""
    return "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoxLCJ1c2VybmFtZSI6InRlc3R1c2VyIiwiZXhwIjoxfQ.test_signature"


@pytest.fixture
def mock_auth_manager():
    """Create a mock auth manager."""
    auth = MagicMock()
    auth.hash_password = MagicMock(side_effect=lambda p: f"hashed_{p}")
    auth.verify_password = MagicMock(return_value=True)
    auth.create_access_token = MagicMock(return_value="mock_token")
    auth.decode_access_token = MagicMock(return_value={"user_id": 1, "username": "testuser"})
    auth.has_permission = MagicMock(return_value=True)
    return auth


# =============================================================================
# HTTP CLIENT FIXTURES
# =============================================================================

@pytest.fixture
def mock_http_response():
    """Create a mock HTTP response."""
    def _make_response(status_code=200, json_data=None, text=""):
        response = MagicMock()
        response.status_code = status_code
        response.json = MagicMock(return_value=json_data or {})
        response.text = text
        response.ok = 200 <= status_code < 300
        return response
    return _make_response


# =============================================================================
# ASYNC FIXTURES
# =============================================================================

@pytest.fixture
def event_loop():
    """Create an event loop for async tests."""
    import asyncio
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


# =============================================================================
# CLEANUP FIXTURES
# =============================================================================

@pytest.fixture(autouse=True)
def reset_singletons():
    """Reset any singletons between tests."""
    yield
    # Reset any cached settings or singletons
    try:
        from config.settings import get_settings
        get_settings.cache_clear()
    except (ImportError, AttributeError):
        pass


# =============================================================================
# PYTEST CONFIGURATION
# =============================================================================

def pytest_configure(config):
    """Configure pytest with custom markers."""
    config.addinivalue_line(
        "markers", "unit: mark test as a unit test"
    )
    config.addinivalue_line(
        "markers", "integration: mark test as an integration test"
    )
    config.addinivalue_line(
        "markers", "slow: mark test as slow running"
    )
    config.addinivalue_line(
        "markers", "api: mark test as an API test"
    )
    config.addinivalue_line(
        "markers", "auth: mark test as an authentication test"
    )
    config.addinivalue_line(
        "markers", "database: mark test as requiring database"
    )


def pytest_collection_modifyitems(config, items):
    """Modify test collection to add markers based on location."""
    for item in items:
        # Add markers based on test location
        if "unit" in str(item.fspath):
            item.add_marker(pytest.mark.unit)
        elif "integration" in str(item.fspath):
            item.add_marker(pytest.mark.integration)

        # Add marker for async tests
        if "async" in item.name:
            item.add_marker(pytest.mark.asyncio)
