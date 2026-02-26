/**
 * Unit Tests for FilterService
 * Feature: advanced-task-manager-improvements
 * Task: 1.13 Unit Test: FilterService metotları
 * 
 * Prerequisites:
 * Run: npm install --save-dev jest fast-check
 * 
 * To run tests:
 * npm test -- FilterService.test.js
 */

import { jest } from '@jest/globals';
import fc from 'fast-check';
import FilterService from '../FilterService.js';
import prisma from '../../lib/prisma.js';

// Mock Prisma
jest.mock('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    filterSet: {
      findMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    task: {
      findMany: jest.fn(),
    },
  },
}));

describe('FilterService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('applyFilters', () => {
    describe('Unit Tests', () => {
      it('should throw error when userId is not provided', async () => {
        await expect(FilterService.applyFilters(null, [])).rejects.toThrow('User ID is required');
        await expect(FilterService.applyFilters(undefined, [])).rejects.toThrow('User ID is required');
      });

      it('should throw error when criteria is not an array', async () => {
        await expect(FilterService.applyFilters(1, null)).rejects.toThrow('Criteria must be an array');
        await expect(FilterService.applyFilters(1, 'not-array')).rejects.toThrow('Criteria must be an array');
        await expect(FilterService.applyFilters(1, {})).rejects.toThrow('Criteria must be an array');
      });

      it('should throw error when criterion is missing field or operator', async () => {
        const invalidCriteria = [{ field: 'status' }]; // Missing operator
        await expect(FilterService.applyFilters(1, invalidCriteria)).rejects.toThrow(
          'Each criterion must have field and operator properties'
        );

        const invalidCriteria2 = [{ operator: 'equals' }]; // Missing field
        await expect(FilterService.applyFilters(1, invalidCriteria2)).rejects.toThrow(
          'Each criterion must have field and operator properties'
        );
      });

      it('should return tasks when no criteria provided', async () => {
        const mockTasks = [
          { id: 1, title: 'Task 1', status: 'pending' },
          { id: 2, title: 'Task 2', status: 'completed' },
        ];

        prisma.task.findMany.mockResolvedValue(mockTasks);

        const result = await FilterService.applyFilters(1, []);

        expect(result).toEqual(mockTasks);
        expect(prisma.task.findMany).toHaveBeenCalledWith({
          where: { assigneeId: 1 },
          include: expect.any(Object),
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should apply equals operator correctly', async () => {
        const criteria = [{ field: 'status', operator: 'equals', value: 'pending' }];
        const mockTasks = [{ id: 1, title: 'Task 1', status: 'pending' }];

        prisma.task.findMany.mockResolvedValue(mockTasks);

        const result = await FilterService.applyFilters(1, criteria);

        expect(result).toEqual(mockTasks);
        expect(prisma.task.findMany).toHaveBeenCalledWith({
          where: {
            assigneeId: 1,
            AND: [{ status: 'pending' }],
          },
          include: expect.any(Object),
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should apply contains operator correctly', async () => {
        const criteria = [{ field: 'title', operator: 'contains', value: 'urgent' }];
        const mockTasks = [{ id: 1, title: 'Urgent Task', status: 'pending' }];

        prisma.task.findMany.mockResolvedValue(mockTasks);

        const result = await FilterService.applyFilters(1, criteria);

        expect(result).toEqual(mockTasks);
        expect(prisma.task.findMany).toHaveBeenCalledWith({
          where: {
            assigneeId: 1,
            AND: [{ title: { contains: 'urgent', mode: 'insensitive' } }],
          },
          include: expect.any(Object),
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should apply in operator correctly', async () => {
        const criteria = [{ field: 'priority', operator: 'in', value: ['high', 'medium'] }];
        const mockTasks = [
          { id: 1, title: 'Task 1', priority: 'high' },
          { id: 2, title: 'Task 2', priority: 'medium' },
        ];

        prisma.task.findMany.mockResolvedValue(mockTasks);

        const result = await FilterService.applyFilters(1, criteria);

        expect(result).toEqual(mockTasks);
        expect(prisma.task.findMany).toHaveBeenCalledWith({
          where: {
            assigneeId: 1,
            AND: [{ priority: { in: ['high', 'medium'] } }],
          },
          include: expect.any(Object),
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should throw error when in operator value is not an array', async () => {
        const criteria = [{ field: 'priority', operator: 'in', value: 'high' }];
        await expect(FilterService.applyFilters(1, criteria)).rejects.toThrow(
          'Value for "in" operator must be an array'
        );
      });

      it('should apply gt operator correctly', async () => {
        const criteria = [{ field: 'progress', operator: 'gt', value: 50 }];
        const mockTasks = [{ id: 1, title: 'Task 1', progress: 75 }];

        prisma.task.findMany.mockResolvedValue(mockTasks);

        const result = await FilterService.applyFilters(1, criteria);

        expect(result).toEqual(mockTasks);
        expect(prisma.task.findMany).toHaveBeenCalledWith({
          where: {
            assigneeId: 1,
            AND: [{ progress: { gt: 50 } }],
          },
          include: expect.any(Object),
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should apply lt operator correctly', async () => {
        const criteria = [{ field: 'progress', operator: 'lt', value: 50 }];
        const mockTasks = [{ id: 1, title: 'Task 1', progress: 25 }];

        prisma.task.findMany.mockResolvedValue(mockTasks);

        const result = await FilterService.applyFilters(1, criteria);

        expect(result).toEqual(mockTasks);
        expect(prisma.task.findMany).toHaveBeenCalledWith({
          where: {
            assigneeId: 1,
            AND: [{ progress: { lt: 50 } }],
          },
          include: expect.any(Object),
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should apply between operator correctly', async () => {
        const criteria = [
          {
            field: 'dueDate',
            operator: 'between',
            value: { start: '2024-01-01', end: '2024-12-31' },
          },
        ];
        const mockTasks = [{ id: 1, title: 'Task 1', dueDate: '2024-06-15' }];

        prisma.task.findMany.mockResolvedValue(mockTasks);

        const result = await FilterService.applyFilters(1, criteria);

        expect(result).toEqual(mockTasks);
        expect(prisma.task.findMany).toHaveBeenCalledWith({
          where: {
            assigneeId: 1,
            AND: [{ dueDate: { gte: '2024-01-01', lte: '2024-12-31' } }],
          },
          include: expect.any(Object),
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should throw error when between operator value is missing start or end', async () => {
        const criteria1 = [{ field: 'dueDate', operator: 'between', value: { start: '2024-01-01' } }];
        await expect(FilterService.applyFilters(1, criteria1)).rejects.toThrow(
          'Value for "between" operator must have start and end properties'
        );

        const criteria2 = [{ field: 'dueDate', operator: 'between', value: { end: '2024-12-31' } }];
        await expect(FilterService.applyFilters(1, criteria2)).rejects.toThrow(
          'Value for "between" operator must have start and end properties'
        );
      });

      it('should throw error for unsupported operator', async () => {
        const criteria = [{ field: 'status', operator: 'unsupported', value: 'test' }];
        await expect(FilterService.applyFilters(1, criteria)).rejects.toThrow(
          'Unsupported operator: unsupported'
        );
      });

      it('should apply multiple criteria with AND logic', async () => {
        const criteria = [
          { field: 'status', operator: 'equals', value: 'pending' },
          { field: 'priority', operator: 'equals', value: 'high' },
          { field: 'title', operator: 'contains', value: 'urgent' },
        ];
        const mockTasks = [{ id: 1, title: 'Urgent Task', status: 'pending', priority: 'high' }];

        prisma.task.findMany.mockResolvedValue(mockTasks);

        const result = await FilterService.applyFilters(1, criteria);

        expect(result).toEqual(mockTasks);
        expect(prisma.task.findMany).toHaveBeenCalledWith({
          where: {
            assigneeId: 1,
            AND: [
              { status: 'pending' },
              { priority: 'high' },
              { title: { contains: 'urgent', mode: 'insensitive' } },
            ],
          },
          include: expect.any(Object),
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should handle database errors gracefully', async () => {
        const criteria = [{ field: 'status', operator: 'equals', value: 'pending' }];
        prisma.task.findMany.mockRejectedValue(new Error('Database connection failed'));

        await expect(FilterService.applyFilters(1, criteria)).rejects.toThrow('Database connection failed');
      });
    });

    describe('Property-Based Tests', () => {
      /**
       * Property 1: Çoklu Filtre Kombinasyonları
       * Validates: Requirements 1.1, 1.3, 1.4, 1.5, 1.6
       * 
       * For any set of filter criteria, the filtering result should return tasks
       * that match all criteria.
       */
      it('Property 1: Multiple filter combinations - all criteria should be applied', () => {
        fc.assert(
          fc.asyncProperty(
            fc.integer({ min: 1, max: 1000 }),
            fc.array(
              fc.record({
                field: fc.constantFrom('status', 'priority', 'category', 'title'),
                operator: fc.constantFrom('equals', 'contains'),
                value: fc.string(),
              }),
              { minLength: 0, maxLength: 5 }
            ),
            async (userId, criteria) => {
              const mockTasks = [];
              prisma.task.findMany.mockResolvedValue(mockTasks);

              const result = await FilterService.applyFilters(userId, criteria);

              expect(Array.isArray(result)).toBe(true);
              expect(prisma.task.findMany).toHaveBeenCalled();

              const callArgs = prisma.task.findMany.mock.calls[0][0];
              expect(callArgs.where.assigneeId).toBe(userId);

              if (criteria.length > 0) {
                expect(callArgs.where.AND).toHaveLength(criteria.length);
              }
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });

  describe('saveFilterSet', () => {
    describe('Unit Tests', () => {
      it('should throw error when userId is not provided', async () => {
        await expect(FilterService.saveFilterSet(null, 'Test', [])).rejects.toThrow('User ID is required');
      });

      it('should throw error when name is not provided', async () => {
        await expect(FilterService.saveFilterSet(1, null, [])).rejects.toThrow(
          'Name must be a non-empty string'
        );
        await expect(FilterService.saveFilterSet(1, '', [])).rejects.toThrow(
          'Name must be a non-empty string'
        );
        await expect(FilterService.saveFilterSet(1, '   ', [])).rejects.toThrow(
          'Name must be a non-empty string'
        );
      });

      it('should throw error when name is not a string', async () => {
        await expect(FilterService.saveFilterSet(1, 123, [])).rejects.toThrow(
          'Name must be a non-empty string'
        );
        await expect(FilterService.saveFilterSet(1, {}, [])).rejects.toThrow(
          'Name must be a non-empty string'
        );
      });

      it('should throw error when criteria is not an array', async () => {
        await expect(FilterService.saveFilterSet(1, 'Test', null)).rejects.toThrow(
          'Criteria must be an array'
        );
        await expect(FilterService.saveFilterSet(1, 'Test', 'not-array')).rejects.toThrow(
          'Criteria must be an array'
        );
      });

      it('should throw error when criterion is missing field or operator', async () => {
        const invalidCriteria = [{ field: 'status' }];
        await expect(FilterService.saveFilterSet(1, 'Test', invalidCriteria)).rejects.toThrow(
          'Each criterion must have field and operator properties'
        );
      });

      it('should save filter set successfully', async () => {
        const criteria = [{ field: 'status', operator: 'equals', value: 'pending' }];
        const mockFilterSet = {
          id: 1,
          name: 'Test Filter',
          criteria: JSON.stringify(criteria),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        prisma.filterSet.create.mockResolvedValue(mockFilterSet);

        const result = await FilterService.saveFilterSet(1, 'Test Filter', criteria);

        expect(result).toEqual({
          ...mockFilterSet,
          criteria,
        });
        expect(prisma.filterSet.create).toHaveBeenCalledWith({
          data: {
            name: 'Test Filter',
            criteria: JSON.stringify(criteria),
            userId: 1,
          },
        });
      });

      it('should trim whitespace from name', async () => {
        const criteria = [];
        const mockFilterSet = {
          id: 1,
          name: 'Test Filter',
          criteria: JSON.stringify(criteria),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        prisma.filterSet.create.mockResolvedValue(mockFilterSet);

        await FilterService.saveFilterSet(1, '  Test Filter  ', criteria);

        expect(prisma.filterSet.create).toHaveBeenCalledWith({
          data: {
            name: 'Test Filter',
            criteria: JSON.stringify(criteria),
            userId: 1,
          },
        });
      });

      it('should handle empty criteria array', async () => {
        const criteria = [];
        const mockFilterSet = {
          id: 1,
          name: 'Empty Filter',
          criteria: JSON.stringify(criteria),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        prisma.filterSet.create.mockResolvedValue(mockFilterSet);

        const result = await FilterService.saveFilterSet(1, 'Empty Filter', criteria);

        expect(result.criteria).toEqual([]);
      });

      it('should handle database errors gracefully', async () => {
        const criteria = [{ field: 'status', operator: 'equals', value: 'pending' }];
        prisma.filterSet.create.mockRejectedValue(new Error('Database error'));

        await expect(FilterService.saveFilterSet(1, 'Test', criteria)).rejects.toThrow('Database error');
      });
    });

    describe('Property-Based Tests', () => {
      /**
       * Property 2: Filtre Seti Round-Trip
       * Validates: Requirement 1.2
       * 
       * For any filter set saved and retrieved, it should contain the same criteria.
       */
      it('Property 2: Filter set round-trip - saved criteria should match retrieved criteria', () => {
        fc.assert(
          fc.asyncProperty(
            fc.integer({ min: 1, max: 1000 }),
            fc.string({ minLength: 1, maxLength: 100 }),
            fc.array(
              fc.record({
                field: fc.constantFrom('status', 'priority', 'category', 'title'),
                operator: fc.constantFrom('equals', 'contains', 'in', 'gt', 'lt'),
                value: fc.anything(),
              }),
              { minLength: 0, maxLength: 10 }
            ),
            async (userId, name, criteria) => {
              const mockFilterSet = {
                id: 1,
                name: name.trim(),
                criteria: JSON.stringify(criteria),
                userId,
                createdAt: new Date(),
                updatedAt: new Date(),
              };

              prisma.filterSet.create.mockResolvedValue(mockFilterSet);

              const result = await FilterService.saveFilterSet(userId, name, criteria);

              // The returned criteria should match the original criteria
              expect(result.criteria).toEqual(criteria);
              expect(result.name).toBe(name.trim());
              expect(result.userId).toBe(userId);
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });

  describe('getUserFilterSets', () => {
    describe('Unit Tests', () => {
      it('should throw error when userId is not provided', async () => {
        await expect(FilterService.getUserFilterSets(null)).rejects.toThrow('User ID is required');
      });

      it('should return empty array when user has no filter sets', async () => {
        prisma.filterSet.findMany.mockResolvedValue([]);

        const result = await FilterService.getUserFilterSets(1);

        expect(result).toEqual([]);
        expect(prisma.filterSet.findMany).toHaveBeenCalledWith({
          where: { userId: 1 },
          orderBy: { createdAt: 'desc' },
        });
      });

      it('should return user filter sets with parsed criteria', async () => {
        const mockFilterSets = [
          {
            id: 1,
            name: 'Filter 1',
            criteria: JSON.stringify([{ field: 'status', operator: 'equals', value: 'pending' }]),
            userId: 1,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: 2,
            name: 'Filter 2',
            criteria: JSON.stringify([{ field: 'priority', operator: 'equals', value: 'high' }]),
            userId: 1,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ];

        prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

        const result = await FilterService.getUserFilterSets(1);

        expect(result).toHaveLength(2);
        expect(result[0].criteria).toEqual([{ field: 'status', operator: 'equals', value: 'pending' }]);
        expect(result[1].criteria).toEqual([{ field: 'priority', operator: 'equals', value: 'high' }]);
      });

      it('should handle database errors gracefully', async () => {
        prisma.filterSet.findMany.mockRejectedValue(new Error('Database error'));

        await expect(FilterService.getUserFilterSets(1)).rejects.toThrow('Database error');
      });
    });
  });

  describe('deleteFilterSet', () => {
    describe('Unit Tests', () => {
      it('should throw error when filterSetId is not provided', async () => {
        await expect(FilterService.deleteFilterSet(null, 1)).rejects.toThrow('Filter set ID is required');
      });

      it('should throw error when userId is not provided', async () => {
        await expect(FilterService.deleteFilterSet(1, null)).rejects.toThrow('User ID is required');
      });

      it('should throw error when filter set does not exist', async () => {
        prisma.filterSet.findUnique.mockResolvedValue(null);

        await expect(FilterService.deleteFilterSet(1, 1)).rejects.toThrow('Filter set not found');
      });

      it('should throw error when user does not own the filter set', async () => {
        const mockFilterSet = {
          id: 1,
          name: 'Test',
          criteria: '[]',
          userId: 999,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);

        await expect(FilterService.deleteFilterSet(1, 1)).rejects.toThrow(
          'Unauthorized: Filter set does not belong to user'
        );
      });

      it('should delete filter set successfully when user owns it', async () => {
        const mockFilterSet = {
          id: 1,
          name: 'Test',
          criteria: '[]',
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
        prisma.filterSet.delete.mockResolvedValue(mockFilterSet);

        const result = await FilterService.deleteFilterSet(1, 1);

        expect(result).toBe(true);
        expect(prisma.filterSet.delete).toHaveBeenCalledWith({ where: { id: 1 } });
      });

      it('should handle database errors gracefully', async () => {
        const mockFilterSet = {
          id: 1,
          name: 'Test',
          criteria: '[]',
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
        prisma.filterSet.delete.mockRejectedValue(new Error('Database error'));

        await expect(FilterService.deleteFilterSet(1, 1)).rejects.toThrow('Database error');
      });
    });
  });

  describe('getFilterSetById', () => {
    describe('Unit Tests', () => {
      it('should throw error when filterSetId is not provided', async () => {
        await expect(FilterService.getFilterSetById(null, 1)).rejects.toThrow('Filter set ID is required');
      });

      it('should throw error when userId is not provided', async () => {
        await expect(FilterService.getFilterSetById(1, null)).rejects.toThrow('User ID is required');
      });

      it('should throw error when filter set does not exist', async () => {
        prisma.filterSet.findUnique.mockResolvedValue(null);

        await expect(FilterService.getFilterSetById(1, 1)).rejects.toThrow('Filter set not found');
      });

      it('should throw error when user does not own the filter set', async () => {
        const mockFilterSet = {
          id: 1,
          name: 'Test',
          criteria: '[]',
          userId: 999,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);

        await expect(FilterService.getFilterSetById(1, 1)).rejects.toThrow(
          'Unauthorized: Filter set does not belong to user'
        );
      });

      it('should return filter set with parsed criteria when user owns it', async () => {
        const criteria = [{ field: 'status', operator: 'equals', value: 'pending' }];
        const mockFilterSet = {
          id: 1,
          name: 'Test',
          criteria: JSON.stringify(criteria),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);

        const result = await FilterService.getFilterSetById(1, 1);

        expect(result.criteria).toEqual(criteria);
        expect(result.id).toBe(1);
        expect(result.name).toBe('Test');
      });

      it('should handle database errors gracefully', async () => {
        prisma.filterSet.findUnique.mockRejectedValue(new Error('Database error'));

        await expect(FilterService.getFilterSetById(1, 1)).rejects.toThrow('Database error');
      });
    });
  });
});
