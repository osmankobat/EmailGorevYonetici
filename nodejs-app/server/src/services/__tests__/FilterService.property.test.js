import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import fc from 'fast-check';

const mockTaskFindMany = jest.fn();
const mockFilterSetCreate = jest.fn();
const mockFilterSetFindMany = jest.fn();
const mockFilterSetFindUnique = jest.fn();
const mockFilterSetDelete = jest.fn();

jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findMany: mockTaskFindMany,
    },
    filterSet: {
      create: mockFilterSetCreate,
      findMany: mockFilterSetFindMany,
      findUnique: mockFilterSetFindUnique,
      delete: mockFilterSetDelete,
    },
  },
}));

const { default: FilterService } = await import('../FilterService.js');

const validNameArb = fc.string({ minLength: 1, maxLength: 80 }).filter((s) => s.trim().length > 0);
const validCriterionArb = fc.oneof(
  fc.record({
    field: fc.constantFrom('status', 'priority', 'category', 'title'),
    operator: fc.constantFrom('equals', 'contains'),
    value: fc.string(),
  }),
  fc.record({
    field: fc.constantFrom('status', 'priority', 'category', 'title'),
    operator: fc.constant('in'),
    value: fc.array(fc.string(), { maxLength: 3 }),
  })
);

describe('FilterService - Property-Based Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('applyFilters should build where clause with AND conditions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 10000 }),
        fc.array(validCriterionArb, { minLength: 0, maxLength: 5 }),
        async (userId, criteria) => {
          mockTaskFindMany.mockResolvedValueOnce([]);

          const result = await FilterService.applyFilters(userId, criteria);

          expect(Array.isArray(result)).toBe(true);
          expect(mockTaskFindMany).toHaveBeenCalledTimes(1);

          const args = mockTaskFindMany.mock.calls[0][0];
          expect(args.where.assigneeId).toBe(userId);

          if (criteria.length === 0) {
            expect(args.where.AND).toBeUndefined();
          } else {
            expect(args.where.AND).toHaveLength(criteria.length);
          }

          jest.clearAllMocks();
        }
      ),
      { numRuns: 60 }
    );
  });

  it('saveFilterSet/getFilterSetById should preserve criteria through round-trip', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 10000 }),
        validNameArb,
        fc.array(validCriterionArb, { minLength: 0, maxLength: 8 }),
        async (userId, name, criteria) => {
          const id = Math.floor(Math.random() * 10000) + 1;
          const stored = {
            id,
            userId,
            name: name.trim(),
            criteria: JSON.stringify(criteria),
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          mockFilterSetCreate.mockResolvedValueOnce(stored);
          mockFilterSetFindUnique.mockResolvedValueOnce(stored);

          const saved = await FilterService.saveFilterSet(userId, name, criteria);
          const fetched = await FilterService.getFilterSetById(id, userId);

          expect(saved.criteria).toEqual(criteria);
          expect(fetched.criteria).toEqual(criteria);
          expect(saved.name).toBe(name.trim());
          expect(fetched.name).toBe(name.trim());

          jest.clearAllMocks();
        }
      ),
      { numRuns: 60 }
    );
  });

  it('saveFilterSet should reject whitespace-only names', async () => {
    await expect(FilterService.saveFilterSet(1, '   ', [])).rejects.toThrow('Name must be a non-empty string');
  });

  it('saveFilterSet should reject malformed criteria entries', async () => {
    await expect(
      FilterService.saveFilterSet(1, 'My Filter', [{ operator: 'equals', value: 'x' }])
    ).rejects.toThrow('Each criterion must have field and operator properties');
  });
});
