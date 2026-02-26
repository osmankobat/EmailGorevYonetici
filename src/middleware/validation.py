"""
Request Validation Middleware for Email Task Manager

This module implements request validation middleware using Pydantic schemas.
It provides a decorator pattern for easy application to API endpoints with
comprehensive validation and detailed error messages.

Features:
- Pydantic-based schema validation
- Decorator pattern for easy use
- Returns 400 status code with validation errors
- Detailed field-level error messages
- Support for JSON request bodies
- Works with both Flask and FastAPI
- Standardized error response format

Author: Email Task Manager Team
Version: 1.0.0
"""

import logging
from functools import wraps
from typing import Callable, Type, Optional, Any, Dict, List
import inspect

try:
    from pydantic import BaseModel, ValidationError
    PYDANTIC_AVAILABLE = True
except ImportError:
    PYDANTIC_AVAILABLE = False
    BaseModel = None
    ValidationError = None

from flask import request as flask_request, jsonify
from fastapi import Request, HTTPException, status
from fastapi.responses import JSONResponse


logger = logging.getLogger(__name__)


class ValidationErrorResponse:
    """
    Standardized validation error response format.
    
    Provides consistent error responses across all validation failures
    with detailed field-level error information.
    """
    
    @staticmethod
    def format_error(
        message: str,
        errors: List[Dict[str, Any]],
        code: str = "VALIDATION_ERROR"
    ) -> Dict[str, Any]:
        """
        Format validation error response.
        
        Args:
            message: General error message
            errors: List of field-level validation errors
            code: Error code identifier
            
        Returns:
            Dict containing standardized error response
        """
        return {
            "success": False,
            "error": message,
            "code": code,
            "details": {
                "validation_errors": errors,
                "error_count": len(errors)
            }
        }
    
    @staticmethod
    def from_pydantic_error(error: ValidationError) -> Dict[str, Any]:
        """
        Convert Pydantic ValidationError to standardized format.
        
        Args:
            error: Pydantic ValidationError instance
            
        Returns:
            Dict containing formatted validation errors
        """
        errors = []
        
        for err in error.errors():
            # Extract field path
            field_path = " -> ".join(str(loc) for loc in err["loc"])
            
            # Build error detail
            error_detail = {
                "field": field_path,
                "message": err["msg"],
                "type": err["type"],
            }
            
            # Add input value if available
            if "input" in err:
                error_detail["input"] = err["input"]
            
            # Add context if available
            if "ctx" in err:
                error_detail["context"] = err["ctx"]
            
            errors.append(error_detail)
        
        return ValidationErrorResponse.format_error(
            message="Request validation failed",
            errors=errors
        )


def validate_request(
    schema: Type[BaseModel],
    location: str = "body"
) -> Callable:
    """
    Decorator for validating API request data against a Pydantic schema.
    
    This decorator validates incoming request data (body, query params, or headers)
    against a Pydantic schema and returns detailed validation errors if validation
    fails. It works with both Flask and FastAPI frameworks.
    
    Args:
        schema: Pydantic BaseModel class defining the validation schema
        location: Where to get data from - "body", "query", or "headers"
        
    Returns:
        Callable: Decorated function with request validation
        
    Raises:
        RuntimeError: If Pydantic is not installed
        
    Example:
        FastAPI:
        ```python
        from pydantic import BaseModel
        
        class TaskCreateSchema(BaseModel):
            title: str
            description: Optional[str] = None
            priority: str = "medium"
        
        @app.post('/api/v1/tasks')
        @validate_request(TaskCreateSchema)
        async def create_task(request: Request):
            # request.validated_data contains validated data
            return {"task": request.validated_data}
        ```
        
        Flask:
        ```python
        @app.route('/api/v1/tasks', methods=['POST'])
        @validate_request(TaskCreateSchema)
        def create_task():
            # flask_request.validated_data contains validated data
            return jsonify({"task": flask_request.validated_data})
        ```
    """
    if not PYDANTIC_AVAILABLE:
        raise RuntimeError(
            "Pydantic is not installed. Install it with: pip install pydantic>=2.0.0"
        )
    
    if not issubclass(schema, BaseModel):
        raise TypeError(
            f"schema must be a Pydantic BaseModel subclass, got {type(schema)}"
        )
    
    if location not in ["body", "query", "headers"]:
        raise ValueError(
            f"location must be 'body', 'query', or 'headers', got '{location}'"
        )
    
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def async_wrapper(*args, **kwargs):
            """Async wrapper for FastAPI endpoints."""
            # Get request object from args or kwargs
            req = None
            for arg in args:
                if isinstance(arg, Request):
                    req = arg
                    break
            
            if req is None:
                req = kwargs.get('request')
            
            if req is None:
                logger.error("No request object found in async endpoint")
                return JSONResponse(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    content={
                        "success": False,
                        "error": "Internal server error",
                        "code": "INTERNAL_ERROR"
                    }
                )
            
            # Extract data based on location
            try:
                if location == "body":
                    data = await req.json()
                elif location == "query":
                    data = dict(req.query_params)
                elif location == "headers":
                    data = dict(req.headers)
                else:
                    data = {}
            except Exception as e:
                logger.error(f"Failed to extract {location} data: {e}")
                return JSONResponse(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    content=ValidationErrorResponse.format_error(
                        message=f"Invalid {location} data format",
                        errors=[{
                            "field": location,
                            "message": str(e),
                            "type": "parse_error"
                        }]
                    )
                )
            
            # Validate data against schema
            try:
                validated_data = schema(**data)
                
                # Store validated data in request state for access in endpoint
                req.state.validated_data = validated_data.model_dump()
                
                # Also add as attribute for easier access
                setattr(req, 'validated_data', validated_data.model_dump())
                
                logger.debug(
                    f"Request validation successful for {func.__name__} "
                    f"with schema {schema.__name__}"
                )
                
            except ValidationError as e:
                logger.warning(
                    f"Request validation failed for {func.__name__}: "
                    f"{e.error_count()} errors"
                )
                
                error_response = ValidationErrorResponse.from_pydantic_error(e)
                
                return JSONResponse(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    content=error_response
                )
            
            # Execute the endpoint function
            return await func(*args, **kwargs)
        
        @wraps(func)
        def sync_wrapper(*args, **kwargs):
            """Sync wrapper for Flask endpoints."""
            # Extract data based on location
            try:
                if location == "body":
                    data = flask_request.get_json(force=True)
                elif location == "query":
                    data = dict(flask_request.args)
                elif location == "headers":
                    data = dict(flask_request.headers)
                else:
                    data = {}
            except Exception as e:
                logger.error(f"Failed to extract {location} data: {e}")
                response = jsonify(
                    ValidationErrorResponse.format_error(
                        message=f"Invalid {location} data format",
                        errors=[{
                            "field": location,
                            "message": str(e),
                            "type": "parse_error"
                        }]
                    )
                )
                response.status_code = 400
                return response
            
            # Validate data against schema
            try:
                validated_data = schema(**data)
                
                # Store validated data in flask request for access in endpoint
                flask_request.validated_data = validated_data.model_dump()
                
                logger.debug(
                    f"Request validation successful for {func.__name__} "
                    f"with schema {schema.__name__}"
                )
                
            except ValidationError as e:
                logger.warning(
                    f"Request validation failed for {func.__name__}: "
                    f"{e.error_count()} errors"
                )
                
                error_response = ValidationErrorResponse.from_pydantic_error(e)
                
                response = jsonify(error_response)
                response.status_code = 400
                return response
            
            # Execute the endpoint function
            return func(*args, **kwargs)
        
        # Return appropriate wrapper based on function type
        if inspect.iscoroutinefunction(func):
            return async_wrapper
        else:
            return sync_wrapper
    
    return decorator


def validate_query_params(schema: Type[BaseModel]) -> Callable:
    """
    Convenience decorator for validating query parameters.
    
    Args:
        schema: Pydantic BaseModel class defining the validation schema
        
    Returns:
        Callable: Decorated function with query parameter validation
        
    Example:
        ```python
        class TaskFilterSchema(BaseModel):
            status: Optional[str] = None
            priority: Optional[str] = None
            limit: int = 10
        
        @app.get('/api/v1/tasks')
        @validate_query_params(TaskFilterSchema)
        async def get_tasks(request: Request):
            filters = request.validated_data
            return {"tasks": [...]}
        ```
    """
    return validate_request(schema, location="query")


def validate_headers(schema: Type[BaseModel]) -> Callable:
    """
    Convenience decorator for validating request headers.
    
    Args:
        schema: Pydantic BaseModel class defining the validation schema
        
    Returns:
        Callable: Decorated function with header validation
        
    Example:
        ```python
        class AuthHeaderSchema(BaseModel):
            authorization: str
            x_api_key: Optional[str] = None
        
        @app.get('/api/v1/protected')
        @validate_headers(AuthHeaderSchema)
        async def protected_endpoint(request: Request):
            headers = request.validated_data
            return {"data": "protected"}
        ```
    """
    return validate_request(schema, location="headers")


# Convenience function for manual validation
def validate_data(
    data: Dict[str, Any],
    schema: Type[BaseModel]
) -> tuple[bool, Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    """
    Manually validate data against a schema.
    
    Useful for validating data outside of request context.
    
    Args:
        data: Dictionary of data to validate
        schema: Pydantic BaseModel class defining the validation schema
        
    Returns:
        Tuple of (is_valid, validated_data, error_response)
        - is_valid: Boolean indicating if validation passed
        - validated_data: Dict of validated data if successful, None otherwise
        - error_response: Dict of error response if failed, None otherwise
        
    Example:
        ```python
        is_valid, validated, errors = validate_data(
            {"title": "Test", "priority": "high"},
            TaskCreateSchema
        )
        
        if is_valid:
            # Use validated data
            create_task(validated)
        else:
            # Handle errors
            return errors
        ```
    """
    if not PYDANTIC_AVAILABLE:
        raise RuntimeError(
            "Pydantic is not installed. Install it with: pip install pydantic>=2.0.0"
        )
    
    try:
        validated = schema(**data)
        return True, validated.model_dump(), None
    except ValidationError as e:
        error_response = ValidationErrorResponse.from_pydantic_error(e)
        return False, None, error_response
