import prisma from '../lib/prisma.js';
import { emailService } from './EmailService.js';
import { gamificationService } from './GamificationService.js';

// ── Filter Criteria Builder ─────────────────────────────────

/**
 * Build a Prisma where clause from an array of filter criteria.
 * @param {Array} criteria - Array of { field, operator, value } objects
 * @param {number} userId - Current user ID for scoping
 * @returns {{ where: object }} Prisma-compatible where clause
 * @throws {Error} If criteria validation fails
 */
export function buildFilterWhere(criteria, userId) {
  if (!criteria || !Array.isArray(criteria)) {
    throw Object.assign(new Error('Criteria must be an array'), { statusCode: 400 });
  }

  const where = { assigneeId: userId };
  const andConditions = [];

  for (const criterion of criteria) {
    const { field, operator, value } = criterion;

    if (!field || !operator || value === undefined) {
      throw Object.assign(
        new Error('Each criterion must have field, operator, and value'),
        { statusCode: 400 }
      );
    }

    let condition = {};

    switch (operator) {
      case 'equals':
        condition[field] = value;
        break;

      case 'contains':
        condition[field] = { contains: value };
        break;

      case 'in':
        if (!Array.isArray(value)) {
          throw Object.assign(
            new Error("Value for 'in' operator must be an array"),
            { statusCode: 400 }
          );
        }
        condition[field] = { in: value };
        break;

      case 'gt':
        condition[field] = { gt: value };
        break;

      case 'lt':
        condition[field] = { lt: value };
        break;

      case 'between':
        if (!value.min || !value.max) {
          throw Object.assign(
            new Error("Value for 'between' operator must have min and max"),
            { statusCode: 400 }
          );
        }
        condition[field] = { gte: value.min, lte: value.max };
        break;

      default:
        throw Object.assign(
          new Error(`Unsupported operator: ${operator}`),
          { statusCode: 400 }
        );
    }

    andConditions.push(condition);
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  return where;
}

// ── Task Lifecycle ──────────────────────────────────────────

/**
 * Create a task with history entry and optional email notification.
 */
export async function createTask(data, currentUser) {
  const task = await prisma.task.create({
    data: {
      ...data,
      assigneeId: data.assigneeId || currentUser.id,
      createdById: currentUser.id,
      startDate: data.startDate || new Date()
    },
    include: { assignee: true }
  });

  await prisma.taskHistory.create({
    data: {
      taskId: task.id,
      version: 1,
      changeType: 'created',
      changeDescription: 'Görev oluşturuldu',
      changedBy: currentUser.email,
      changedById: currentUser.id
    }
  });

  // Email notification if assigned to someone else
  if (task.assigneeId && task.assigneeId !== currentUser.id && task.assignee) {
    emailService.sendTaskAssignedEmail(task, task.assignee, currentUser);
    // In-app notification
    await prisma.notification.create({
      data: {
        userId: task.assigneeId,
        type: 'assignment',
        taskId: task.id,
        message: `${currentUser.fullName || currentUser.username} size "${task.title}" görevini atadı`
      }
    });
    // SSE real-time push
    const { sseManager } = await import('./sseManager.js');
    sseManager.broadcast(task.assigneeId, {
      type: 'notification',
      payload: {
        type: 'assignment',
        taskId: task.id,
        message: `${currentUser.fullName || currentUser.username} size "${task.title}" görevini atadı`
      }
    });
  }

  return task;
}

/**
 * Update a task: record field-level history, trigger gamification,
 * and send email notifications for status / reassignment changes.
 */
export async function updateTask(id, updates, currentUser) {
  const existing = await prisma.task.findUnique({
    where: { id },
    include: { assignee: true }
  });

  if (!existing) return null;

  const task = await prisma.task.update({
    where: { id },
    data: { ...updates, version: existing.version + 1 },
    include: { assignee: true }
  });

  // Log field-level changes
  for (const [key, value] of Object.entries(updates)) {
    if (existing[key] !== value) {
      await prisma.taskHistory.create({
        data: {
          taskId: id,
          version: task.version,
          changeType: 'updated',
          fieldName: key,
          oldValue: String(existing[key] ?? ''),
          newValue: String(value ?? ''),
          changedBy: currentUser.email,
          changedById: currentUser.id
        }
      });
    }
  }

  // Task completed → gamification + notification
  if (updates.status === 'completed' && existing.status !== 'completed') {
    gamificationService.onTaskCompleted(currentUser.id, task);

    if (existing.assignee && existing.assigneeId !== currentUser.id) {
      emailService.sendTaskCompletedEmail(task, existing.assignee, currentUser);
    }
  }

  // Task reassigned → notification
  if (updates.assigneeId && updates.assigneeId !== existing.assigneeId) {
    const newAssignee = await prisma.user.findUnique({ where: { id: updates.assigneeId } });
    if (newAssignee && newAssignee.id !== currentUser.id) {
      emailService.sendTaskAssignedEmail(task, newAssignee, currentUser);
      // In-app notification
      await prisma.notification.create({
        data: {
          userId: newAssignee.id,
          type: 'assignment',
          taskId: id,
          message: `${currentUser.fullName || currentUser.username} size "${task.title}" görevini atadı`
        }
      });
      const { sseManager } = await import('./sseManager.js');
      sseManager.broadcast(newAssignee.id, {
        type: 'notification',
        payload: {
          type: 'assignment',
          taskId: id,
          message: `${currentUser.fullName || currentUser.username} size "${task.title}" görevini atadı`
        }
      });
    }
  }

  return task;
}

// ── Comment System ──────────────────────────────────────────

/**
 * Add a comment to a task with activity logging and mention notifications.
 * Uses a Prisma transaction for atomicity.
 */
export async function addComment(taskId, content, mentions, currentUser) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { assignee: true }
  });

  if (!task) return null;

  const result = await prisma.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: {
        taskId,
        userId: currentUser.id,
        content: content.trim(),
        mentions: JSON.stringify(mentions || [])
      },
      include: {
        user: {
          select: { id: true, username: true, fullName: true, email: true }
        }
      }
    });

    // Activity record
    await tx.activity.create({
      data: {
        taskId,
        userId: currentUser.id,
        action: 'commented',
        changes: JSON.stringify({
          comment: {
            id: comment.id,
            content: content.trim(),
            mentions: mentions || []
          }
        })
      }
    });

    // Notifications for mentioned users
    if (mentions && mentions.length > 0) {
      const mentionedUsers = await tx.user.findMany({
        where: { id: { in: mentions.map(id => parseInt(id)) } },
        select: { id: true, username: true }
      });

      const notificationPromises = mentionedUsers
        .filter(user => user.id !== currentUser.id)
        .map(user =>
          tx.notification.create({
            data: {
              userId: user.id,
              type: 'mention',
              taskId,
              message: `${currentUser.username || currentUser.email} mentioned you in a comment on "${task.title}"`
            }
          })
        );

      await Promise.all(notificationPromises);
    }

    return comment;
  });

  return result;
}
