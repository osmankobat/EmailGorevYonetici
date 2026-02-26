"""
Property-Based Tests for Rate Limiting Middleware

This module implements property-based tests for the rate limiting middleware
to validate Property 23: Rate Limiting Enforcement from the design document.

**Validates: Requirements 10.1, 10.2, 10.3**

Property 23: Rate Limiting Enforcement
For any user or IP, when the maximum number of requests within the time window
is exceeded, the system SHALL return a 429 (Too Many Requests) error.

Author: Email Task Manager Team
Version: 1.0.0
"""

import time
import pytest
from unittest.mock import Mock, patch, MagicMock
from hypothesis import given, strategies as st, assume, settings, Phase
from hypothesis import HealthCheck

# Import the rate limiting module
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

from src.middleware.rate_limit import (
    RateLimitConfig,
    RateLimiter,
    rate_limit,
    REDIS_AVAILABLE
)


# Skip all tests if Redis is not available
pytestmark = pytest.mark.skipif(
    not REDIS_AVAILABLE,
    reason="Redis not installed"
)


# Hypothesis strategies for generating test data
user_ids = st.text(
    alphabet=st.characters(whitelist_categories=('Lu', 'Ll', 'Nd')),
    min_size=1,
    max_size=20
)

ip_addresses = st.from_regex(
    r'^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$',
    fullmatch=True
)

identifiers = st.one_of(user_ids, ip_addresses)

max_requests_strategy = st.integers(min_value=1, max_value=100)
window_strategy = st.integers(min_value=1, max_value=300)
request_counts = st.integers(min_value=0, max_value=200)


@pytest.fixture
def redis_mock():
    """Mock Redis client for property-based testing."""
    with patch('src.middleware.rate_limit.redis.Redis') as mock_redis:
        mock_client = MagicMock()
        mock_redis.return_value = mock_client
        
        # Mock Redis methods
        mock_client.ping.return_value = True
        mock_client.pipeline.return_value = mock_client
        mock_client.zadd.return_value = 1
        mock_client.expire.return_value = True
        mock_client.zrange.return_value = []
        mock_client.delete.return_value = 1
        
        yield mock_client


class TestProperty23RateLimitingEnforcement:
    """
    Property-Based Tests for Property 23: Rate Limiting Enforcement
    
    **Validates: Requirements 10.1, 10.2, 10.3**
    
    Property 23: For any user or IP, when the maximum number of requests
    within the time window is exceeded, the system SHALL return a 429
    (Too Many Requests) error.
    """
    
    @given(
        identifier=identifiers,
        max_requests=max_requests_strategy,
        window=window_strategy,
        current_requests=request_counts
    )
    @settings(
        max_examples=100,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture]
    )
    def test_rate_limit_enforcement_property(
        self,
        redis_mock,
        identifier,
        max_requests,
        window,
        current_requests
    ):
        """
        **Validates: Requirements 10.1, 10.2, 10.3**
        
        Property 23: Rate Limiting Enforcement
        
        For any identifier (user_id or IP), max_requests limit, time window,
        and current request count:
        
        - If current_requests < max_requests: Request MUST be allowed
        - If current_requests >= max_requests: Request MUST be denied with 429
        
        This property ensures that rate limiting is consistently enforced
        across all possible configurations and request patterns.
        """
        # Arrange: Create rate limiter with given configuration
        config = RateLimitConfig(
            max_requests=max_requests,
            window=window
        )
        limiter = RateLimiter(config)
        
        # Mock Redis to return the current request count
        redis_mock.execute.return_value = [None, current_requests]
        
        # Mock zrange for retry_after calculation when over limit
        if current_requests >= max_requests:
            redis_mock.zrange.return_value = [
                (str(time.time() - window + 10), time.time() - window + 10)
            ]
        
        # Act: Check if request is allowed
        is_allowed, rate_info = limiter.is_allowed(identifier)
        
        # Assert: Verify property holds
        if current_requests < max_requests:
            # Property: Request MUST be allowed when under limit
            assert is_allowed is True, (
                f"Request should be allowed when current_requests ({current_requests}) "
                f"< max_requests ({max_requests})"
            )
            assert rate_info["limit"] == max_requests
            assert rate_info["remaining"] >= 0
            assert "reset" in rate_info
            assert "window" in rate_info
        else:
            # Property: Request MUST be denied when at or over limit
            assert is_allowed is False, (
                f"Request should be denied when current_requests ({current_requests}) "
                f">= max_requests ({max_requests})"
            )
            assert rate_info["limit"] == max_requests
            assert rate_info["remaining"] == 0
            assert "retry_after" in rate_info
            assert rate_info["retry_after"] > 0
    
    @given(
        identifier=identifiers,
        max_requests=st.integers(min_value=5, max_value=20),
        window=st.integers(min_value=10, max_value=60)
    )
    @settings(
        max_examples=50,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture]
    )
    def test_rate_limit_boundary_property(
        self,
        redis_mock,
        identifier,
        max_requests,
        window
    ):
        """
        **Validates: Requirements 10.1, 10.2**
        
        Property: Rate limit boundary enforcement
        
        For any identifier and configuration, the (max_requests)th request
        should be allowed, but the (max_requests + 1)th request should be denied.
        
        This tests the exact boundary condition of rate limiting.
        """
        # Arrange
        config = RateLimitConfig(
            max_requests=max_requests,
            window=window
        )
        limiter = RateLimiter(config)
        
        # Test at boundary (max_requests - 1)
        redis_mock.execute.return_value = [None, max_requests - 1]
        is_allowed_at_boundary, _ = limiter.is_allowed(identifier)
        
        # Test over boundary (max_requests)
        redis_mock.execute.return_value = [None, max_requests]
        redis_mock.zrange.return_value = [
            (str(time.time() - window + 10), time.time() - window + 10)
        ]
        is_allowed_over_boundary, rate_info = limiter.is_allowed(identifier)
        
        # Assert: Boundary property
        assert is_allowed_at_boundary is True, (
            f"Request at boundary (count={max_requests - 1}) should be allowed"
        )
        assert is_allowed_over_boundary is False, (
            f"Request over boundary (count={max_requests}) should be denied"
        )
        assert "retry_after" in rate_info
    
    @given(
        identifier=identifiers,
        max_requests=max_requests_strategy,
        window=window_strategy
    )
    @settings(
        max_examples=50,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture]
    )
    def test_rate_limit_info_consistency_property(
        self,
        redis_mock,
        identifier,
        max_requests,
        window
    ):
        """
        **Validates: Requirements 10.1, 10.4**
        
        Property: Rate limit information consistency
        
        For any request (allowed or denied), the rate limit information
        returned MUST be consistent and contain all required fields.
        
        Required fields:
        - limit: The maximum requests allowed
        - remaining: Requests remaining in window
        - reset: Unix timestamp when window resets
        - window: Time window in seconds
        - retry_after: (only when denied) Seconds to wait before retry
        """
        # Arrange
        config = RateLimitConfig(
            max_requests=max_requests,
            window=window
        )
        limiter = RateLimiter(config)
        
        # Test with request under limit
        redis_mock.execute.return_value = [None, 0]
        is_allowed, rate_info = limiter.is_allowed(identifier)
        
        # Assert: Required fields present
        assert "limit" in rate_info
        assert "remaining" in rate_info
        assert "reset" in rate_info
        assert "window" in rate_info
        
        # Assert: Values are consistent
        assert rate_info["limit"] == max_requests
        assert rate_info["window"] == window
        assert rate_info["remaining"] >= 0
        assert rate_info["remaining"] <= max_requests
        assert rate_info["reset"] > time.time()
        
        # Test with request over limit
        redis_mock.execute.return_value = [None, max_requests]
        redis_mock.zrange.return_value = [
            (str(time.time() - window + 10), time.time() - window + 10)
        ]
        is_allowed_denied, rate_info_denied = limiter.is_allowed(identifier)
        
        # Assert: Denied request has retry_after
        if not is_allowed_denied:
            assert "retry_after" in rate_info_denied
            assert rate_info_denied["retry_after"] > 0
            assert rate_info_denied["remaining"] == 0
    
    @given(
        identifier1=identifiers,
        identifier2=identifiers,
        max_requests=st.integers(min_value=5, max_value=20),
        window=st.integers(min_value=10, max_value=60)
    )
    @settings(
        max_examples=50,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture]
    )
    def test_rate_limit_isolation_property(
        self,
        redis_mock,
        identifier1,
        identifier2,
        max_requests,
        window
    ):
        """
        **Validates: Requirements 10.1, 10.2**
        
        Property: Rate limit isolation
        
        For any two different identifiers, their rate limits MUST be
        independent. Requests from one identifier should not affect
        the rate limit of another identifier.
        """
        # Assume identifiers are different
        assume(identifier1 != identifier2)
        
        # Arrange
        config = RateLimitConfig(
            max_requests=max_requests,
            window=window
        )
        limiter = RateLimiter(config)
        
        # Identifier 1: At limit
        redis_mock.execute.return_value = [None, max_requests]
        redis_mock.zrange.return_value = [
            (str(time.time() - window + 10), time.time() - window + 10)
        ]
        is_allowed_1, _ = limiter.is_allowed(identifier1)
        
        # Identifier 2: Under limit
        redis_mock.execute.return_value = [None, 0]
        is_allowed_2, _ = limiter.is_allowed(identifier2)
        
        # Assert: Isolation property
        # Identifier 1 should be denied (at limit)
        assert is_allowed_1 is False, (
            f"Identifier 1 at limit should be denied"
        )
        
        # Identifier 2 should be allowed (under limit)
        assert is_allowed_2 is True, (
            f"Identifier 2 under limit should be allowed, "
            f"independent of identifier 1's rate limit"
        )
    
    @given(
        identifier=identifiers,
        max_requests=st.integers(min_value=5, max_value=20),
        window=st.integers(min_value=10, max_value=60),
        endpoint1=st.text(min_size=1, max_size=20),
        endpoint2=st.text(min_size=1, max_size=20)
    )
    @settings(
        max_examples=50,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture]
    )
    def test_endpoint_specific_rate_limit_property(
        self,
        redis_mock,
        identifier,
        max_requests,
        window,
        endpoint1,
        endpoint2
    ):
        """
        **Validates: Requirements 10.1, 10.2**
        
        Property: Endpoint-specific rate limit isolation
        
        For any identifier and two different endpoints, their rate limits
        MUST be independent when endpoint_specific is enabled.
        """
        # Assume endpoints are different
        assume(endpoint1 != endpoint2)
        
        # Arrange
        config = RateLimitConfig(
            max_requests=max_requests,
            window=window
        )
        limiter = RateLimiter(config)
        
        # Endpoint 1: At limit
        redis_mock.execute.return_value = [None, max_requests]
        redis_mock.zrange.return_value = [
            (str(time.time() - window + 10), time.time() - window + 10)
        ]
        is_allowed_ep1, _ = limiter.is_allowed(identifier, endpoint1)
        
        # Endpoint 2: Under limit
        redis_mock.execute.return_value = [None, 0]
        is_allowed_ep2, _ = limiter.is_allowed(identifier, endpoint2)
        
        # Assert: Endpoint isolation property
        assert is_allowed_ep1 is False, (
            f"Endpoint 1 at limit should be denied"
        )
        assert is_allowed_ep2 is True, (
            f"Endpoint 2 under limit should be allowed, "
            f"independent of endpoint 1's rate limit"
        )
    
    @given(
        identifier=identifiers,
        max_requests=st.integers(min_value=1, max_value=50),
        window=st.integers(min_value=1, max_value=100)
    )
    @settings(
        max_examples=50,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture]
    )
    def test_rate_limit_reset_property(
        self,
        redis_mock,
        identifier,
        max_requests,
        window
    ):
        """
        **Validates: Requirements 10.1, 10.2**
        
        Property: Rate limit reset functionality
        
        For any identifier and configuration, after resetting the rate limit,
        the next request MUST be allowed regardless of previous state.
        """
        # Arrange
        config = RateLimitConfig(
            max_requests=max_requests,
            window=window
        )
        limiter = RateLimiter(config)
        
        # Simulate being at limit
        redis_mock.execute.return_value = [None, max_requests]
        redis_mock.zrange.return_value = [
            (str(time.time() - window + 10), time.time() - window + 10)
        ]
        is_allowed_before, _ = limiter.is_allowed(identifier)
        
        # Reset rate limit
        reset_success = limiter.reset(identifier)
        
        # After reset, simulate being under limit
        redis_mock.execute.return_value = [None, 0]
        is_allowed_after, _ = limiter.is_allowed(identifier)
        
        # Assert: Reset property
        assert reset_success is True, "Reset should succeed"
        assert is_allowed_before is False, "Should be denied before reset"
        assert is_allowed_after is True, (
            "Should be allowed after reset, regardless of previous state"
        )
    
    @given(
        identifier=identifiers,
        max_requests=st.integers(min_value=10, max_value=50),
        window=st.integers(min_value=10, max_value=60),
        request_sequence=st.lists(
            st.booleans(),
            min_size=5,
            max_size=100
        )
    )
    @settings(
        max_examples=30,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture]
    )
    def test_rate_limit_monotonic_property(
        self,
        redis_mock,
        identifier,
        max_requests,
        window,
        request_sequence
    ):
        """
        **Validates: Requirements 10.1, 10.2**
        
        Property: Rate limit monotonic decrease
        
        For any sequence of allowed requests, the "remaining" count MUST
        monotonically decrease (or stay the same) until the limit is reached.
        
        Once the limit is reached, all subsequent requests MUST be denied
        until the window resets.
        """
        # Arrange
        config = RateLimitConfig(
            max_requests=max_requests,
            window=window
        )
        limiter = RateLimiter(config)
        
        # Simulate a sequence of requests
        current_count = 0
        previous_remaining = max_requests
        limit_reached = False
        
        for _ in request_sequence:
            if current_count < max_requests:
                # Under limit
                redis_mock.execute.return_value = [None, current_count]
                is_allowed, rate_info = limiter.is_allowed(identifier)
                
                # Assert: Should be allowed
                assert is_allowed is True
                
                # Assert: Remaining should decrease or stay same
                assert rate_info["remaining"] <= previous_remaining, (
                    f"Remaining count should monotonically decrease: "
                    f"{rate_info['remaining']} > {previous_remaining}"
                )
                
                previous_remaining = rate_info["remaining"]
                current_count += 1
            else:
                # At or over limit
                if not limit_reached:
                    limit_reached = True
                
                redis_mock.execute.return_value = [None, max_requests]
                redis_mock.zrange.return_value = [
                    (str(time.time() - window + 10), time.time() - window + 10)
                ]
                is_allowed, rate_info = limiter.is_allowed(identifier)
                
                # Assert: Should be denied
                assert is_allowed is False, (
                    "All requests after limit should be denied"
                )
                assert rate_info["remaining"] == 0


class TestProperty24RateLimitHeaders:
    """
    Property-Based Tests for Property 24: Rate Limit Header Presence
    
    **Validates: Requirements 10.4**
    
    Property 24: For any API response, X-RateLimit-Limit, X-RateLimit-Remaining,
    and X-RateLimit-Reset headers MUST be present.
    """
    
    @given(
        identifier=identifiers,
        max_requests=max_requests_strategy,
        window=window_strategy,
        current_requests=request_counts
    )
    @settings(
        max_examples=50,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture]
    )
    def test_rate_limit_headers_property(
        self,
        redis_mock,
        identifier,
        max_requests,
        window,
        current_requests
    ):
        """
        **Validates: Requirements 10.4**
        
        Property 24: Rate Limit Header Presence
        
        For any request (allowed or denied), the rate limit information
        MUST include all required header values that can be set in the response.
        
        Required header values:
        - limit: For X-RateLimit-Limit header
        - remaining: For X-RateLimit-Remaining header
        - reset: For X-RateLimit-Reset header
        """
        # Arrange
        config = RateLimitConfig(
            max_requests=max_requests,
            window=window
        )
        limiter = RateLimiter(config)
        
        # Mock Redis
        redis_mock.execute.return_value = [None, current_requests]
        if current_requests >= max_requests:
            redis_mock.zrange.return_value = [
                (str(time.time() - window + 10), time.time() - window + 10)
            ]
        
        # Act
        is_allowed, rate_info = limiter.is_allowed(identifier)
        
        # Assert: All required header values present
        assert "limit" in rate_info, "limit must be present for X-RateLimit-Limit"
        assert "remaining" in rate_info, "remaining must be present for X-RateLimit-Remaining"
        assert "reset" in rate_info, "reset must be present for X-RateLimit-Reset"
        
        # Assert: Header values are valid
        assert isinstance(rate_info["limit"], int)
        assert isinstance(rate_info["remaining"], int)
        assert isinstance(rate_info["reset"], (int, float))
        
        assert rate_info["limit"] > 0
        assert rate_info["remaining"] >= 0
        assert rate_info["reset"] > 0


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--hypothesis-show-statistics"])
