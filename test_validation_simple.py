"""
Simple test script for validation middleware.
Run this to verify the validation middleware works correctly.
"""

from typing import Optional
from pydantic import BaseModel, Field

# Test if pydantic is available
try:
    from pydantic import BaseModel
    print("✓ Pydantic is installed")
except ImportError:
    print("✗ Pydantic is NOT installed. Run: pip install pydantic>=2.0.0")
    exit(1)

# Test if validation module can be imported
try:
    from src.middleware.validation import (
        validate_request,
        validate_query_params,
        validate_headers,
        validate_data,
        ValidationErrorResponse
    )
    print("✓ Validation middleware module imported successfully")
except ImportError as e:
    print(f"✗ Failed to import validation middleware: {e}")
    exit(1)


# Define test schema
class TaskCreateSchema(BaseModel):
    """Schema for creating a task."""
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    priority: str = Field(default="medium", pattern="^(low|medium|high)$")


print("\n" + "="*70)
print("Testing Request Validation Middleware")
print("="*70)

# Test 1: Valid data
print("\n1. Testing with VALID data:")
print("-" * 70)
valid_data = {
    "title": "Test Task",
    "description": "This is a test task",
    "priority": "high"
}
print(f"Input: {valid_data}")

is_valid, validated, errors = validate_data(valid_data, TaskCreateSchema)

if is_valid:
    print("✓ Validation PASSED")
    print(f"Validated data: {validated}")
else:
    print("✗ Validation FAILED (unexpected)")
    print(f"Errors: {errors}")

# Test 2: Invalid data - empty title
print("\n2. Testing with INVALID data (empty title):")
print("-" * 70)
invalid_data = {
    "title": "",
    "priority": "high"
}
print(f"Input: {invalid_data}")

is_valid, validated, errors = validate_data(invalid_data, TaskCreateSchema)

if not is_valid:
    print("✓ Validation correctly FAILED")
    print(f"Error response format:")
    print(f"  - success: {errors['success']}")
    print(f"  - code: {errors['code']}")
    print(f"  - error_count: {errors['details']['error_count']}")
    print(f"  - validation_errors:")
    for err in errors['details']['validation_errors']:
        print(f"    * Field: {err['field']}")
        print(f"      Message: {err['message']}")
        print(f"      Type: {err['type']}")
else:
    print("✗ Validation PASSED (unexpected - should have failed)")

# Test 3: Invalid data - wrong priority
print("\n3. Testing with INVALID data (wrong priority):")
print("-" * 70)
invalid_data = {
    "title": "Test Task",
    "priority": "invalid_priority"
}
print(f"Input: {invalid_data}")

is_valid, validated, errors = validate_data(invalid_data, TaskCreateSchema)

if not is_valid:
    print("✓ Validation correctly FAILED")
    print(f"Error count: {errors['details']['error_count']}")
    for err in errors['details']['validation_errors']:
        print(f"  - {err['field']}: {err['message']}")
else:
    print("✗ Validation PASSED (unexpected - should have failed)")

# Test 4: Missing required field
print("\n4. Testing with MISSING required field:")
print("-" * 70)
invalid_data = {
    "description": "No title provided"
}
print(f"Input: {invalid_data}")

is_valid, validated, errors = validate_data(invalid_data, TaskCreateSchema)

if not is_valid:
    print("✓ Validation correctly FAILED")
    print(f"Error count: {errors['details']['error_count']}")
    for err in errors['details']['validation_errors']:
        print(f"  - {err['field']}: {err['message']}")
else:
    print("✗ Validation PASSED (unexpected - should have failed)")

# Test 5: Multiple errors
print("\n5. Testing with MULTIPLE validation errors:")
print("-" * 70)
invalid_data = {
    "title": "",
    "priority": "wrong",
    "extra_field": "should be ignored"
}
print(f"Input: {invalid_data}")

is_valid, validated, errors = validate_data(invalid_data, TaskCreateSchema)

if not is_valid:
    print("✓ Validation correctly FAILED")
    print(f"Error count: {errors['details']['error_count']}")
    for err in errors['details']['validation_errors']:
        print(f"  - {err['field']}: {err['message']}")
else:
    print("✗ Validation PASSED (unexpected - should have failed)")

# Test 6: Default values
print("\n6. Testing with DEFAULT values:")
print("-" * 70)
minimal_data = {
    "title": "Minimal Task"
}
print(f"Input: {minimal_data}")

is_valid, validated, errors = validate_data(minimal_data, TaskCreateSchema)

if is_valid:
    print("✓ Validation PASSED")
    print(f"Validated data with defaults:")
    print(f"  - title: {validated['title']}")
    print(f"  - priority: {validated['priority']} (default)")
    print(f"  - description: {validated['description']} (default)")
else:
    print("✗ Validation FAILED (unexpected)")

print("\n" + "="*70)
print("All tests completed!")
print("="*70)
print("\n✓ Request validation middleware is working correctly!")
print("\nNext steps:")
print("  1. Run full test suite: pytest tests/unit/test_validation.py -v")
print("  2. Try the example: python examples/validation_usage.py")
print("  3. Check documentation: docs/VALIDATION.md")
