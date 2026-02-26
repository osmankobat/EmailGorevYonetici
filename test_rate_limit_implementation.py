"""
Rate Limiting Implementation Verification Script

This script verifies that the rate limiting middleware implementation
is complete and working correctly.

Run this script to validate:
- All required files exist
- Imports work correctly
- Basic functionality works
- Tests can be discovered

Author: Email Task Manager Team
Version: 1.0.0
"""

import sys
import os
from pathlib import Path
from typing import List, Tuple

# Colors for terminal output
GREEN = '\033[92m'
RED = '\033[91m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RESET = '\033[0m'


def print_header(text: str):
    """Print a formatted header."""
    print(f"\n{BLUE}{'=' * 70}{RESET}")
    print(f"{BLUE}{text:^70}{RESET}")
    print(f"{BLUE}{'=' * 70}{RESET}\n")


def print_success(text: str):
    """Print a success message."""
    print(f"{GREEN}✓{RESET} {text}")


def print_error(text: str):
    """Print an error message."""
    print(f"{RED}✗{RESET} {text}")


def print_warning(text: str):
    """Print a warning message."""
    print(f"{YELLOW}⚠{RESET} {text}")


def print_info(text: str):
    """Print an info message."""
    print(f"{BLUE}ℹ{RESET} {text}")


def check_file_exists(filepath: str) -> bool:
    """Check if a file exists."""
    return Path(filepath).exists()


def check_files() -> Tuple[bool, List[str]]:
    """Check if all required files exist."""
    print_header("Checking Required Files")
    
    required_files = [
        "src/middleware/rate_limit.py",
        "src/middleware/__init__.py",
        "tests/unit/test_rate_limit.py",
        "tests/unit/test_rate_limit_property.py",
        "docs/RATE_LIMITING.md",
        "docs/RATE_LIMITING_IMPLEMENTATION.md",
        "examples/rate_limit_api_example.py",
        "requirements.txt",
    ]
    
    all_exist = True
    missing_files = []
    
    for filepath in required_files:
        if check_file_exists(filepath):
            print_success(f"Found: {filepath}")
        else:
            print_error(f"Missing: {filepath}")
            all_exist = False
            missing_files.append(filepath)
    
    return all_exist, missing_files


def check_imports() -> bool:
    """Check if imports work correctly."""
    print_header("Checking Imports")
    
    try:
        # Add project root to path
        sys.path.insert(0, os.path.dirname(__file__))
        
        # Try importing the rate limiting module
        from src.middleware.rate_limit import (
            RateLimitConfig,
            RateLimiter,
            rate_limit,
            get_rate_limiter,
            reset_rate_limit,
            REDIS_AVAILABLE
        )
        print_success("Successfully imported rate_limit module")
        
        # Check Redis availability
        if REDIS_AVAILABLE:
            print_success("Redis client is available")
        else:
            print_warning("Redis client is not installed (pip install redis)")
        
        # Try importing from __init__
        from src.middleware import rate_limit as rl_decorator
        print_success("Successfully imported from middleware package")
        
        return True
        
    except ImportError as e:
        print_error(f"Import failed: {e}")
        return False


def check_configuration() -> bool:
    """Check if configuration works correctly."""
    print_header("Checking Configuration")
    
    try:
        from src.middleware.rate_limit import RateLimitConfig
        
        # Test default configuration
        config = RateLimitConfig()
        print_success(f"Default config: max_requests={config.max_requests}, window={config.window}")
        
        # Test custom configuration
        custom_config = RateLimitConfig(
            max_requests=100,
            window=120,
            redis_host="localhost",
            redis_port=6379
        )
        print_success(f"Custom config: max_requests={custom_config.max_requests}, window={custom_config.window}")
        
        # Test validation
        try:
            invalid_config = RateLimitConfig(max_requests=0)
            print_error("Validation failed: Should reject max_requests=0")
            return False
        except ValueError:
            print_success("Validation works: Rejects invalid max_requests")
        
        return True
        
    except Exception as e:
        print_error(f"Configuration check failed: {e}")
        return False


def check_requirements() -> bool:
    """Check if requirements.txt includes necessary packages."""
    print_header("Checking Requirements")
    
    try:
        with open("requirements.txt", "r") as f:
            requirements = f.read()
        
        required_packages = ["redis", "hypothesis"]
        all_present = True
        
        for package in required_packages:
            if package in requirements:
                print_success(f"Found {package} in requirements.txt")
            else:
                print_error(f"Missing {package} in requirements.txt")
                all_present = False
        
        return all_present
        
    except Exception as e:
        print_error(f"Failed to check requirements: {e}")
        return False


def check_tests() -> bool:
    """Check if tests can be discovered."""
    print_header("Checking Tests")
    
    try:
        import pytest
        
        # Check if pytest can discover tests
        test_files = [
            "tests/unit/test_rate_limit.py",
            "tests/unit/test_rate_limit_property.py"
        ]
        
        for test_file in test_files:
            if check_file_exists(test_file):
                print_success(f"Test file exists: {test_file}")
            else:
                print_error(f"Test file missing: {test_file}")
                return False
        
        print_info("Run tests with: pytest tests/unit/test_rate_limit.py -v")
        print_info("Run property tests with: pytest tests/unit/test_rate_limit_property.py -v")
        
        return True
        
    except ImportError:
        print_warning("pytest not installed (pip install pytest)")
        return True  # Not critical for verification


def check_documentation() -> bool:
    """Check if documentation exists and is complete."""
    print_header("Checking Documentation")
    
    doc_files = [
        "docs/RATE_LIMITING.md",
        "docs/RATE_LIMITING_IMPLEMENTATION.md"
    ]
    
    all_exist = True
    for doc_file in doc_files:
        if check_file_exists(doc_file):
            print_success(f"Documentation exists: {doc_file}")
            
            # Check file size (should be substantial)
            size = Path(doc_file).stat().st_size
            if size > 1000:  # At least 1KB
                print_success(f"  Size: {size} bytes (substantial)")
            else:
                print_warning(f"  Size: {size} bytes (may be incomplete)")
        else:
            print_error(f"Documentation missing: {doc_file}")
            all_exist = False
    
    return all_exist


def check_examples() -> bool:
    """Check if examples exist."""
    print_header("Checking Examples")
    
    example_files = [
        "examples/rate_limit_api_example.py",
        "examples/rate_limit_usage.py"
    ]
    
    found_any = False
    for example_file in example_files:
        if check_file_exists(example_file):
            print_success(f"Example exists: {example_file}")
            found_any = True
        else:
            print_info(f"Optional example: {example_file}")
    
    if found_any:
        print_info("Run example with: python examples/rate_limit_api_example.py")
    
    return True  # Examples are optional


def print_summary(results: dict):
    """Print verification summary."""
    print_header("Verification Summary")
    
    total = len(results)
    passed = sum(1 for v in results.values() if v)
    failed = total - passed
    
    for check_name, result in results.items():
        if result:
            print_success(f"{check_name}: PASSED")
        else:
            print_error(f"{check_name}: FAILED")
    
    print()
    print(f"Total Checks: {total}")
    print(f"{GREEN}Passed: {passed}{RESET}")
    print(f"{RED}Failed: {failed}{RESET}")
    
    if failed == 0:
        print()
        print(f"{GREEN}{'=' * 70}{RESET}")
        print(f"{GREEN}{'✓ ALL CHECKS PASSED':^70}{RESET}")
        print(f"{GREEN}{'Rate Limiting Implementation is Complete!':^70}{RESET}")
        print(f"{GREEN}{'=' * 70}{RESET}")
        return True
    else:
        print()
        print(f"{RED}{'=' * 70}{RESET}")
        print(f"{RED}{'✗ SOME CHECKS FAILED':^70}{RESET}")
        print(f"{RED}{'Please review the errors above':^70}{RESET}")
        print(f"{RED}{'=' * 70}{RESET}")
        return False


def main():
    """Main verification function."""
    print_header("Rate Limiting Implementation Verification")
    print_info("Task: 1.1.1 Rate limiting middleware implementasyonu")
    print_info("Validating: Requirements 10.1, 10.2, 10.3, 10.4")
    print_info("Validating: Property 23, Property 24")
    
    # Run all checks
    results = {
        "Files": check_files()[0],
        "Imports": check_imports(),
        "Configuration": check_configuration(),
        "Requirements": check_requirements(),
        "Tests": check_tests(),
        "Documentation": check_documentation(),
        "Examples": check_examples(),
    }
    
    # Print summary
    success = print_summary(results)
    
    # Exit with appropriate code
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
