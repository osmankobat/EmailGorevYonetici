import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { sseManager } from './sseManager.js';
import {
  getAuthenticatedClient,
  syncSpaceMessages,
  isInvalidGrantError
} from './GoogleChatService.js';

class ChatSyncScheduler {
  constructor() {
    this.interval = null;
    this.running = false;
    this.intervalMs = 5_000; // 5 saniye (real-time için agresif polling)
  }

  start() {
    if (this.interval) return;

    logger.info('Chat sync scheduler started (every 5s)');
    this.interval = setInterval(() => this.syncAll(), this.intervalMs);
    // Initial check after 15 seconds (give server time to boot)
    setTimeout(() => this.syncAll(), 15_000);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      logger.info('Chat sync scheduler stopped');
    }
  }

  async syncAll() {
    if (this.running) return;
    this.running = true;

    try {
      // Sync for ALL users with chat credentials (not just SSE-connected)
      const users = await prisma.user.findMany({
        where: {
          chatCredentials: { not: null }
        }
      });

      for (const user of users) {
        try {
          await this.syncUserSpaces(user);
        } catch (error) {
          if (isInvalidGrantError(error)) {
            await prisma.user.update({
              where: { id: user.id },
              data: { chatCredentials: null, chatConnectedAt: null }
            });
            logger.error(`Chat sync: invalid grant for user ${user.id}, credentials cleared`);
          } else {
            logger.error(`Chat sync error for user ${user.id}`, { error: error.message });
          }
        }
      }
    } catch (error) {
      logger.error('Chat sync scheduler error', { error: error.message });
    } finally {
      this.running = false;
    }
  }

  async syncUserSpaces(user) {
    const spaces = await prisma.chatSpace.findMany({
      where: { userId: user.id, isActive: true }
    });

    if (spaces.length === 0) return;

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);

    // Listen for token refresh
    oauth2Client.on('tokens', async (tokens) => {
      try {
        const current = JSON.parse(user.chatCredentials);
        const updated = { ...current, ...tokens };
        await prisma.user.update({
          where: { id: user.id },
          data: { chatCredentials: JSON.stringify(updated) }
        });
      } catch (err) {
        logger.error('Token refresh save error', { error: err.message });
      }
    });

    for (const space of spaces) {
      try {
        const beforeCount = await prisma.chatMessage.count({
          where: { spaceId: space.id }
        });

        await syncSpaceMessages(space, user, oauth2Client);

        const afterCount = await prisma.chatMessage.count({
          where: { spaceId: space.id }
        });

        if (afterCount > beforeCount) {
          // New messages detected - push via SSE
          const newMessages = await prisma.chatMessage.findMany({
            where: { spaceId: space.id },
            orderBy: { createTime: 'desc' },
            take: afterCount - beforeCount
          });

          for (const msg of newMessages) {
            if (!msg.isSentByMe) {
              // Save notification to DB (persists even when user is offline)
              const notifMessage = `${msg.senderName || 'Birisi'}: ${(msg.text || '').substring(0, 100)}`;
              await prisma.notification.create({
                data: {
                  userId: user.id,
                  type: 'chat_message',
                  message: notifMessage,
                }
              });

              // SSE real-time push (if user is connected)
              sseManager.broadcast(user.id, {
                type: 'chat_message',
                spaceId: space.id,
                spaceName: space.displayName,
                messageId: msg.id,
                senderName: msg.senderName,
                text: (msg.text || '').substring(0, 200),
                createTime: msg.createTime,
                fullMessage: {
                  id: msg.id,
                  messageId: msg.messageId,
                  senderName: msg.senderName,
                  senderEmail: msg.senderEmail,
                  text: msg.text,
                  createTime: msg.createTime,
                  threadId: msg.threadId,
                  isSentByMe: msg.isSentByMe,
                  taskCreated: msg.taskCreated,
                  reactions: msg.reactions,
                  attachments: msg.attachments,
                  editedAt: msg.editedAt,
                  task: null
                }
              });
            }
          }
        }
      } catch (error) {
        logger.error(`Chat sync error for space ${space.id}`, { error: error.message });
      }
    }
  }
}

export const chatSyncScheduler = new ChatSyncScheduler();
