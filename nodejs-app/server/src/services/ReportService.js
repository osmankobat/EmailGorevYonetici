import prisma from '../lib/prisma.js';

class ReportService {
  // Get task statistics
  static async getTaskStats(filters = {}) {
    const where = this.buildWhereClause(filters);

    const [total, byStatus, byPriority, byCategory] = await Promise.all([
      prisma.task.count({ where }),
      prisma.task.groupBy({
        by: ['status'],
        where,
        _count: { status: true }
      }),
      prisma.task.groupBy({
        by: ['priority'],
        where,
        _count: { priority: true }
      }),
      prisma.task.groupBy({
        by: ['category'],
        where,
        _count: { category: true }
      })
    ]);

    return {
      total,
      byStatus: this.groupByToObject(byStatus, 'status'),
      byPriority: this.groupByToObject(byPriority, 'priority'),
      byCategory: this.groupByToObject(byCategory, 'category')
    };
  }

  // Get completion metrics
  static async getCompletionMetrics(startDate, endDate) {
    const completed = await prisma.task.count({
      where: {
        status: 'completed',
        completedAt: {
          gte: startDate,
          lte: endDate
        }
      }
    });

    const created = await prisma.task.count({
      where: {
        createdAt: {
          gte: startDate,
          lte: endDate
        }
      }
    });

    const overdue = await prisma.task.count({
      where: {
        status: { not: 'completed' },
        dueDate: { lt: new Date() }
      }
    });

    return { completed, created, overdue };
  }

  // Get time tracking summary
  static async getTimeTrackingSummary(startDate, endDate, userId = null) {
    const where = {
      startTime: {
        gte: startDate,
        lte: endDate
      }
    };

    if (userId) {
      where.userId = userId;
    }

    const entries = await prisma.timeEntry.findMany({
      where,
      include: {
        task: { select: { id: true, title: true, category: true } }
      }
    });

    const totalMinutes = entries.reduce((sum, e) => sum + (e.durationMinutes || 0), 0);
    const byTask = {};
    const byCategory = {};

    entries.forEach(e => {
      if (e.task) {
        byTask[e.task.id] = (byTask[e.task.id] || 0) + (e.durationMinutes || 0);
        byCategory[e.task.category] = (byCategory[e.task.category] || 0) + (e.durationMinutes || 0);
      }
    });

    return {
      totalMinutes,
      totalHours: Math.round(totalMinutes / 60 * 10) / 10,
      byTask,
      byCategory,
      entryCount: entries.length
    };
  }

  // Get productivity report
  static async getProductivityReport(userId, startDate, endDate) {
    const [tasks, timeEntries, activities] = await Promise.all([
      prisma.task.findMany({
        where: {
          assigneeId: userId,
          OR: [
            { createdAt: { gte: startDate, lte: endDate } },
            { completedAt: { gte: startDate, lte: endDate } }
          ]
        }
      }),
      prisma.timeEntry.findMany({
        where: {
          userId,
          startTime: { gte: startDate, lte: endDate }
        }
      }),
      prisma.activity.findMany({
        where: {
          userId,
          timestamp: { gte: startDate, lte: endDate }
        }
      })
    ]);

    const totalTimeMinutes = timeEntries.reduce((sum, e) => sum + (e.durationMinutes || 0), 0);
    const completedTasks = tasks.filter(t => t.status === 'completed').length;

    return {
      tasksCreated: tasks.filter(t => t.createdAt >= startDate).length,
      tasksCompleted: completedTasks,
      totalTimeHours: Math.round(totalTimeMinutes / 60 * 10) / 10,
      activitiesCount: activities.length,
      averageTimePerTask: completedTasks > 0
        ? Math.round(totalTimeMinutes / completedTasks)
        : 0
    };
  }

  // Generate report data
  static async generateReport(template) {
    const { metrics, filters, dateRange, groupBy } = template;
    const { startDate, endDate } = this.parseDateRange(dateRange);

    const reportData = {};

    for (const metric of metrics) {
      switch (metric) {
        case 'taskStats':
          reportData.taskStats = await this.getTaskStats(filters);
          break;
        case 'completion':
          reportData.completion = await this.getCompletionMetrics(startDate, endDate);
          break;
        case 'timeTracking':
          reportData.timeTracking = await this.getTimeTrackingSummary(startDate, endDate);
          break;
        case 'productivity':
          if (filters.userId) {
            reportData.productivity = await this.getProductivityReport(
              filters.userId, startDate, endDate
            );
          }
          break;
      }
    }

    return {
      generatedAt: new Date(),
      dateRange: { startDate, endDate },
      data: reportData
    };
  }

  // Save report template
  static async saveTemplate(userId, name, config) {
    return prisma.reportTemplate.create({
      data: {
        userId,
        name,
        metrics: JSON.stringify(config.metrics || []),
        filters: JSON.stringify(config.filters || {}),
        groupBy: config.groupBy,
        dateRange: JSON.stringify(config.dateRange || {}),
        chartType: config.chartType || 'bar'
      }
    });
  }

  // Get user templates
  static async getTemplates(userId) {
    const templates = await prisma.reportTemplate.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' }
    });

    return templates.map(t => ({
      ...t,
      metrics: JSON.parse(t.metrics),
      filters: JSON.parse(t.filters),
      dateRange: JSON.parse(t.dateRange)
    }));
  }

  // Delete template
  static async deleteTemplate(templateId, userId) {
    const template = await prisma.reportTemplate.findUnique({
      where: { id: templateId }
    });

    if (!template || template.userId !== userId) {
      throw new Error('Template not found');
    }

    return prisma.reportTemplate.delete({
      where: { id: templateId }
    });
  }

  // Helper: Build where clause from filters
  static buildWhereClause(filters) {
    const where = {};

    if (filters.status) where.status = filters.status;
    if (filters.priority) where.priority = filters.priority;
    if (filters.category) where.category = filters.category;
    if (filters.userId) where.assigneeId = filters.userId;

    if (filters.startDate || filters.endDate) {
      where.createdAt = {};
      if (filters.startDate) where.createdAt.gte = new Date(filters.startDate);
      if (filters.endDate) where.createdAt.lte = new Date(filters.endDate);
    }

    return where;
  }

  // Helper: Convert groupBy result to object
  static groupByToObject(groupByResult, field) {
    return groupByResult.reduce((acc, item) => {
      acc[item[field]] = item._count[field];
      return acc;
    }, {});
  }

  // Helper: Parse date range
  static parseDateRange(dateRange) {
    const now = new Date();
    let startDate, endDate = now;

    switch (dateRange.type) {
      case 'last7days':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'last30days':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case 'thisMonth':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'lastMonth':
        startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        endDate = new Date(now.getFullYear(), now.getMonth(), 0);
        break;
      case 'custom':
        startDate = new Date(dateRange.startDate);
        endDate = new Date(dateRange.endDate);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    return { startDate, endDate };
  }
}

export default ReportService;
