/**
 * Backfill script: Fix incorrect isSentByMe values in ChatMessage table.
 *
 * The bug: People API sometimes returns the authenticated user's own email
 * when resolving other users' profiles, causing all messages to be marked
 * as isSentByMe: true.
 *
 * Fix logic:
 * - If senderEmail is null → isSentByMe = false (safe default)
 * - If senderEmail doesn't match the space owner's email → isSentByMe = false
 * - If senderEmail matches the space owner's email → isSentByMe = true
 *
 * Run: node server/scripts/fix-is-sent-by-me.js
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function fix() {
  console.log('Starting isSentByMe fix...\n');

  const spaces = await prisma.chatSpace.findMany({
    include: { user: true }
  });

  console.log(`Found ${spaces.length} spaces to process.\n`);

  let totalFixed = 0;

  for (const space of spaces) {
    const userEmail = space.user?.email;
    if (!userEmail) {
      console.log(`[SKIP] Space "${space.displayName}" (id=${space.id}) — user has no email`);
      continue;
    }

    // Fix messages where isSentByMe=true but senderEmail is null or doesn't match
    const result = await prisma.chatMessage.updateMany({
      where: {
        spaceId: space.id,
        isSentByMe: true,
        OR: [
          { senderEmail: null },
          { NOT: { senderEmail: { equals: userEmail, mode: 'insensitive' } } }
        ]
      },
      data: { isSentByMe: false }
    });

    if (result.count > 0) {
      console.log(`[FIXED] Space "${space.displayName}" (id=${space.id}): ${result.count} messages set to isSentByMe=false`);
      totalFixed += result.count;
    }

    // Also fix the reverse: messages where isSentByMe=false but senderEmail matches
    const reverseResult = await prisma.chatMessage.updateMany({
      where: {
        spaceId: space.id,
        isSentByMe: false,
        senderEmail: { equals: userEmail, mode: 'insensitive' }
      },
      data: { isSentByMe: true }
    });

    if (reverseResult.count > 0) {
      console.log(`[FIXED] Space "${space.displayName}" (id=${space.id}): ${reverseResult.count} messages set to isSentByMe=true`);
      totalFixed += reverseResult.count;
    }
  }

  console.log(`\nDone! Fixed ${totalFixed} messages total.`);
}

fix()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
