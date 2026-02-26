import prisma from '../lib/prisma.js';

/**
 * FilterService - Encapsulates filter logic for task filtering
 * 
 * This service provides methods to:
 * - Apply filters to tasks based on criteria
 * - Save filter sets for users
 * - Retrieve user's saved filter sets
 * 
 * Design Reference: .kiro/specs/advanced-task-manager-improvements/design.md
 * Section: 1. Gelişmiş Filtreleme Sistemi - Filtreleme Servisi
 */
class FilterService {
  /**
   * Apply filters to tasks based on criteria
   * 
   * @param {number} userId - The user ID to filter tasks for
   * @param {Array<FilterCriteria>} criteria - Array of filter criteria
   * @returns {Promise<Array<Task>>} Filtered tasks
   * 
   * FilterCriteria structure:
   * {
   *   field: string,
   *   operator: 'equals' | 'contains' | 'between' | 'in' | 'gt' | 'lt',
   *   value: any
   * }
   * 
   * Validates: Requirements 1.1, 1.3, 1.4, 1.5, 1.6
   * Property 1: Çoklu Filtre Kombinasyonları
   */
  async applyFilters(userId, criteria) {
    // Validate inputs
    if (!userId) {
      throw new Error('User ID is required');
    }
    
    if (!Array.isArray(criteria)) {
      throw new Error('Criteria must be an array');
    }
    
    // Build Prisma where clause
    const where = { assigneeId: userId };
    const andConditions = [];
    
    // Process each criterion
    for (const criterion of criteria) {
      const { field, operator, value } = criterion;
      
      // Validate criterion structure
      if (!field || !operator) {
        throw new Error('Each criterion must have field and operator properties');
      }
      
      // Build condition based on operator
      const condition = this._buildCondition(field, operator, value);
      if (condition) {
        andConditions.push(condition);
      }
    }
    
    // Add AND conditions if any
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }
    
    // Query tasks with filters
    const tasks = await prisma.task.findMany({
      where,
      include: {
        subtasks: true,
        notes: { 
          take: 3, 
          orderBy: { createdAt: 'desc' } 
        },
        taskTags: { 
          include: { tag: true } 
        },
        _count: { 
          select: { 
            attachments: true, 
            notes: true 
          } 
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    
    return tasks;
  }
  
  /**
   * Build a Prisma condition based on field, operator, and value
   * 
   * @private
   * @param {string} field - The field to filter on
   * @param {string} operator - The operator to use
   * @param {any} value - The value to filter by
   * @returns {Object|null} Prisma condition object
   */
  _buildCondition(field, operator, value) {
    switch (operator) {
      case 'equals':
        return { [field]: value };
        
      case 'contains':
        // For string fields, use case-insensitive contains
        return { [field]: { contains: value, mode: 'insensitive' } };
        
      case 'in':
        // Value should be an array
        if (!Array.isArray(value)) {
          throw new Error('Value for "in" operator must be an array');
        }
        return { [field]: { in: value } };
        
      case 'gt':
        return { [field]: { gt: value } };
        
      case 'lt':
        return { [field]: { lt: value } };
        
      case 'between':
        // Value should have start and end properties
        if (!value || !value.start || !value.end) {
          throw new Error('Value for "between" operator must have start and end properties');
        }
        return {
          [field]: {
            gte: value.start,
            lte: value.end
          }
        };
        
      default:
        throw new Error(`Unsupported operator: ${operator}`);
    }
  }
  
  /**
   * Save a filter set for a user
   * 
   * @param {number} userId - The user ID
   * @param {string} name - The name of the filter set
   * @param {Array<FilterCriteria>} criteria - Array of filter criteria
   * @returns {Promise<FilterSet>} The created filter set
   * 
   * Validates: Requirement 1.2
   * Property 2: Filtre Seti Round-Trip
   */
  async saveFilterSet(userId, name, criteria) {
    // Validate inputs
    if (!userId) {
      throw new Error('User ID is required');
    }
    
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      throw new Error('Name must be a non-empty string');
    }
    
    if (!Array.isArray(criteria)) {
      throw new Error('Criteria must be an array');
    }
    
    // Validate each criterion
    for (const criterion of criteria) {
      if (!criterion.field || !criterion.operator) {
        throw new Error('Each criterion must have field and operator properties');
      }
    }
    
    // Create filter set
    const filterSet = await prisma.filterSet.create({
      data: {
        name: name.trim(),
        criteria: JSON.stringify(criteria),
        userId
      }
    });
    
    // Return with parsed criteria
    return {
      ...filterSet,
      criteria: JSON.parse(filterSet.criteria)
    };
  }
  
  /**
   * Get all filter sets for a user
   * 
   * @param {number} userId - The user ID
   * @returns {Promise<Array<FilterSet>>} Array of filter sets
   * 
   * Validates: Requirement 1.3
   */
  async getUserFilterSets(userId) {
    // Validate input
    if (!userId) {
      throw new Error('User ID is required');
    }
    
    // Query filter sets
    const filterSets = await prisma.filterSet.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
    
    // Parse JSON criteria for each filter set
    return filterSets.map(fs => ({
      ...fs,
      criteria: JSON.parse(fs.criteria)
    }));
  }
  
  /**
   * Delete a filter set
   * 
   * @param {number} filterSetId - The filter set ID
   * @param {number} userId - The user ID (for authorization)
   * @returns {Promise<boolean>} True if deleted successfully
   * @throws {Error} If filter set not found or unauthorized
   */
  async deleteFilterSet(filterSetId, userId) {
    // Validate inputs
    if (!filterSetId) {
      throw new Error('Filter set ID is required');
    }
    
    if (!userId) {
      throw new Error('User ID is required');
    }
    
    // Check if filter set exists and belongs to user
    const filterSet = await prisma.filterSet.findUnique({
      where: { id: filterSetId }
    });
    
    if (!filterSet) {
      throw new Error('Filter set not found');
    }
    
    if (filterSet.userId !== userId) {
      throw new Error('Unauthorized: Filter set does not belong to user');
    }
    
    // Delete filter set
    await prisma.filterSet.delete({
      where: { id: filterSetId }
    });
    
    return true;
  }
  
  /**
   * Get a single filter set by ID
   * 
   * @param {number} filterSetId - The filter set ID
   * @param {number} userId - The user ID (for authorization)
   * @returns {Promise<FilterSet>} The filter set
   * @throws {Error} If filter set not found or unauthorized
   */
  async getFilterSetById(filterSetId, userId) {
    // Validate inputs
    if (!filterSetId) {
      throw new Error('Filter set ID is required');
    }
    
    if (!userId) {
      throw new Error('User ID is required');
    }
    
    // Query filter set
    const filterSet = await prisma.filterSet.findUnique({
      where: { id: filterSetId }
    });
    
    if (!filterSet) {
      throw new Error('Filter set not found');
    }
    
    if (filterSet.userId !== userId) {
      throw new Error('Unauthorized: Filter set does not belong to user');
    }
    
    // Return with parsed criteria
    return {
      ...filterSet,
      criteria: JSON.parse(filterSet.criteria)
    };
  }
}

// Export singleton instance
export default new FilterService();
