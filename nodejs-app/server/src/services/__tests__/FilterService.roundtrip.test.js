import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import fc from 'fast-check';

const mockCreate = jest.fn();
const mockFindMany = jest.fn();
const mockFindUnique = jest.fn();
const mockDelete = jest.fn();
const mockTaskFindMany = jest.fn();

jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    filterSet: {
      create: mockCreate,
      findMany: mockFindMany,
      findUnique: mockFindUnique,
      delete: mockDelete,
    },
    task: {
      findMany: mockTaskFindMany,
    },
  },
}));

const { default: FilterService } = await import('../FilterService.js');

const validNameArb = fc.string({ minLength: 1, maxLength: 80 }).filter((s) => s.trim().length > 0);
const validCriterionArb = fc.record({
  field: fc.constantFrom('status', 'priority', 'category'),
  operator: fc.constantFrom('equals', 'contains', 'in'),
  value: fc.oneof(fc.string(), fc.array(fc.string(), { maxLength: 3 })),
});

describe('FilterService - Roundtrip Properties', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('save + get by id should preserve name and criteria', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 10000 }),
        validNameArb,
        fc.array(validCriterionArb, { minLength: 0, maxLength: 6 }),
        async (userId, name, criteria) => {
          const id = Math.floor(Math.random() * 10000) + 1;
          const dbRow = {
            id,
            userId,
            name: name.trim(),
            criteria: JSON.stringify(criteria),
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          mockCreate.mockResolvedValueOnce(dbRow);
          mockFindUnique.mockResolvedValueOnce(dbRow);

          const saved = await FilterService.saveFilterSet(userId, name, criteria);
          const loaded = await FilterService.getFilterSetById(id, userId);

          expect(saved.name).toBe(name.trim());
          expect(loaded.name).toBe(name.trim());
          expect(saved.criteria).toEqual(criteria);
          expect(loaded.criteria).toEqual(criteria);

          jest.clearAllMocks();
        }
      ),
      { numRuns: 50 }
    );
  });

  it('getUserFilterSets should parse serialized criteria list', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 10000 }),
        fc.array(
          fc.record({
            id: fc.integer({ min: 1, max: 10000 }),
            name: validNameArb,
            criteria: fc.array(validCriterionArb, { minLength: 0, maxLength: 3 }),
          }),
          { minLength: 1, maxLength: 5 }
        ),
        async (userId, rows) => {
          const dbRows = rows.map((r) => ({
            id: r.id,
            userId,
            name: r.name.trim(),
            criteria: JSON.stringify(r.criteria),
            createdAt: new Date(),
            updatedAt: new Date(),
          }));

          mockFindMany.mockResolvedValueOnce(dbRows);

          const result = await FilterService.getUserFilterSets(userId);

          expect(result).toHaveLength(rows.length);
          result.forEach((row, idx) => {
            expect(row.criteria).toEqual(rows[idx].criteria);
            expect(row.name).toBe(rows[idx].name.trim());
            expect(row.userId).toBe(userId);
          });

          jest.clearAllMocks();
        }
      ),
      { numRuns: 40 }
    );
  });
});
