/**
 * Backfill script: Set source field for existing tasks
 * - Tasks with emailId → source = 'email'
 * - Tasks linked via ChatMessage → source = 'chat'
 * - All others (already default 'manual' from schema)
 *
 * Run: node server/scripts/backfill-task-source.js
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function backfill() {
  console.log('Starting task source backfill...');

  // 1. Set source = 'email' for tasks that have emailId
  const emailResult = await prisma.task.updateMany({
    where: {
      emailId: { not: null },
      source: 'manual'  // Only update those still at default
    },
    data: { source: 'email' }
  });
  console.log(`Updated ${emailResult.count} tasks to source='email'`);

  // 2. Set source = 'chat' for tasks linked via ChatMessage
  const chatMessages = await prisma.chatMessage.findMany({
    where: { taskId: { not: null } },
    select: { taskId: true }
  });
  const chatTaskIds = [...new Set(chatMessages.map(m => m.taskId).filter(Boolean))];

  if (chatTaskIds.length > 0) {
    const chatResult = await prisma.task.updateMany({
      where: {
        id: { in: chatTaskIds },
        source: 'manual'  // Only update those still at default
      },
      data: { source: 'chat' }
    });
    console.log(`Updated ${chatResult.count} tasks to source='chat'`);
  } else {
    console.log('No chat-linked tasks found to update');
  }

  // 3. Verify counts
  const counts = await prisma.$queryRawUnsafe(
    `SELECT source, COUNT(*) as count FROM Task GROUP BY source`
  );
  console.log('Task source distribution:', counts);

  console.log('Backfill complete!');
}

backfill()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
