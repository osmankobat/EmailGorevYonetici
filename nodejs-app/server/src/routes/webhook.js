import { Router } from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { sseManager } from '../services/sseManager.js';

const router = Router();

// Google Chat webhook
router.post('/google-chat', async (req, res) => {
  try {
    const data = req.body;

    // 1. Ham event'i kaydet (mevcut)
    await prisma.googleChatEvent.create({
      data: {
        eventType: data.type,
        spaceName: data.space?.name,
        senderName: data.user?.displayName,
        senderEmail: data.user?.email,
        messageText: data.message?.text,
        rawJson: JSON.stringify(data)
      }
    });

    // 2. MESSAGE event'ini işle - yeni mesaj geldiğinde SSE push yap
    if (data.type === 'MESSAGE' && data.message) {
      const spaceName = data.space?.name;

      if (spaceName) {
        // Bu space'i takip eden kullanıcıları bul
        const chatSpaces = await prisma.chatSpace.findMany({
          where: { spaceId: spaceName, isActive: true },
          include: {
            user: {
              select: { id: true, email: true }
            }
          }
        });

        for (const space of chatSpaces) {
          try {
            const messageId = data.message.name;
            const messageText = data.message.text || '';
            const senderName = data.user?.displayName || 'Bilinmeyen';
            const senderEmail = data.user?.email || null;
            const createTime = data.message.createTime ? new Date(data.message.createTime) : new Date();
            const isSentByMe = senderEmail && space.user.email && senderEmail === space.user.email;

            // Mesajı ChatMessage'a upsert et
            await prisma.chatMessage.upsert({
              where: {
                spaceId_messageId: { spaceId: space.id, messageId }
              },
              update: {
                text: messageText,
                senderName,
                senderEmail,
                threadId: data.message.thread?.name || null
              },
              create: {
                spaceId: space.id,
                messageId,
                senderName,
                senderEmail,
                text: messageText,
                createTime,
                threadId: data.message.thread?.name || null,
                isSentByMe: !!isSentByMe
              }
            });

            // Space lastMessage bilgilerini güncelle
            await prisma.chatSpace.update({
              where: { id: space.id },
              data: {
                lastMessageAt: createTime,
                lastMessageText: messageText.substring(0, 200),
                lastMessageSender: senderName
              }
            });

            // SSE push (kendi mesajlarım hariç)
            if (!isSentByMe) {
              // Upsert sonrası DB'den mesajı al (id dahil)
              const savedMsg = await prisma.chatMessage.findUnique({
                where: {
                  spaceId_messageId: { spaceId: space.id, messageId }
                }
              });

              sseManager.broadcast(space.userId, {
                type: 'chat_message',
                spaceId: space.id,
                spaceName: space.displayName,
                messageId: savedMsg?.id || space.id,
                senderName,
                text: messageText.substring(0, 200),
                createTime,
                fullMessage: savedMsg ? {
                  id: savedMsg.id,
                  messageId: savedMsg.messageId,
                  senderName: savedMsg.senderName,
                  senderEmail: savedMsg.senderEmail,
                  text: savedMsg.text,
                  createTime: savedMsg.createTime,
                  threadId: savedMsg.threadId,
                  isSentByMe: savedMsg.isSentByMe,
                  taskCreated: savedMsg.taskCreated,
                  reactions: savedMsg.reactions,
                  attachments: savedMsg.attachments,
                  editedAt: savedMsg.editedAt,
                  task: null
                } : null
              });
            }
          } catch (spaceError) {
            logger.error(`Webhook: error processing space ${space.id}`, { error: spaceError.message });
          }
        }
      }
    }

    res.json({ text: 'OK' });
  } catch (error) {
    logger.error('Webhook error', { error: error.message, stack: error.stack });
    res.status(500).json({ text: 'Hata oluştu.' });
  }
});

export default router;
