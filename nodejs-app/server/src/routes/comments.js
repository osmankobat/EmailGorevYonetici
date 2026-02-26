import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { updateCommentSchema } from '../middleware/zodSchemas.js';

const router = Router();

// Update comment
router.put('/:id', authenticate, zodValidate(updateCommentSchema), async (req, res) => {
  try {
    const commentId = parseInt(req.params.id);
    const { content, mentions } = req.body;

    // Validate input
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return res.status(400).json({ error: 'Comment content is required' });
    }

    // Validate mentions array if provided
    if (mentions !== undefined && !Array.isArray(mentions)) {
      return res.status(400).json({ error: 'Mentions must be an array' });
    }

    // Find the comment
    const existingComment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: { task: true }
    });

    if (!existingComment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    // Check ownership - only the author can edit
    if (existingComment.userId !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own comments' });
    }

    // Update the comment
    const updatedComment = await prisma.$transaction(async (tx) => {
      const comment = await tx.comment.update({
        where: { id: commentId },
        data: {
          content: content.trim(),
          mentions: JSON.stringify(mentions || [])
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              email: true
            }
          }
        }
      });

      // Create activity record for the update
      await tx.activity.create({
        data: {
          taskId: existingComment.taskId,
          userId: req.user.id,
          action: 'comment_updated',
          changes: JSON.stringify({
            commentId: comment.id,
            oldContent: existingComment.content,
            newContent: content.trim()
          })
        }
      });

      return comment;
    });

    res.json({
      ...updatedComment,
      mentions: JSON.parse(updatedComment.mentions || '[]')
    });
  } catch (error) {
    console.error('Update comment error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete comment
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const commentId = parseInt(req.params.id);

    // Find the comment
    const existingComment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: { task: true }
    });

    if (!existingComment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    // Check ownership - only the author can delete
    if (existingComment.userId !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own comments' });
    }

    // Delete the comment
    await prisma.$transaction(async (tx) => {
      await tx.comment.delete({
        where: { id: commentId }
      });

      // Create activity record for the deletion
      await tx.activity.create({
        data: {
          taskId: existingComment.taskId,
          userId: req.user.id,
          action: 'comment_deleted',
          changes: JSON.stringify({
            commentId,
            deletedContent: existingComment.content
          })
        }
      });
    });

    res.json({ success: true, message: 'Comment deleted successfully' });
  } catch (error) {
    console.error('Delete comment error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
