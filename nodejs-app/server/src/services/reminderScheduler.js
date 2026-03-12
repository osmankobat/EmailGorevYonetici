import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { sseManager } from './sseManager.js';

class ReminderScheduler {
  constructor() {
    this.interval = null;
    this.recurringInterval = null;
    this.checkIntervalMs = 30000; // 30 saniye
    this.recurringIntervalMs = 5 * 60 * 1000; // 5 dakika
  }

  start() {
    logger.info('Reminder scheduler started');
    this.check();
    this.interval = setInterval(() => this.check(), this.checkIntervalMs);

    // Recurring task processor
    logger.info('Recurring task scheduler started');
    this.processRecurring();
    this.recurringInterval = setInterval(() => this.processRecurring(), this.recurringIntervalMs);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      logger.info('Reminder scheduler stopped');
    }
    if (this.recurringInterval) {
      clearInterval(this.recurringInterval);
      this.recurringInterval = null;
      logger.info('Recurring task scheduler stopped');
    }
  }

  async check() {
    try {
      const now = new Date();
      const upcoming = await prisma.taskReminder.findMany({
        where: {
          sent: false,
          reminderTime: { lte: now }
        },
        include: {
          task: {
            select: { id: true, title: true, priority: true, status: true, assigneeId: true }
          }
        }
      });

      for (const reminder of upcoming) {
        if (reminder.task.status === 'completed') {
          await prisma.taskReminder.update({
            where: { id: reminder.id },
            data: { sent: true, sentAt: now }
          });
          continue;
        }

        await prisma.taskReminder.update({
          where: { id: reminder.id },
          data: { sent: true, sentAt: now }
        });

        this.broadcastReminder(reminder);
      }
    } catch (error) {
      logger.error('Reminder check error', { error: error.message, stack: error.stack });
    }
  }

  async processRecurring() {
    try {
      const now = new Date();
      const due = await prisma.recurringTask.findMany({
        where: {
          isActive: true,
          nextDue: { lte: now }
        }
      });

      for (const recurring of due) {
        await prisma.task.create({
          data: {
            title: recurring.title,
            description: recurring.description,
            priority: recurring.priority,
            category: recurring.category,
            dueDate: recurring.nextDue,
            assigneeId: recurring.assigneeId,
            source: 'recurring'
          }
        });

        const nextDue = this.calculateNextDue(
          recurring.frequency,
          recurring.dayOfWeek,
          recurring.dayOfMonth,
          recurring.time
        );

        await prisma.recurringTask.update({
          where: { id: recurring.id },
          data: { lastCreated: now, nextDue }
        });

        logger.info('Recurring task created', { title: recurring.title });
      }
    } catch (error) {
      logger.error('Recurring task process error', { error: error.message, stack: error.stack });
    }
  }

  calculateNextDue(frequency, dayOfWeek, dayOfMonth, time) {
    const now = new Date();
    const next = new Date();

    if (time) {
      const [hours, minutes] = time.split(':');
      next.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    } else {
      next.setHours(9, 0, 0, 0);
    }

    switch (frequency) {
      case 'daily':
        if (next <= now) next.setDate(next.getDate() + 1);
        break;
      case 'weekly': {
        const targetDay = dayOfWeek ?? 1;
        const currentDay = next.getDay();
        let daysUntil = targetDay - currentDay;
        if (daysUntil <= 0 || (daysUntil === 0 && next <= now)) daysUntil += 7;
        next.setDate(next.getDate() + daysUntil);
        break;
      }
      case 'monthly': {
        const targetDate = dayOfMonth ?? 1;
        next.setDate(targetDate);
        if (next <= now) next.setMonth(next.getMonth() + 1);
        break;
      }
    }

    return next;
  }

  broadcastReminder(reminder) {
    const userId = reminder.task.assigneeId;
    sseManager.broadcast(userId, {
      type: 'reminder',
      id: reminder.id,
      taskId: reminder.task.id,
      taskTitle: reminder.task.title,
      priority: reminder.task.priority,
      message: reminder.message || `"${reminder.task.title}" görevi için hatırlatma!`,
      timestamp: new Date().toISOString()
    });
  }

  async getUpcoming(userId, minutes = 60) {
    const now = new Date();
    const future = new Date(now.getTime() + minutes * 60000);

    return prisma.taskReminder.findMany({
      where: {
        sent: false,
        reminderTime: { gte: now, lte: future },
        task: { assigneeId: userId }
      },
      include: {
        task: { select: { id: true, title: true, priority: true } }
      },
      orderBy: { reminderTime: 'asc' }
    });
  }
}

export const reminderScheduler = new ReminderScheduler();

