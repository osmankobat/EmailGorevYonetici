import { Router } from 'express';
import prisma from '../lib/prisma.js';

const router = Router();

// Google Chat webhook
router.post('/google-chat', async (req, res) => {
  try {
    const data = req.body;
    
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

    res.json({ text: '✅ Mesaj alındı ve işleme kuyruğuna eklendi.' });
  } catch (error) {
    res.status(500).json({ text: 'Hata oluştu.' });
  }
});

export default router;
