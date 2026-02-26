# Enterprise Task Manager - API Documentation

## Overview
RESTful API for the Enterprise Task Manager application with JWT authentication.

## Base URL
```
http://localhost:8000/api
```

## Authentication
All endpoints (except auth endpoints) require JWT token in Authorization header:
```
Authorization: Bearer <your_jwt_token>
```

## Endpoints

### Authentication

#### Register User
```http
POST /api/auth/register
Content-Type: application/json

{
  "username": "john_doe",
  "email": "john@example.com",
  "password": "secure_password",
  "full_name": "John Doe",
  "department": "Engineering"
}
```

Response:
```json
{
  "message": "User created successfully",
  "user_id": 1
}
```

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "username": "john_doe",
  "password": "secure_password"
}
```

Response:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "username": "john_doe",
    "email": "john@example.com",
    "role": "user"
  }
}
```

### Tasks

#### Get All Tasks
```http
GET /api/tasks?status=todo&priority=high
Authorization: Bearer <token>
```

Query Parameters:
- `status`: Filter by status (todo, in_progress, completed, etc.)
- `priority`: Filter by priority (low, medium, high, critical)
- `assigned_to_id`: Filter by assigned user ID
- `project_id`: Filter by project ID

Response:
```json
{
  "count": 2,
  "tasks": [
    {
      "id": 1,
      "title": "Complete project documentation",
      "description": "Write comprehensive docs",
      "status": "todo",
      "priority": "high",
      "assigned_to": "john_doe",
      "created_at": "2025-10-28T10:00:00",
      "due_date": "2025-11-01T23:59:59"
    }
  ]
}
```

#### Create Task
```http
POST /api/tasks
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "New task title",
  "description": "Task description",
  "priority": "high",
  "status": "todo",
  "assigned_to_id": 2,
  "due_date": "2025-11-01T23:59:59",
  "estimated_hours": 8.5
}
```

Response:
```json
{
  "message": "Task created successfully",
  "task_id": 10,
  "task": {
    "id": 10,
    "title": "New task title",
    "status": "todo"
  }
}
```

#### Get Task Details
```http
GET /api/tasks/{task_id}
Authorization: Bearer <token>
```

#### Update Task
```http
PUT /api/tasks/{task_id}
Authorization: Bearer <token>
Content-Type: application/json

{
  "status": "in_progress",
  "progress_percentage": 50
}
```

#### Delete Task
```http
DELETE /api/tasks/{task_id}
Authorization: Bearer <token>
```

### Comments

#### Add Comment
```http
POST /api/tasks/{task_id}/comments
Authorization: Bearer <token>
Content-Type: application/json

{
  "content": "This is a comment",
  "is_internal": false
}
```

#### Get Task Comments
```http
GET /api/tasks/{task_id}/comments
Authorization: Bearer <token>
```

Response:
```json
{
  "count": 3,
  "comments": [
    {
      "id": 1,
      "author": "john_doe",
      "content": "Great progress!",
      "created_at": "2025-10-28T10:30:00",
      "is_internal": false
    }
  ]
}
```

### Statistics

#### Get Statistics
```http
GET /api/statistics
Authorization: Bearer <token>
```

Response:
```json
{
  "total": 25,
  "by_status": {
    "todo": 10,
    "in_progress": 8,
    "completed": 7
  },
  "by_priority": {
    "critical": 2,
    "high": 8,
    "medium": 10,
    "low": 5
  },
  "overdue": 3,
  "completed_this_week": 5
}
```

### Notifications

#### Get Notifications
```http
GET /api/notifications?unread_only=true
Authorization: Bearer <token>
```

Response:
```json
{
  "count": 5,
  "notifications": [
    {
      "id": 1,
      "title": "New Task Assigned",
      "message": "You have been assigned to task #10",
      "type": "task_assigned",
      "is_read": false,
      "created_at": "2025-10-28T09:00:00"
    }
  ]
}
```

## Error Responses

### 400 Bad Request
```json
{
  "detail": "Invalid input data"
}
```

### 401 Unauthorized
```json
{
  "detail": "Invalid authentication credentials"
}
```

### 403 Forbidden
```json
{
  "detail": "Not authorized to perform this action"
}
```

### 404 Not Found
```json
{
  "detail": "Task not found"
}
```

### 500 Internal Server Error
```json
{
  "detail": "Internal server error"
}
```

## Rate Limiting
API requests are limited to 60 requests per minute per user.

## Pagination
For large result sets, use pagination:
```http
GET /api/tasks?page=1&per_page=20
```

## Sorting
Sort results using the `sort` parameter:
```http
GET /api/tasks?sort=created_at:desc
```

## Testing
Use the provided Postman collection or test with curl:

```bash
# Register
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"test","email":"test@example.com","password":"test123"}'

# Login
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"test","password":"test123"}'

# Get tasks (use token from login response)
curl -X GET http://localhost:8000/api/tasks \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

## WebSocket Support (Coming Soon)
Real-time updates via WebSocket:
```javascript
const ws = new WebSocket('ws://localhost:8000/ws');
ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('Task update:', data);
};
```
