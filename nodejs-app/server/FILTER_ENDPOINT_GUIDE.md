# POST /api/tasks/filter - Quick Reference Guide

## Endpoint
```
POST /api/tasks/filter
```

## Authentication
Required: JWT token in Authorization header
```
Authorization: Bearer <your-jwt-token>
```

## Request Body Structure
```json
{
  "criteria": [
    {
      "field": "string",
      "operator": "string",
      "value": "any"
    }
  ]
}
```

## Operators Reference

### 1. equals - Exact Match
```json
{
  "criteria": [
    { "field": "priority", "operator": "equals", "value": "high" }
  ]
}
```
**Use for**: priority, status, category, or any exact match

### 2. contains - String Contains
```json
{
  "criteria": [
    { "field": "title", "operator": "contains", "value": "urgent" }
  ]
}
```
**Use for**: title, description, or any text search

### 3. in - Value in Array
```json
{
  "criteria": [
    { "field": "priority", "operator": "in", "value": ["high", "medium"] }
  ]
}
```
**Use for**: Multiple value selection

### 4. gt - Greater Than
```json
{
  "criteria": [
    { "field": "progress", "operator": "gt", "value": 50 }
  ]
}
```
**Use for**: progress, estimatedHours, actualHours, or any numeric comparison

### 5. lt - Less Than
```json
{
  "criteria": [
    { "field": "progress", "operator": "lt", "value": 50 }
  ]
}
```
**Use for**: progress, estimatedHours, actualHours, or any numeric comparison

### 6. between - Range (Inclusive)
```json
{
  "criteria": [
    { 
      "field": "progress", 
      "operator": "between", 
      "value": { "min": 25, "max": 75 } 
    }
  ]
}
```
**Use for**: Date ranges, numeric ranges

## Common Use Cases

### High Priority Pending Tasks
```json
{
  "criteria": [
    { "field": "priority", "operator": "equals", "value": "high" },
    { "field": "status", "operator": "equals", "value": "pending" }
  ]
}
```

### Tasks with Progress > 50%
```json
{
  "criteria": [
    { "field": "progress", "operator": "gt", "value": 50 }
  ]
}
```

### Tasks in Multiple Categories
```json
{
  "criteria": [
    { "field": "category", "operator": "in", "value": ["work", "urgent"] }
  ]
}
```

### Search Tasks by Title
```json
{
  "criteria": [
    { "field": "title", "operator": "contains", "value": "meeting" }
  ]
}
```

### Tasks with Progress Between 25% and 75%
```json
{
  "criteria": [
    { 
      "field": "progress", 
      "operator": "between", 
      "value": { "min": 25, "max": 75 } 
    }
  ]
}
```

### Complex Filter: High Priority, In Progress, >50% Complete
```json
{
  "criteria": [
    { "field": "priority", "operator": "equals", "value": "high" },
    { "field": "status", "operator": "equals", "value": "in-progress" },
    { "field": "progress", "operator": "gt", "value": 50 }
  ]
}
```

## Available Fields

### String Fields
- `title`
- `description`
- `status` (pending, in-progress, completed)
- `priority` (low, medium, high)
- `category`
- `complexity`
- `emailSubject`
- `emailFrom`
- `blockerReason`
- `projectName`
- `milestone`

### Numeric Fields
- `progress` (0-100)
- `estimatedHours`
- `actualHours`
- `confidence` (0-1)
- `version`

### Boolean Fields
- `blocked` (true/false)

### Date Fields
- `dueDate`
- `createdAt`
- `updatedAt`
- `completedAt`
- `startDate`

## Response Format

### Success (200 OK)
```json
[
  {
    "id": 1,
    "title": "Task Title",
    "description": "Task description",
    "priority": "high",
    "status": "pending",
    "progress": 60,
    "assigneeId": 1,
    "createdAt": "2024-01-01T00:00:00.000Z",
    "subtasks": [],
    "notes": [],
    "taskTags": [],
    "_count": {
      "attachments": 0,
      "notes": 0
    }
  }
]
```

### Error Responses

#### 400 Bad Request
```json
{
  "error": "Criteria must be an array"
}
```
or
```json
{
  "error": "Each criterion must have field, operator, and value"
}
```
or
```json
{
  "error": "Value for 'in' operator must be an array"
}
```
or
```json
{
  "error": "Value for 'between' operator must have min and max"
}
```
or
```json
{
  "error": "Unsupported operator: <operator>"
}
```

#### 401 Unauthorized
```json
{
  "error": "Token required" 
}
```

#### 500 Internal Server Error
```json
{
  "error": "Database connection failed"
}
```

## JavaScript Example

```javascript
async function filterTasks(criteria) {
  const token = localStorage.getItem('token');
  
  const response = await fetch('http://localhost:3001/api/tasks/filter', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ criteria })
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error);
  }
  
  return await response.json();
}

// Usage
const highPriorityTasks = await filterTasks([
  { field: 'priority', operator: 'equals', value: 'high' }
]);
```

## React Hook Example

```javascript
import { useState } from 'react';

function useTaskFilter() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const filterTasks = async (criteria) => {
    setLoading(true);
    setError(null);
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:3001/api/tasks/filter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ criteria })
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error);
      }
      
      const data = await response.json();
      setTasks(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  
  return { tasks, loading, error, filterTasks };
}

// Usage in component
function TaskList() {
  const { tasks, loading, error, filterTasks } = useTaskFilter();
  
  const handleFilter = () => {
    filterTasks([
      { field: 'priority', operator: 'equals', value: 'high' },
      { field: 'status', operator: 'in', value: ['pending', 'in-progress'] }
    ]);
  };
  
  return (
    <div>
      <button onClick={handleFilter}>Filter High Priority Tasks</button>
      {loading && <p>Loading...</p>}
      {error && <p>Error: {error}</p>}
      {tasks.map(task => (
        <div key={task.id}>{task.title}</div>
      ))}
    </div>
  );
}
```

## Tips

1. **Empty Criteria**: Sending an empty array `[]` returns all user's tasks
2. **AND Logic**: All criteria are combined with AND logic (all must match)
3. **Case Sensitivity**: The `contains` operator is case-sensitive
4. **User Isolation**: Only returns tasks assigned to the authenticated user
5. **Performance**: Use specific criteria to reduce result set size
6. **Validation**: Always validate input on the client side before sending

## Testing

Use the provided test script:
```bash
node test-filter-endpoint.js <your-jwt-token>
```

Or use cURL:
```bash
curl -X POST http://localhost:3001/api/tasks/filter \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"criteria":[{"field":"priority","operator":"equals","value":"high"}]}'
```
