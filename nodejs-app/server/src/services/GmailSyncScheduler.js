import prisma from '../lib/prisma.js';
import { performSync } from '../routes/gmail.js';

class GmailSyncScheduler {
  constructor() {
    this.interval = null;
    this.running = false;
  }

  start() {
    if (this.interval) return;

    console.log('Gmail sync scheduler started (checking every 10s)');

    this.interval = setInterval(() => this.check(), 10 * 1000);
    // Initial check after 10 seconds
    setTimeout(() => this.check(), 10 * 1000);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  async check() {
    if (this.running) return;
    this.running = true;

    try {
      const users = await prisma.user.findMany({
        where: {
          gmailAutoSync: true,
          googleCredentials: { not: null },
          isActive: true
        },
        select: {
          id: true,
          gmailSyncInterval: true,
          emailSyncs: {
            orderBy: { syncedAt: 'desc' },
            take: 1,
            select: { syncedAt: true }
          }
        }
      });

      for (const user of users) {
        const lastSync = user.emailSyncs[0]?.syncedAt;
        const intervalMs = user.gmailSyncInterval * 1000; // gmailSyncInterval is in seconds
        const now = Date.now();

        if (!lastSync || (now - new Date(lastSync).getTime()) >= intervalMs) {
          try {
            console.log(`Auto-syncing Gmail for user ${user.id}`);
            await performSync(user.id);
          } catch (error) {
            console.error(`Gmail auto-sync error for user ${user.id}:`, error.message);
          }
        }
      }
    } catch (error) {
      console.error('Gmail sync scheduler error:', error.message);
    } finally {
      this.running = false;
    }
  }
}

export const gmailSyncScheduler = new GmailSyncScheduler();
export default gmailSyncScheduler;
