"""
AI Service for Email Task Analysis

This module provides a unified interface for AI-powered task analysis
with support for multiple AI providers including OpenAI and Google Gemini.

Features:
- Multi-provider support (OpenAI, Gemini, Azure)
- Automatic fallback between providers
- Rate limiting and retry logic
- Structured task extraction from emails
- Caching for repeated queries

Author: Email Task Manager Team
Version: 2.0.0
"""

from abc import ABC, abstractmethod
from typing import Optional, List, Dict, Any, Union
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
import json
import re
import asyncio
from functools import lru_cache

from src.core.logging_config import get_logger
from src.core.exceptions import (
    AIServiceError,
    AIConnectionError,
    AIRateLimitError,
    AIResponseParsingError,
    AIConfigurationError,
)

logger = get_logger(__name__)


# =============================================================================
# ENUMS AND DATA CLASSES
# =============================================================================

class AIProvider(str, Enum):
    """Supported AI providers."""
    OPENAI = "openai"
    GEMINI = "gemini"
    AZURE = "azure"
    LOCAL = "local"


class TaskPriority(str, Enum):
    """Task priority levels."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class TaskCategory(str, Enum):
    """Task categories."""
    GENERAL = "general"
    MEETING = "meeting"
    INVOICE = "invoice"
    DEVELOPMENT = "development"
    REVIEW = "review"
    TEST = "test"
    DOCUMENTATION = "documentation"
    SUPPORT = "support"


@dataclass
class ExtractedTask:
    """Represents a task extracted from email content."""
    title: str
    description: Optional[str] = None
    priority: TaskPriority = TaskPriority.MEDIUM
    category: TaskCategory = TaskCategory.GENERAL
    due_date: Optional[datetime] = None
    action_items: List[str] = field(default_factory=list)
    tags: List[str] = field(default_factory=list)
    estimated_hours: Optional[float] = None
    confidence_score: float = 0.0

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for database storage."""
        return {
            "title": self.title,
            "description": self.description,
            "priority": self.priority.value,
            "category": self.category.value,
            "due_date": self.due_date.isoformat() if self.due_date else None,
            "action_items": self.action_items,
            "tags": self.tags,
            "estimated_hours": self.estimated_hours,
            "confidence_score": self.confidence_score,
        }


@dataclass
class EmailContent:
    """Represents email content for analysis."""
    subject: str
    body: str
    sender: str
    sender_email: str
    received_at: datetime
    attachments: List[str] = field(default_factory=list)

    def to_prompt_text(self) -> str:
        """Format email content for AI prompt."""
        return f"""
Subject: {self.subject}
From: {self.sender} <{self.sender_email}>
Date: {self.received_at.strftime('%Y-%m-%d %H:%M')}
Attachments: {', '.join(self.attachments) if self.attachments else 'None'}

Body:
{self.body[:3000]}  # Limit body length
"""


@dataclass
class AIResponse:
    """Wrapper for AI provider responses."""
    tasks: List[ExtractedTask]
    raw_response: str
    provider: AIProvider
    tokens_used: int = 0
    processing_time: float = 0.0
    cached: bool = False


# =============================================================================
# ABSTRACT BASE PROVIDER
# =============================================================================

class BaseAIProvider(ABC):
    """Abstract base class for AI providers."""

    def __init__(
        self,
        api_key: str,
        model: str,
        max_tokens: int = 2000,
        temperature: float = 0.3,
        max_retries: int = 3,
        retry_delay: float = 1.0,
    ):
        self.api_key = api_key
        self.model = model
        self.max_tokens = max_tokens
        self.temperature = temperature
        self.max_retries = max_retries
        self.retry_delay = retry_delay
        self._validate_config()

    @abstractmethod
    def _validate_config(self) -> None:
        """Validate provider configuration."""
        pass

    @abstractmethod
    async def analyze_email(self, email: EmailContent) -> AIResponse:
        """Analyze email and extract tasks."""
        pass

    @abstractmethod
    async def parse_free_text(self, text: str) -> List[ExtractedTask]:
        """Parse free-form text into tasks."""
        pass

    @property
    @abstractmethod
    def provider_name(self) -> AIProvider:
        """Return the provider enum."""
        pass

    def _get_system_prompt(self) -> str:
        """Get the system prompt for task extraction."""
        return """You are an expert task extraction assistant. Your job is to analyze emails and extract actionable tasks.

For each email, identify:
1. Main tasks that need to be done
2. Priority level (low, medium, high, urgent)
3. Category (general, meeting, invoice, development, review, test, documentation, support)
4. Due dates if mentioned
5. Action items
6. Relevant tags

Respond ONLY with a valid JSON array of tasks. Each task should have:
{
  "title": "Brief task title (max 100 chars)",
  "description": "Detailed description",
  "priority": "low|medium|high|urgent",
  "category": "general|meeting|invoice|development|review|test|documentation|support",
  "due_date": "YYYY-MM-DD or null",
  "action_items": ["item1", "item2"],
  "tags": ["tag1", "tag2"],
  "estimated_hours": number or null,
  "confidence_score": 0.0-1.0
}

If no actionable tasks are found, return an empty array: []
Do not include any explanation, only the JSON array."""

    def _parse_response(self, response_text: str) -> List[ExtractedTask]:
        """Parse AI response into ExtractedTask objects."""
        try:
            # Try to extract JSON from response
            json_match = re.search(r'\[.*\]', response_text, re.DOTALL)
            if not json_match:
                logger.warning(f"No JSON array found in response: {response_text[:200]}")
                return []

            tasks_data = json.loads(json_match.group())

            tasks = []
            for task_dict in tasks_data:
                try:
                    # Parse due_date
                    due_date = None
                    if task_dict.get("due_date"):
                        try:
                            due_date = datetime.strptime(task_dict["due_date"], "%Y-%m-%d")
                        except ValueError:
                            pass

                    # Parse priority
                    priority_str = task_dict.get("priority", "medium").lower()
                    priority = TaskPriority(priority_str) if priority_str in [p.value for p in TaskPriority] else TaskPriority.MEDIUM

                    # Parse category
                    category_str = task_dict.get("category", "general").lower()
                    category = TaskCategory(category_str) if category_str in [c.value for c in TaskCategory] else TaskCategory.GENERAL

                    task = ExtractedTask(
                        title=task_dict.get("title", "Untitled Task")[:500],
                        description=task_dict.get("description"),
                        priority=priority,
                        category=category,
                        due_date=due_date,
                        action_items=task_dict.get("action_items", []),
                        tags=task_dict.get("tags", []),
                        estimated_hours=task_dict.get("estimated_hours"),
                        confidence_score=float(task_dict.get("confidence_score", 0.5)),
                    )
                    tasks.append(task)
                except Exception as e:
                    logger.warning(f"Failed to parse individual task: {e}")
                    continue

            return tasks

        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse JSON response: {e}")
            raise AIResponseParsingError(
                message="Failed to parse AI response",
                details={"error": str(e), "response_preview": response_text[:500]}
            )

    async def _retry_with_backoff(self, func, *args, **kwargs):
        """Execute function with exponential backoff retry."""
        last_exception = None

        for attempt in range(self.max_retries):
            try:
                return await func(*args, **kwargs)
            except AIRateLimitError as e:
                last_exception = e
                wait_time = e.details.get("retry_after_seconds", self.retry_delay * (2 ** attempt))
                logger.warning(f"Rate limited, waiting {wait_time}s before retry {attempt + 1}/{self.max_retries}")
                await asyncio.sleep(wait_time)
            except AIServiceError as e:
                last_exception = e
                wait_time = self.retry_delay * (2 ** attempt)
                logger.warning(f"AI service error, waiting {wait_time}s before retry {attempt + 1}/{self.max_retries}")
                await asyncio.sleep(wait_time)

        raise last_exception or AIServiceError("Max retries exceeded")


# =============================================================================
# OPENAI PROVIDER
# =============================================================================

class OpenAIProvider(BaseAIProvider):
    """OpenAI GPT provider implementation."""

    def __init__(
        self,
        api_key: str,
        model: str = "gpt-4",
        **kwargs
    ):
        super().__init__(api_key, model, **kwargs)
        self._client = None

    @property
    def provider_name(self) -> AIProvider:
        return AIProvider.OPENAI

    def _validate_config(self) -> None:
        if not self.api_key or not self.api_key.startswith("sk-"):
            raise AIConfigurationError(
                message="Invalid OpenAI API key",
                missing_config="OPENAI_API_KEY"
            )

    def _get_client(self):
        """Get or create OpenAI client."""
        if self._client is None:
            try:
                from openai import AsyncOpenAI
                self._client = AsyncOpenAI(api_key=self.api_key)
            except ImportError:
                raise AIConfigurationError(
                    message="OpenAI package not installed",
                    missing_config="openai"
                )
        return self._client

    async def analyze_email(self, email: EmailContent) -> AIResponse:
        """Analyze email using OpenAI."""
        import time
        start_time = time.perf_counter()

        async def _call_api():
            client = self._get_client()

            try:
                response = await client.chat.completions.create(
                    model=self.model,
                    messages=[
                        {"role": "system", "content": self._get_system_prompt()},
                        {"role": "user", "content": f"Extract tasks from this email:\n\n{email.to_prompt_text()}"}
                    ],
                    max_tokens=self.max_tokens,
                    temperature=self.temperature,
                )

                return response

            except Exception as e:
                error_str = str(e).lower()
                if "rate limit" in error_str:
                    raise AIRateLimitError(
                        provider="OpenAI",
                        retry_after=60,
                        details={"error": str(e)}
                    )
                raise AIConnectionError(
                    provider="OpenAI",
                    message=f"API call failed: {str(e)}"
                )

        response = await self._retry_with_backoff(_call_api)

        raw_content = response.choices[0].message.content
        tasks = self._parse_response(raw_content)

        processing_time = time.perf_counter() - start_time

        return AIResponse(
            tasks=tasks,
            raw_response=raw_content,
            provider=self.provider_name,
            tokens_used=response.usage.total_tokens if response.usage else 0,
            processing_time=processing_time,
        )

    async def parse_free_text(self, text: str) -> List[ExtractedTask]:
        """Parse free-form text into tasks using OpenAI."""
        async def _call_api():
            client = self._get_client()

            response = await client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": self._get_system_prompt()},
                    {"role": "user", "content": f"Extract tasks from this text:\n\n{text}"}
                ],
                max_tokens=self.max_tokens,
                temperature=self.temperature,
            )

            return response

        response = await self._retry_with_backoff(_call_api)
        return self._parse_response(response.choices[0].message.content)


# =============================================================================
# GEMINI PROVIDER
# =============================================================================

class GeminiProvider(BaseAIProvider):
    """Google Gemini provider implementation."""

    def __init__(
        self,
        api_key: str,
        model: str = "gemini-pro",
        **kwargs
    ):
        super().__init__(api_key, model, **kwargs)
        self._model = None

    @property
    def provider_name(self) -> AIProvider:
        return AIProvider.GEMINI

    def _validate_config(self) -> None:
        if not self.api_key:
            raise AIConfigurationError(
                message="Gemini API key is required",
                missing_config="GEMINI_API_KEY"
            )

    def _get_model(self):
        """Get or create Gemini model."""
        if self._model is None:
            try:
                import google.generativeai as genai
                genai.configure(api_key=self.api_key)
                self._model = genai.GenerativeModel(self.model)
            except ImportError:
                raise AIConfigurationError(
                    message="Google Generative AI package not installed",
                    missing_config="google-generativeai"
                )
        return self._model

    async def analyze_email(self, email: EmailContent) -> AIResponse:
        """Analyze email using Gemini."""
        import time
        start_time = time.perf_counter()

        async def _call_api():
            model = self._get_model()

            prompt = f"""{self._get_system_prompt()}

Extract tasks from this email:

{email.to_prompt_text()}"""

            try:
                response = await asyncio.to_thread(
                    model.generate_content,
                    prompt
                )
                return response

            except Exception as e:
                error_str = str(e).lower()
                if "quota" in error_str or "rate" in error_str:
                    raise AIRateLimitError(
                        provider="Gemini",
                        retry_after=60,
                        details={"error": str(e)}
                    )
                raise AIConnectionError(
                    provider="Gemini",
                    message=f"API call failed: {str(e)}"
                )

        response = await self._retry_with_backoff(_call_api)

        raw_content = response.text
        tasks = self._parse_response(raw_content)

        processing_time = time.perf_counter() - start_time

        return AIResponse(
            tasks=tasks,
            raw_response=raw_content,
            provider=self.provider_name,
            tokens_used=0,  # Gemini doesn't return token count
            processing_time=processing_time,
        )

    async def parse_free_text(self, text: str) -> List[ExtractedTask]:
        """Parse free-form text into tasks using Gemini."""
        async def _call_api():
            model = self._get_model()

            prompt = f"""{self._get_system_prompt()}

Extract tasks from this text:

{text}"""

            response = await asyncio.to_thread(
                model.generate_content,
                prompt
            )
            return response

        response = await self._retry_with_backoff(_call_api)
        return self._parse_response(response.text)


# =============================================================================
# RULE-BASED FALLBACK PROVIDER
# =============================================================================

class RuleBasedProvider(BaseAIProvider):
    """Rule-based task extraction as fallback when AI is unavailable."""

    def __init__(self, **kwargs):
        # No API key needed
        self.api_key = ""
        self.model = "rules"
        self.max_tokens = 0
        self.temperature = 0
        self.max_retries = 1
        self.retry_delay = 0

    @property
    def provider_name(self) -> AIProvider:
        return AIProvider.LOCAL

    def _validate_config(self) -> None:
        pass  # No configuration needed

    async def analyze_email(self, email: EmailContent) -> AIResponse:
        """Analyze email using rule-based extraction."""
        import time
        start_time = time.perf_counter()

        tasks = self._extract_tasks(email)

        processing_time = time.perf_counter() - start_time

        return AIResponse(
            tasks=tasks,
            raw_response="Rule-based extraction",
            provider=self.provider_name,
            tokens_used=0,
            processing_time=processing_time,
        )

    async def parse_free_text(self, text: str) -> List[ExtractedTask]:
        """Parse free-form text using rules."""
        email = EmailContent(
            subject="Manual Task",
            body=text,
            sender="User",
            sender_email="user@local",
            received_at=datetime.now(),
        )
        return self._extract_tasks(email)

    def _extract_tasks(self, email: EmailContent) -> List[ExtractedTask]:
        """Extract tasks using pattern matching."""
        tasks = []
        text = f"{email.subject}\n{email.body}".lower()

        # Priority patterns
        priority = TaskPriority.MEDIUM
        if any(word in text for word in ["urgent", "asap", "immediately", "critical"]):
            priority = TaskPriority.URGENT
        elif any(word in text for word in ["important", "priority", "soon"]):
            priority = TaskPriority.HIGH
        elif any(word in text for word in ["when possible", "low priority", "eventually"]):
            priority = TaskPriority.LOW

        # Category detection
        category = TaskCategory.GENERAL
        if any(word in text for word in ["meeting", "call", "discuss", "schedule"]):
            category = TaskCategory.MEETING
        elif any(word in text for word in ["invoice", "payment", "bill", "pay"]):
            category = TaskCategory.INVOICE
        elif any(word in text for word in ["bug", "fix", "develop", "code", "implement"]):
            category = TaskCategory.DEVELOPMENT
        elif any(word in text for word in ["review", "approve", "check", "verify"]):
            category = TaskCategory.REVIEW
        elif any(word in text for word in ["test", "testing", "qa"]):
            category = TaskCategory.TEST

        # Due date extraction
        due_date = self._extract_due_date(text)

        # Create task from email
        if email.subject.strip():
            task = ExtractedTask(
                title=email.subject[:500],
                description=email.body[:1000] if email.body else None,
                priority=priority,
                category=category,
                due_date=due_date,
                tags=self._extract_tags(text),
                confidence_score=0.5,
            )
            tasks.append(task)

        return tasks

    def _extract_due_date(self, text: str) -> Optional[datetime]:
        """Extract due date from text."""
        now = datetime.now()

        # Pattern matching for dates
        patterns = [
            (r"by\s+tomorrow", now + timedelta(days=1)),
            (r"due\s+tomorrow", now + timedelta(days=1)),
            (r"by\s+end\s+of\s+day", now.replace(hour=17, minute=0)),
            (r"by\s+end\s+of\s+week", now + timedelta(days=(4 - now.weekday()) % 7)),
            (r"next\s+week", now + timedelta(days=7)),
            (r"next\s+month", now + timedelta(days=30)),
        ]

        for pattern, date in patterns:
            if re.search(pattern, text):
                return date

        # Try to find explicit dates
        date_pattern = r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})"
        match = re.search(date_pattern, text)
        if match:
            try:
                day, month, year = map(int, match.groups())
                if year < 100:
                    year += 2000
                return datetime(year, month, day)
            except ValueError:
                pass

        return None

    def _extract_tags(self, text: str) -> List[str]:
        """Extract tags from text."""
        tags = []

        # Common project/topic indicators
        tag_patterns = [
            r"#(\w+)",  # Hashtags
            r"\[(\w+)\]",  # Bracketed tags
            r"project[:\s]+(\w+)",  # Project names
        ]

        for pattern in tag_patterns:
            matches = re.findall(pattern, text)
            tags.extend(matches)

        return list(set(tags))[:5]  # Limit to 5 unique tags


# =============================================================================
# AI SERVICE (MAIN INTERFACE)
# =============================================================================

class AIService:
    """
    Unified AI service with multi-provider support.

    Features:
    - Automatic provider selection
    - Fallback to rule-based extraction
    - Response caching
    - Rate limiting

    Usage:
        service = AIService(
            openai_api_key="sk-...",
            gemini_api_key="...",
            default_provider="openai"
        )

        response = await service.analyze_email(email_content)
        for task in response.tasks:
            print(task.title)
    """

    def __init__(
        self,
        openai_api_key: Optional[str] = None,
        gemini_api_key: Optional[str] = None,
        azure_api_key: Optional[str] = None,
        azure_endpoint: Optional[str] = None,
        default_provider: str = "openai",
        enable_fallback: bool = True,
        cache_responses: bool = True,
    ):
        self.default_provider = AIProvider(default_provider) if default_provider else None
        self.enable_fallback = enable_fallback
        self.cache_responses = cache_responses

        self._providers: Dict[AIProvider, BaseAIProvider] = {}
        self._response_cache: Dict[str, AIResponse] = {}

        # Initialize available providers
        if openai_api_key:
            try:
                self._providers[AIProvider.OPENAI] = OpenAIProvider(api_key=openai_api_key)
                logger.info("OpenAI provider initialized")
            except AIConfigurationError as e:
                logger.warning(f"Failed to initialize OpenAI: {e}")

        if gemini_api_key:
            try:
                self._providers[AIProvider.GEMINI] = GeminiProvider(api_key=gemini_api_key)
                logger.info("Gemini provider initialized")
            except AIConfigurationError as e:
                logger.warning(f"Failed to initialize Gemini: {e}")

        # Always add rule-based as fallback
        self._providers[AIProvider.LOCAL] = RuleBasedProvider()

        # Set default provider
        if not self.default_provider or self.default_provider not in self._providers:
            self.default_provider = self._get_best_available_provider()

    def _get_best_available_provider(self) -> AIProvider:
        """Get the best available provider."""
        priority = [AIProvider.OPENAI, AIProvider.GEMINI, AIProvider.AZURE, AIProvider.LOCAL]

        for provider in priority:
            if provider in self._providers:
                return provider

        return AIProvider.LOCAL

    def _get_cache_key(self, content: str) -> str:
        """Generate cache key for content."""
        import hashlib
        return hashlib.md5(content.encode()).hexdigest()

    @property
    def available_providers(self) -> List[AIProvider]:
        """Get list of available providers."""
        return list(self._providers.keys())

    @property
    def is_ai_available(self) -> bool:
        """Check if any AI provider (not rule-based) is available."""
        return any(
            p != AIProvider.LOCAL
            for p in self._providers.keys()
        )

    async def analyze_email(
        self,
        email: EmailContent,
        provider: Optional[AIProvider] = None,
    ) -> AIResponse:
        """
        Analyze email and extract tasks.

        Args:
            email: Email content to analyze
            provider: Specific provider to use (optional)

        Returns:
            AIResponse with extracted tasks
        """
        # Check cache
        if self.cache_responses:
            cache_key = self._get_cache_key(email.to_prompt_text())
            if cache_key in self._response_cache:
                cached = self._response_cache[cache_key]
                logger.debug(f"Returning cached response for email: {email.subject[:50]}")
                return AIResponse(
                    tasks=cached.tasks,
                    raw_response=cached.raw_response,
                    provider=cached.provider,
                    tokens_used=cached.tokens_used,
                    processing_time=0,
                    cached=True,
                )

        # Get provider to use
        target_provider = provider or self.default_provider

        # Try to analyze with fallback
        providers_to_try = [target_provider]
        if self.enable_fallback:
            providers_to_try.extend([
                p for p in self._providers.keys()
                if p != target_provider and p != AIProvider.LOCAL
            ])
            providers_to_try.append(AIProvider.LOCAL)

        last_error = None
        for prov in providers_to_try:
            if prov not in self._providers:
                continue

            try:
                logger.info(f"Analyzing email with {prov.value} provider")
                response = await self._providers[prov].analyze_email(email)

                # Cache successful response
                if self.cache_responses:
                    self._response_cache[cache_key] = response

                return response

            except AIServiceError as e:
                logger.warning(f"Provider {prov.value} failed: {e}")
                last_error = e
                continue

        # If all providers failed, raise the last error
        raise last_error or AIServiceError("All AI providers failed")

    async def parse_free_text(
        self,
        text: str,
        provider: Optional[AIProvider] = None,
    ) -> List[ExtractedTask]:
        """
        Parse free-form text into tasks.

        Args:
            text: Text to parse
            provider: Specific provider to use (optional)

        Returns:
            List of extracted tasks
        """
        target_provider = provider or self.default_provider

        if target_provider in self._providers:
            try:
                return await self._providers[target_provider].parse_free_text(text)
            except AIServiceError as e:
                logger.warning(f"Provider {target_provider.value} failed: {e}")
                if self.enable_fallback:
                    return await self._providers[AIProvider.LOCAL].parse_free_text(text)
                raise

        return await self._providers[AIProvider.LOCAL].parse_free_text(text)

    def clear_cache(self) -> None:
        """Clear the response cache."""
        self._response_cache.clear()
        logger.info("AI response cache cleared")

    def get_provider_info(self) -> Dict[str, Any]:
        """Get information about available providers."""
        return {
            "default_provider": self.default_provider.value,
            "available_providers": [p.value for p in self.available_providers],
            "ai_available": self.is_ai_available,
            "cache_enabled": self.cache_responses,
            "fallback_enabled": self.enable_fallback,
            "cache_size": len(self._response_cache),
        }


# =============================================================================
# FACTORY FUNCTION
# =============================================================================

def create_ai_service(settings) -> AIService:
    """
    Factory function to create AI service from settings.

    Args:
        settings: Application settings object

    Returns:
        Configured AIService instance
    """
    openai_key = None
    gemini_key = None

    if settings.ai.openai_api_key:
        openai_key = settings.ai.openai_api_key.get_secret_value()

    if settings.ai.gemini_api_key:
        gemini_key = settings.ai.gemini_api_key.get_secret_value()

    return AIService(
        openai_api_key=openai_key,
        gemini_api_key=gemini_key,
        default_provider=settings.ai.provider,
        enable_fallback=True,
        cache_responses=True,
    )
