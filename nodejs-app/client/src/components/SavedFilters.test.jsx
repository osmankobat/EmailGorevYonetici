import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SavedFilters from './SavedFilters';

/**
 * Unit Tests for SavedFilters Component
 * 
 * Feature: advanced-task-manager-improvements
 * Task: 1.8 SavedFilters.jsx bileşeni oluştur
 * 
 * Tests cover:
 * - Rendering with different states (empty, with filters)
 * - Filter selection
 * - Filter deletion with confirmation
 * - Error handling
 * - Date formatting
 * - Criteria count and preview
 */

describe('SavedFilters Component', () => {
  const mockFilters = [
    {
      id: 1,
      name: 'Acil Görevler',
      criteria: JSON.stringify([
        { field: 'priority', operator: 'equals', value: 'high' },
        { field: 'status', operator: 'equals', value: 'pending' }
      ]),
      createdAt: new Date('2024-01-15').toISOString(),
      updatedAt: new Date('2024-01-15').toISOString()
    },
    {
      id: 2,
      name: 'Bu Hafta',
      criteria: JSON.stringify([
        { field: 'dueDate', operator: 'between', value: { start: '2024-01-01', end: '2024-01-07' } }
      ]),
      createdAt: new Date('2024-01-10').toISOString(),
      updatedAt: new Date('2024-01-10').toISOString()
    },
    {
      id: 3,
      name: 'Tamamlananlar',
      criteria: [{ field: 'status', operator: 'equals', value: 'completed' }], // Already parsed
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  const mockOnSelect = vi.fn();
  const mockOnDelete = vi.fn();
  const mockOnRefresh = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    // Mock window.confirm
    global.confirm = vi.fn(() => true);
  });

  describe('Rendering', () => {
    it('should render empty state when no filters provided', () => {
      render(<SavedFilters filters={[]} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      expect(screen.getByText('Kayıtlı filtre yok')).toBeInTheDocument();
      expect(screen.getByText(/Filtre oluşturup kaydettiğinizde/)).toBeInTheDocument();
    });

    it('should render empty state when filters is undefined', () => {
      render(<SavedFilters onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      expect(screen.getByText('Kayıtlı filtre yok')).toBeInTheDocument();
    });

    it('should render filter list with correct count', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      expect(screen.getByText('Kayıtlı Filtreler')).toBeInTheDocument();
      expect(screen.getByText('(3)')).toBeInTheDocument();
    });

    it('should render all filter names', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      expect(screen.getByText('Acil Görevler')).toBeInTheDocument();
      expect(screen.getByText('Bu Hafta')).toBeInTheDocument();
      expect(screen.getByText('Tamamlananlar')).toBeInTheDocument();
    });

    it('should display criteria count for each filter', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);

      const criteriaTexts = screen.getAllByText(/\d+ kriter/);
      expect(criteriaTexts).toHaveLength(3);
      expect(screen.getByText('2 kriter')).toBeInTheDocument(); // Acil Görevler
      // Bu Hafta and Tamamlananlar both have 1 criterion, so use getAllByText
      const oneKriterElements = screen.getAllByText('1 kriter');
      expect(oneKriterElements).toHaveLength(2);
    });

    it('should display creation dates', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      // The component should show formatted dates
      const dateElements = screen.getAllByText(/gün önce|Bugün|Dün/);
      expect(dateElements.length).toBeGreaterThan(0);
    });

    it('should render delete buttons for each filter', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButtons = screen.getAllByTitle('Filtreyi Sil');
      expect(deleteButtons).toHaveLength(3);
    });
  });

  describe('Filter Selection', () => {
    it('should call onSelect when filter is clicked', async () => {
      mockOnSelect.mockResolvedValue();
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const filterCard = screen.getByText('Acil Görevler').closest('div[class*="cursor-pointer"]');
      fireEvent.click(filterCard);
      
      await waitFor(() => {
        expect(mockOnSelect).toHaveBeenCalledWith(1);
      });
    });

    it('should show active state when filter is selected', async () => {
      mockOnSelect.mockResolvedValue();
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const filterCard = screen.getByText('Bu Hafta').closest('div[class*="cursor-pointer"]');
      fireEvent.click(filterCard);
      
      await waitFor(() => {
        expect(screen.getByText('Aktif')).toBeInTheDocument();
      });
    });

    it('should handle selection error gracefully', async () => {
      mockOnSelect.mockRejectedValue(new Error('Failed to apply filter'));
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const filterCard = screen.getByText('Acil Görevler').closest('div[class*="cursor-pointer"]');
      fireEvent.click(filterCard);
      
      await waitFor(() => {
        expect(screen.getByText('Hata')).toBeInTheDocument();
        expect(screen.getByText('Failed to apply filter')).toBeInTheDocument();
      });
    });

    it('should not select filter when it is being deleted', async () => {
      mockOnDelete.mockImplementation(() => new Promise(resolve => setTimeout(resolve, 100)));
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButton = screen.getAllByTitle('Filtreyi Sil')[0];
      fireEvent.click(deleteButton);
      
      // Try to click the filter while it's being deleted
      const filterCard = screen.getByText('Acil Görevler').closest('div[class*="cursor-pointer"]');
      fireEvent.click(filterCard);
      
      // onSelect should not be called
      expect(mockOnSelect).not.toHaveBeenCalled();
    });
  });

  describe('Filter Deletion', () => {
    it('should show confirmation dialog when delete is clicked', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButton = screen.getAllByTitle('Filtreyi Sil')[0];
      fireEvent.click(deleteButton);
      
      expect(global.confirm).toHaveBeenCalledWith(
        '"Acil Görevler" filtre setini silmek istediğinizden emin misiniz?'
      );
    });

    it('should call onDelete when deletion is confirmed', async () => {
      mockOnDelete.mockResolvedValue();
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButton = screen.getAllByTitle('Filtreyi Sil')[1];
      fireEvent.click(deleteButton);
      
      await waitFor(() => {
        expect(mockOnDelete).toHaveBeenCalledWith(2);
      });
    });

    it('should not call onDelete when deletion is cancelled', () => {
      global.confirm = vi.fn(() => false);
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButton = screen.getAllByTitle('Filtreyi Sil')[0];
      fireEvent.click(deleteButton);
      
      expect(mockOnDelete).not.toHaveBeenCalled();
    });

    it('should call onRefresh after successful deletion', async () => {
      mockOnDelete.mockResolvedValue();
      render(
        <SavedFilters 
          filters={mockFilters} 
          onSelect={mockOnSelect} 
          onDelete={mockOnDelete}
          onRefresh={mockOnRefresh}
        />
      );
      
      const deleteButton = screen.getAllByTitle('Filtreyi Sil')[0];
      fireEvent.click(deleteButton);
      
      await waitFor(() => {
        expect(mockOnRefresh).toHaveBeenCalled();
      });
    });

    it('should handle deletion error gracefully', async () => {
      mockOnDelete.mockRejectedValue(new Error('Failed to delete filter'));
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButton = screen.getAllByTitle('Filtreyi Sil')[0];
      fireEvent.click(deleteButton);
      
      await waitFor(() => {
        expect(screen.getByText('Hata')).toBeInTheDocument();
        expect(screen.getByText('Failed to delete filter')).toBeInTheDocument();
      });
    });

    it('should show loading state during deletion', async () => {
      mockOnDelete.mockImplementation(() => new Promise(resolve => setTimeout(resolve, 100)));
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButton = screen.getAllByTitle('Filtreyi Sil')[0];
      fireEvent.click(deleteButton);
      
      // Check for loading spinner (animate-spin class)
      const spinner = deleteButton.querySelector('.animate-spin');
      expect(spinner).toBeInTheDocument();
    });

    it('should not trigger selection when delete button is clicked', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButton = screen.getAllByTitle('Filtreyi Sil')[0];
      fireEvent.click(deleteButton);
      
      expect(mockOnSelect).not.toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should display error message when provided', async () => {
      mockOnSelect.mockRejectedValue(new Error('Network error'));
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const filterCard = screen.getByText('Acil Görevler').closest('div[class*="cursor-pointer"]');
      fireEvent.click(filterCard);
      
      await waitFor(() => {
        expect(screen.getByText('Network error')).toBeInTheDocument();
      });
    });

    it('should allow dismissing error message', async () => {
      mockOnSelect.mockRejectedValue(new Error('Test error'));
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const filterCard = screen.getByText('Acil Görevler').closest('div[class*="cursor-pointer"]');
      fireEvent.click(filterCard);
      
      await waitFor(() => {
        expect(screen.getByText('Test error')).toBeInTheDocument();
      });
      
      // Find and click the close button in the error message
      const errorBox = screen.getByText('Test error').closest('div');
      const closeButton = errorBox.querySelector('button');
      fireEvent.click(closeButton);
      
      await waitFor(() => {
        expect(screen.queryByText('Test error')).not.toBeInTheDocument();
      });
    });

    it('should clear error when new action is performed', async () => {
      mockOnSelect.mockRejectedValueOnce(new Error('First error')).mockResolvedValue();
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      // First click causes error
      const filterCard1 = screen.getByText('Acil Görevler').closest('div[class*="cursor-pointer"]');
      fireEvent.click(filterCard1);
      
      await waitFor(() => {
        expect(screen.getByText('First error')).toBeInTheDocument();
      });
      
      // Second click should clear the error
      const filterCard2 = screen.getByText('Bu Hafta').closest('div[class*="cursor-pointer"]');
      fireEvent.click(filterCard2);
      
      await waitFor(() => {
        expect(screen.queryByText('First error')).not.toBeInTheDocument();
      });
    });
  });

  describe('Date Formatting', () => {
    it('should format today\'s date as "Bugün"', () => {
      const todayFilter = [{
        id: 1,
        name: 'Today Filter',
        criteria: [],
        createdAt: new Date().toISOString()
      }];
      
      render(<SavedFilters filters={todayFilter} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      expect(screen.getByText('Bugün')).toBeInTheDocument();
    });

    it('should format yesterday\'s date as "Dün"', () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      
      const yesterdayFilter = [{
        id: 1,
        name: 'Yesterday Filter',
        criteria: [],
        createdAt: yesterday.toISOString()
      }];
      
      render(<SavedFilters filters={yesterdayFilter} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      expect(screen.getByText('Dün')).toBeInTheDocument();
    });

    it('should format recent dates as "X gün önce"', () => {
      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
      
      const recentFilter = [{
        id: 1,
        name: 'Recent Filter',
        criteria: [],
        createdAt: threeDaysAgo.toISOString()
      }];
      
      render(<SavedFilters filters={recentFilter} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      expect(screen.getByText(/\d+ gün önce/)).toBeInTheDocument();
    });

    it('should handle invalid date gracefully', () => {
      const invalidDateFilter = [{
        id: 1,
        name: 'Invalid Date Filter',
        criteria: [],
        createdAt: 'invalid-date'
      }];
      
      render(<SavedFilters filters={invalidDateFilter} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      expect(screen.getByText('Geçersiz tarih')).toBeInTheDocument();
    });

    it('should handle missing date', () => {
      const noDateFilter = [{
        id: 1,
        name: 'No Date Filter',
        criteria: []
      }];
      
      render(<SavedFilters filters={noDateFilter} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      expect(screen.getByText('Bilinmiyor')).toBeInTheDocument();
    });
  });

  describe('Criteria Count and Preview', () => {
    it('should display correct criteria count', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      expect(screen.getByText('2 kriter')).toBeInTheDocument(); // Acil Görevler has 2 criteria
    });

    it('should handle empty criteria array', () => {
      const emptyFilter = [{
        id: 1,
        name: 'Empty Filter',
        criteria: []
      }];
      
      render(<SavedFilters filters={emptyFilter} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      expect(screen.getByText('0 kriter')).toBeInTheDocument();
      expect(screen.getByText('Kriter yok')).toBeInTheDocument();
    });

    it('should handle JSON string criteria', () => {
      const jsonFilter = [{
        id: 1,
        name: 'JSON Filter',
        criteria: JSON.stringify([
          { field: 'status', operator: 'equals', value: 'pending' }
        ])
      }];
      
      render(<SavedFilters filters={jsonFilter} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      expect(screen.getByText('1 kriter')).toBeInTheDocument();
    });

    it('should handle invalid criteria gracefully', () => {
      const invalidFilter = [{
        id: 1,
        name: 'Invalid Filter',
        criteria: 'invalid-json'
      }];
      
      render(<SavedFilters filters={invalidFilter} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      expect(screen.getByText('0 kriter')).toBeInTheDocument();
      expect(screen.getByText('Geçersiz kriter')).toBeInTheDocument();
    });

    it('should show criteria preview with field and operator', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      // Should show preview like "Öncelik eşittir +1 daha"
      expect(screen.getByText(/Öncelik eşittir/)).toBeInTheDocument();
    });

    it('should show "+X daha" for multiple criteria', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      // Acil Görevler has 2 criteria, so should show "+1 daha"
      expect(screen.getByText(/\+1 daha/)).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper button titles', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const deleteButtons = screen.getAllByTitle('Filtreyi Sil');
      expect(deleteButtons).toHaveLength(3);
    });

    it('should have clickable filter cards', () => {
      render(<SavedFilters filters={mockFilters} onSelect={mockOnSelect} onDelete={mockOnDelete} />);
      
      const filterCards = screen.getAllByRole('button', { hidden: true });
      expect(filterCards.length).toBeGreaterThan(0);
    });
  });
});
