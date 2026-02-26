# TaskDependency Model - Relationship Diagram

## Entity Relationship Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                           Task Model                             │
├─────────────────────────────────────────────────────────────────┤
│ id: Int (PK)                                                     │
│ title: String                                                    │
│ description: String?                                             │
│ status: String                                                   │
│ priority: String                                                 │
│ dueDate: DateTime?                                               │
│ ...                                                              │
│                                                                  │
│ Relations:                                                       │
│ - dependencies: TaskDependency[] @relation("DependentTask")     │
│ - dependedBy: TaskDependency[] @relation("DependsOnTask")       │
└─────────────────────────────────────────────────────────────────┘
                    │                              │
                    │                              │
                    │ taskId                       │ dependsOnTaskId
                    │                              │
                    ▼                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    TaskDependency Model                          │
├─────────────────────────────────────────────────────────────────┤
│ id: Int (PK)                                                     │
│ taskId: Int (FK → Task.id)                                       │
│ dependsOnTaskId: Int (FK → Task.id)                              │
│ type: String (default: "finish-to-start")                        │
│ createdAt: DateTime                                              │
│                                                                  │
│ Relations:                                                       │
│ - task: Task @relation("DependentTask")                          │
│ - dependsOnTask: Task @relation("DependsOnTask")                 │
│                                                                  │
│ Constraints:                                                     │
│ - UNIQUE(taskId, dependsOnTaskId)                                │
│ - INDEX(taskId)                                                  │
│ - INDEX(dependsOnTaskId)                                         │
│ - CASCADE DELETE on both foreign keys                            │
└─────────────────────────────────────────────────────────────────┘
```

## Example Scenario

### Scenario: Task B depends on Task A

```
Task A (id: 1)                    Task B (id: 2)
"Design UI"                       "Implement UI"
status: completed                 status: pending
                                  blocked: true
        │
        │ dependsOnTaskId = 1
        │
        ▼
┌─────────────────────────────┐
│   TaskDependency             │
│   id: 100                    │
│   taskId: 2                  │ ◄── Task B depends on Task A
│   dependsOnTaskId: 1         │
│   type: "finish-to-start"    │
└─────────────────────────────┘
```

### Query Examples

**1. Get all tasks that Task B depends on:**
```javascript
const taskB = await prisma.task.findUnique({
  where: { id: 2 },
  include: {
    dependencies: {
      include: {
        dependsOnTask: true  // Gets Task A
      }
    }
  }
});
```

**2. Get all tasks that depend on Task A:**
```javascript
const taskA = await prisma.task.findUnique({
  where: { id: 1 },
  include: {
    dependedBy: {
      include: {
        task: true  // Gets Task B
      }
    }
  }
});
```

**3. Check if Task B is blocked:**
```javascript
const dependencies = await prisma.taskDependency.findMany({
  where: { taskId: 2 },
  include: {
    dependsOnTask: {
      select: { status: true }
    }
  }
});

const isBlocked = dependencies.some(dep => 
  dep.dependsOnTask.status !== 'completed'
);
```

## Dependency Types

### 1. Finish-to-Start (FS) - Default
```
Task A: ████████████░░░░░░░░
Task B:             ████████████
                    ▲
                    Task B starts after Task A finishes
```

### 2. Start-to-Start (SS)
```
Task A: ████████████████████
Task B: ████████████░░░░░░░░
        ▲
        Both tasks start at the same time
```

### 3. Finish-to-Finish (FF)
```
Task A: ████████████████████
Task B:     ████████████████
                            ▲
                            Both tasks finish at the same time
```

## Circular Dependency Prevention

The system must prevent circular dependencies:

```
❌ INVALID: Circular dependency
Task A → Task B → Task C → Task A

✅ VALID: Linear dependency chain
Task A → Task B → Task C → Task D
```

This will be enforced in the DependencyService using a Depth-First Search (DFS) algorithm.

## Cascade Delete Behavior

When a task is deleted, all related dependencies are automatically removed:

```
Before Delete:
Task A (id: 1) ──┐
                 │
Task B (id: 2) ──┼── TaskDependency (taskId: 2, dependsOnTaskId: 1)
                 │
Task C (id: 3) ──┘

After Deleting Task A:
Task B (id: 2)  [No dependencies]
Task C (id: 3)  [No dependencies]

After Deleting Task B:
Task A (id: 1)  [No dependents]
Task C (id: 3)  [No dependencies]
```

## Database Indexes

The model includes two indexes for optimal query performance:

1. **Index on `taskId`**: Fast lookup of all dependencies for a specific task
2. **Index on `dependsOnTaskId`**: Fast lookup of all tasks that depend on a specific task

These indexes are crucial for:
- Checking if a task is blocked
- Finding the critical path
- Calculating dependency chains
- Gantt chart rendering
