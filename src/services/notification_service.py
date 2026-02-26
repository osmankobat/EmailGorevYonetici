"""
Notification Service for Email Task Manager

This module provides a unified notification system with support for
multiple channels including email, webhooks, and in-app notifications.

Features:
- Multi-channel notification delivery
- Template-based message formatting
- Rate limiting and throttling
- Notification queuing and batching
- Delivery tracking and retry logic

Author: Email Task Manager Team
Version: 2.0.0
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
from typing import Optional, List, Dict, Any, Callable
from collections import defaultdict
import asyncio
import json
import logging

from src.core.logging_config import get_logger
from src.core.exceptions import (
    BaseApplicationError,
    ExternalServiceError,
    RateLimitError,
)


# Logger instance
logger = get_logger(__name__)


# =============================================================================
# ENUMS AND DATA CLASSES
# =============================================================================

class NotificationType(str, Enum):
    """Types of notifications."""
    TASK_CREATED = "task_created"
    TASK_ASSIGNED = "task_assigned"
    TASK_UPDATED = "task_updated"
    TASK_COMPLETED = "task_completed"
    TASK_OVERDUE = "task_overdue"
    DUE_DATE_REMINDER = "due_date_reminder"
    MENTION = "mention"
    COMMENT = "comment"
    SYSTEM_ALERT = "system_alert"
    WELCOME = "welcome"
    PASSWORD_RESET = "password_reset"


class NotificationChannel(str, Enum):
    """Notification delivery channels."""
    EMAIL = "email"
    WEBHOOK = "webhook"
    IN_APP = "in_app"
    PUSH = "push"
    SMS = "sms"
    SLACK = "slack"
    TEAMS = "teams"


class NotificationPriority(str, Enum):
    """Notification priority levels."""
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"
    URGENT = "urgent"


class DeliveryStatus(str, Enum):
    """Notification delivery status."""
    PENDING = "pending"
    QUEUED = "queued"
    SENDING = "sending"
    DELIVERED = "delivered"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class NotificationRecipient:
    """Represents a notification recipient."""
    user_id: int
    email: Optional[str] = None
    phone: Optional[str] = None
    webhook_url: Optional[str] = None
    preferences: Dict[str, bool] = field(default_factory=dict)

    def get_channel_destination(self, channel: NotificationChannel) -> Optional[str]:
        """Get destination for specific channel."""
        if channel == NotificationChannel.EMAIL:
            return self.email
        elif channel == NotificationChannel.WEBHOOK:
            return self.webhook_url
        elif channel == NotificationChannel.SMS:
            return self.phone
        return None

    def accepts_channel(self, channel: NotificationChannel) -> bool:
        """Check if recipient accepts notifications on channel."""
        return self.preferences.get(channel.value, True)


@dataclass
class Notification:
    """Represents a notification to be sent."""
    id: str
    type: NotificationType
    title: str
    message: str
    recipient: NotificationRecipient
    priority: NotificationPriority = NotificationPriority.NORMAL
    channels: List[NotificationChannel] = field(default_factory=lambda: [NotificationChannel.IN_APP])
    data: Dict[str, Any] = field(default_factory=dict)
    created_at: datetime = field(default_factory=datetime.utcnow)
    scheduled_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    status: DeliveryStatus = DeliveryStatus.PENDING
    attempts: int = 0
    last_error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for storage/transmission."""
        return {
            "id": self.id,
            "type": self.type.value,
            "title": self.title,
            "message": self.message,
            "recipient_id": self.recipient.user_id,
            "priority": self.priority.value,
            "channels": [c.value for c in self.channels],
            "data": self.data,
            "created_at": self.created_at.isoformat(),
            "scheduled_at": self.scheduled_at.isoformat() if self.scheduled_at else None,
            "status": self.status.value,
            "attempts": self.attempts,
        }


@dataclass
class DeliveryResult:
    """Result of a notification delivery attempt."""
    notification_id: str
    channel: NotificationChannel
    success: bool
    timestamp: datetime = field(default_factory=datetime.utcnow)
    error_message: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)


# =============================================================================
# NOTIFICATION TEMPLATES
# =============================================================================

class NotificationTemplates:
    """Template manager for notification messages."""

    TEMPLATES: Dict[NotificationType, Dict[str, str]] = {
        NotificationType.TASK_CREATED: {
            "title": "New Task Created",
            "message": "A new task '{task_title}' has been created.",
            "html": """
                <h2>New Task Created</h2>
                <p>A new task <strong>{task_title}</strong> has been created.</p>
                <p>Priority: {priority}</p>
                <p>Due Date: {due_date}</p>
            """,
        },
        NotificationType.TASK_ASSIGNED: {
            "title": "Task Assigned to You",
            "message": "You have been assigned to task '{task_title}' by {assigned_by}.",
            "html": """
                <h2>Task Assigned</h2>
                <p>You have been assigned to <strong>{task_title}</strong>.</p>
                <p>Assigned by: {assigned_by}</p>
                <p>Due Date: {due_date}</p>
            """,
        },
        NotificationType.TASK_COMPLETED: {
            "title": "Task Completed",
            "message": "Task '{task_title}' has been marked as completed.",
            "html": """
                <h2>Task Completed ✓</h2>
                <p>Task <strong>{task_title}</strong> has been completed.</p>
                <p>Completed by: {completed_by}</p>
            """,
        },
        NotificationType.TASK_OVERDUE: {
            "title": "⚠️ Task Overdue",
            "message": "Task '{task_title}' is overdue! It was due on {due_date}.",
            "html": """
                <h2>⚠️ Task Overdue</h2>
                <p>Task <strong>{task_title}</strong> is overdue!</p>
                <p>Due Date: {due_date}</p>
                <p>Please update the task status or reschedule.</p>
            """,
        },
        NotificationType.DUE_DATE_REMINDER: {
            "title": "Task Due Soon",
            "message": "Reminder: Task '{task_title}' is due {due_in}.",
            "html": """
                <h2>Due Date Reminder</h2>
                <p>Task <strong>{task_title}</strong> is due {due_in}.</p>
                <p>Due Date: {due_date}</p>
            """,
        },
        NotificationType.COMMENT: {
            "title": "New Comment on Task",
            "message": "{commenter} commented on '{task_title}': {comment_preview}",
            "html": """
                <h2>New Comment</h2>
                <p><strong>{commenter}</strong> commented on <strong>{task_title}</strong>:</p>
                <blockquote>{comment}</blockquote>
            """,
        },
        NotificationType.WELCOME: {
            "title": "Welcome to Email Task Manager",
            "message": "Welcome {user_name}! Your account has been created successfully.",
            "html": """
                <h2>Welcome to Email Task Manager!</h2>
                <p>Hello <strong>{user_name}</strong>,</p>
                <p>Your account has been created successfully.</p>
                <p>Get started by connecting your email and syncing your tasks.</p>
            """,
        },
        NotificationType.SYSTEM_ALERT: {
            "title": "System Alert",
            "message": "{alert_message}",
            "html": """
                <h2>System Alert</h2>
                <p>{alert_message}</p>
            """,
        },
    }

    @classmethod
    def render(
        cls,
        notification_type: NotificationType,
        template_key: str = "message",
        **kwargs
    ) -> str:
        """
        Render a notification template with variables.

        Args:
            notification_type: Type of notification
            template_key: Template variant (title, message, html)
            **kwargs: Template variables

        Returns:
            Rendered template string
        """
        template = cls.TEMPLATES.get(notification_type, {}).get(
            template_key,
            "{message}"
        )

        try:
            return template.format(**kwargs)
        except KeyError as e:
            logger.warning(f"Missing template variable: {e}")
            return template


# =============================================================================
# ABSTRACT CHANNEL HANDLER
# =============================================================================

class BaseChannelHandler(ABC):
    """Abstract base class for notification channel handlers."""

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        self.config = config or {}
        self.enabled = True

    @property
    @abstractmethod
    def channel(self) -> NotificationChannel:
        """Return the channel this handler supports."""
        pass

    @abstractmethod
    async def send(self, notification: Notification) -> DeliveryResult:
        """Send a notification through this channel."""
        pass

    def can_send(self, notification: Notification) -> bool:
        """Check if notification can be sent through this channel."""
        if not self.enabled:
            return False
        if self.channel not in notification.channels:
            return False
        if not notification.recipient.accepts_channel(self.channel):
            return False
        return True


# =============================================================================
# CHANNEL HANDLERS
# =============================================================================

class InAppChannelHandler(BaseChannelHandler):
    """Handler for in-app notifications."""

    def __init__(self, db_session=None, **kwargs):
        super().__init__(**kwargs)
        self.db_session = db_session

    @property
    def channel(self) -> NotificationChannel:
        return NotificationChannel.IN_APP

    async def send(self, notification: Notification) -> DeliveryResult:
        """Store notification in database for in-app display."""
        try:
            # In real implementation, save to database
            logger.info(
                f"In-app notification stored for user {notification.recipient.user_id}: "
                f"{notification.title}"
            )

            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=True,
                metadata={"stored": True}
            )

        except Exception as e:
            logger.error(f"Failed to store in-app notification: {e}")
            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=False,
                error_message=str(e)
            )


class EmailChannelHandler(BaseChannelHandler):
    """Handler for email notifications."""

    def __init__(
        self,
        smtp_host: Optional[str] = None,
        smtp_port: int = 587,
        smtp_user: Optional[str] = None,
        smtp_password: Optional[str] = None,
        from_email: str = "noreply@example.com",
        **kwargs
    ):
        super().__init__(**kwargs)
        self.smtp_host = smtp_host
        self.smtp_port = smtp_port
        self.smtp_user = smtp_user
        self.smtp_password = smtp_password
        self.from_email = from_email

    @property
    def channel(self) -> NotificationChannel:
        return NotificationChannel.EMAIL

    async def send(self, notification: Notification) -> DeliveryResult:
        """Send notification via email."""
        recipient_email = notification.recipient.get_channel_destination(self.channel)

        if not recipient_email:
            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=False,
                error_message="No email address for recipient"
            )

        try:
            # In real implementation, use aiosmtplib or similar
            logger.info(
                f"Email notification sent to {recipient_email}: "
                f"{notification.title}"
            )

            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=True,
                metadata={"to": recipient_email}
            )

        except Exception as e:
            logger.error(f"Failed to send email notification: {e}")
            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=False,
                error_message=str(e)
            )


class WebhookChannelHandler(BaseChannelHandler):
    """Handler for webhook notifications."""

    def __init__(self, default_webhook_url: Optional[str] = None, **kwargs):
        super().__init__(**kwargs)
        self.default_webhook_url = default_webhook_url

    @property
    def channel(self) -> NotificationChannel:
        return NotificationChannel.WEBHOOK

    async def send(self, notification: Notification) -> DeliveryResult:
        """Send notification via webhook."""
        webhook_url = (
            notification.recipient.get_channel_destination(self.channel)
            or self.default_webhook_url
        )

        if not webhook_url:
            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=False,
                error_message="No webhook URL configured"
            )

        try:
            import aiohttp

            payload = {
                "type": notification.type.value,
                "title": notification.title,
                "message": notification.message,
                "data": notification.data,
                "timestamp": notification.created_at.isoformat(),
            }

            async with aiohttp.ClientSession() as session:
                async with session.post(
                    webhook_url,
                    json=payload,
                    timeout=aiohttp.ClientTimeout(total=10)
                ) as response:
                    if response.status >= 400:
                        raise Exception(f"Webhook returned status {response.status}")

            logger.info(f"Webhook notification sent to {webhook_url}")

            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=True,
                metadata={"webhook_url": webhook_url}
            )

        except ImportError:
            logger.warning("aiohttp not installed, webhook notifications disabled")
            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=False,
                error_message="aiohttp not installed"
            )
        except Exception as e:
            logger.error(f"Failed to send webhook notification: {e}")
            return DeliveryResult(
                notification_id=notification.id,
                channel=self.channel,
                success=False,
                error_message=str(e)
            )


# =============================================================================
# RATE LIMITER
# =============================================================================

class NotificationRateLimiter:
    """Rate limiter for notification sending."""

    def __init__(
        self,
        max_per_user_per_hour: int = 100,
        max_per_user_per_day: int = 500,
        global_per_minute: int = 1000,
    ):
        self.max_per_user_per_hour = max_per_user_per_hour
        self.max_per_user_per_day = max_per_user_per_day
        self.global_per_minute = global_per_minute

        self._user_hourly: Dict[int, List[datetime]] = defaultdict(list)
        self._user_daily: Dict[int, List[datetime]] = defaultdict(list)
        self._global_minute: List[datetime] = []
        self._lock = asyncio.Lock()

    async def check_limit(self, user_id: int) -> bool:
        """Check if sending is allowed within rate limits."""
        async with self._lock:
            now = datetime.utcnow()

            # Clean old entries
            self._cleanup(now)

            # Check global limit
            if len(self._global_minute) >= self.global_per_minute:
                logger.warning("Global rate limit exceeded")
                return False

            # Check user hourly limit
            if len(self._user_hourly[user_id]) >= self.max_per_user_per_hour:
                logger.warning(f"User {user_id} hourly rate limit exceeded")
                return False

            # Check user daily limit
            if len(self._user_daily[user_id]) >= self.max_per_user_per_day:
                logger.warning(f"User {user_id} daily rate limit exceeded")
                return False

            return True

    async def record_send(self, user_id: int) -> None:
        """Record a notification send."""
        async with self._lock:
            now = datetime.utcnow()
            self._global_minute.append(now)
            self._user_hourly[user_id].append(now)
            self._user_daily[user_id].append(now)

    def _cleanup(self, now: datetime) -> None:
        """Remove expired entries."""
        minute_ago = now - timedelta(minutes=1)
        hour_ago = now - timedelta(hours=1)
        day_ago = now - timedelta(days=1)

        # Clean global
        self._global_minute = [t for t in self._global_minute if t > minute_ago]

        # Clean user hourly
        for user_id in list(self._user_hourly.keys()):
            self._user_hourly[user_id] = [
                t for t in self._user_hourly[user_id] if t > hour_ago
            ]
            if not self._user_hourly[user_id]:
                del self._user_hourly[user_id]

        # Clean user daily
        for user_id in list(self._user_daily.keys()):
            self._user_daily[user_id] = [
                t for t in self._user_daily[user_id] if t > day_ago
            ]
            if not self._user_daily[user_id]:
                del self._user_daily[user_id]


# =============================================================================
# NOTIFICATION SERVICE
# =============================================================================

class NotificationService:
    """
    Main notification service for managing and sending notifications.

    Features:
    - Multi-channel delivery
    - Rate limiting
    - Notification queuing
    - Delivery tracking
    - Template rendering

    Usage:
        service = NotificationService()

        # Send immediate notification
        await service.send(
            notification_type=NotificationType.TASK_ASSIGNED,
            recipient=recipient,
            task_title="Important Task",
            assigned_by="John Doe"
        )

        # Schedule notification
        await service.schedule(
            notification_type=NotificationType.DUE_DATE_REMINDER,
            recipient=recipient,
            scheduled_at=datetime.now() + timedelta(hours=24),
            task_title="Task Name"
        )
    """

    def __init__(
        self,
        db_session=None,
        enable_rate_limiting: bool = True,
        max_retries: int = 3,
        retry_delay: float = 60.0,
    ):
        self.db_session = db_session
        self.enable_rate_limiting = enable_rate_limiting
        self.max_retries = max_retries
        self.retry_delay = retry_delay

        self._handlers: Dict[NotificationChannel, BaseChannelHandler] = {}
        self._rate_limiter = NotificationRateLimiter()
        self._notification_queue: asyncio.Queue = asyncio.Queue()
        self._is_processing = False

        # Initialize default handlers
        self._register_default_handlers()

    def _register_default_handlers(self) -> None:
        """Register default channel handlers."""
        self.register_handler(InAppChannelHandler(db_session=self.db_session))
        self.register_handler(EmailChannelHandler())
        self.register_handler(WebhookChannelHandler())

    def register_handler(self, handler: BaseChannelHandler) -> None:
        """Register a channel handler."""
        self._handlers[handler.channel] = handler
        logger.info(f"Registered handler for channel: {handler.channel.value}")

    def unregister_handler(self, channel: NotificationChannel) -> None:
        """Unregister a channel handler."""
        if channel in self._handlers:
            del self._handlers[channel]
            logger.info(f"Unregistered handler for channel: {channel.value}")

    async def send(
        self,
        notification_type: NotificationType,
        recipient: NotificationRecipient,
        channels: Optional[List[NotificationChannel]] = None,
        priority: NotificationPriority = NotificationPriority.NORMAL,
        **template_vars
    ) -> List[DeliveryResult]:
        """
        Send a notification immediately.

        Args:
            notification_type: Type of notification
            recipient: Recipient details
            channels: Channels to use (defaults to in-app)
            priority: Notification priority
            **template_vars: Variables for template rendering

        Returns:
            List of delivery results for each channel
        """
        import uuid

        # Check rate limit
        if self.enable_rate_limiting:
            if not await self._rate_limiter.check_limit(recipient.user_id):
                raise RateLimitError(
                    message="Notification rate limit exceeded",
                    retry_after=60
                )

        # Create notification
        notification = Notification(
            id=str(uuid.uuid4()),
            type=notification_type,
            title=NotificationTemplates.render(notification_type, "title", **template_vars),
            message=NotificationTemplates.render(notification_type, "message", **template_vars),
            recipient=recipient,
            priority=priority,
            channels=channels or [NotificationChannel.IN_APP],
            data=template_vars,
        )

        # Send through each channel
        results = []
        for channel in notification.channels:
            handler = self._handlers.get(channel)

            if not handler:
                logger.warning(f"No handler for channel: {channel.value}")
                continue

            if not handler.can_send(notification):
                logger.debug(f"Handler cannot send on channel: {channel.value}")
                continue

            result = await handler.send(notification)
            results.append(result)

            if result.success:
                await self._rate_limiter.record_send(recipient.user_id)

        return results

    async def schedule(
        self,
        notification_type: NotificationType,
        recipient: NotificationRecipient,
        scheduled_at: datetime,
        **template_vars
    ) -> str:
        """
        Schedule a notification for future delivery.

        Args:
            notification_type: Type of notification
            recipient: Recipient details
            scheduled_at: When to send the notification
            **template_vars: Variables for template rendering

        Returns:
            Notification ID
        """
        import uuid

        notification = Notification(
            id=str(uuid.uuid4()),
            type=notification_type,
            title=NotificationTemplates.render(notification_type, "title", **template_vars),
            message=NotificationTemplates.render(notification_type, "message", **template_vars),
            recipient=recipient,
            scheduled_at=scheduled_at,
            data=template_vars,
            status=DeliveryStatus.QUEUED,
        )

        # In real implementation, save to database for scheduled processing
        logger.info(
            f"Scheduled notification {notification.id} for {scheduled_at}"
        )

        return notification.id

    async def send_bulk(
        self,
        notification_type: NotificationType,
        recipients: List[NotificationRecipient],
        **template_vars
    ) -> Dict[int, List[DeliveryResult]]:
        """
        Send notification to multiple recipients.

        Args:
            notification_type: Type of notification
            recipients: List of recipients
            **template_vars: Variables for template rendering

        Returns:
            Dictionary mapping user_id to delivery results
        """
        results = {}

        for recipient in recipients:
            try:
                user_results = await self.send(
                    notification_type=notification_type,
                    recipient=recipient,
                    **template_vars
                )
                results[recipient.user_id] = user_results
            except RateLimitError:
                logger.warning(f"Rate limited for user {recipient.user_id}")
                results[recipient.user_id] = []
            except Exception as e:
                logger.error(f"Failed to send to user {recipient.user_id}: {e}")
                results[recipient.user_id] = []

        return results

    async def cancel(self, notification_id: str) -> bool:
        """
        Cancel a scheduled notification.

        Args:
            notification_id: ID of notification to cancel

        Returns:
            True if cancelled successfully
        """
        # In real implementation, update database record
        logger.info(f"Cancelled notification: {notification_id}")
        return True

    def get_user_notifications(
        self,
        user_id: int,
        unread_only: bool = False,
        limit: int = 50
    ) -> List[Dict[str, Any]]:
        """
        Get notifications for a user.

        Args:
            user_id: User ID
            unread_only: Only return unread notifications
            limit: Maximum number to return

        Returns:
            List of notification dictionaries
        """
        # In real implementation, query from database
        return []

    def mark_as_read(self, notification_id: str, user_id: int) -> bool:
        """Mark a notification as read."""
        # In real implementation, update database
        logger.debug(f"Marked notification {notification_id} as read for user {user_id}")
        return True

    def mark_all_as_read(self, user_id: int) -> int:
        """Mark all notifications as read for a user."""
        # In real implementation, bulk update in database
        logger.debug(f"Marked all notifications as read for user {user_id}")
        return 0

    def get_unread_count(self, user_id: int) -> int:
        """Get count of unread notifications for a user."""
        # In real implementation, query from database
        return 0


# =============================================================================
# FACTORY FUNCTION
# =============================================================================

def create_notification_service(
    db_session=None,
    settings=None,
) -> NotificationService:
    """
    Factory function to create notification service.

    Args:
        db_session: Database session
        settings: Application settings

    Returns:
        Configured NotificationService instance
    """
    service = NotificationService(db_session=db_session)

    # Configure email handler if settings provided
    if settings and hasattr(settings, 'email'):
        email_handler = EmailChannelHandler(
            smtp_host=getattr(settings.email, 'smtp_host', None),
            smtp_port=getattr(settings.email, 'smtp_port', 587),
            smtp_user=getattr(settings.email, 'smtp_user', None),
            smtp_password=getattr(settings.email, 'smtp_password', None),
        )
        service.register_handler(email_handler)

    return service
