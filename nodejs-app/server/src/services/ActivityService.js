import prisma from '../lib/prisma.js';

class ActivityService {
  // Log an activity
  static async log(taskId, userId, action, changes = {}) {
    return prisma.activity.create({
      data: {
        taskId,
        userId,
        action,
        changes: JSON.stringify(changes)
      }
    });
  }

  // Get activities for a task
  static async getForTask(taskId, options = {}) {
    const { page = 1, limit = 20 } = options;
    const skip = (page - 1) * limit;

    const [activities, total] = await Promise.all([
      prisma.activity.findMany({
        where: { taskId },
        include: {
          user: {
            select: { id: true, username: true, fullName: true }
          }
        },
        orderBy: { timestamp: 'desc' },
        skip,
        take: limit
      }),
      prisma.activity.count({ where: { taskId } })
    ]);

    // Parse changes JSON
    const parsedActivities = activities.map(a => ({
      ...a,
      changes: JSON.parse(a.changes || '{}')
    }));

    return { activities: parsedActivities, total, page, limit };
  }

  // Get activities for a user
  static async getForUser(userId, options = {}) {
    const { page = 1, limit = 20 } = options;
    const skip = (page - 1) * limit;

    const [activities, total] = await Promise.all([
      prisma.activity.findMany({
        where: { userId },
        include: {
          task: {
            select: { id: true, title: true }
          }
        },
        orderBy: { timestamp: 'desc' },
        skip,
        take: limit
      }),
      prisma.activity.count({ where: { userId } })
    ]);

    const parsedActivities = activities.map(a => ({
      ...a,
      changes: JSON.parse(a.changes || '{}')
    }));

    return { activities: parsedActivities, total, page, limit };
  }

  // Get recent activities (global)
  static async getRecent(limit = 50) {
    const activities = await prisma.activity.findMany({
      include: {
        user: {
          select: { id: true, username: true, fullName: true }
        },
        task: {
          select: { id: true, title: true }
        }
      },
      orderBy: { timestamp: 'desc' },
      take: limit
    });

    return activities.map(a => ({
      ...a,
      changes: JSON.parse(a.changes || '{}')
    }));
  }

  // Log task created
  static async logTaskCreated(taskId, userId, taskTitle) {
    return this.log(taskId, userId, 'created', { title: taskTitle });
  }

  // Log task updated
  static async logTaskUpdated(taskId, userId, changes) {
    return this.log(taskId, userId, 'updated', changes);
  }

  // Log task status changed
  static async logStatusChanged(taskId, userId, oldStatus, newStatus) {
    return this.log(taskId, userId, 'status_changed', {
      from: oldStatus,
      to: newStatus
    });
  }

  // Log task assigned
  static async logAssigned(taskId, userId, assigneeId, assigneeName) {
    return this.log(taskId, userId, 'assigned', {
      assigneeId,
      assigneeName
    });
  }

  // Log comment added
  static async logCommentAdded(taskId, userId, commentId) {
    return this.log(taskId, userId, 'commented', { commentId });
  }

  // Log dependency added
  static async logDependencyAdded(taskId, userId, dependsOnTaskId) {
    return this.log(taskId, userId, 'dependency_added', { dependsOnTaskId });
  }

  // Log attachment added
  static async logAttachmentAdded(taskId, userId, filename) {
    return this.log(taskId, userId, 'attachment_added', { filename });
  }

  // Get activity summary for a date range
  static async getSummary(startDate, endDate, userId = null) {
    const where = {
      timestamp: {
        gte: startDate,
        lte: endDate
      }
    };

    if (userId) {
      where.userId = userId;
    }

    const activities = await prisma.activity.groupBy({
      by: ['action'],
      where,
      _count: { action: true }
    });

    return activities.reduce((acc, item) => {
      acc[item.action] = item._count.action;
      return acc;
    }, {});
  }
}

export default ActivityService;
