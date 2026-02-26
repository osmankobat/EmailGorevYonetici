"""
Unit tests for request validation middleware.

Tests cover:
- Schema validation with valid data
- Schema validation with invalid data
- Field-level error messages
- Different data locations (body, query, headers)
- Error response format
- Manual validation function
"""

import pytest
from typing import Optional
from pydantic import BaseModel, Field, validator
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from src.middleware.validation import (
    validate_request,
    validate_query_params,
    validate_headers,
    validate_data,
    ValidationErrorResponse
)


# Test schemas
class TaskCreateSchema(BaseModel):
    """Schema for creating a task."""
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    priority: str = Field(default="medium", pattern="^(low|medium|high)$")
    status: str = Field(default="pending", pattern="^(pending|in_progress|completed)$")
    
    @validator('title')
    def title_not_empty(cls, v):
        if not v or not v.strip():
            raise ValueError('Title cannot be empty or whitespace')
        return v.strip()


class TaskFilterSchema(BaseModel):
    """Schema for filtering tasks."""
    status: Optional[str] = Field(None, pattern="^(pending|in_progress|completed)$")
    priority: Optional[str] = Field(None, pattern="^(low|medium|high)$")
    limit: int = Field(default=10, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class AuthHeaderSchema(BaseModel):
    """Schema for authentication headers."""
    authorization: str = Field(..., min_length=1)
    x_api_key: Optional[str] = None


# Test FastAPI app
app = FastAPI()


@app.post("/tasks")
@validate_request(TaskCreateSchema)
async def create_task(request: Request):
    """Test endpoint for creating tasks."""
    return {"task": request.validated_data}


@app.get("/tasks")
@validate_query_params(TaskFilterSchema)
async def get_tasks(request: Request):
    """Test endpoint for getting tasks with filters."""
    return {"filters": request.validated_data}


@app.get("/protected")
@validate_headers(AuthHeaderSchema)
async def protected_endpoint(request: Request):
    """Test endpoint for protected resource."""
    return {"headers": request.validated_data}


client = TestClient(app)


class TestValidateRequest:
    """Tests for validate_request decorator with body validation."""
    
    def test_valid_task_creation(self):
        """Test creating a task with valid data."""
        response = client.post(
            "/tasks",
            json={
                "title": "Test Task",
                "description": "Test description",
                "priority": "high",
                "status": "pending"
            }
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["task"]["title"] == "Test Task"
        assert data["task"]["priority"] == "high"
        assert data["task"]["status"] == "pending"
    
    def test_valid_task_with_defaults(self):
        """Test creating a task with minimal data (using defaults)."""
        response = client.post(
            "/tasks",
            json={"title": "Minimal Task"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["task"]["title"] == "Minimal Task"
        assert data["task"]["priority"] == "medium"  # default
        assert data["task"]["status"] == "pending"  # default
    
    def test_missing_required_field(self):
        """Test validation fails when required field is missing."""
        response = client.post(
            "/tasks",
            json={"description": "No title"}
        )
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False
        assert data["code"] == "VALIDATION_ERROR"
        assert "validation_errors" in data["details"]
        
        # Check that error mentions the missing field
        errors = data["details"]["validation_errors"]
        assert any("title" in err["field"] for err in errors)
    
    def test_invalid_field_value(self):
        """Test validation fails with invalid field value."""
        response = client.post(
            "/tasks",
            json={
                "title": "Test",
                "priority": "invalid_priority"  # Invalid value
            }
        )
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False
        assert data["code"] == "VALIDATION_ERROR"
        
        errors = data["details"]["validation_errors"]
        assert any("priority" in err["field"] for err in errors)
    
    def test_empty_title(self):
        """Test validation fails with empty title."""
        response = client.post(
            "/tasks",
            json={"title": "   "}  # Whitespace only
        )
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False
        
        errors = data["details"]["validation_errors"]
        assert any("title" in err["field"] for err in errors)
    
    def test_title_too_long(self):
        """Test validation fails when title exceeds max length."""
        response = client.post(
            "/tasks",
            json={"title": "x" * 501}  # Exceeds 500 char limit
        )
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False
        
        errors = data["details"]["validation_errors"]
        assert any("title" in err["field"] for err in errors)
    
    def test_multiple_validation_errors(self):
        """Test multiple validation errors are reported."""
        response = client.post(
            "/tasks",
            json={
                "title": "",  # Empty
                "priority": "invalid",  # Invalid
                "status": "wrong"  # Invalid
            }
        )
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False
        
        errors = data["details"]["validation_errors"]
        assert data["details"]["error_count"] >= 2
    
    def test_invalid_json_format(self):
        """Test validation fails with invalid JSON."""
        response = client.post(
            "/tasks",
            data="not json",
            headers={"Content-Type": "application/json"}
        )
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False


class TestValidateQueryParams:
    """Tests for validate_query_params decorator."""
    
    def test_valid_query_params(self):
        """Test with valid query parameters."""
        response = client.get(
            "/tasks?status=pending&priority=high&limit=20&offset=10"
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["filters"]["status"] == "pending"
        assert data["filters"]["priority"] == "high"
        assert data["filters"]["limit"] == 20
        assert data["filters"]["offset"] == 10
    
    def test_query_params_with_defaults(self):
        """Test query parameters use defaults when not provided."""
        response = client.get("/tasks")
        
        assert response.status_code == 200
        data = response.json()
        assert data["filters"]["limit"] == 10  # default
        assert data["filters"]["offset"] == 0  # default
    
    def test_invalid_query_param_value(self):
        """Test validation fails with invalid query parameter."""
        response = client.get("/tasks?status=invalid_status")
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False
        
        errors = data["details"]["validation_errors"]
        assert any("status" in err["field"] for err in errors)
    
    def test_query_param_out_of_range(self):
        """Test validation fails when value is out of range."""
        response = client.get("/tasks?limit=1000")  # Exceeds max of 100
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False
        
        errors = data["details"]["validation_errors"]
        assert any("limit" in err["field"] for err in errors)
    
    def test_negative_offset(self):
        """Test validation fails with negative offset."""
        response = client.get("/tasks?offset=-1")
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False


class TestValidateHeaders:
    """Tests for validate_headers decorator."""
    
    def test_valid_headers(self):
        """Test with valid headers."""
        response = client.get(
            "/protected",
            headers={
                "Authorization": "Bearer token123",
                "X-API-Key": "key123"
            }
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "authorization" in data["headers"]
    
    def test_missing_required_header(self):
        """Test validation fails when required header is missing."""
        response = client.get("/protected")
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False
        
        errors = data["details"]["validation_errors"]
        assert any("authorization" in err["field"] for err in errors)
    
    def test_empty_authorization_header(self):
        """Test validation fails with empty authorization header."""
        response = client.get(
            "/protected",
            headers={"Authorization": ""}
        )
        
        assert response.status_code == 400
        data = response.json()
        assert data["success"] is False


class TestValidateData:
    """Tests for manual validate_data function."""
    
    def test_valid_data(self):
        """Test manual validation with valid data."""
        data = {
            "title": "Test Task",
            "priority": "high"
        }
        
        is_valid, validated, errors = validate_data(data, TaskCreateSchema)
        
        assert is_valid is True
        assert validated is not None
        assert validated["title"] == "Test Task"
        assert validated["priority"] == "high"
        assert errors is None
    
    def test_invalid_data(self):
        """Test manual validation with invalid data."""
        data = {
            "title": "",  # Empty title
            "priority": "invalid"
        }
        
        is_valid, validated, errors = validate_data(data, TaskCreateSchema)
        
        assert is_valid is False
        assert validated is None
        assert errors is not None
        assert errors["success"] is False
        assert "validation_errors" in errors["details"]
    
    def test_missing_required_field_manual(self):
        """Test manual validation with missing required field."""
        data = {"description": "No title"}
        
        is_valid, validated, errors = validate_data(data, TaskCreateSchema)
        
        assert is_valid is False
        assert validated is None
        assert errors is not None


class TestValidationErrorResponse:
    """Tests for ValidationErrorResponse class."""
    
    def test_format_error(self):
        """Test error formatting."""
        errors = [
            {
                "field": "title",
                "message": "Field required",
                "type": "missing"
            }
        ]
        
        response = ValidationErrorResponse.format_error(
            message="Validation failed",
            errors=errors,
            code="TEST_ERROR"
        )
        
        assert response["success"] is False
        assert response["error"] == "Validation failed"
        assert response["code"] == "TEST_ERROR"
        assert response["details"]["error_count"] == 1
        assert response["details"]["validation_errors"] == errors
    
    def test_from_pydantic_error(self):
        """Test converting Pydantic ValidationError to response format."""
        try:
            TaskCreateSchema(title="", priority="invalid")
        except Exception as e:
            response = ValidationErrorResponse.from_pydantic_error(e)
            
            assert response["success"] is False
            assert response["code"] == "VALIDATION_ERROR"
            assert "validation_errors" in response["details"]
            assert response["details"]["error_count"] > 0


class TestEdgeCases:
    """Tests for edge cases and error conditions."""
    
    def test_extra_fields_ignored(self):
        """Test that extra fields are ignored (not causing errors)."""
        response = client.post(
            "/tasks",
            json={
                "title": "Test",
                "extra_field": "should be ignored"
            }
        )
        
        # Pydantic by default ignores extra fields
        assert response.status_code == 200
    
    def test_null_values(self):
        """Test handling of null values for optional fields."""
        response = client.post(
            "/tasks",
            json={
                "title": "Test",
                "description": None  # Explicitly null
            }
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["task"]["description"] is None
    
    def test_type_coercion(self):
        """Test that Pydantic performs type coercion."""
        response = client.get("/tasks?limit=20&offset=5")
        
        # Query params are strings, but should be coerced to int
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data["filters"]["limit"], int)
        assert isinstance(data["filters"]["offset"], int)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
