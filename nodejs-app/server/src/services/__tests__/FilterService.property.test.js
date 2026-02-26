/**
 * Property-Based Tests for FilterService
 * Feature: advanced-task-manager-improvements
 * Task: 1.11 Property Test: Çoklu filtre kombinasyonları
 * Task: 1.12 Property Test: Filtre seti round-trip
 *
 * **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6**
 */

import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import fc from 'fast-check';

// Create mock functions at module level
const mockTaskFindMany = jest.fn();
const mockFilterSetCreate = jest.fn();
const mockFilterSetFindMany = jest.fn();
const mockFilterSetFindUnique = jest.fn();
const mockFilterSetDelete = jest.fn();

// Mock Prisma using unstable_mockModule for ESM compatibility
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

// Dynamic import after mocking
const { default: FilterService } = await import('../FilterService.js');

describe('FilterService - Property-Based Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Property 1: Çoklu Filtre Kombinasyonları', () => {
    /**
     * **Validates: Requirements 1.1**
     *
     * Property: For any set of filter criteria, all returned tasks must match
     * ALL criteria (AND logic).
     */
    it('should apply all filter criteria with AND logic for any combination', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.record({
              field: fc.constantFrom('status', 'priority', 'title'),
              operator: fc.constantFrom('equals', 'contains'),
              value: fc.oneof(
                fc.string({ minLength: 1, maxLength: 20 }),
                fc.constantFrom('pending', 'completed', 'high', 'low')
              ),
            }),
            { minLength: 0, maxLength: 5 }
          ),
          async (userId, criteria) => {
            const mockTasks = [];
            mockTaskFindMany.mockResolvedValue(mockTasks);

            const result = await FilterService.applyFilters(userId, criteria);

            expect(Array.isArray(result)).toBe(true);
            expect(mockTaskFindMany).toHaveBeenCalledTimes(1);

            const callArgs = mockTaskFindMany.mock.calls[0][0];
            expect(callArgs.where.assigneeId).toBe(userId);

            if (criteria.length > 0) {
              expect(callArgs.where.AND).toBeDefined();
              expect(callArgs.where.AND).toHaveLength(criteria.length);
            } else {
              expect(callArgs.where.AND).toBeUndefined();
            }

            // Clear mock for next iteration
            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Property 2: Filtre Seti Round-Trip', () => {
    /**
     * **Validates: Requirements 1.2**
     *
     * Property: For any filter set (userId, name, criteria), when saved and then retrieved:
     * - The retrieved criteria should exactly match the original criteria
     * - The retrieved name should match the original name (trimmed)
     * - The retrieved userId should match the original userId
     */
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

            mockFilterSetCreate.mockResolvedValue(mockCreatedFilterSet);

            const mockRetrievedFilterSet = {
              id: filterSetId,
              name: trimmedName,
              criteria: JSON.stringify(criteria),
              userId,
              createdAt: mockCreatedFilterSet.createdAt,
              updatedAt: mockCreatedFilterSet.updatedAt,
            };

            mockFilterSetFindUnique.mockResolvedValue(mockRetrievedFilterSet);

            const savedFilterSet = await FilterService.saveFilterSet(userId, name, criteria);
            const retrievedFilterSet = await FilterService.getFilterSetById(filterSetId, userId);

            expect(retrievedFilterSet.criteria).toEqual(criteria);
            expect(retrievedFilterSet.criteria).toEqual(savedFilterSet.criteria);
            expect(retrievedFilterSet.name).toBe(trimmedName);
            expect(retrievedFilterSet.name).toBe(savedFilterSet.name);
            expect(retrievedFilterSet.userId).toBe(userId);
            expect(retrievedFilterSet.userId).toBe(savedFilterSet.userId);
            expect(retrievedFilterSet.id).toBe(filterSetId);
            expect(retrievedFilterSet.id).toBe(savedFilterSet.id);

            expect(mockFilterSetCreate).toHaveBeenCalledWith({
              data: {
                name: trimmedName,
                criteria: JSON.stringify(criteria),
                userId,
              },
            });

            expect(mockFilterSetFindUnique).toHaveBeenCalledWith({
              where: { id: filterSetId },
            });

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 1.2, 1.3**
     */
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

            mockFilterSetFindMany.mockResolvedValue(mockFilterSets);

            const retrievedFilterSets = await FilterService.getUserFilterSets(userId);

            expect(retrievedFilterSets).toHaveLength(filterSetsData.length);

            for (let i = 0; i < filterSetsData.length; i++) {
              const original = filterSetsData[i];
              const retrieved = retrievedFilterSets[i];

              expect(retrieved.criteria).toEqual(original.criteria);
              expect(retrieved.name).toBe(original.name.trim());
              expect(retrieved.userId).toBe(userId);
            }

            expect(mockFilterSetFindMany).toHaveBeenCalledWith({
              where: { userId },
              orderBy: { createdAt: 'desc' },
            });

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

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

            mockFilterSetCreate.mockResolvedValue(mockFilterSet);
            mockFilterSetFindUnique.mockResolvedValue(mockFilterSet);

            const savedFilterSet = await FilterService.saveFilterSet(userId, name, emptyCriteria);
            const retrievedFilterSet = await FilterService.getFilterSetById(filterSetId, userId);

            expect(retrievedFilterSet.criteria).toEqual([]);
            expect(retrievedFilterSet.criteria).toEqual(savedFilterSet.criteria);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should trim whitespace from names in round-trip', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.string({ minLength: 1, maxLength: 50 }).map(s => `  ${s}  `),
          fc.array(
            fc.record({
              field: fc.constantFrom('status', 'priority'),
              operator: fc.constant('equals'),
              value: fc.string(),
            }),
            { minLength: 1, maxLength: 3 }
          ),
          async (userId, nameWithWhitespace, criteria) => {
            const filterSetId = Math.floor(Math.random() * 10000) + 1;
            const trimmedName = nameWithWhitespace.trim();

            const mockFilterSet = {
              id: filterSetId,
              name: trimmedName,
              criteria: JSON.stringify(criteria),
              userId,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            mockFilterSetCreate.mockResolvedValue(mockFilterSet);
            mockFilterSetFindUnique.mockResolvedValue(mockFilterSet);

            const savedFilterSet = await FilterService.saveFilterSet(userId, nameWithWhitespace, criteria);
            const retrievedFilterSet = await FilterService.getFilterSetById(filterSetId, userId);

            expect(retrievedFilterSet.name).toBe(trimmedName);
            expect(retrievedFilterSet.name).not.toContain('  ');
            expect(retrievedFilterSet.criteria).toEqual(criteria);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should maintain JSON serialization idempotency through round-trip', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.string({ minLength: 1, maxLength: 50 }),
          fc.array(
            fc.record({
              field: fc.string(),
              operator: fc.string(),
              value: fc.jsonValue(),
            }),
            { minLength: 0, maxLength: 10 }
          ),
          async (userId, name, criteria) => {
            const filterSetId = Math.floor(Math.random() * 10000) + 1;
            const trimmedName = name.trim();

            const serialized = JSON.stringify(criteria);
            const deserialized = JSON.parse(serialized);

            const mockFilterSet = {
              id: filterSetId,
              name: trimmedName,
              criteria: serialized,
              userId,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            mockFilterSetCreate.mockResolvedValue(mockFilterSet);
            mockFilterSetFindUnique.mockResolvedValue(mockFilterSet);

            const savedFilterSet = await FilterService.saveFilterSet(userId, name, criteria);
            const retrievedFilterSet = await FilterService.getFilterSetById(filterSetId, userId);

            expect(retrievedFilterSet.criteria).toEqual(deserialized);
            expect(JSON.stringify(retrievedFilterSet.criteria)).toBe(serialized);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
