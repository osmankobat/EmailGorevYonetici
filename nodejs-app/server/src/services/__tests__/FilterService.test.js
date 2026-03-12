import { jest, describe, it, expect, beforeEach } from '@jest/globals';

const mockPrisma = {
  filterSet: {
    findMany: jest.fn(),
    create: jest.fn(),
    findUnique: jest.fn(),
    delete: jest.fn(),
  },
  task: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: mockPrisma,
}));

const { default: prisma } = await import('../../lib/prisma.js');
const { default: FilterService } = await import('../FilterService.js');

describe('FilterService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('applyFilters', () => {
    it('should throw when userId is missing', async () => {
      await expect(FilterService.applyFilters(null, [])).rejects.toThrow('User ID is required');
    });

    it('should throw when criteria is not an array', async () => {
      await expect(FilterService.applyFilters(1, {})).rejects.toThrow('Criteria must be an array');
    });

    it('should return tasks with assignee-only filter when criteria is empty', async () => {
      prisma.task.findMany.mockResolvedValueOnce([{ id: 1, title: 'A' }]);

      const res = await FilterService.applyFilters(1, []);

      expect(res).toEqual([{ id: 1, title: 'A' }]);
      expect(prisma.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { assigneeId: 1 } })
      );
    });

    it('should build equals/contains/in operators correctly', async () => {
      prisma.task.findMany.mockResolvedValueOnce([]);

      await FilterService.applyFilters(5, [
        { field: 'status', operator: 'equals', value: 'pending' },
        { field: 'title', operator: 'contains', value: 'urgent' },
        { field: 'priority', operator: 'in', value: ['high', 'medium'] },
      ]);

      expect(prisma.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            assigneeId: 5,
            AND: [
              { status: 'pending' },
              { title: { contains: 'urgent', mode: 'insensitive' } },
              { priority: { in: ['high', 'medium'] } },
            ],
          },
        })
      );
    });

    it('should throw for unsupported operator', async () => {
      await expect(
        FilterService.applyFilters(1, [{ field: 'title', operator: 'regex', value: 'x' }])
      ).rejects.toThrow('Unsupported operator: regex');
    });

    it('should throw when in operator value is not an array', async () => {
      await expect(
        FilterService.applyFilters(1, [{ field: 'priority', operator: 'in', value: 'high' }])
      ).rejects.toThrow('Value for "in" operator must be an array');
    });
  });

  describe('saveFilterSet', () => {
    it('should validate inputs', async () => {
      await expect(FilterService.saveFilterSet(null, 'x', [])).rejects.toThrow('User ID is required');
      await expect(FilterService.saveFilterSet(1, '   ', [])).rejects.toThrow('Name must be a non-empty string');
      await expect(FilterService.saveFilterSet(1, 'x', {})).rejects.toThrow('Criteria must be an array');
      await expect(FilterService.saveFilterSet(1, 'x', [{ field: 'status' }])).rejects.toThrow(
        'Each criterion must have field and operator properties'
      );
    });

    it('should trim name, persist and parse criteria', async () => {
      prisma.filterSet.create.mockResolvedValueOnce({
        id: 10,
        userId: 1,
        name: 'My Filter',
        criteria: '[{"field":"status","operator":"equals","value":"pending"}]',
      });

      const result = await FilterService.saveFilterSet(1, '  My Filter  ', [
        { field: 'status', operator: 'equals', value: 'pending' },
      ]);

      expect(prisma.filterSet.create).toHaveBeenCalledWith({
        data: {
          userId: 1,
          name: 'My Filter',
          criteria: '[{"field":"status","operator":"equals","value":"pending"}]',
        },
      });
      expect(result.criteria).toEqual([{ field: 'status', operator: 'equals', value: 'pending' }]);
    });
  });

  describe('getUserFilterSets', () => {
    it('should validate userId', async () => {
      await expect(FilterService.getUserFilterSets(null)).rejects.toThrow('User ID is required');
    });

    it('should return parsed filter sets', async () => {
      prisma.filterSet.findMany.mockResolvedValueOnce([
        { id: 1, userId: 1, name: 'A', criteria: '[{"field":"status","operator":"equals","value":"pending"}]' },
      ]);

      const result = await FilterService.getUserFilterSets(1);

      expect(result[0].criteria).toEqual([{ field: 'status', operator: 'equals', value: 'pending' }]);
    });
  });

  describe('deleteFilterSet', () => {
    it('should throw when filter set is not found', async () => {
      prisma.filterSet.findUnique.mockResolvedValueOnce(null);

      await expect(FilterService.deleteFilterSet(99, 1)).rejects.toThrow('Filter set not found');
    });

    it('should throw when filter set belongs to another user', async () => {
      prisma.filterSet.findUnique.mockResolvedValueOnce({ id: 99, userId: 2 });

      await expect(FilterService.deleteFilterSet(99, 1)).rejects.toThrow(
        'Unauthorized: Filter set does not belong to user'
      );
    });

    it('should delete when authorized', async () => {
      prisma.filterSet.findUnique.mockResolvedValueOnce({ id: 7, userId: 1 });
      prisma.filterSet.delete.mockResolvedValueOnce({ id: 7 });

      const result = await FilterService.deleteFilterSet(7, 1);

      expect(prisma.filterSet.delete).toHaveBeenCalledWith({ where: { id: 7 } });
      expect(result).toBe(true);
    });
  });

  describe('getFilterSetById', () => {
    it('should throw when not found', async () => {
      prisma.filterSet.findUnique.mockResolvedValueOnce(null);

      await expect(FilterService.getFilterSetById(5, 1)).rejects.toThrow('Filter set not found');
    });

    it('should throw when unauthorized', async () => {
      prisma.filterSet.findUnique.mockResolvedValueOnce({ id: 5, userId: 2, criteria: '[]' });

      await expect(FilterService.getFilterSetById(5, 1)).rejects.toThrow(
        'Unauthorized: Filter set does not belong to user'
      );
    });

    it('should return parsed filter set', async () => {
      prisma.filterSet.findUnique.mockResolvedValueOnce({
        id: 5,
        userId: 1,
        name: 'X',
        criteria: '[{"field":"status","operator":"equals","value":"pending"}]',
      });

      const result = await FilterService.getFilterSetById(5, 1);

      expect(result.criteria).toEqual([{ field: 'status', operator: 'equals', value: 'pending' }]);
    });
  });
});
