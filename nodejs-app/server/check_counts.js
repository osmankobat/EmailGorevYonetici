import prisma from './src/lib/prisma.js';

async function check() {
  try {
    const spaces = await prisma.chatSpace.count();
    const messages = await prisma.chatMessage.count();
    console.log({ spaces, messages });
  } catch (error) {
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

check();
