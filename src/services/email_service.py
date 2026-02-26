"""
Email Service - Gmail Integration Module

This module provides enterprise-grade email synchronization and management
functionality with Gmail API integration.

Features:
- OAuth2 authentication with Gmail
- Email fetching and parsing
- Attachment handling
- Rate limiting and retry logic
- Caching for improved performance

Author: Email Task Manager Team
Version: 2.0.0
"""

from typing import Optional, List, Dict, Any, Generator
from datetime import datetime, timedelta
from dataclasses import dataclass, field
from pathlib import Path
import base64
import json
import logging
import time
from functools import wraps
from email.utils import parsedate_to_datetime

from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build, Resource
from googleapiclient.errors import HttpError

from src.core.exceptions import (
    EmailConnectionError,
    EmailAuthenticationError,
    EmailSyncError,
    EmailParsingError,
    RateLimitError,
)
from src.core.logging_config import get_logger


# Logger instance
logger = get_logger(__name__)


# =============================================================================
# DATA CLASSES
# =============================================================================

@dataclass
class EmailAttachment:
    """Represents an email attachment."""
    filename: str
    mime_type: str
    size: int
    attachment_id: str
    data: Optional[bytes] = None


@dataclass
class EmailMessage:
    """Represents a parsed email message."""
    id: str
    thread_id: str
    subject: str
    sender: str
    sender_email: str
    recipients: List[str]
    date: datetime
    body_text: str
    body_html: Optional[str] = None
    snippet: Optional[str] = None
    labels: List[str] = field(default_factory=list)
    attachments: List[EmailAttachment] = field(default_factory=list)
    is_read: bool = True
    is_starred: bool = False
    raw_headers: Dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for serialization."""
        return {
            'id': self.id,
            'thread_id': self.thread_id,
            'subject': self.subject,
            'sender': self.sender,
            'sender_email': self.sender_email,
            'from': self.sender_email,  # Alias for compatibility
            'recipients': self.recipients,
            'date': self.date.isoformat() if self.date else None,
            'body': self.body_text,
            'body_html': self.body_html,
            'snippet': self.snippet,
            'labels': self.labels,
            'attachments_count': len(self.attachments),
            'is_read': self.is_read,
            'is_starred': self.is_starred,
        }


@dataclass
class SyncResult:
    """Result of email synchronization operation."""
    success: bool
    emails_fetched: int
    emails_processed: int
    errors: List[str] = field(default_factory=list)
    sync_time: float = 0.0
    last_sync_token: Optional[str] = None


# =============================================================================
# DECORATORS
# =============================================================================

def retry_with_backoff(
    max_retries: int = 3,
    base_delay: float = 1.0,
    max_delay: float = 30.0,
    exponential_base: float = 2.0
):
    """
    Decorator for retry logic with exponential backoff.

    Args:
        max_retries: Maximum number of retry attempts
        base_delay: Initial delay in seconds
        max_delay: Maximum delay between retries
        exponential_base: Base for exponential calculation
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            last_exception = None

            for attempt in range(max_retries + 1):
                try:
                    return func(*args, **kwargs)
                except HttpError as e:
                    last_exception = e

                    # Don't retry on client errors (4xx) except rate limits
                    if 400 <= e.resp.status < 500 and e.resp.status != 429:
                        raise

                    if attempt < max_retries:
                        delay = min(
                            base_delay * (exponential_base ** attempt),
                            max_delay
                        )
                        logger.warning(
                            f"Request failed (attempt {attempt + 1}/{max_retries + 1}), "
                            f"retrying in {delay:.2f}s: {e}"
                        )
                        time.sleep(delay)

                except Exception as e:
                    last_exception = e
                    if attempt < max_retries:
                        delay = min(
                            base_delay * (exponential_base ** attempt),
                            max_delay
                        )
                        logger.warning(
                            f"Request failed (attempt {attempt + 1}/{max_retries + 1}), "
                            f"retrying in {delay:.2f}s: {e}"
                        )
                        time.sleep(delay)

            raise last_exception
        return wrapper
    return decorator


# =============================================================================
# EMAIL SERVICE
# =============================================================================

class EmailService:
    """
    Enterprise Email Service for Gmail integration.

    Provides functionality for:
    - Gmail OAuth2 authentication
    - Email fetching and synchronization
    - Email parsing and content extraction
    - Attachment handling

    Example:
        >>> service = EmailService(credentials_path='credentials.json')
        >>> if service.authenticate():
        ...     emails = service.get_recent_emails(max_results=20)
        ...     for email in emails:
        ...         print(email.subject)
    """

    # Gmail API scopes
    SCOPES = [
        'https://www.googleapis.com/auth/gmail.readonly',
        'https://www.googleapis.com/auth/gmail.send',
        'https://www.googleapis.com/auth/gmail.modify',
    ]

    def __init__(
        self,
        credentials_path: Optional[Path] = None,
        token_path: Optional[Path] = None,
        credentials_json: Optional[str] = None,
        user_id: str = 'me'
    ):
        """
        Initialize the Email Service.

        Args:
            credentials_path: Path to OAuth2 credentials.json file
            token_path: Path to store/retrieve OAuth2 token
            credentials_json: JSON string containing OAuth2 credentials
            user_id: Gmail user ID (default: 'me' for authenticated user)
        """
        self.credentials_path = Path(credentials_path) if credentials_path else None
        self.token_path = Path(token_path) if token_path else None
        self.credentials_json = credentials_json
        self.user_id = user_id

        self._credentials: Optional[Credentials] = None
        self._service: Optional[Resource] = None

        logger.info(f"EmailService initialized for user: {user_id}")

    @property
    def is_authenticated(self) -> bool:
        """Check if the service is authenticated."""
        return (
            self._credentials is not None and
            self._credentials.valid and
            self._service is not None
        )

    def authenticate(self, force_refresh: bool = False) -> bool:
        """
        Authenticate with Gmail API.

        Args:
            force_refresh: Force token refresh even if valid

        Returns:
            bool: True if authentication successful

        Raises:
            EmailAuthenticationError: If authentication fails
        """
        try:
            # Try to load existing credentials from JSON string
            if self.credentials_json:
                try:
                    creds_data = json.loads(self.credentials_json)
                    self._credentials = Credentials.from_authorized_user_info(
                        creds_data, self.SCOPES
                    )
                except Exception as e:
                    logger.warning(f"Failed to load credentials from JSON: {e}")
                    self._credentials = None

            # Try to load from token file
            elif self.token_path and self.token_path.exists():
                try:
                    self._credentials = Credentials.from_authorized_user_file(
                        str(self.token_path), self.SCOPES
                    )
                except Exception as e:
                    logger.warning(f"Failed to load token file: {e}")
                    self._credentials = None

            # Refresh if needed
            if self._credentials:
                if self._credentials.expired and self._credentials.refresh_token:
                    logger.info("Refreshing expired credentials...")
                    self._credentials.refresh(Request())
                    self._save_credentials()
                elif force_refresh and self._credentials.refresh_token:
                    logger.info("Force refreshing credentials...")
                    self._credentials.refresh(Request())
                    self._save_credentials()

            # Run OAuth flow if no valid credentials
            if not self._credentials or not self._credentials.valid:
                if not self.credentials_path or not self.credentials_path.exists():
                    raise EmailAuthenticationError(
                        "No credentials file found. Please provide credentials.json"
                    )

                logger.info("Running OAuth2 flow...")
                flow = InstalledAppFlow.from_client_secrets_file(
                    str(self.credentials_path), self.SCOPES
                )
                self._credentials = flow.run_local_server(port=0)
                self._save_credentials()

            # Build the Gmail service
            self._service = build('gmail', 'v1', credentials=self._credentials)

            # Test the connection
            self._service.users().getProfile(userId=self.user_id).execute()

            logger.info("Gmail authentication successful")
            return True

        except HttpError as e:
            logger.error(f"Gmail API error during authentication: {e}")
            raise EmailAuthenticationError(
                f"Gmail API error: {e.reason}",
                details={'status_code': e.resp.status}
            )
        except Exception as e:
            logger.error(f"Authentication failed: {e}")
            raise EmailAuthenticationError(str(e))

    def _save_credentials(self) -> None:
        """Save credentials to token file if path is configured."""
        if self.token_path and self._credentials:
            try:
                self.token_path.parent.mkdir(parents=True, exist_ok=True)
                with open(self.token_path, 'w') as f:
                    f.write(self._credentials.to_json())
                logger.debug(f"Credentials saved to {self.token_path}")
            except Exception as e:
                logger.warning(f"Failed to save credentials: {e}")

    def get_credentials_json(self) -> Optional[str]:
        """Get credentials as JSON string for storage."""
        if self._credentials:
            return self._credentials.to_json()
        return None

    def _ensure_authenticated(self) -> None:
        """Ensure the service is authenticated before making requests."""
        if not self.is_authenticated:
            raise EmailAuthenticationError(
                "Not authenticated. Please call authenticate() first."
            )

    @retry_with_backoff(max_retries=3)
    def get_recent_emails(
        self,
        max_results: int = 50,
        days_back: int = 7,
        label_ids: Optional[List[str]] = None,
        include_attachments: bool = False
    ) -> List[EmailMessage]:
        """
        Get recent emails from Gmail.

        Args:
            max_results: Maximum number of emails to fetch
            days_back: Number of days to look back
            label_ids: Filter by label IDs (default: INBOX)
            include_attachments: Whether to download attachment data

        Returns:
            List of EmailMessage objects

        Raises:
            EmailSyncError: If email fetching fails
        """
        self._ensure_authenticated()

        try:
            # Build query
            after_date = datetime.now() - timedelta(days=days_back)
            query = f"after:{after_date.strftime('%Y/%m/%d')}"

            label_ids = label_ids or ['INBOX']

            logger.info(
                f"Fetching up to {max_results} emails from last {days_back} days"
            )

            # Get message list
            results = self._service.users().messages().list(
                userId=self.user_id,
                maxResults=max_results,
                labelIds=label_ids,
                q=query
            ).execute()

            messages = results.get('messages', [])
            logger.info(f"Found {len(messages)} messages")

            # Fetch full message details
            emails = []
            for msg_ref in messages:
                try:
                    email = self._get_message_details(
                        msg_ref['id'],
                        include_attachments=include_attachments
                    )
                    if email:
                        emails.append(email)
                except Exception as e:
                    logger.warning(f"Failed to parse message {msg_ref['id']}: {e}")

            return emails

        except HttpError as e:
            if e.resp.status == 429:
                raise RateLimitError(
                    "Gmail API rate limit exceeded",
                    retry_after=60,
                    details={'service': 'gmail'}
                )
            raise EmailSyncError(
                f"Failed to fetch emails: {e.reason}",
                details={'status_code': e.resp.status}
            )
        except Exception as e:
            raise EmailSyncError(f"Failed to fetch emails: {e}")

    def get_email_by_id(
        self,
        message_id: str,
        include_attachments: bool = True
    ) -> Optional[EmailMessage]:
        """
        Get a specific email by ID.

        Args:
            message_id: Gmail message ID
            include_attachments: Whether to download attachment data

        Returns:
            EmailMessage or None if not found
        """
        self._ensure_authenticated()

        try:
            return self._get_message_details(message_id, include_attachments)
        except HttpError as e:
            if e.resp.status == 404:
                return None
            raise EmailSyncError(f"Failed to fetch email: {e.reason}")

    @retry_with_backoff(max_retries=2)
    def _get_message_details(
        self,
        message_id: str,
        include_attachments: bool = False
    ) -> Optional[EmailMessage]:
        """
        Fetch and parse full message details.

        Args:
            message_id: Gmail message ID
            include_attachments: Whether to download attachment data

        Returns:
            Parsed EmailMessage or None
        """
        msg = self._service.users().messages().get(
            userId=self.user_id,
            id=message_id,
            format='full'
        ).execute()

        return self._parse_message(msg, include_attachments)

    def _parse_message(
        self,
        msg: Dict[str, Any],
        include_attachments: bool = False
    ) -> Optional[EmailMessage]:
        """
        Parse a raw Gmail message into EmailMessage object.

        Args:
            msg: Raw Gmail API message
            include_attachments: Whether to download attachment data

        Returns:
            Parsed EmailMessage or None
        """
        try:
            headers = {h['name']: h['value'] for h in msg['payload'].get('headers', [])}

            # Extract sender info
            from_header = headers.get('From', '')
            sender, sender_email = self._parse_email_address(from_header)

            # Parse recipients
            to_header = headers.get('To', '')
            recipients = self._parse_recipients(to_header)

            # Parse date
            date_str = headers.get('Date', '')
            try:
                date = parsedate_to_datetime(date_str)
            except Exception:
                date = datetime.now()

            # Extract body content
            body_text, body_html = self._extract_body(msg['payload'])

            # Extract attachments
            attachments = []
            if include_attachments:
                attachments = self._extract_attachments(msg['id'], msg['payload'])

            # Check labels
            labels = msg.get('labelIds', [])
            is_read = 'UNREAD' not in labels
            is_starred = 'STARRED' in labels

            return EmailMessage(
                id=msg['id'],
                thread_id=msg.get('threadId', msg['id']),
                subject=headers.get('Subject', '(No Subject)'),
                sender=sender,
                sender_email=sender_email,
                recipients=recipients,
                date=date,
                body_text=body_text,
                body_html=body_html,
                snippet=msg.get('snippet', ''),
                labels=labels,
                attachments=attachments,
                is_read=is_read,
                is_starred=is_starred,
                raw_headers=headers
            )

        except Exception as e:
            logger.error(f"Failed to parse message {msg.get('id')}: {e}")
            raise EmailParsingError(
                f"Failed to parse email: {e}",
                email_id=msg.get('id')
            )

    def _parse_email_address(self, address: str) -> tuple[str, str]:
        """Parse email address into name and email parts."""
        import re

        # Pattern: "Name <email@example.com>" or just "email@example.com"
        match = re.match(r'^(?:"?([^"<]*)"?\s*)?<?([^>]+)>?$', address.strip())

        if match:
            name = match.group(1) or ''
            email = match.group(2) or address
            return name.strip(), email.strip()

        return '', address.strip()

    def _parse_recipients(self, to_header: str) -> List[str]:
        """Parse recipient header into list of email addresses."""
        if not to_header:
            return []

        recipients = []
        for addr in to_header.split(','):
            _, email = self._parse_email_address(addr)
            if email:
                recipients.append(email)

        return recipients

    def _extract_body(self, payload: Dict[str, Any]) -> tuple[str, Optional[str]]:
        """
        Extract text and HTML body from message payload.

        Args:
            payload: Gmail message payload

        Returns:
            Tuple of (text_body, html_body)
        """
        body_text = ''
        body_html = None

        def process_part(part: Dict[str, Any]) -> None:
            nonlocal body_text, body_html

            mime_type = part.get('mimeType', '')
            body = part.get('body', {})

            if mime_type == 'text/plain':
                data = body.get('data', '')
                if data:
                    body_text = base64.urlsafe_b64decode(data).decode('utf-8', errors='replace')

            elif mime_type == 'text/html':
                data = body.get('data', '')
                if data:
                    body_html = base64.urlsafe_b64decode(data).decode('utf-8', errors='replace')

            elif mime_type.startswith('multipart/'):
                for sub_part in part.get('parts', []):
                    process_part(sub_part)

        process_part(payload)

        # If no text body but HTML exists, strip HTML tags for text version
        if not body_text and body_html:
            import re
            body_text = re.sub(r'<[^>]+>', '', body_html)
            body_text = body_text.strip()

        return body_text, body_html

    def _extract_attachments(
        self,
        message_id: str,
        payload: Dict[str, Any]
    ) -> List[EmailAttachment]:
        """
        Extract attachments from message payload.

        Args:
            message_id: Gmail message ID
            payload: Gmail message payload

        Returns:
            List of EmailAttachment objects
        """
        attachments = []

        def process_parts(parts: List[Dict[str, Any]]) -> None:
            for part in parts:
                filename = part.get('filename', '')

                if filename:
                    body = part.get('body', {})
                    attachment = EmailAttachment(
                        filename=filename,
                        mime_type=part.get('mimeType', 'application/octet-stream'),
                        size=body.get('size', 0),
                        attachment_id=body.get('attachmentId', ''),
                        data=None
                    )

                    # Optionally download attachment data
                    if attachment.attachment_id:
                        try:
                            att_data = self._service.users().messages().attachments().get(
                                userId=self.user_id,
                                messageId=message_id,
                                id=attachment.attachment_id
                            ).execute()

                            attachment.data = base64.urlsafe_b64decode(att_data['data'])
                        except Exception as e:
                            logger.warning(f"Failed to download attachment: {e}")

                    attachments.append(attachment)

                # Process nested parts
                if 'parts' in part:
                    process_parts(part['parts'])

        if 'parts' in payload:
            process_parts(payload['parts'])

        return attachments

    def search_emails(
        self,
        query: str,
        max_results: int = 50,
        include_attachments: bool = False
    ) -> List[EmailMessage]:
        """
        Search emails using Gmail search syntax.

        Args:
            query: Gmail search query (e.g., "from:user@example.com subject:important")
            max_results: Maximum number of results
            include_attachments: Whether to download attachment data

        Returns:
            List of matching EmailMessage objects
        """
        self._ensure_authenticated()

        try:
            results = self._service.users().messages().list(
                userId=self.user_id,
                maxResults=max_results,
                q=query
            ).execute()

            messages = results.get('messages', [])

            emails = []
            for msg_ref in messages:
                try:
                    email = self._get_message_details(
                        msg_ref['id'],
                        include_attachments=include_attachments
                    )
                    if email:
                        emails.append(email)
                except Exception as e:
                    logger.warning(f"Failed to parse message {msg_ref['id']}: {e}")

            return emails

        except HttpError as e:
            raise EmailSyncError(f"Search failed: {e.reason}")

    def mark_as_read(self, message_id: str) -> bool:
        """Mark an email as read."""
        self._ensure_authenticated()

        try:
            self._service.users().messages().modify(
                userId=self.user_id,
                id=message_id,
                body={'removeLabelIds': ['UNREAD']}
            ).execute()
            return True
        except HttpError as e:
            logger.error(f"Failed to mark message as read: {e}")
            return False

    def get_profile(self) -> Dict[str, Any]:
        """Get the authenticated user's profile."""
        self._ensure_authenticated()

        profile = self._service.users().getProfile(userId=self.user_id).execute()
        return {
            'email': profile.get('emailAddress'),
            'messages_total': profile.get('messagesTotal'),
            'threads_total': profile.get('threadsTotal'),
            'history_id': profile.get('historyId')
        }

    def disconnect(self) -> None:
        """Disconnect and clear credentials."""
        self._credentials = None
        self._service = None

        if self.token_path and self.token_path.exists():
            try:
                self.token_path.unlink()
                logger.info("Token file deleted")
            except Exception as e:
                logger.warning(f"Failed to delete token file: {e}")

        logger.info("Email service disconnected")
