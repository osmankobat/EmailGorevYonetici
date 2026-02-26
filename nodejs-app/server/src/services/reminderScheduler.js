import prisma from '../lib/prisma.js';

class ReminderScheduler {
  constructor() {
    this.interval = null;
    this.recurringInterval = null;
    this.checkIntervalMs = 30000; // 30 saniye
    this.recurringIntervalMs = 5 * 60 * 1000; // 5 dakika
  }

  start() {
    console.log('🔔 Reminder scheduler started');
    this.check();
    this.interval = setInterval(() => this.check(), this.checkIntervalMs);

    // Recurring task processor
    console.log('🔁 Recurring task scheduler started');
    this.processRecurring();
    this.recurringInterval = setInterval(() => this.processRecurring(), this.recurringIntervalMs);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      console.log('🔔 Reminder scheduler stopped');
    }
    if (this.recurringInterval) {
      clearInterval(this.recurringInterval);
      this.recurringInterval = null;
      console.log('🔁 Recurring task scheduler stopped');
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
      console.error('Reminder check error:', error);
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
            assigneeId: recurring.assigneeId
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

        console.log(`🔁 Recurring task created: "${recurring.title}"`);
      }
    } catch (error) {
      console.error('Recurring task process error:', error);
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

  // SSE clients
  clients = new Map();

  addClient(userId, res) {
    if (!this.clients.has(userId)) {
      this.clients.set(userId, new Set());
    }
    this.clients.get(userId).add(res);

    res.on('close', () => {
      this.clients.get(userId)?.delete(res);
    });
  }

  removeClient(userId) {
    this.clients.delete(userId);
  }

  broadcastReminder(reminder) {
    const userId = reminder.task.assigneeId;
    const clients = this.clients.get(userId);

    if (clients) {
      const data = JSON.stringify({
        type: 'reminder',
        id: reminder.id,
        taskId: reminder.task.id,
        taskTitle: reminder.task.title,
        priority: reminder.task.priority,
        message: reminder.message || `"${reminder.task.title}" görevi için hatırlatma!`,
        timestamp: new Date().toISOString()
      });

      clients.forEach(client => {
        client.write(`data: ${data}\n\n`);
      });
    }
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

