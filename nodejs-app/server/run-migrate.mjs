// Run as: node server/run-migrate.mjs
// Uses prisma client to run raw SQL for migration + backfill

import { PrismaClient } from './node_modules/.prisma/client/index.js';

const prisma = new PrismaClient();

async function main() {
  // 1. Add columns via raw SQL (SQLite only supports ADD COLUMN one at a time)
  const columns = [
    ['lastMessageAt', 'DATETIME'],
    ['lastMessageText', 'TEXT'],
    ['lastMessageSender', 'TEXT'],
    ['lastReadAt', 'DATETIME'],
  ];

  for (const [col, type] of columns) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "ChatSpace" ADD COLUMN "${col}" ${type}`);
      console.log(`Added column: ${col}`);
    } catch (e) {
      if (e.message.includes('duplicate column')) {
        console.log(`Column already exists: ${col}`);
      } else {
        throw e;
      }
    }
  }

  // 2. Create index
  try {
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "ChatSpace_userId_lastMessageAt_idx" ON "ChatSpace"("userId", "lastMessageAt")`
    );
    console.log('Index created/exists');
  } catch (e) {
    console.log('Index note:', e.message);
  }

  // 3. Backfill - set lastReadAt = now for all spaces, and populate lastMessage fields
  const now = new Date();

  const spaces = await prisma.chatSpace.findMany({ select: { id: true } });
  console.log(`Backfilling ${spaces.length} spaces...`);

  for (const space of spaces) {
    const latest = await prisma.chatMessage.findFirst({
      where: { spaceId: space.id },
      orderBy: { createTime: 'desc' },
      select: { createTime: true, text: true, senderName: true }
    });

    await prisma.chatSpace.update({
      where: { id: space.id },
      data: {
        lastReadAt: now,
        ...(latest ? {
          lastMessageAt: latest.createTime,
          lastMessageText: (latest.text || '').substring(0, 200),
          lastMessageSender: latest.senderName,
        } : {})
      }
    });
  }

  console.log('Backfill complete.');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
