import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting backfill for createdById and changedById...');

  // 1. Task.createdById → copy from assigneeId (best guess for existing data)
  const taskResult = await prisma.$executeRaw`UPDATE Task SET createdById = assigneeId WHERE createdById IS NULL`;
  console.log(`Updated ${taskResult} tasks with createdById from assigneeId`);

  // 2. TaskHistory.changedById → find User by changedBy (email)
  const histories = await prisma.taskHistory.findMany({
    where: { changedById: null, changedBy: { not: null } }
  });

  let updated = 0;
  for (const h of histories) {
    const user = await prisma.user.findFirst({
      where: { email: h.changedBy }
    });
    if (user) {
      await prisma.taskHistory.update({
        where: { id: h.id },
        data: { changedById: user.id }
      });
      updated++;
    }
  }
  console.log(`Updated ${updated}/${histories.length} task histories with changedById`);

  console.log('Backfill completed.');
}

main()
  .catch((e) => {
    console.error('Backfill error:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
