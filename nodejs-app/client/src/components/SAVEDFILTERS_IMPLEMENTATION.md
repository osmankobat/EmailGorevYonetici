# SavedFilters Component Implementation

## Overview

The `SavedFilters.jsx` component is part of the advanced task manager improvements feature. It provides a user interface for displaying and managing saved filter sets.

**Feature**: advanced-task-manager-improvements  
**Task**: 1.8 SavedFilters.jsx bileşeni oluştur  
**Design Reference**: `.kiro/specs/advanced-task-manager-improvements/design.md`

## Component Features

### Core Functionality

1. **Display Saved Filters**
   - Shows all saved filter sets in a list
   - Displays filter name, criteria count, and creation date
   - Shows a preview of filter criteria

2. **Filter Selection**
   - Click on a filter to apply it
   - Visual feedback for selected filter (blue highlight + "Aktif" badge)
   - Handles selection errors gracefully

3. **Filter Deletion**
   - Delete button for each filter
   - Confirmation dialog before deletion
   - Loading state during deletion
   - Error handling for failed deletions

4. **Empty State**
   - Friendly message when no filters are saved
   - Icon and helpful text

5. **Error Handling**
   - Displays error messages with dismiss button
   - Clears errors on new actions
   - User-friendly error messages

## Props

```typescript
interface SavedFiltersProps {
  filters: Array<FilterSet>;      // Array of saved filter sets
  onSelect: (filterId) => void;   // Callback when filter is selected
  onDelete: (filterId) => void;   // Callback when filter is deleted
  onRefresh?: () => void;         // Optional callback to refresh list
}

interface FilterSet {
  id: string | number;
  name: string;
  criteria: string | Array<FilterCriteria>; // JSON string or parsed array
  createdAt: string;              // ISO date string
  updatedAt?: string;
}
```

## Usage Example

```jsx
import { useState, useEffect } from 'react';
import SavedFilters from './components/SavedFilters';
import api from './services/api';

function TasksPage() {
  const [savedFilters, setSavedFilters] = useState([]);
  const [loading, setLoading] = useState(true);

  // Load saved filters
  useEffect(() => {
    loadFilters();
  }, []);

  const loadFilters = async () => {
    try {
      const response = await api.get('/filters');
      setSavedFilters(response.data);
    } catch (error) {
      console.error('Failed to load filters:', error);
    } finally {
      setLoading(false);
    }
  };

  // Handle filter selection
  const handleSelectFilter = async (filterId) => {
    try {
      // Find the filter
      const filter = savedFilters.find(f => f.id === filterId);
      if (!filter) return;

      // Parse criteria if it's a string
      const criteria = typeof filter.criteria === 'string' 
        ? JSON.parse(filter.criteria) 
        : filter.criteria;

      // Apply the filter
      const response = await api.post('/filters/apply', { criteria });
      
      // Update tasks with filtered results
      setTasks(response.data);
    } catch (error) {
      console.error('Failed to apply filter:', error);
      throw error; // Re-throw so component can show error
    }
  };

  // Handle filter deletion
  const handleDeleteFilter = async (filterId) => {
    try {
      await api.delete(`/filters/${filterId}`);
      // Remove from local state
      setSavedFilters(prev => prev.filter(f => f.id !== filterId));
    } catch (error) {
      console.error('Failed to delete filter:', error);
      throw error; // Re-throw so component can show error
    }
  };

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6">Görevler</h1>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Saved Filters Sidebar */}
        <div className="lg:col-span-1">
          <SavedFilters
            filters={savedFilters}
            onSelect={handleSelectFilter}
            onDelete={handleDeleteFilter}
            onRefresh={loadFilters}
          />
        </div>
        
        {/* Task List */}
        <div className="lg:col-span-2">
          {/* Task list component */}
        </div>
      </div>
    </div>
  );
}
```

## Features in Detail

### Date Formatting

The component intelligently formats dates:
- **Today**: "Bugün"
- **Yesterday**: "Dün"
- **Last 7 days**: "X gün önce"
- **Older**: Formatted date (e.g., "15 Oca 2024")
- **Invalid/Missing**: "Geçersiz tarih" or "Bilinmiyor"

### Criteria Preview

Shows a human-readable preview of filter criteria:
- Translates field names to Turkish (e.g., "title" → "Başlık")
- Translates operators (e.g., "equals" → "eşittir")
- Shows "+X daha" for multiple criteria
- Handles both JSON string and parsed criteria

Example previews:
- "Başlık içerir"
- "Durum eşittir +1 daha"
- "Öncelik eşittir +2 daha"

### Error States

The component handles various error scenarios:
1. **Selection Error**: Shows error message, allows retry
2. **Deletion Error**: Shows error message, filter remains
3. **Invalid Data**: Gracefully handles malformed criteria
4. **Network Error**: User-friendly error messages

### Loading States

- **Deletion**: Shows spinner icon while deleting
- **Selection**: Shows "Aktif" badge when selected
- **Disabled State**: Prevents interaction during deletion

## Styling

The component uses TailwindCSS with dark mode support:
- Responsive design (mobile-first)
- Hover states for interactive elements
- Focus states for accessibility
- Smooth transitions
- Consistent spacing and typography

### Color Scheme

- **Primary**: Blue (selection, active state)
- **Danger**: Red (delete button, errors)
- **Neutral**: Gray (text, borders, backgrounds)
- **Success**: Green (not used in this component)

## Accessibility

- Semantic HTML structure
- Proper button titles and labels
- Keyboard navigation support
- Screen reader friendly
- Sufficient color contrast
- Touch-friendly button sizes (44x44px minimum)

## Integration with API

The component expects the following API endpoints to be available:

### GET /api/filters
Returns array of saved filter sets for the current user.

```json
[
  {
    "id": 1,
    "name": "Acil Görevler",
    "criteria": "[{\"field\":\"priority\",\"operator\":\"equals\",\"value\":\"high\"}]",
    "createdAt": "2024-01-15T10:30:00Z",
    "updatedAt": "2024-01-15T10:30:00Z"
  }
]
```

### DELETE /api/filters/:id
Deletes a filter set. Returns success response.

```json
{ "success": true }
```

### POST /api/filters/apply
Applies filter criteria and returns filtered tasks.

```json
{
  "criteria": [
    { "field": "status", "operator": "equals", "value": "pending" }
  ]
}
```

## Testing

Unit tests are provided in `SavedFilters.test.jsx` covering:

1. **Rendering Tests**
   - Empty state
   - Filter list with data
   - Criteria count and dates

2. **Interaction Tests**
   - Filter selection
   - Filter deletion with confirmation
   - Error handling

3. **Date Formatting Tests**
   - Various date formats
   - Invalid dates

4. **Criteria Tests**
   - Count calculation
   - Preview generation
   - JSON parsing

5. **Accessibility Tests**
   - Button titles
   - Clickable elements

### Running Tests

```bash
# Install test dependencies (if not already installed)
npm install --save-dev vitest @testing-library/react @testing-library/jest-dom

# Run tests
npm test SavedFilters.test.jsx
```

## Performance Considerations

1. **Memoization**: Consider using `React.memo` if parent re-renders frequently
2. **Criteria Parsing**: Criteria is parsed on each render; could be memoized
3. **Date Formatting**: Date calculations happen on each render; could be optimized
4. **Large Lists**: Works well with reasonable number of filters (<100)

## Future Enhancements

Potential improvements for future iterations:

1. **Search/Filter**: Add search box to filter saved filters
2. **Sorting**: Allow sorting by name, date, or usage
3. **Favorites**: Pin frequently used filters to top
4. **Edit**: Allow editing filter name without recreating
5. **Duplicate**: Quick duplicate with modifications
6. **Export/Import**: Share filters between users
7. **Usage Stats**: Show how often each filter is used
8. **Keyboard Shortcuts**: Quick access to filters (1-9)

## Related Components

- **FilterBuilder.jsx**: Creates new filter criteria
- **Tasks.jsx**: Main tasks page that uses this component
- **filterStore.js**: Zustand store for filter state management

## API Service Integration

The component works with the FilterService backend:

```javascript
// nodejs-app/server/src/services/FilterService.js
class FilterService {
  async getUserFilterSets(userId) { ... }
  async saveFilterSet(userId, name, criteria) { ... }
  async deleteFilterSet(filterSetId, userId) { ... }
  async applyFilters(userId, criteria) { ... }
}
```

## Design Compliance

This component implements the design specified in:
- **Section**: 1. Gelişmiş Filtreleme Sistemi - Frontend Bileşenleri
- **Interface**: SavedFiltersProps
- **Requirements**: Gereksinim 1.2, 1.3

### Design Requirements Met

✅ View all saved filter sets  
✅ Select a filter set to apply it  
✅ Delete filter sets  
✅ See filter details (criteria count, creation date)  
✅ TailwindCSS styling  
✅ Dark mode support  
✅ Responsive design  
✅ Error handling  
✅ Loading states  

## Conclusion

The SavedFilters component provides a complete solution for managing saved filter sets with a focus on:
- User experience (clear feedback, error handling)
- Accessibility (keyboard navigation, screen readers)
- Performance (efficient rendering)
- Maintainability (clear code, comprehensive tests)
- Design consistency (TailwindCSS, dark mode)

The component is production-ready and follows React best practices.
