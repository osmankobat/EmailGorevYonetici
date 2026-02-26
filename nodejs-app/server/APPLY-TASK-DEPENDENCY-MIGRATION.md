# How to Apply TaskDependency Model to Database

## Quick Start

Run these commands in the `nodejs-app/server` directory:

```bash
# Step 1: Push the schema changes to the database
npm run db:push

# Step 2: Generate the Prisma Client
npm run db:generate

# Step 3: Verify the model is working (optional)
node check-dependency-model.js
```

## Detailed Steps

### Step 1: Push Schema to Database

This command will:
- Create the `TaskDependency` table in SQLite
- Add the necessary indexes
- Set up foreign key constraints

```bash
npm run db:push
```

Expected output:
```
Environment variables loaded from .env
Prisma schema loaded from prisma/schema.prisma
Datasource "db": SQLite database "dev.db" at "file:./prisma/dev.db"

🚀  Your database is now in sync with your Prisma schema. Done in XXXms
```

### Step 2: Generate Prisma Client

This command will:
- Generate TypeScript types for the TaskDependency model
- Update the Prisma Client with new methods
- Make the model available in your code

```bash
npm run db:generate
```

Expected output:
```
Environment variables loaded from .env
Prisma schema loaded from prisma/schema.prisma

✔ Generated Prisma Client (5.x.x) to ./node_modules/@prisma/client
```

### Step 3: Verify Installation (Optional)

Run the verification script to ensure everything is working:

```bash
node check-dependency-model.js
```

Expected output:
```
Checking TaskDependency model...
✅ TaskDependency model is accessible
Sample query result: []
```

## What Gets Created

After running these commands, you'll have:

1. **Database Table**: `TaskDependency` with columns:
   - `id` (INTEGER PRIMARY KEY)
   - `taskId` (INTEGER, FOREIGN KEY)
   - `dependsOnTaskId` (INTEGER, FOREIGN KEY)
   - `type` (TEXT, DEFAULT 'finish-to-start')
   - `createdAt` (DATETIME)

2. **Indexes**:
   - Index on `taskId`
   - Index on `dependsOnTaskId`
   - Unique index on `(taskId, dependsOnTaskId)`

3. **Prisma Client Methods**:
   ```javascript
   prisma.taskDependency.create()
   prisma.taskDependency.findMany()
   prisma.taskDependency.findUnique()
   prisma.taskDependency.update()
   prisma.taskDependency.delete()
   // ... and more
   ```

## Usage Example

After migration, you can use the model in your code:

```javascript
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

// Create a dependency: Task 2 depends on Task 1
const dependency = await prisma.taskDependency.create({
  data: {
    taskId: 2,
    dependsOnTaskId: 1,
    type: 'finish-to-start'
  }
});

// Get all dependencies for a task
const dependencies = await prisma.taskDependency.findMany({
  where: { taskId: 2 },
  include: {
    dependsOnTask: true  // Include the task details
  }
});

// Get all tasks that depend on a specific task
const dependents = await prisma.taskDependency.findMany({
  where: { dependsOnTaskId: 1 },
  include: {
    task: true  // Include the dependent task details
  }
});

// Delete a dependency
await prisma.taskDependency.delete({
  where: { id: dependencyId }
});
```

## Troubleshooting

### Error: "Table already exists"

If you see this error, the table might already exist. You can:
1. Check if the table exists: `npm run db:studio`
2. If it exists but is outdated, you may need to reset: `npm run db:push -- --accept-data-loss`

### Error: "Cannot find module '@prisma/client'"

Run: `npm run db:generate`

### Error: "Environment variable not found: DATABASE_URL"

Make sure you have a `.env` file in the `server` directory with:
```
DATABASE_URL="file:./prisma/dev.db"
```

## Next Steps

After successfully applying the migration, you can proceed with:
- Task 2.2: Implementing the POST /api/tasks/:id/dependencies endpoint
- Task 2.3: Implementing the GET /api/tasks/:id/dependencies endpoint
- Task 2.6: Creating the DependencyService class

## Rollback (if needed)

If you need to remove the TaskDependency table:

1. Remove the model from `schema.prisma`
2. Run: `npm run db:push -- --accept-data-loss`

⚠️ **Warning**: This will delete all dependency data!
