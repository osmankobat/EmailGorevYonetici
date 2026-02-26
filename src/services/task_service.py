"""
Task Service - Business Logic Layer

This module provides the business logic for task management operations.
It acts as an intermediary between the API layer and the data access layer,
implementing business rules, validation, and orchestration.

Author: Email Task Manager Team
Version: 2.0.0
"""

from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any, Tuple
from enum import Enum
from dataclasses import dataclass

from sqlalchemy.orm import Session

from src.core.exceptions import (
    TaskNotFoundError,
    TaskValidationError,
    TaskStatusTransitionError,
    TaskAssignmentError,
    AuthorizationError,
)
from src.core.logging_config import get_logger, log_function_call, log_execution_time


# Initialize logger
logger = get_logger(__name__)


# =============================================================================
# ENUMS AND DATA CLASSES
# =============================================================================

class TaskStatus(str, Enum):
    """Task status enumeration."""
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    ON_HOLD = "on_hold"
    BLOCKED = "blocked"


class TaskPriority(str, Enum):
    """Task priority enumeration."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class TaskCategory(str, Enum):
    """Task category enumeration."""
    GENERAL = "general"
    INVOICE = "invoice"
    MEETING = "meeting"
    DEVELOPMENT = "development"
    REVIEW = "review"
    TEST = "test"
    DOCUMENTATION = "documentation"
    SUPPORT = "support"


# Valid status transitions
VALID_STATUS_TRANSITIONS: Dict[TaskStatus, List[TaskStatus]] = {
    TaskStatus.PENDING: [TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED, TaskStatus.ON_HOLD],
    TaskStatus.IN_PROGRESS: [TaskStatus.COMPLETED, TaskStatus.ON_HOLD, TaskStatus.BLOCKED, TaskStatus.CANCELLED],
    TaskStatus.ON_HOLD: [TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED],
    TaskStatus.BLOCKED: [TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED],
    TaskStatus.COMPLETED: [],  # Terminal state
    TaskStatus.CANCELLED: [],  # Terminal state
}


@dataclass
class TaskCreateDTO:
    """Data Transfer Object for task creation."""
    title: str
    description: Optional[str] = None
    priority: TaskPriority = TaskPriority.MEDIUM
    status: TaskStatus = TaskStatus.PENDING
    due_date: Optional[datetime] = None
    assignee_id: Optional[int] = None
    project: Optional[str] = None
    category: TaskCategory = TaskCategory.GENERAL
    tags: Optional[List[str]] = None
    email_id: Optional[str] = None
    estimated_hours: Optional[float] = None


@dataclass
class TaskUpdateDTO:
    """Data Transfer Object for task updates."""
    title: Optional[str] = None
    description: Optional[str] = None
    priority: Optional[TaskPriority] = None
    status: Optional[TaskStatus] = None
    due_date: Optional[datetime] = None
    assignee_id: Optional[int] = None
    project: Optional[str] = None
    category: Optional[TaskCategory] = None
    tags: Optional[List[str]] = None
    progress: Optional[int] = None


@dataclass
class TaskFilterDTO:
    """Data Transfer Object for task filtering."""
    status: Optional[TaskStatus] = None
    priority: Optional[TaskPriority] = None
    category: Optional[TaskCategory] = None
    assignee_id: Optional[int] = None
    project: Optional[str] = None
    search_query: Optional[str] = None
    due_before: Optional[datetime] = None
    due_after: Optional[datetime] = None
    created_after: Optional[datetime] = None
    tags: Optional[List[str]] = None
    is_overdue: Optional[bool] = None


# =============================================================================
# TASK SERVICE CLASS
# =============================================================================

class TaskService:
    """
    Service class for task management business logic.

    Provides methods for:
    - Creating, updating, and deleting tasks
    - Status management and transitions
    - Task assignment and reassignment
    - Filtering and searching
    - Statistics and analytics
    - Bulk operations

    Example:
        >>> service = TaskService(db_session)
        >>> task = service.create_task(user_id=1, data=TaskCreateDTO(title="My Task"))
        >>> service.update_status(task.id, user_id=1, new_status=TaskStatus.IN_PROGRESS)
    """

    def __init__(self, session: Session):
        """
        Initialize the task service.

        Args:
            session: SQLAlchemy database session
        """
        self.session = session
        self._task_model = None
        self._user_model = None
        self._load_models()

    def _load_models(self) -> None:
        """Lazy load database models to avoid circular imports."""
        try:
            from src.models.task import Task
            from src.models.user import User
            self._task_model = Task
            self._user_model = User
        except ImportError:
            # Fallback for existing model structure
            try:
                from models.database import Task, User
                self._task_model = Task
                self._user_model = User
            except ImportError:
                logger.warning("Could not import database models")

    # =========================================================================
    # TASK CRUD OPERATIONS
    # =========================================================================

    @log_execution_time()
    def create_task(
        self,
        user_id: int,
        data: TaskCreateDTO
    ) -> Any:
        """
        Create a new task.

        Args:
            user_id: ID of the user creating the task
            data: Task creation data

        Returns:
            The created task object

        Raises:
            TaskValidationError: If task data is invalid
        """
        # Validate input
        self._validate_task_data(data)

        logger.info(f"Creating task: {data.title} by user {user_id}")

        # Create task object
        task = self._task_model(
            title=data.title,
            description=data.description,
            priority=data.priority.value if isinstance(data.priority, TaskPriority) else data.priority,
            status=data.status.value if isinstance(data.status, TaskStatus) else data.status,
            due_date=data.due_date,
            assignee_id=data.assignee_id,
            project=data.project,
            category=data.category.value if isinstance(data.category, TaskCategory) else data.category,
            email_id=data.email_id,
            estimated_hours=data.estimated_hours,
            created_by=user_id,
            created_at=datetime.utcnow(),
        )

        # Set tags if provided
        if data.tags and hasattr(task, 'set_tags'):
            task.set_tags(data.tags)

        # Save to database
        self.session.add(task)
        self.session.commit()
        self.session.refresh(task)

        logger.info(f"Task created successfully: ID={task.id}")

        return task

    def get_task(self, task_id: int, user_id: Optional[int] = None) -> Any:
        """
        Get a task by ID.

        Args:
            task_id: Task ID
            user_id: Optional user ID for access control

        Returns:
            The task object

        Raises:
            TaskNotFoundError: If task doesn't exist
        """
        task = self.session.query(self._task_model).filter(
            self._task_model.id == task_id
        ).first()

        if not task:
            raise TaskNotFoundError(task_id)

        return task

    def get_tasks(
        self,
        user_id: int,
        filters: Optional[TaskFilterDTO] = None,
        page: int = 1,
        page_size: int = 20,
        sort_by: str = "created_at",
        sort_order: str = "desc"
    ) -> Tuple[List[Any], int]:
        """
        Get tasks with filtering, pagination, and sorting.

        Args:
            user_id: User ID for access control
            filters: Filter criteria
            page: Page number (1-indexed)
            page_size: Number of items per page
            sort_by: Field to sort by
            sort_order: Sort direction (asc/desc)

        Returns:
            Tuple of (tasks list, total count)
        """
        query = self.session.query(self._task_model)

        # Apply filters
        if filters:
            query = self._apply_filters(query, filters)

        # Get total count before pagination
        total = query.count()

        # Apply sorting
        sort_column = getattr(self._task_model, sort_by, self._task_model.created_at)
        if sort_order.lower() == "desc":
            query = query.order_by(sort_column.desc())
        else:
            query = query.order_by(sort_column.asc())

        # Apply pagination
        offset = (page - 1) * page_size
        tasks = query.offset(offset).limit(page_size).all()

        return tasks, total

    @log_function_call()
    def update_task(
        self,
        task_id: int,
        user_id: int,
        data: TaskUpdateDTO
    ) -> Any:
        """
        Update an existing task.

        Args:
            task_id: Task ID
            user_id: User performing the update
            data: Update data

        Returns:
            The updated task

        Raises:
            TaskNotFoundError: If task doesn't exist
            TaskValidationError: If update data is invalid
        """
        task = self.get_task(task_id, user_id)

        # Track changes for history
        changes = []

        # Update fields
        update_fields = [
            'title', 'description', 'priority', 'due_date',
            'assignee_id', 'project', 'category', 'tags', 'progress'
        ]

        for field in update_fields:
            new_value = getattr(data, field, None)
            if new_value is not None:
                old_value = getattr(task, field, None)

                # Handle enum values
                if isinstance(new_value, Enum):
                    new_value = new_value.value

                if old_value != new_value:
                    setattr(task, field, new_value)
                    changes.append({
                        'field': field,
                        'old_value': old_value,
                        'new_value': new_value
                    })

        # Handle status transition separately
        if data.status is not None:
            self._transition_status(task, data.status, user_id)

        # Update metadata
        task.updated_at = datetime.utcnow()

        self.session.commit()
        self.session.refresh(task)

        # Log changes
        if changes:
            logger.info(f"Task {task_id} updated by user {user_id}: {changes}")

        return task

    def delete_task(self, task_id: int, user_id: int) -> bool:
        """
        Delete a task (soft delete recommended).

        Args:
            task_id: Task ID
            user_id: User performing the deletion

        Returns:
            True if deleted successfully

        Raises:
            TaskNotFoundError: If task doesn't exist
            AuthorizationError: If user cannot delete this task
        """
        task = self.get_task(task_id, user_id)

        # Check authorization (owner or admin can delete)
        if not self._can_delete_task(task, user_id):
            raise AuthorizationError(
                message="You don't have permission to delete this task",
                details={"task_id": task_id, "user_id": user_id}
            )

        # Soft delete (recommended) or hard delete
        if hasattr(task, 'is_deleted'):
            task.is_deleted = True
            task.deleted_at = datetime.utcnow()
            task.deleted_by = user_id
        else:
            self.session.delete(task)

        self.session.commit()

        logger.info(f"Task {task_id} deleted by user {user_id}")

        return True

    # =========================================================================
    # STATUS MANAGEMENT
    # =========================================================================

    def update_status(
        self,
        task_id: int,
        user_id: int,
        new_status: TaskStatus,
        comment: Optional[str] = None
    ) -> Any:
        """
        Update task status with validation.

        Args:
            task_id: Task ID
            user_id: User performing the update
            new_status: New status
            comment: Optional comment explaining the change

        Returns:
            Updated task

        Raises:
            TaskStatusTransitionError: If transition is not allowed
        """
        task = self.get_task(task_id, user_id)
        self._transition_status(task, new_status, user_id)

        self.session.commit()
        self.session.refresh(task)

        return task

    def _transition_status(
        self,
        task: Any,
        new_status: TaskStatus,
        user_id: int
    ) -> None:
        """
        Validate and perform status transition.

        Args:
            task: Task object
            new_status: Target status
            user_id: User performing the transition

        Raises:
            TaskStatusTransitionError: If transition is invalid
        """
        current_status = TaskStatus(task.status)
        target_status = new_status if isinstance(new_status, TaskStatus) else TaskStatus(new_status)

        # Check if transition is valid
        valid_transitions = VALID_STATUS_TRANSITIONS.get(current_status, [])

        if target_status not in valid_transitions and current_status != target_status:
            raise TaskStatusTransitionError(
                current_status=current_status.value,
                target_status=target_status.value,
                message=f"Cannot transition from '{current_status.value}' to '{target_status.value}'"
            )

        # Perform transition
        task.status = target_status.value
        task.updated_at = datetime.utcnow()

        # Set completion timestamp
        if target_status == TaskStatus.COMPLETED:
            task.completed_at = datetime.utcnow()
            task.progress = 100

        logger.info(f"Task {task.id} status changed: {current_status.value} -> {target_status.value}")

    # =========================================================================
    # TASK ASSIGNMENT
    # =========================================================================

    def assign_task(
        self,
        task_id: int,
        assignee_id: int,
        assigned_by: int
    ) -> Any:
        """
        Assign a task to a user.

        Args:
            task_id: Task ID
            assignee_id: User ID to assign to
            assigned_by: User performing the assignment

        Returns:
            Updated task
        """
        task = self.get_task(task_id, assigned_by)

        # Validate assignee exists
        assignee = self.session.query(self._user_model).filter(
            self._user_model.id == assignee_id
        ).first()

        if not assignee:
            raise TaskAssignmentError(
                message=f"User {assignee_id} not found",
                details={"assignee_id": assignee_id}
            )

        old_assignee = task.assignee_id
        task.assignee_id = assignee_id
        task.updated_at = datetime.utcnow()

        self.session.commit()

        logger.info(f"Task {task_id} assigned: {old_assignee} -> {assignee_id} by {assigned_by}")

        return task

    def unassign_task(self, task_id: int, user_id: int) -> Any:
        """
        Remove assignment from a task.

        Args:
            task_id: Task ID
            user_id: User performing the action

        Returns:
            Updated task
        """
        task = self.get_task(task_id, user_id)

        task.assignee_id = None
        task.updated_at = datetime.utcnow()

        self.session.commit()

        return task

    # =========================================================================
    # PROGRESS MANAGEMENT
    # =========================================================================

    def update_progress(
        self,
        task_id: int,
        user_id: int,
        progress: int
    ) -> Any:
        """
        Update task progress percentage.

        Args:
            task_id: Task ID
            user_id: User performing the update
            progress: Progress percentage (0-100)

        Returns:
            Updated task
        """
        if not 0 <= progress <= 100:
            raise TaskValidationError(
                message="Progress must be between 0 and 100",
                validation_errors={"progress": f"Invalid value: {progress}"}
            )

        task = self.get_task(task_id, user_id)

        task.progress = progress
        task.updated_at = datetime.utcnow()

        # Auto-complete if progress is 100%
        if progress == 100 and task.status != TaskStatus.COMPLETED.value:
            task.status = TaskStatus.COMPLETED.value
            task.completed_at = datetime.utcnow()

        # Auto-start if progress > 0 and task is pending
        if progress > 0 and task.status == TaskStatus.PENDING.value:
            task.status = TaskStatus.IN_PROGRESS.value

        self.session.commit()
        self.session.refresh(task)

        return task

    # =========================================================================
    # STATISTICS AND ANALYTICS
    # =========================================================================

    @log_execution_time()
    def get_statistics(self, user_id: int) -> Dict[str, Any]:
        """
        Get comprehensive task statistics.

        Args:
            user_id: User ID for filtering

        Returns:
            Dictionary with statistics
        """
        now = datetime.utcnow()

        # Base query
        base_query = self.session.query(self._task_model)

        # Get counts by status
        status_counts = {}
        for status in TaskStatus:
            count = base_query.filter(self._task_model.status == status.value).count()
            status_counts[status.value] = count

        # Get counts by priority
        priority_counts = {}
        for priority in TaskPriority:
            count = base_query.filter(self._task_model.priority == priority.value).count()
            priority_counts[priority.value] = count

        # Get overdue count
        overdue_count = base_query.filter(
            self._task_model.due_date < now,
            self._task_model.status.notin_([TaskStatus.COMPLETED.value, TaskStatus.CANCELLED.value])
        ).count()

        # Calculate completion rate
        total = base_query.count()
        completed = status_counts.get(TaskStatus.COMPLETED.value, 0)
        completion_rate = (completed / total * 100) if total > 0 else 0

        # Get category distribution
        category_counts = {}
        for category in TaskCategory:
            count = base_query.filter(self._task_model.category == category.value).count()
            if count > 0:
                category_counts[category.value] = count

        return {
            "total_tasks": total,
            "pending_tasks": status_counts.get(TaskStatus.PENDING.value, 0),
            "in_progress_tasks": status_counts.get(TaskStatus.IN_PROGRESS.value, 0),
            "completed_tasks": completed,
            "cancelled_tasks": status_counts.get(TaskStatus.CANCELLED.value, 0),
            "overdue_tasks": overdue_count,
            "high_priority_tasks": priority_counts.get(TaskPriority.HIGH.value, 0) + priority_counts.get(TaskPriority.URGENT.value, 0),
            "completion_rate": round(completion_rate, 2),
            "tasks_by_status": status_counts,
            "tasks_by_priority": priority_counts,
            "tasks_by_category": category_counts,
        }

    def get_upcoming_due_tasks(
        self,
        user_id: int,
        days: int = 7
    ) -> List[Any]:
        """
        Get tasks due within the specified number of days.

        Args:
            user_id: User ID
            days: Number of days to look ahead

        Returns:
            List of upcoming tasks
        """
        now = datetime.utcnow()
        future = now + timedelta(days=days)

        tasks = self.session.query(self._task_model).filter(
            self._task_model.due_date.between(now, future),
            self._task_model.status.notin_([TaskStatus.COMPLETED.value, TaskStatus.CANCELLED.value])
        ).order_by(self._task_model.due_date.asc()).all()

        return tasks

    def get_overdue_tasks(self, user_id: int) -> List[Any]:
        """
        Get all overdue tasks.

        Args:
            user_id: User ID

        Returns:
            List of overdue tasks
        """
        now = datetime.utcnow()

        tasks = self.session.query(self._task_model).filter(
            self._task_model.due_date < now,
            self._task_model.status.notin_([TaskStatus.COMPLETED.value, TaskStatus.CANCELLED.value])
        ).order_by(self._task_model.due_date.asc()).all()

        return tasks

    # =========================================================================
    # BULK OPERATIONS
    # =========================================================================

    def bulk_update_status(
        self,
        task_ids: List[int],
        new_status: TaskStatus,
        user_id: int
    ) -> int:
        """
        Update status for multiple tasks.

        Args:
            task_ids: List of task IDs
            new_status: New status
            user_id: User performing the update

        Returns:
            Number of tasks updated
        """
        updated_count = 0

        for task_id in task_ids:
            try:
                self.update_status(task_id, user_id, new_status)
                updated_count += 1
            except (TaskNotFoundError, TaskStatusTransitionError) as e:
                logger.warning(f"Could not update task {task_id}: {e}")
                continue

        return updated_count

    def bulk_assign(
        self,
        task_ids: List[int],
        assignee_id: int,
        assigned_by: int
    ) -> int:
        """
        Assign multiple tasks to a user.

        Args:
            task_ids: List of task IDs
            assignee_id: User to assign to
            assigned_by: User performing the assignment

        Returns:
            Number of tasks assigned
        """
        assigned_count = 0

        for task_id in task_ids:
            try:
                self.assign_task(task_id, assignee_id, assigned_by)
                assigned_count += 1
            except Exception as e:
                logger.warning(f"Could not assign task {task_id}: {e}")
                continue

        return assigned_count

    # =========================================================================
    # HELPER METHODS
    # =========================================================================

    def _validate_task_data(self, data: TaskCreateDTO) -> None:
        """Validate task creation data."""
        errors = {}

        # Title validation
        if not data.title or not data.title.strip():
            errors["title"] = "Title is required"
        elif len(data.title) > 500:
            errors["title"] = "Title must be 500 characters or less"

        # Due date validation
        if data.due_date and data.due_date < datetime.utcnow():
            errors["due_date"] = "Due date cannot be in the past"

        # Estimated hours validation
        if data.estimated_hours is not None and data.estimated_hours < 0:
            errors["estimated_hours"] = "Estimated hours cannot be negative"

        if errors:
            raise TaskValidationError(
                message="Task validation failed",
                validation_errors=errors
            )

    def _apply_filters(self, query, filters: TaskFilterDTO):
        """Apply filters to a query."""
        if filters.status:
            status_value = filters.status.value if isinstance(filters.status, TaskStatus) else filters.status
            query = query.filter(self._task_model.status == status_value)

        if filters.priority:
            priority_value = filters.priority.value if isinstance(filters.priority, TaskPriority) else filters.priority
            query = query.filter(self._task_model.priority == priority_value)

        if filters.category:
            category_value = filters.category.value if isinstance(filters.category, TaskCategory) else filters.category
            query = query.filter(self._task_model.category == category_value)

        if filters.assignee_id:
            query = query.filter(self._task_model.assignee_id == filters.assignee_id)

        if filters.project:
            query = query.filter(self._task_model.project == filters.project)

        if filters.search_query:
            search = f"%{filters.search_query}%"
            query = query.filter(
                self._task_model.title.ilike(search) |
                self._task_model.description.ilike(search)
            )

        if filters.due_before:
            query = query.filter(self._task_model.due_date <= filters.due_before)

        if filters.due_after:
            query = query.filter(self._task_model.due_date >= filters.due_after)

        if filters.created_after:
            query = query.filter(self._task_model.created_at >= filters.created_after)

        if filters.is_overdue:
            now = datetime.utcnow()
            query = query.filter(
                self._task_model.due_date < now,
                self._task_model.status.notin_([TaskStatus.COMPLETED.value, TaskStatus.CANCELLED.value])
            )

        return query

    def _can_delete_task(self, task: Any, user_id: int) -> bool:
        """Check if user can delete the task."""
        # Owner can always delete
        if hasattr(task, 'created_by') and task.created_by == user_id:
            return True

        # Check if user is admin
        user = self.session.query(self._user_model).filter(
            self._user_model.id == user_id
        ).first()

        if user and hasattr(user, 'role') and user.role == 'admin':
            return True

        return False
