import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  // Admin kullanıcısı oluştur
  const passwordHash = await bcrypt.hash('1234', 10);
  
  const admin = await prisma.user.upsert({
    where: { email: 'admin@admin.com' },
    update: {},
    create: {
      email: 'admin@admin.com',
      username: 'admin',
      passwordHash: passwordHash,
      fullName: 'Admin User',
      role: 'admin',
      isActive: true
    }
  });

  console.log('✅ Admin kullanıcısı oluşturuldu:');
  console.log('   Email: admin@admin.com');
  console.log('   Şifre: 1234');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
