import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function backfill() {
  const now = new Date();

  // Tüm aktif space'leri al
  const spaces = await prisma.chatSpace.findMany({
    where: { isActive: true },
    select: { id: true, spaceId: true, displayName: true }
  });

  console.log(`Toplam ${spaces.length} space bulundu, backfill basliyor...\n`);

  let updatedCount = 0;
  let skippedCount = 0;

  for (const space of spaces) {
    // Her space icin en son mesaji bul
    const latestMessage = await prisma.chatMessage.findFirst({
      where: { spaceId: space.id },
      orderBy: { createTime: 'desc' },
      select: { createTime: true, text: true, senderName: true }
    });

    const updateData = {
      lastReadAt: now // Mevcut mesajlari "okunmus" say
    };

    if (latestMessage) {
      updateData.lastMessageAt = latestMessage.createTime;
      updateData.lastMessageText = (latestMessage.text || '').substring(0, 200);
      updateData.lastMessageSender = latestMessage.senderName;
    }

    await prisma.chatSpace.update({
      where: { id: space.id },
      data: updateData
    });

    if (latestMessage) {
      updatedCount++;
      console.log(`[OK] Space #${space.id} "${space.displayName}" -> lastMessageAt=${latestMessage.createTime.toISOString()}, sender="${latestMessage.senderName}", text="${(latestMessage.text || '').substring(0, 60)}..."`);
    } else {
      skippedCount++;
      console.log(`[--] Space #${space.id} "${space.displayName}" -> mesaj yok, sadece lastReadAt set edildi`);
    }
  }

  console.log(`\nBackfill tamamlandi!`);
  console.log(`  Mesajli space: ${updatedCount}`);
  console.log(`  Mesajsiz space: ${skippedCount}`);
  console.log(`  Toplam: ${spaces.length}`);
  console.log(`  lastReadAt: ${now.toISOString()}`);
}

backfill()
  .catch(err => {
    console.error('Backfill hatasi:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
