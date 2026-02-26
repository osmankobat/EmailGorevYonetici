import prisma from '../lib/prisma.js';

// Role-based access control middleware
const ROLES = {
  admin: ['admin'],
  manager: ['admin', 'manager'],
  user: ['admin', 'manager', 'user']
};

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const userRole = req.user.role || 'user';
    const hasPermission = allowedRoles.some(role =>
      ROLES[role]?.includes(userRole) || role === userRole
    );

    if (!hasPermission) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
}

// Resource ownership check
export function requireOwnership(resourceType) {
  return async (req, res, next) => {
    try {
      const resourceId = parseInt(req.params.id);

      if (isNaN(resourceId)) {
        return res.status(400).json({ error: 'Invalid resource ID' });
      }

      let resource;
      let ownerId;

      switch (resourceType) {
        case 'task':
          resource = await prisma.task.findUnique({
            where: { id: resourceId },
            select: { assigneeId: true }
          });
          ownerId = resource?.assigneeId;
          break;

        case 'comment':
          resource = await prisma.comment.findUnique({
            where: { id: resourceId },
            select: { userId: true }
          });
          ownerId = resource?.userId;
          break;

        case 'notification':
          resource = await prisma.notification.findUnique({
            where: { id: resourceId },
            select: { userId: true }
          });
          ownerId = resource?.userId;
          break;

        case 'filterSet':
          resource = await prisma.filterSet.findUnique({
            where: { id: resourceId },
            select: { userId: true }
          });
          ownerId = resource?.userId;
          break;

        case 'reportTemplate':
          resource = await prisma.reportTemplate.findUnique({
            where: { id: resourceId },
            select: { userId: true }
          });
          ownerId = resource?.userId;
          break;

        default:
          return res.status(500).json({ error: 'Unknown resource type' });
      }

      if (!resource) {
        return res.status(404).json({ error: 'Resource not found' });
      }

      // Allow admins to access any resource
      if (req.user.role === 'admin') {
        req.resource = resource;
        return next();
      }

      // Check ownership
      if (ownerId !== req.user.id) {
        return res.status(403).json({ error: 'Access denied to this resource' });
      }

      req.resource = resource;
      next();
    } catch (error) {
      console.error('Authorization error:', error);
      res.status(500).json({ error: 'Authorization check failed' });
    }
  };
}

// Check if user can access task
export async function canAccessTask(userId, taskId, userRole = 'user') {
  if (userRole === 'admin') return true;

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { assigneeId: true }
  });

  if (!task) return false;

  // Managers can access all tasks
  if (userRole === 'manager') return true;

  return task.assigneeId === userId;
}

// Middleware to attach permissions to request
export function attachPermissions(req, res, next) {
  const role = req.user?.role || 'user';

  req.permissions = {
    canManageUsers: ['admin'].includes(role),
    canManageAllTasks: ['admin', 'manager'].includes(role),
    canViewReports: ['admin', 'manager'].includes(role),
    canExportData: ['admin', 'manager'].includes(role),
    canDeleteTasks: ['admin', 'manager'].includes(role)
  };

  next();
}

export default { requireRole, requireOwnership, canAccessTask, attachPermissions };
