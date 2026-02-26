"""
Unit tests for Redis-based rate limiting middleware.

Tests cover:
- Rate limit enforcement
- Sliding window algorithm
- Redis integration
- Error handling
- Decorator functionality
"""

import time
import pytest
from unittest.mock import Mock, patch, MagicMock
from datetime import datetime

# Import the rate limiting module
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

from src.middleware.rate_limit import (
    RateLimitConfig,
    RateLimiter,
    rate_limit,
    get_rate_limiter,
    reset_rate_limit,
    REDIS_AVAILABLE
)


# Skip all tests if Redis is not available
pytestmark = pytest.mark.skipif(
    not REDIS_AVAILABLE,
    reason="Redis not installed"
)


@pytest.fixture
def redis_mock():
    """Mock Redis client for testing."""
    with patch('src.middleware.rate_limit.redis.Redis') as mock_redis:
        mock_client = MagicMock()
        mock_redis.return_value = mock_client
        
        # Mock Redis methods
        mock_client.ping.return_value = True
        mock_client.pipeline.return_value = mock_client
        mock_client.execute.return_value = [None, 0]  # [zremrangebyscore result, zcard result]
        mock_client.zadd.return_value = 1
        mock_client.expire.return_value = True
        mock_client.zrange.return_value = []
        mock_client.delete.return_value = 1
        
        yield mock_client


@pytest.fixture
def rate_limit_config():
    """Default rate limit configuration for testing."""
    return RateLimitConfig(
        max_requests=10,
        window=60,
        redis_host="localhost",
        redis_port=6379,
        redis_db=0
    )


class TestRateLimitConfig:
    """Test RateLimitConfig dataclass."""
    
    def test_default_config(self):
        """Test default configuration values."""
        config = RateLimitConfig()
        assert config.max_requests == 60
        assert config.window == 60
        assert config.redis_host == "localhost"
        assert config.redis_port == 6379
        assert config.redis_db == 0
        assert config.key_prefix == "rate_limit"
        assert config.use_user_id is True
    
    def test_custom_config(self):
        """Test custom configuration values."""
        config = RateLimitConfig(
            max_requests=100,
            window=120,
            redis_host="redis.example.com",
            redis_port=6380,
            redis_db=1,
            key_prefix="custom_prefix"
        )
        assert config.max_requests == 100
        assert config.window == 120
        assert config.redis_host == "redis.example.com"
        assert config.redis_port == 6380
        assert config.redis_db == 1
        assert config.key_prefix == "custom_prefix"
    
    def test_invalid_max_requests(self):
        """Test validation of max_requests."""
        with pytest.raises(ValueError, match="max_requests must be positive"):
            RateLimitConfig(max_requests=0)
        
        with pytest.raises(ValueError, match="max_requests must be positive"):
            RateLimitConfig(max_requests=-1)
    
    def test_invalid_window(self):
        """Test validation of window."""
        with pytest.raises(ValueError, match="window must be positive"):
            RateLimitConfig(window=0)
        
        with pytest.raises(ValueError, match="window must be positive"):
            RateLimitConfig(window=-1)


class TestRateLimiter:
    """Test RateLimiter class."""
    
    def test_initialization(self, rate_limit_config, redis_mock):
        """Test rate limiter initialization."""
        limiter = RateLimiter(rate_limit_config)
        assert limiter.config == rate_limit_config
        assert limiter._redis_client is None
    
    def test_redis_client_lazy_initialization(self, rate_limit_config, redis_mock):
        """Test lazy initialization of Redis client."""
        limiter = RateLimiter(rate_limit_config)
        assert limiter._redis_client is None
        
        # Access redis_client property
        client = limiter.redis_client
        assert client is not None
        redis_mock.ping.assert_called_once()
    
    def test_get_rate_limit_key(self, rate_limit_config, redis_mock):
        """Test rate limit key generation."""
        limiter = RateLimiter(rate_limit_config)
        
        # Without endpoint
        key = limiter._get_rate_limit_key("user123")
        assert key == "rate_limit:user123"
        
        # With endpoint
        key = limiter._get_rate_limit_key("user123", "get_tasks")
        assert key == "rate_limit:user123:get_tasks"
    
    def test_is_allowed_under_limit(self, rate_limit_config, redis_mock):
        """Test request allowed when under rate limit."""
        limiter = RateLimiter(rate_limit_config)
        
        # Mock Redis to return 5 current requests (under limit of 10)
        redis_mock.execute.return_value = [None, 5]
        
        is_allowed, rate_info = limiter.is_allowed("user123")
        
        assert is_allowed is True
        assert rate_info["limit"] == 10
        assert rate_info["remaining"] == 4  # 10 - 5 - 1 (current request)
        assert "reset" in rate_info
        assert "window" in rate_info
    
    def test_is_allowed_at_limit(self, rate_limit_config, redis_mock):
        """Test request denied when at rate limit."""
        limiter = RateLimiter(rate_limit_config)
        
        # Mock Redis to return 10 current requests (at limit)
        redis_mock.execute.return_value = [None, 10]
        redis_mock.zrange.return_value = [(str(time.time() - 30), time.time() - 30)]
        
        is_allowed, rate_info = limiter.is_allowed("user123")
        
        assert is_allowed is False
        assert rate_info["limit"] == 10
        assert rate_info["remaining"] == 0
        assert "retry_after" in rate_info
    
    def test_is_allowed_over_limit(self, rate_limit_config, redis_mock):
        """Test request denied when over rate limit."""
        limiter = RateLimiter(rate_limit_config)
        
        # Mock Redis to return 15 current requests (over limit)
        redis_mock.execute.return_value = [None, 15]
        redis_mock.zrange.return_value = [(str(time.time() - 30), time.time() - 30)]
        
        is_allowed, rate_info = limiter.is_allowed("user123")
        
        assert is_allowed is False
        assert rate_info["remaining"] == 0
    
    def test_is_allowed_with_endpoint(self, rate_limit_config, redis_mock):
        """Test rate limiting with endpoint-specific limits."""
        limiter = RateLimiter(rate_limit_config)
        
        redis_mock.execute.return_value = [None, 3]
        
        is_allowed, rate_info = limiter.is_allowed("user123", "get_tasks")
        
        assert is_allowed is True
        # Verify correct key was used
        calls = redis_mock.zremrangebyscore.call_args_list
        if calls:
            key_used = calls[0][0][0]
            assert "get_tasks" in key_used
    
    def test_is_allowed_redis_error(self, rate_limit_config, redis_mock):
        """Test handling of Redis errors (fail open)."""
        limiter = RateLimiter(rate_limit_config)
        
        # Mock Redis to raise an error
        import redis as redis_module
        redis_mock.execute.side_effect = redis_module.RedisError("Connection failed")
        
        is_allowed, rate_info = limiter.is_allowed("user123")
        
        # Should fail open (allow request)
        assert is_allowed is True
        assert "error" in rate_info
        assert rate_info["error"] == "rate_limiter_unavailable"
    
    def test_reset(self, rate_limit_config, redis_mock):
        """Test resetting rate limit for an identifier."""
        limiter = RateLimiter(rate_limit_config)
        
        result = limiter.reset("user123")
        
        assert result is True
        redis_mock.delete.assert_called_once()
    
    def test_reset_with_endpoint(self, rate_limit_config, redis_mock):
        """Test resetting rate limit for specific endpoint."""
        limiter = RateLimiter(rate_limit_config)
        
        result = limiter.reset("user123", "get_tasks")
        
        assert result is True
        # Verify correct key was deleted
        call_args = redis_mock.delete.call_args[0][0]
        assert "get_tasks" in call_args
    
    def test_reset_redis_error(self, rate_limit_config, redis_mock):
        """Test reset handling of Redis errors."""
        limiter = RateLimiter(rate_limit_config)
        
        import redis as redis_module
        redis_mock.delete.side_effect = redis_module.RedisError("Connection failed")
        
        result = limiter.reset("user123")
        
        assert result is False


class TestRateLimitDecorator:
    """Test rate_limit decorator."""
    
    @pytest.mark.asyncio
    async def test_decorator_async_function(self, redis_mock):
        """Test decorator with async function (FastAPI)."""
        from fastapi import Request
        
        # Mock request
        mock_request = Mock(spec=Request)
        mock_request.client = Mock()
        mock_request.client.host = "192.168.1.1"
        mock_request.state = Mock()
        
        # Mock Redis to allow request
        redis_mock.execute.return_value = [None, 0]
        
        @rate_limit(max_requests=10, window=60)
        async def test_endpoint(request: Request):
            return {"message": "success"}
        
        result = await test_endpoint(mock_request)
        
        assert result["message"] == "success"
    
    @pytest.mark.asyncio
    async def test_decorator_rate_limit_exceeded(self, redis_mock):
        """Test decorator when rate limit is exceeded."""
        from fastapi import Request
        from fastapi.responses import JSONResponse
        
        # Mock request
        mock_request = Mock(spec=Request)
        mock_request.client = Mock()
        mock_request.client.host = "192.168.1.1"
        mock_request.state = Mock()
        
        # Mock Redis to deny request (over limit)
        redis_mock.execute.return_value = [None, 10]
        redis_mock.zrange.return_value = [(str(time.time() - 30), time.time() - 30)]
        
        @rate_limit(max_requests=10, window=60)
        async def test_endpoint(request: Request):
            return {"message": "success"}
        
        result = await test_endpoint(mock_request)
        
        assert isinstance(result, JSONResponse)
        assert result.status_code == 429
    
    def test_decorator_sync_function(self, redis_mock):
        """Test decorator with sync function (Flask)."""
        from flask import Flask, request
        
        app = Flask(__name__)
        
        # Mock Redis to allow request
        redis_mock.execute.return_value = [None, 0]
        
        with app.test_request_context('/test', environ_base={'REMOTE_ADDR': '192.168.1.1'}):
            @rate_limit(max_requests=10, window=60)
            def test_endpoint():
                return {"message": "success"}
            
            result = test_endpoint()
            
            assert result["message"] == "success"
    
    @pytest.mark.asyncio
    async def test_decorator_with_user_id(self, redis_mock):
        """Test decorator using user_id instead of IP."""
        from fastapi import Request
        
        # Mock request with user
        mock_request = Mock(spec=Request)
        mock_request.client = Mock()
        mock_request.client.host = "192.168.1.1"
        mock_request.state = Mock()
        mock_request.state.user = Mock()
        mock_request.state.user.id = "user123"
        
        # Mock Redis to allow request
        redis_mock.execute.return_value = [None, 0]
        
        @rate_limit(max_requests=10, window=60, use_user_id=True)
        async def test_endpoint(request: Request):
            return {"message": "success"}
        
        result = await test_endpoint(mock_request)
        
        assert result["message"] == "success"


class TestHelperFunctions:
    """Test helper functions."""
    
    def test_get_rate_limiter(self, redis_mock):
        """Test get_rate_limiter function."""
        config = RateLimitConfig(max_requests=100, window=120)
        limiter = get_rate_limiter(config)
        
        assert limiter is not None
        assert limiter.config.max_requests == 100
        assert limiter.config.window == 120
    
    def test_reset_rate_limit_function(self, redis_mock):
        """Test reset_rate_limit helper function."""
        result = reset_rate_limit("user123")
        
        assert result is True


class TestEdgeCases:
    """Test edge cases and error conditions."""
    
    def test_rate_limiter_without_redis(self):
        """Test rate limiter initialization without Redis installed."""
        with patch('src.middleware.rate_limit.REDIS_AVAILABLE', False):
            config = RateLimitConfig()
            
            with pytest.raises(RuntimeError, match="Redis is not installed"):
                RateLimiter(config)
    
    def test_sliding_window_accuracy(self, rate_limit_config, redis_mock):
        """Test sliding window removes old requests correctly."""
        limiter = RateLimiter(rate_limit_config)
        
        # Simulate requests at different times
        now = time.time()
        
        # Mock Redis to show old requests are removed
        redis_mock.execute.return_value = [None, 5]
        
        is_allowed, rate_info = limiter.is_allowed("user123")
        
        # Verify zremrangebyscore was called to remove old entries
        assert redis_mock.zremrangebyscore.called
    
    def test_concurrent_requests(self, rate_limit_config, redis_mock):
        """Test handling of concurrent requests."""
        limiter = RateLimiter(rate_limit_config)
        
        # Mock Redis for multiple concurrent requests
        redis_mock.execute.return_value = [None, 8]
        
        # Simulate multiple requests
        results = []
        for i in range(3):
            is_allowed, rate_info = limiter.is_allowed("user123")
            results.append(is_allowed)
        
        # At least some requests should be allowed
        assert any(results)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
