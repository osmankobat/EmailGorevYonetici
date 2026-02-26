/**
 * Backfill script: Set source field for existing tasks
 * - Tasks with emailId → source = 'email'
 * - All others (already default 'manual' from schema)
 *
 * Run: node server/scripts/backfill-task-source.js
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function backfill() {
  console.log('Starting task source backfill...');

  // Set source = 'email' for tasks that have emailId
  const emailResult = await prisma.task.updateMany({
    where: {
      emailId: { not: null },
      source: 'manual'  // Only update those still at default
    },
    data: { source: 'email' }
  });
  console.log(`Updated ${emailResult.count} tasks to source='email'`);

  // Verify counts
  const counts = await prisma.$queryRawUnsafe(
    `SELECT source, COUNT(*) as count FROM Task GROUP BY source`
  );
  console.log('Task source distribution:', counts);

  console.log('Backfill complete!');
}

backfill()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
