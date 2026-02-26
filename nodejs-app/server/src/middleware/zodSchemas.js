import { z } from 'zod';

// ── Auth Schemas ────────────────────────────────────────────────

export const registerSchema = z.object({
  email: z.string().email('Valid email is required'),
  username: z.string().min(3, 'Username must be at least 3 characters').max(50, 'Username must be at most 50 characters'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().optional(),
  deviceInfo: z.string().optional()
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Valid email is required')
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Token is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters')
});

export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
  deviceInfo: z.string().optional(),
  rememberMe: z.boolean().optional()
});

export const verifyOtpSchema = z.object({
  tempToken: z.string({ required_error: 'tempToken is required' }),
  code: z.string().min(6, 'Code must be exactly 6 characters').max(6, 'Code must be exactly 6 characters')
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6, 'Current password must be at least 6 characters'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters')
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(1, 'Full name is required').max(100, 'Full name must be at most 100 characters')
});

// ── Task Schemas ────────────────────────────────────────────────

export const createTaskSchema = z.object({
  title: z.string().min(1, 'Title is required').max(500, 'Title must be at most 500 characters'),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).optional(),
  dueDate: z.string().datetime({ message: 'Invalid datetime string' }).optional().nullable(),
  category: z.string().optional().nullable(),
  projectId: z.number().int().optional().nullable(),
  assigneeId: z.number().int().optional().nullable(),
  estimatedHours: z.number().optional().nullable(),
  startDate: z.string().optional().nullable(),
  tags: z.array(z.number().int()).optional()
});

export const updateTaskSchema = createTaskSchema.partial();

export const taskIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Task ID must be a positive integer')
});

// ── Comment Schemas ─────────────────────────────────────────────

export const createCommentSchema = z.object({
  content: z.string().min(1, 'Content is required').max(5000, 'Content must be at most 5000 characters'),
  mentions: z.array(z.number().int()).optional()
});

// ── Project Schemas ─────────────────────────────────────────────

export const createProjectSchema = z.object({
  name: z.string().min(1, 'Project name is required').max(200, 'Project name must be at most 200 characters'),
  description: z.string().optional(),
  color: z.string().optional(),
  status: z.enum(['active', 'planning', 'on-hold', 'completed']).optional()
});

export const updateProjectSchema = createProjectSchema.partial();

// ── Filter Schemas ──────────────────────────────────────────────

export const createFilterSchema = z.object({
  name: z.string().min(1, 'Filter name is required').max(100, 'Filter name must be at most 100 characters'),
  criteria: z.object({}).passthrough()
});

// ── Tag Schemas ─────────────────────────────────────────────────

export const createTagSchema = z.object({
  name: z.string().min(1, 'Tag name is required').max(50, 'Tag name must be at most 50 characters'),
  color: z.string().optional()
});

export const updateTagSchema = createTagSchema.partial();

export const tagTaskSchema = z.object({
  tagId: z.coerce.number().int().positive('Tag ID must be a positive integer')
});

// ── Task Sub-resource Schemas ───────────────────────────────────

export const taskNoteSchema = z.object({
  content: z.string().min(1, 'Content is required').max(5000, 'Content must be at most 5000 characters'),
  noteType: z.enum(['general', 'issue', 'decision', 'action']).optional()
});

export const subtaskSchema = z.object({
  title: z.string().min(1, 'Title is required').max(500, 'Title must be at most 500 characters'),
  description: z.string().optional()
});

export const bulkStatusSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, 'At least one ID is required'),
  status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']),
  completedAt: z.string().datetime().optional().nullable()
});

export const bulkPrioritySchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, 'At least one ID is required'),
  priority: z.enum(['low', 'medium', 'high', 'urgent'])
});

export const bulkDeleteSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, 'At least one ID is required')
});

export const taskFilterCriteriaSchema = z.object({
  criteria: z.object({}).passthrough()
});

export const taskDependencySchema = z.object({
  dependsOnTaskId: z.coerce.number().int().positive('dependsOnTaskId must be a positive integer'),
  type: z.enum(['finish-to-start', 'start-to-start', 'finish-to-finish', 'start-to-finish']).optional()
});

export const criticalPathSchema = z.object({
  taskIds: z.array(z.coerce.number().int().positive()).optional().nullable()
});

// ── Update Comment Schema ───────────────────────────────────────

export const updateCommentSchema = z.object({
  content: z.string().min(1, 'Content is required').max(5000, 'Content must be at most 5000 characters'),
  mentions: z.array(z.number().int()).optional()
});

// ── Project Sub-resource Schemas ────────────────────────────────

export const projectMemberSchema = z.object({
  userId: z.coerce.number().int().positive('User ID must be a positive integer'),
  role: z.enum(['member', 'admin', 'viewer']).optional()
});

export const projectTaskSchema = z.object({
  taskId: z.coerce.number().int().positive('Task ID must be a positive integer')
});

// ── Template Schemas ────────────────────────────────────────────

export const createTemplateSchema = z.object({
  name: z.string().min(1, 'Template name is required').max(200, 'Template name must be at most 200 characters'),
  description: z.string().optional(),
  defaultTitle: z.string().optional(),
  defaultDesc: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  category: z.string().optional(),
  estimatedHours: z.number().min(0).optional(),
  subtasks: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional()
});

export const createTaskFromTemplateSchema = z.object({
  title: z.string().max(500, 'Title must be at most 500 characters').optional(),
  dueDate: z.string().datetime({ message: 'Invalid datetime string' }).optional().nullable()
});

// ── Recurring Task Schemas ──────────────────────────────────────

export const createRecurringTaskSchema = z.object({
  title: z.string().min(1, 'Title is required').max(500, 'Title must be at most 500 characters'),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  category: z.string().optional(),
  frequency: z.enum(['daily', 'weekly', 'monthly'], { required_error: 'Frequency is required' }),
  dayOfWeek: z.number().int().min(0).max(6).optional().nullable(),
  dayOfMonth: z.number().int().min(1).max(31).optional().nullable(),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be in HH:MM format').optional()
});

// ── Reminder Schemas ────────────────────────────────────────────

export const createReminderSchema = z.object({
  taskId: z.coerce.number().int().positive('Task ID must be a positive integer'),
  reminderTime: z.string().datetime({ message: 'Invalid datetime for reminderTime' }),
  reminderType: z.enum(['notification', 'email', 'both']).optional(),
  message: z.string().max(1000, 'Message must be at most 1000 characters').optional()
});

export const updateReminderSchema = z.object({
  reminderTime: z.string().datetime({ message: 'Invalid datetime for reminderTime' }).optional(),
  reminderType: z.enum(['notification', 'email', 'both']).optional(),
  message: z.string().max(1000, 'Message must be at most 1000 characters').optional()
});

// ── Report Schemas ──────────────────────────────────────────────

export const createReportTemplateSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200, 'Name must be at most 200 characters'),
  metrics: z.array(z.string()).min(1, 'At least one metric is required'),
  filters: z.object({}).passthrough().optional(),
  groupBy: z.string().optional(),
  dateRange: z.object({
    type: z.string()
  }).passthrough().optional(),
  chartType: z.enum(['bar', 'line', 'pie', 'doughnut', 'radar']).optional()
});

export const generateReportSchema = z.object({
  templateId: z.number().int().positive().optional(),
  metrics: z.array(z.string()).optional(),
  filters: z.object({}).passthrough().optional(),
  dateRange: z.object({
    type: z.string()
  }).passthrough().optional()
});

// ── User Schemas (Admin) ────────────────────────────────────────

export const createUserSchema = z.object({
  email: z.string().email('Valid email is required'),
  username: z.string().min(3, 'Username must be at least 3 characters').max(50, 'Username must be at most 50 characters'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  fullName: z.string().optional(),
  role: z.enum(['user', 'admin']).optional()
});

export const updateUserSchema = z.object({
  fullName: z.string().optional(),
  role: z.enum(['user', 'admin']).optional(),
  isActive: z.boolean().optional(),
  twoFactorEnabled: z.boolean().optional()
});

export const adminResetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Password must be at least 6 characters')
});

// ── Time Entry Schemas ──────────────────────────────────────────

export const startTimerSchema = z.object({
  taskId: z.coerce.number().int().positive('Task ID must be a positive integer'),
  description: z.string().max(1000, 'Description must be at most 1000 characters').optional()
});

export const manualTimeEntrySchema = z.object({
  taskId: z.coerce.number().int().positive('Task ID must be a positive integer'),
  startTime: z.string().datetime({ message: 'Invalid datetime for startTime' }),
  endTime: z.string().datetime({ message: 'Invalid datetime for endTime' }),
  description: z.string().max(1000, 'Description must be at most 1000 characters').optional()
});

// ── Dashboard Schemas ───────────────────────────────────────────

export const createDashboardSchema = z.object({
  name: z.string().min(1, 'Dashboard name is required').max(200, 'Dashboard name must be at most 200 characters'),
  description: z.string().optional(),
  script: z.string().min(1, 'Script filename is required'),
  category: z.string().optional(),
  icon: z.string().optional()
});

export const updateDashboardSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  script: z.string().optional(),
  category: z.string().optional(),
  icon: z.string().optional(),
  enabled: z.boolean().optional(),
  refreshInterval: z.number().int().positive().optional(),
  order: z.number().int().positive().optional()
});

export const reorderDashboardsSchema = z.object({
  order: z.array(z.string()).min(1, 'Order array is required')
});

export const uploadScriptSchema = z.object({
  filename: z.string().min(1, 'Filename is required').regex(/\.py$/, 'Only .py files are allowed'),
  content: z.string().min(1, 'Content is required')
});

export const updateScriptSchema = z.object({
  content: z.string().min(1, 'Content is required')
});

// ── Export / Import Schemas ─────────────────────────────────────

export const importTasksSchema = z.object({
  tasks: z.array(z.object({
    title: z.string().min(1, 'Task title is required'),
    description: z.string().optional(),
    status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    category: z.string().optional(),
    dueDate: z.string().optional().nullable(),
    progress: z.number().min(0).max(100).optional(),
    estimatedHours: z.number().min(0).optional(),
    tags: z.array(z.string()).optional(),
    subtasks: z.array(z.object({
      title: z.string(),
      completed: z.boolean().optional()
    })).optional(),
    notes: z.array(z.object({
      content: z.string(),
      noteType: z.string().optional()
    })).optional()
  })).min(1, 'At least one task is required')
});

// ── Filter Apply Schema ─────────────────────────────────────────

export const applyFilterSchema = z.object({
  criteria: z.object({}).passthrough()
});
