# Email Task Manager API Documentation

## Base URL
```
http://localhost:3001/api
```

## Authentication

All endpoints require authentication via JWT token in the Authorization header:
```
Authorization: Bearer <token>
```

### Auth Endpoints

#### POST /auth/register
Register a new user.

**Request Body:**
```json
{
  "email": "user@example.com",
  "username": "username",
  "password": "password123",
  "fullName": "John Doe"
}
```

#### POST /auth/login
Login and get JWT token.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "username": "username"
  }
}
```

---

## Tasks

### GET /tasks
Get all tasks with optional filtering.

**Query Parameters:**
- `status` - Filter by status (pending, in-progress, completed)
- `priority` - Filter by priority (low, medium, high, urgent)
- `category` - Filter by category
- `search` - Search in title and description

### GET /tasks/:id
Get a single task by ID.

### POST /tasks
Create a new task.

**Request Body:**
```json
{
  "title": "Task title",
  "description": "Task description",
  "priority": "medium",
  "status": "pending",
  "category": "general",
  "dueDate": "2024-12-31T23:59:59Z"
}
```

### PUT /tasks/:id
Update a task.

### DELETE /tasks/:id
Delete a task.

---

## Task Dependencies

### POST /tasks/:id/dependencies
Add a dependency to a task.

**Request Body:**
```json
{
  "dependsOnTaskId": 2,
  "type": "finish-to-start"
}
```

### GET /tasks/:id/dependencies
Get all dependencies for a task.

### DELETE /tasks/:id/dependencies/:depId
Remove a dependency.

### POST /tasks/critical-path
Calculate critical path for tasks.

---

## Comments

### GET /tasks/:id/comments
Get comments for a task.

**Query Parameters:**
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20)
- `order` - Sort order (asc, desc)

### POST /tasks/:id/comments
Add a comment to a task.

**Request Body:**
```json
{
  "content": "Comment text",
  "mentions": [1, 2, 3]
}
```

### PUT /comments/:id
Update a comment.

### DELETE /comments/:id
Delete a comment.

---

## Notifications

### GET /notifications
Get all notifications for current user.

**Query Parameters:**
- `page` - Page number
- `limit` - Items per page
- `unreadOnly` - Filter unread only (true/false)

### PATCH /notifications/:id/read
Mark notification as read.

### PATCH /notifications/read-all
Mark all notifications as read.

### DELETE /notifications/:id
Delete a notification.

### GET /notifications/stream
SSE endpoint for real-time notifications.

---

## Reports

### GET /reports/templates
Get all report templates.

### POST /reports/templates
Create a report template.

**Request Body:**
```json
{
  "name": "Weekly Report",
  "metrics": ["taskStats", "completion", "timeTracking"],
  "filters": {},
  "dateRange": { "type": "last7days" },
  "chartType": "bar"
}
```

### POST /reports/generate
Generate a report.

### GET /reports/:id/export/pdf
Export report as PDF.

### GET /reports/:id/export/excel
Export report as Excel/CSV.

---

## Filters

### GET /filters
Get saved filter sets.

### POST /filters
Save a filter set.

### DELETE /filters/:id
Delete a filter set.

### POST /tasks/filter
Filter tasks with advanced criteria.

---

## Error Responses

All errors follow this format:
```json
{
  "error": "Error message",
  "code": "ERROR_CODE"
}
```

### Common Error Codes
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `429` - Too Many Requests
- `500` - Internal Server Error
