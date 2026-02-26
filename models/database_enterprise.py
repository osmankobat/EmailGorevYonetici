"""
Enhanced database models with enterprise features
"""
from sqlalchemy import create_engine, Column, Integer, String, DateTime, Boolean, Text, ForeignKey, Float, Enum
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship
from datetime import datetime
import enum
import os

Base = declarative_base()

class UserRole(enum.Enum):
    ADMIN = "admin"
    MANAGER = "manager"
    USER = "user"
    VIEWER = "viewer"

class TaskPriority(enum.Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"

class TaskStatus(enum.Enum):
    BACKLOG = "backlog"
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    IN_REVIEW = "in_review"
    BLOCKED = "blocked"
    COMPLETED = "completed"
    CANCELLED = "cancelled"

class User(Base):
    __tablename__ = 'users'
    
    id = Column(Integer, primary_key=True)
    username = Column(String(100), unique=True, nullable=False)
    email = Column(String(200), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(200))
    role = Column(Enum(UserRole), default=UserRole.USER)
    department = Column(String(100))
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_login = Column(DateTime)
    
    # Relationships
    tasks_created = relationship("Task", foreign_keys="Task.created_by_id", back_populates="creator")
    tasks_assigned = relationship("Task", foreign_keys="Task.assigned_to_id", back_populates="assignee")
    comments = relationship("Comment", back_populates="author")
    activities = relationship("ActivityLog", back_populates="user")
    
    def __repr__(self):
        return f"<User(id={self.id}, username='{self.username}', role='{self.role}')>"

class Project(Base):
    __tablename__ = 'projects'
    
    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False)
    description = Column(Text)
    code = Column(String(20), unique=True)  # e.g., PROJ-001
    owner_id = Column(Integer, ForeignKey('users.id'))
    status = Column(String(50), default='active')
    start_date = Column(DateTime)
    end_date = Column(DateTime)
    budget = Column(Float)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    tasks = relationship("Task", back_populates="project")
    owner = relationship("User", foreign_keys=[owner_id])
    
    def __repr__(self):
        return f"<Project(id={self.id}, name='{self.name}', code='{self.code}')>"

class Task(Base):
    __tablename__ = 'tasks'
    
    id = Column(Integer, primary_key=True)
    title = Column(String(500), nullable=False)
    description = Column(Text)
    task_number = Column(String(50), unique=True)  # e.g., TASK-001
    
    # Email related
    email_subject = Column(String(500))
    email_from = Column(String(200))
    email_id = Column(String(200))
    email_thread_id = Column(String(200))
    
    # Task management
    priority = Column(Enum(TaskPriority), default=TaskPriority.MEDIUM)
    status = Column(Enum(TaskStatus), default=TaskStatus.TODO)
    category = Column(String(100))
    tags = Column(Text)  # JSON array as string
    
    # Dates
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    due_date = Column(DateTime)
    start_date = Column(DateTime)
    completed_at = Column(DateTime)
    
    # Assignment
    created_by_id = Column(Integer, ForeignKey('users.id'))
    assigned_to_id = Column(Integer, ForeignKey('users.id'))
    project_id = Column(Integer, ForeignKey('projects.id'))
    parent_task_id = Column(Integer, ForeignKey('tasks.id'))
    
    # Metrics
    estimated_hours = Column(Float)
    actual_hours = Column(Float)
    progress_percentage = Column(Integer, default=0)
    
    # Notifications
    reminder_sent = Column(Boolean, default=False)
    notification_enabled = Column(Boolean, default=True)
    
    # Relationships
    creator = relationship("User", foreign_keys=[created_by_id], back_populates="tasks_created")
    assignee = relationship("User", foreign_keys=[assigned_to_id], back_populates="tasks_assigned")
    project = relationship("Project", back_populates="tasks")
    parent_task = relationship("Task", remote_side=[id], foreign_keys=[parent_task_id])
    comments = relationship("Comment", back_populates="task", cascade="all, delete-orphan")
    attachments = relationship("Attachment", back_populates="task", cascade="all, delete-orphan")
    activities = relationship("ActivityLog", back_populates="task", cascade="all, delete-orphan")
    
    def __repr__(self):
        return f"<Task(id={self.id}, number='{self.task_number}', title='{self.title}', status='{self.status}')>"

class Comment(Base):
    __tablename__ = 'comments'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=False)
    author_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    is_internal = Column(Boolean, default=False)  # Internal notes vs public comments
    
    # Relationships
    task = relationship("Task", back_populates="comments")
    author = relationship("User", back_populates="comments")
    
    def __repr__(self):
        return f"<Comment(id={self.id}, task_id={self.task_id}, author='{self.author.username}')>"

class Attachment(Base):
    __tablename__ = 'attachments'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=False)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size = Column(Integer)
    file_type = Column(String(100))
    uploaded_by_id = Column(Integer, ForeignKey('users.id'))
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    task = relationship("Task", back_populates="attachments")
    uploaded_by = relationship("User")
    
    def __repr__(self):
        return f"<Attachment(id={self.id}, filename='{self.filename}')>"

class ActivityLog(Base):
    __tablename__ = 'activity_logs'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'))
    user_id = Column(Integer, ForeignKey('users.id'))
    action = Column(String(100), nullable=False)  # created, updated, deleted, commented, etc.
    details = Column(Text)  # JSON with changes
    ip_address = Column(String(50))
    user_agent = Column(String(500))
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    task = relationship("Task", back_populates="activities")
    user = relationship("User", back_populates="activities")
    
    def __repr__(self):
        return f"<ActivityLog(id={self.id}, action='{self.action}', user_id={self.user_id})>"

class EmailSync(Base):
    __tablename__ = 'email_sync'
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'))
    last_sync = Column(DateTime, default=datetime.utcnow)
    emails_processed = Column(Integer, default=0)
    tasks_created = Column(Integer, default=0)
    sync_status = Column(String(50), default='success')
    error_message = Column(Text)
    
    def __repr__(self):
        return f"<EmailSync(last_sync='{self.last_sync}', emails={self.emails_processed})>"

class Notification(Base):
    __tablename__ = 'notifications'
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    task_id = Column(Integer, ForeignKey('tasks.id'))
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(50))  # task_due, task_assigned, comment_added, etc.
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    read_at = Column(DateTime)
    
    # Relationships
    user = relationship("User")
    task = relationship("Task")
    
    def __repr__(self):
        return f"<Notification(id={self.id}, type='{self.notification_type}', read={self.is_read})>"

class DatabaseManager:
    def __init__(self, db_url=None):
        if db_url is None:
            import pathlib
            db_dir = pathlib.Path(__file__).parent.parent / 'data'
            db_dir.mkdir(exist_ok=True)
            db_path = db_dir / 'tasks_enterprise.db'
            db_url = f'sqlite:///{db_path}'
        
        self.engine = create_engine(db_url, echo=False)
        Base.metadata.create_all(self.engine)
        Session = sessionmaker(bind=self.engine)
        self.session = Session()
    
    # User Management
    def create_user(self, username, email, password_hash, **kwargs):
        """Create a new user"""
        user = User(username=username, email=email, password_hash=password_hash, **kwargs)
        self.session.add(user)
        self.session.commit()
        return user
    
    def get_user_by_email(self, email):
        """Get user by email"""
        return self.session.query(User).filter(User.email == email).first()
    
    def get_user_by_username(self, username):
        """Get user by username"""
        return self.session.query(User).filter(User.username == username).first()
    
    # Project Management
    def create_project(self, name, code, **kwargs):
        """Create a new project"""
        project = Project(name=name, code=code, **kwargs)
        self.session.add(project)
        self.session.commit()
        return project
    
    def get_all_projects(self, status=None):
        """Get all projects"""
        query = self.session.query(Project)
        if status:
            query = query.filter(Project.status == status)
        return query.all()
    
    # Task Management (Enhanced)
    def add_task(self, task_data, user_id=None):
        """Add a new task with activity logging"""
        task = Task(**task_data)
        self.session.add(task)
        self.session.flush()
        
        # Log activity
        if user_id:
            activity = ActivityLog(
                task_id=task.id,
                user_id=user_id,
                action='created',
                details=f'Task "{task.title}" created'
            )
            self.session.add(activity)
        
        self.session.commit()
        return task
    
    def get_all_tasks(self, status=None, user_id=None, project_id=None):
        """Get all tasks with filters"""
        query = self.session.query(Task)
        
        if status:
            query = query.filter(Task.status == status)
        if user_id:
            query = query.filter(Task.assigned_to_id == user_id)
        if project_id:
            query = query.filter(Task.project_id == project_id)
        
        return query.order_by(Task.created_at.desc()).all()
    
    def get_task_by_id(self, task_id):
        """Get a specific task by ID"""
        return self.session.query(Task).filter(Task.id == task_id).first()
    
    def update_task(self, task_id, user_id=None, **kwargs):
        """Update task fields with activity logging"""
        task = self.get_task_by_id(task_id)
        if task:
            changes = []
            for key, value in kwargs.items():
                old_value = getattr(task, key)
                if old_value != value:
                    setattr(task, key, value)
                    changes.append(f"{key}: {old_value} -> {value}")
            
            if kwargs.get('status') == TaskStatus.COMPLETED and not task.completed_at:
                task.completed_at = datetime.utcnow()
            
            task.updated_at = datetime.utcnow()
            
            # Log activity
            if user_id and changes:
                activity = ActivityLog(
                    task_id=task.id,
                    user_id=user_id,
                    action='updated',
                    details='; '.join(changes)
                )
                self.session.add(activity)
            
            self.session.commit()
        return task
    
    def delete_task(self, task_id):
        """Delete a task"""
        task = self.get_task_by_id(task_id)
        if task:
            self.session.delete(task)
            self.session.commit()
            return True
        return False
    
    # Comment Management
    def add_comment(self, task_id, author_id, content, is_internal=False):
        """Add a comment to a task"""
        comment = Comment(
            task_id=task_id,
            author_id=author_id,
            content=content,
            is_internal=is_internal
        )
        self.session.add(comment)
        
        # Log activity
        activity = ActivityLog(
            task_id=task_id,
            user_id=author_id,
            action='commented',
            details=f'Added comment: {content[:50]}...'
        )
        self.session.add(activity)
        
        self.session.commit()
        return comment
    
    def get_task_comments(self, task_id):
        """Get all comments for a task"""
        return self.session.query(Comment).filter(
            Comment.task_id == task_id
        ).order_by(Comment.created_at.asc()).all()
    
    # Notification Management
    def create_notification(self, user_id, title, message, task_id=None, notification_type=None):
        """Create a notification"""
        notification = Notification(
            user_id=user_id,
            task_id=task_id,
            title=title,
            message=message,
            notification_type=notification_type
        )
        self.session.add(notification)
        self.session.commit()
        return notification
    
    def get_user_notifications(self, user_id, unread_only=False):
        """Get user notifications"""
        query = self.session.query(Notification).filter(Notification.user_id == user_id)
        if unread_only:
            query = query.filter(Notification.is_read == False)
        return query.order_by(Notification.created_at.desc()).all()
    
    def mark_notification_read(self, notification_id):
        """Mark notification as read"""
        notification = self.session.query(Notification).filter(
            Notification.id == notification_id
        ).first()
        if notification:
            notification.is_read = True
            notification.read_at = datetime.utcnow()
            self.session.commit()
    
    # Analytics
    def get_task_statistics(self, user_id=None, project_id=None):
        """Get task statistics"""
        query = self.session.query(Task)
        
        if user_id:
            query = query.filter(Task.assigned_to_id == user_id)
        if project_id:
            query = query.filter(Task.project_id == project_id)
        
        tasks = query.all()
        
        stats = {
            'total': len(tasks),
            'by_status': {},
            'by_priority': {},
            'overdue': 0,
            'completed_this_week': 0,
            'avg_completion_time': 0
        }
        
        for task in tasks:
            # By status
            status = task.status.value if hasattr(task.status, 'value') else task.status
            stats['by_status'][status] = stats['by_status'].get(status, 0) + 1
            
            # By priority
            priority = task.priority.value if hasattr(task.priority, 'value') else task.priority
            stats['by_priority'][priority] = stats['by_priority'].get(priority, 0) + 1
            
            # Overdue
            if task.due_date and task.due_date < datetime.utcnow() and task.status != TaskStatus.COMPLETED:
                stats['overdue'] += 1
        
        return stats
    
    def get_activity_logs(self, task_id=None, user_id=None, limit=50):
        """Get activity logs"""
        query = self.session.query(ActivityLog)
        
        if task_id:
            query = query.filter(ActivityLog.task_id == task_id)
        if user_id:
            query = query.filter(ActivityLog.user_id == user_id)
        
        return query.order_by(ActivityLog.created_at.desc()).limit(limit).all()
    
    def update_sync_info(self, emails_count, tasks_count=0, user_id=None):
        """Update email sync information"""
        sync = EmailSync(
            user_id=user_id,
            emails_processed=emails_count,
            tasks_created=tasks_count
        )
        self.session.add(sync)
        self.session.commit()
        return sync
    
    def get_last_sync(self, user_id=None):
        """Get last sync information"""
        query = self.session.query(EmailSync)
        if user_id:
            query = query.filter(EmailSync.user_id == user_id)
        return query.order_by(EmailSync.last_sync.desc()).first()
