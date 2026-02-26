# API Route Tests

This directory contains tests for the API routes.

## Setup

Before running tests, install the required dependencies:

```bash
npm install --save-dev jest supertest fast-check
```

## Running Tests

Run all tests:
```bash
npm test
```

Run tests in watch mode:
```bash
npm run test:watch
```

Run tests with coverage:
```bash
npm run test:coverage
```

Run only filters tests:
```bash
npm run test:filters
```

## Test Structure

### Unit Tests
- Test specific examples and edge cases
- Verify correct behavior for known inputs
- Test error handling

### Property-Based Tests
- Test universal properties that should hold for all inputs
- Use fast-check to generate random test data
- Verify invariants across many test cases

### Integration Tests
- Test the full request/response cycle
- Verify authentication and authorization
- Test with real JWT tokens

## Coverage Goals

- Backend: 80%+ code coverage
- All critical paths tested
- All error conditions tested

## Test Files

- `filters.test.js` - Tests for GET /api/filters endpoint (Task 1.2)

## Writing New Tests

When adding new tests:

1. Follow the existing structure (Unit Tests, Property-Based Tests, Edge Cases, Integration Tests)
2. Include property-based tests for universal properties
3. Reference the requirement/property being validated
4. Use descriptive test names
5. Mock external dependencies (database, external APIs)
6. Test both success and error cases

## Property-Based Testing

Property-based tests validate that certain properties hold true for all possible inputs. For example:

- **Round-trip property**: Data saved and retrieved should be identical
- **Idempotence**: Performing the same operation multiple times should have the same effect
- **Invariants**: Certain conditions should always be true (e.g., user can only see their own data)

Use fast-check to generate random test data:

```javascript
fc.assert(
  fc.asyncProperty(
    fc.array(fc.string()),
    async (data) => {
      // Test that property holds for this random data
    }
  ),
  { numRuns: 100 }
);
```

## Mocking

Tests use Jest mocks for:
- Prisma database client
- External API calls
- File system operations

Example:
```javascript
jest.mock('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    filterSet: {
      findMany: jest.fn(),
    },
  },
}));
```

## Troubleshooting

### ESM Module Issues

If you encounter module resolution issues, ensure:
1. `"type": "module"` is in package.json
2. Jest config uses `extensionsToTreatAsEsm: ['.js']`
3. Run with `NODE_OPTIONS=--experimental-vm-modules`

### Database Connection Issues

Tests mock the Prisma client, so no real database connection is needed. If you need to test with a real database, use a separate test database.

### Token Issues

Tests use a test JWT secret defined in `jest.setup.js`. Make sure this matches the secret used in your authentication middleware during tests.
