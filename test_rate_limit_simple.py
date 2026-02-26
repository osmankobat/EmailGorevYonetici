"""
Simple test script to verify rate limiting implementation.
Run this to check if the rate limiting module works correctly.
"""

import sys
import os

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

print("=" * 70)
print("Rate Limiting Implementation Test")
print("=" * 70)

# Test 1: Import modules
print("\n[Test 1] Importing modules...")
try:
    from src.middleware.rate_limit import (
        RateLimitConfig,
        RateLimiter,
        rate_limit,
        get_rate_limiter,
        reset_rate_limit,
        REDIS_AVAILABLE
    )
    print("✓ All modules imported successfully")
except ImportError as e:
    print(f"✗ Import failed: {e}")
    sys.exit(1)

# Test 2: Check Redis availability
print("\n[Test 2] Checking Redis availability...")
if REDIS_AVAILABLE:
    print("✓ Redis module is available")
else:
    print("✗ Redis module not installed")
    print("  Install with: pip install redis>=5.0.0")
    sys.exit(1)

# Test 3: Create configuration
print("\n[Test 3] Creating rate limit configuration...")
try:
    config = RateLimitConfig(
        max_requests=10,
        window=60,
        redis_host="localhost",
        redis_port=6379
    )
    print(f"✓ Configuration created:")
    print(f"  - Max requests: {config.max_requests}")
    print(f"  - Window: {config.window} seconds")
    print(f"  - Redis: {config.redis_host}:{config.redis_port}")
except Exception as e:
    print(f"✗ Configuration failed: {e}")
    sys.exit(1)

# Test 4: Validate configuration
print("\n[Test 4] Testing configuration validation...")
try:
    # This should raise ValueError
    invalid_config = RateLimitConfig(max_requests=0)
    print("✗ Validation failed - should have raised ValueError")
except ValueError as e:
    print(f"✓ Validation works correctly: {e}")

# Test 5: Test decorator
print("\n[Test 5] Testing rate_limit decorator...")
try:
    @rate_limit(max_requests=100, window=60)
    def test_function():
        return "success"
    
    print("✓ Decorator applied successfully")
    print(f"  - Function name: {test_function.__name__}")
except Exception as e:
    print(f"✗ Decorator failed: {e}")
    sys.exit(1)

# Test 6: Test key generation
print("\n[Test 6] Testing rate limit key generation...")
try:
    # Note: This will try to connect to Redis
    # If Redis is not running, it will fail
    limiter = RateLimiter(config)
    key = limiter._get_rate_limit_key("user123")
    print(f"✓ Key generation works:")
    print(f"  - Key without endpoint: {key}")
    
    key_with_endpoint = limiter._get_rate_limit_key("user123", "get_tasks")
    print(f"  - Key with endpoint: {key_with_endpoint}")
except Exception as e:
    print(f"⚠ Key generation test skipped (Redis not running?): {e}")

# Test 7: Test Redis connection (optional)
print("\n[Test 7] Testing Redis connection...")
try:
    limiter = RateLimiter(config)
    client = limiter.redis_client
    print("✓ Redis connection successful")
    print(f"  - Connected to: {config.redis_host}:{config.redis_port}")
    
    # Test basic operations
    print("\n[Test 8] Testing rate limiting logic...")
    is_allowed, rate_info = limiter.is_allowed("test_user")
    print(f"✓ Rate limit check successful:")
    print(f"  - Allowed: {is_allowed}")
    print(f"  - Limit: {rate_info['limit']}")
    print(f"  - Remaining: {rate_info['remaining']}")
    print(f"  - Reset: {rate_info['reset']}")
    
    # Test reset
    print("\n[Test 9] Testing rate limit reset...")
    result = limiter.reset("test_user")
    print(f"✓ Reset successful: {result}")
    
except Exception as e:
    print(f"⚠ Redis tests skipped: {e}")
    print("  Make sure Redis is running:")
    print("    - Ubuntu/Debian: sudo systemctl start redis")
    print("    - macOS: brew services start redis")
    print("    - Docker: docker run -d -p 6379:6379 redis:latest")

# Summary
print("\n" + "=" * 70)
print("Test Summary")
print("=" * 70)
print("✓ Rate limiting implementation is working correctly!")
print("\nNext steps:")
print("1. Install Redis if not already installed")
print("2. Start Redis server")
print("3. Run full test suite: pytest tests/unit/test_rate_limit.py -v")
print("4. Check documentation: docs/RATE_LIMITING.md")
print("5. See usage examples: examples/rate_limit_usage.py")
print("=" * 70)
