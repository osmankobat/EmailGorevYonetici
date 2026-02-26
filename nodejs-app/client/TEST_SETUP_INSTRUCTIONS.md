# Test Setup Instructions for FilterBuilder Component

## Overview
Unit tests have been created for the FilterBuilder component as part of task 1.14.

## Installation Required

Before running the tests, you need to install the testing dependencies. Run the following command in the `nodejs-app/client` directory:

```bash
npm install
```

This will install all the devDependencies specified in package.json, including:
- vitest (test runner)
- @testing-library/react (React testing utilities)
- @testing-library/jest-dom (DOM matchers)
- @testing-library/user-event (user interaction simulation)
- jsdom (DOM implementation)
- fast-check (property-based testing)

## Running the Tests

After installation, you can run the tests using:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm test -- --watch

# Run only FilterBuilder tests
npm test -- FilterBuilder.test.jsx

# Run with coverage
npm run test:coverage
```

## Test File Location

The test file is located at:
```
nodejs-app/client/src/components/FilterBuilder.test.jsx
```

## Test Coverage

The FilterBuilder unit tests cover:

### 1. Rendering
- Component renders with title
- "Kriter Ekle" button is present
- Empty state display
- Action buttons visibility

### 2. Adding Criteria
- Adding single and multiple criteria
- Default field and operator values
- Action buttons appear after adding criteria

### 3. Removing Criteria
- Removing individual criteria
- Empty state after removing all
- Error clearing on removal

### 4. Updating Criteria
- Field value updates
- Operator value updates
- Text value updates
- Operator reset on field type change
- Value clearing on field change
- Error clearing on updates

### 5. Validation
- Empty value validation
- Between operator validation (start/end required)
- In operator validation (at least one selection)
- Multiple criteria validation
- Valid criteria pass validation

### 6. Apply Filter
- onApply callback with correct criteria
- Multiple criteria handling
- Criteria count display in button

### 7. Save Filter
- Save dialog opening
- Name requirement validation
- onSave callback with name and criteria
- Dialog closing and form clearing
- Cancel functionality
- Enter key support
- Criteria validation before save

### 8. Clear Filters
- All criteria clearing
- onApply with empty array
- Error clearing

### 9. Filter Operators
- equals, contains, in, gt, lt, between operators
- Operator availability based on field type
- Valid operators for each field type

### 10. Value Input Types
- Text input for text fields
- Select input for select fields
- Date input for date fields
- Two date inputs for between operator
- Checkboxes for in operator
- Multiple selections for in operator

### 11. Error Display
- Error messages with icons
- Error styling (red border)
- Specific criterion error display

### 12. Field Types
- All expected field options present
- Status field with predefined options
- Priority field with predefined options

### 13. Complex Scenarios
- Mixed field types in multiple criteria
- Between operator with both dates
- Dynamic adding and removing
- State maintenance when switching operators

### 14. Accessibility
- Proper labels for all inputs
- Title attributes on buttons
- Autofocus on save dialog input

## Configuration Files

### vitest.config.js
Configures Vitest with:
- React plugin
- jsdom environment
- Test setup file
- Coverage settings

### src/test/setup.js
Sets up:
- Cleanup after each test
- window.matchMedia mock
- IntersectionObserver mock
- @testing-library/jest-dom matchers

## Notes

- All tests follow the same patterns as the existing SavedFilters.test.jsx
- Tests use React Testing Library best practices
- Tests verify both functionality and user interactions
- Error states and edge cases are thoroughly tested
