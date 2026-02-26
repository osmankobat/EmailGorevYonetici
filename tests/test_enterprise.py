"""
Test suite for Enterprise Task Manager
"""
import pytest
from datetime import datetime, timedelta
from models.database_enterprise import DatabaseManager, TaskStatus, TaskPriority, UserRole
from utils.auth import AuthManager

@pytest.fixture
def db():
    """Create test database"""
    db = DatabaseManager(':memory:')
    yield db
    db.session.close()

@pytest.fixture
def auth():
    """Create auth manager"""
    return AuthManager()

@pytest.fixture
def test_user(db, auth):
    """Create test user"""
    password_hash = auth.hash_password('test123')
    user = db.create_user(
        username='testuser',
        email='test@example.com',
        password_hash=password_hash,
        full_name='Test User',
        role=UserRole.USER
    )
    return user

def test_user_creation(db, auth):
    """Test user creation"""
    password_hash = auth.hash_password('password123')
    user = db.create_user(
        username='john_doe',
        email='john@example.com',
        password_hash=password_hash,
        full_name='John Doe'
    )
    
    assert user.id is not None
    assert user.username == 'john_doe'
    assert user.email == 'john@example.com'
    assert auth.verify_password('password123', user.password_hash)

def test_password_hashing(auth):
    """Test password hashing and verification"""
    password = 'secure_password_123'
    hashed = auth.hash_password(password)
    
    assert hashed != password
    assert auth.verify_password(password, hashed)
    assert not auth.verify_password('wrong_password', hashed)

def test_jwt_token(auth):
    """Test JWT token creation and decoding"""
    data = {'user_id': 1, 'username': 'testuser'}
    token = auth.create_access_token(data)
    
    assert token is not None
    decoded = auth.decode_access_token(token)
    
    assert decoded is not None
    assert decoded['user_id'] == 1
    assert decoded['username'] == 'testuser'

def test_task_creation(db, test_user):
    """Test task creation"""
    task_data = {
        'title': 'Test Task',
        'description': 'This is a test task',
        'priority': TaskPriority.HIGH,
        'status': TaskStatus.TODO,
        'created_by_id': test_user.id,
        'due_date': datetime.now() + timedelta(days=7)
    }
    
    task = db.add_task(task_data, user_id=test_user.id)
    
    assert task.id is not None
    assert task.title == 'Test Task'
    assert task.priority == TaskPriority.HIGH
    assert task.status == TaskStatus.TODO

def test_task_update(db, test_user):
    """Test task update"""
    task_data = {
        'title': 'Original Title',
        'status': TaskStatus.TODO,
        'created_by_id': test_user.id
    }
    
    task = db.add_task(task_data, user_id=test_user.id)
    
    db.update_task(
        task.id,
        user_id=test_user.id,
        status=TaskStatus.IN_PROGRESS,
        progress_percentage=50
    )
    
    updated_task = db.get_task_by_id(task.id)
    assert updated_task.status == TaskStatus.IN_PROGRESS
    assert updated_task.progress_percentage == 50

def test_task_statistics(db, test_user):
    """Test task statistics"""
    # Create multiple tasks
    for i in range(5):
        task_data = {
            'title': f'Task {i}',
            'priority': TaskPriority.HIGH if i < 2 else TaskPriority.LOW,
            'status': TaskStatus.COMPLETED if i < 2 else TaskStatus.TODO,
            'created_by_id': test_user.id
        }
        db.add_task(task_data, user_id=test_user.id)
    
    stats = db.get_task_statistics(user_id=test_user.id)
    
    assert stats['total'] == 5
    assert stats['by_status']['completed'] == 2
    assert stats['by_status']['todo'] == 3

def test_comment_creation(db, test_user):
    """Test comment creation"""
    task_data = {
        'title': 'Task with Comments',
        'created_by_id': test_user.id
    }
    
    task = db.add_task(task_data, user_id=test_user.id)
    
    comment = db.add_comment(
        task_id=task.id,
        author_id=test_user.id,
        content='This is a test comment'
    )
    
    assert comment.id is not None
    assert comment.content == 'This is a test comment'
    assert comment.task_id == task.id

def test_notification_creation(db, test_user):
    """Test notification creation"""
    notification = db.create_notification(
        user_id=test_user.id,
        title='Test Notification',
        message='This is a test notification',
        notification_type='test'
    )
    
    assert notification.id is not None
    assert notification.is_read == False
    
    db.mark_notification_read(notification.id)
    
    updated_notification = db.session.query(db.session.query(Notification).filter(
        Notification.id == notification.id
    ).first())
    assert updated_notification.is_read == True

def test_role_permissions(auth):
    """Test role-based permissions"""
    assert auth.has_permission('admin', 'manager')
    assert auth.has_permission('admin', 'user')
    assert auth.has_permission('manager', 'user')
    assert not auth.has_permission('user', 'admin')
    assert not auth.has_permission('viewer', 'user')

if __name__ == '__main__':
    pytest.main([__file__, '-v'])
