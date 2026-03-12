import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import bcrypt from 'bcryptjs';

const router = Router();

// Get all notes for current user (locked notes hide content)
router.get('/', authenticate, async (req, res) => {
  try {
    const notes = await prisma.userNote.findMany({
      where: { userId: req.user.id },
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }]
    });
    // Hide content of locked notes
    const safe = notes.map(n => ({
      ...n,
      content: n.isLocked ? '' : n.content,
      pin: undefined // never expose pin hash
    }));
    res.json(safe);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Unlock a note (verify PIN, return content)
router.post('/:id/unlock', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { pin } = req.body;
    if (!pin) return res.status(400).json({ error: 'PIN gerekli' });

    const note = await prisma.userNote.findFirst({
      where: { id, userId: req.user.id }
    });
    if (!note) return res.status(404).json({ error: 'Not bulunamadı' });
    if (!note.isLocked) return res.json({ content: note.content });

    const valid = await bcrypt.compare(String(pin), note.pin);
    if (!valid) return res.status(403).json({ error: 'Yanlış PIN' });

    res.json({ content: note.content });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Set/change lock on a note
router.post('/:id/lock', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { pin, unlock } = req.body;

    const existing = await prisma.userNote.findFirst({
      where: { id, userId: req.user.id }
    });
    if (!existing) return res.status(404).json({ error: 'Not bulunamadı' });

    if (unlock) {
      // Remove lock
      await prisma.userNote.update({
        where: { id },
        data: { isLocked: false, pin: null }
      });
      return res.json({ success: true, isLocked: false });
    }

    if (!pin || String(pin).length < 4) {
      return res.status(400).json({ error: 'PIN en az 4 karakter olmalı' });
    }

    const hashedPin = await bcrypt.hash(String(pin), 10);
    await prisma.userNote.update({
      where: { id },
      data: { isLocked: true, pin: hashedPin }
    });
    res.json({ success: true, isLocked: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create a note
router.post('/', authenticate, async (req, res) => {
  try {
    const { title, content, color } = req.body;
    if (!content?.trim()) {
      return res.status(400).json({ error: 'Not içeriği gerekli' });
    }
    const note = await prisma.userNote.create({
      data: {
        userId: req.user.id,
        title: title?.trim() || null,
        content: content.trim(),
        color: color || '#fef3c7'
      }
    });
    res.status(201).json(note);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update a note
router.put('/:id', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const existing = await prisma.userNote.findFirst({
      where: { id, userId: req.user.id }
    });
    if (!existing) return res.status(404).json({ error: 'Not bulunamadı' });

    const { title, content, color, isPinned } = req.body;
    const note = await prisma.userNote.update({
      where: { id },
      data: {
        ...(title !== undefined && { title: title?.trim() || null }),
        ...(content !== undefined && { content: content.trim() }),
        ...(color !== undefined && { color }),
        ...(isPinned !== undefined && { isPinned })
      }
    });
    res.json({ ...note, pin: undefined });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete a note
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const existing = await prisma.userNote.findFirst({
      where: { id, userId: req.user.id }
    });
    if (!existing) return res.status(404).json({ error: 'Not bulunamadı' });

    await prisma.userNote.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
