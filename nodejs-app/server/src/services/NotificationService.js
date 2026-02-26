import prisma from '../lib/prisma.js';

class NotificationService {
  // Create a notification
  static async create(userId, type, message, taskId = null) {
    return prisma.notification.create({
      data: {
        userId,
        type,
        message,
        taskId
      }
    });
  }

  // Create notifications for multiple users
  static async createBulk(userIds, type, message, taskId = null) {
    const notifications = userIds.map(userId => ({
      userId,
      type,
      message,
      taskId
    }));

    return prisma.notification.createMany({
      data: notifications
    });
  }

  // Get notifications for a user
  static async getForUser(userId, options = {}) {
    const { page = 1, limit = 20, unreadOnly = false } = options;
    const skip = (page - 1) * limit;

    const where = { userId };
    if (unreadOnly) {
      where.read = false;
    }

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        include: {
          task: {
            select: { id: true, title: true, status: true }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      }),
      prisma.notification.count({ where })
    ]);

    return { notifications, total, page, limit };
  }

  // Get unread count
  static async getUnreadCount(userId) {
    return prisma.notification.count({
      where: { userId, read: false }
    });
  }

  // Mark as read
  static async markAsRead(notificationId, userId) {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId }
    });

    if (!notification || notification.userId !== userId) {
      throw new Error('Notification not found');
    }

    return prisma.notification.update({
      where: { id: notificationId },
      data: { read: true }
    });
  }

  // Mark all as read
  static async markAllAsRead(userId) {
    return prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true }
    });
  }

  // Delete notification
  static async delete(notificationId, userId) {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId }
    });

    if (!notification || notification.userId !== userId) {
      throw new Error('Notification not found');
    }

    return prisma.notification.delete({
      where: { id: notificationId }
    });
  }

  // Notify task assignment
  static async notifyAssignment(taskId, assigneeId, assignerUsername) {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { title: true }
    });

    if (!task) return null;

    return this.create(
      assigneeId,
      'assignment',
      `${assignerUsername} size "${task.title}" görevini atadı`,
      taskId
    );
  }

  // Notify mention
  static async notifyMention(taskId, mentionedUserIds, mentionerUsername) {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { title: true }
    });

    if (!task) return null;

    return this.createBulk(
      mentionedUserIds,
      'mention',
      `${mentionerUsername} sizi "${task.title}" görevinde etiketledi`,
      taskId
    );
  }

  // Notify task status change
  static async notifyStatusChange(taskId, newStatus, changerUsername) {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { title: true, assigneeId: true }
    });

    if (!task || !task.assigneeId) return null;

    return this.create(
      task.assigneeId,
      'status_change',
      `"${task.title}" görevi ${newStatus} durumuna güncellendi`,
      taskId
    );
  }

  // Notify due date approaching
  static async notifyDueDateApproaching(taskId, hoursLeft) {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { title: true, assigneeId: true }
    });

    if (!task || !task.assigneeId) return null;

    return this.create(
      task.assigneeId,
      'due_date',
      `"${task.title}" görevinin bitiş tarihine ${hoursLeft} saat kaldı`,
      taskId
    );
  }
}

export default NotificationService;
