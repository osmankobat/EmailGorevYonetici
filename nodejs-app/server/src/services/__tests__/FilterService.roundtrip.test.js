/**
 * Property-Based Test: Filter Set Round-Trip
 * Task: 1.12 Property Test: Filtre seti round-trip
 *
 * **Validates: Requirements 1.2**
 */

import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import fc from 'fast-check';

// Create mock functions at module level
const mockCreate = jest.fn();
const mockFindMany = jest.fn();
const mockFindUnique = jest.fn();
const mockDelete = jest.fn();
const mockTaskFindMany = jest.fn();

// Mock Prisma using unstable_mockModule for ESM compatibility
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

// Dynamic import after mocking
const { default: FilterService } = await import('../FilterService.js');

describe('FilterService - Property-Based Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Property 2: Filter Set Round-Trip', () => {
    describe('Complete Round-Trip: Save → Retrieve → Verify', () => {
      it('should preserve all filter set properties through save and retrieve cycle', async () => {
        await fc.assert(
          fc.asyncProperty(
            fc.integer({ min: 1, max: 10000 }),
            fc.string({ minLength: 1, maxLength: 100 }),
            fc.array(
              fc.record({
                field: fc.constantFrom('status', 'priority', 'category', 'title', 'description'),
                operator: fc.constantFrom('equals', 'contains', 'in', 'gt', 'lt', 'between'),
                value: fc.oneof(
                  fc.string(),
                  fc.integer(),
                  fc.array(fc.string()),
                  fc.record({
                    start: fc.date(),
                    end: fc.date(),
                  })
                ),
              }),
              { minLength: 0, maxLength: 10 }
            ),
            async (userId, name, criteria) => {
              const filterSetId = Math.floor(Math.random() * 10000) + 1;
              const trimmedName = name.trim();

              const mockCreatedFilterSet = {
                id: filterSetId,
                name: trimmedName,
                criteria: JSON.stringify(criteria),
                userId,
                createdAt: new Date(),
                updatedAt: new Date(),
              };

              mockCreate.mockResolvedValue(mockCreatedFilterSet);
              mockFindUnique.mockResolvedValue(mockCreatedFilterSet);

              const savedFilterSet = await FilterService.saveFilterSet(userId, name, criteria);
              const retrievedFilterSet = await FilterService.getFilterSetById(filterSetId, userId);

              expect(retrievedFilterSet.criteria).toEqual(criteria);
              expect(retrievedFilterSet.name).toBe(trimmedName);
              expect(retrievedFilterSet.userId).toBe(userId);
              expect(retrievedFilterSet.id).toBe(filterSetId);

              jest.clearAllMocks();
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Round-Trip with getUserFilterSets', () => {
      it('should preserve criteria for multiple filter sets through getUserFilterSets', async () => {
        await fc.assert(
          fc.asyncProperty(
            fc.integer({ min: 1, max: 10000 }),
            fc.array(
              fc.record({
                name: fc.string({ minLength: 1, maxLength: 50 }),
                criteria: fc.array(
                  fc.record({
                    field: fc.constantFrom('status', 'priority', 'category'),
                    operator: fc.constantFrom('equals', 'contains', 'in'),
                    value: fc.oneof(fc.string(), fc.array(fc.string())),
                  }),
                  { minLength: 1, maxLength: 5 }
                ),
              }),
              { minLength: 1, maxLength: 5 }
            ),
            async (userId, filterSetsData) => {
              const mockFilterSets = filterSetsData.map((data, index) => ({
                id: index + 1,
                name: data.name.trim(),
                criteria: JSON.stringify(data.criteria),
                userId,
                createdAt: new Date(Date.now() - (filterSetsData.length - index) * 1000),
                updatedAt: new Date(),
              }));

              mockFindMany.mockResolvedValue(mockFilterSets);

              const retrievedFilterSets = await FilterService.getUserFilterSets(userId);

              expect(retrievedFilterSets).toHaveLength(filterSetsData.length);

              for (let i = 0; i < filterSetsData.length; i++) {
                expect(retrievedFilterSets[i].criteria).toEqual(filterSetsData[i].criteria);
                expect(retrievedFilterSets[i].name).toBe(filterSetsData[i].name.trim());
                expect(retrievedFilterSets[i].userId).toBe(userId);
              }

              jest.clearAllMocks();
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Round-Trip Edge Cases', () => {
      it('should handle empty criteria array in round-trip', async () => {
        await fc.assert(
          fc.asyncProperty(
            fc.integer({ min: 1, max: 10000 }),
            fc.string({ minLength: 1, maxLength: 50 }),
            async (userId, name) => {
              const emptyCriteria = [];
              const filterSetId = Math.floor(Math.random() * 10000) + 1;
              const trimmedName = name.trim();

              const mockFilterSet = {
                id: filterSetId,
                name: trimmedName,
                criteria: JSON.stringify(emptyCriteria),
                userId,
                createdAt: new Date(),
                updatedAt: new Date(),
              };

              mockCreate.mockResolvedValue(mockFilterSet);
              mockFindUnique.mockResolvedValue(mockFilterSet);

              const savedFilterSet = await FilterService.saveFilterSet(userId, name, emptyCriteria);
              const retrievedFilterSet = await FilterService.getFilterSetById(filterSetId, userId);

              expect(retrievedFilterSet.criteria).toEqual([]);

              jest.clearAllMocks();
            }
          ),
          { numRuns: 50 }
        );
      });
    });
  });
});
