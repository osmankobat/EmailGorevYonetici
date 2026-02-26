import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FilterBuilder from './FilterBuilder';

/**
 * Unit Tests for FilterBuilder Component
 * 
 * Feature: advanced-task-manager-improvements
 * Task: 1.14 Unit Test: FilterBuilder bileşeni
 * 
 * Tests cover:
 * - Component renders correctly
 * - User can add/remove filter criteria
 * - Validation works correctly
 * - onApply callback is called with correct criteria
 * - onSave callback is called with correct name and criteria
 * - All filter operators work correctly
 * - Field type changes update available operators
 * - Error handling and display
 */

describe('FilterBuilder Component', () => {
  const mockOnApply = vi.fn();
  const mockOnSave = vi.fn();
  const mockSavedFilters = [];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('should render the component with title', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      expect(screen.getByText('Gelişmiş Filtre Oluştur')).toBeInTheDocument();
    });

    it('should render "Kriter Ekle" button', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      expect(screen.getByText('Kriter Ekle')).toBeInTheDocument();
    });

    it('should show empty state when no criteria added', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      expect(screen.getByText('Henüz filtre kriteri eklenmedi')).toBeInTheDocument();
      expect(screen.getByText(/Filtre oluşturmak için yukarıdaki/)).toBeInTheDocument();
    });

    it('should not show action buttons when no criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      expect(screen.queryByText(/Filtreyi Uygula/)).not.toBeInTheDocument();
      expect(screen.queryByText('Kaydet')).not.toBeInTheDocument();
      expect(screen.queryByText('Temizle')).not.toBeInTheDocument();
    });
  });

  describe('Adding Criteria', () => {
    it('should add a new criterion when "Kriter Ekle" is clicked', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      expect(screen.queryByText('Henüz filtre kriteri eklenmedi')).not.toBeInTheDocument();
      expect(screen.getByText('Alan')).toBeInTheDocument();
      expect(screen.getByText('Operatör')).toBeInTheDocument();
      expect(screen.getByText('Değer')).toBeInTheDocument();
    });

    it('should add multiple criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      const fieldLabels = screen.getAllByText('Alan');
      expect(fieldLabels).toHaveLength(3);
    });

    it('should show action buttons after adding criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      expect(screen.getByText(/Filtreyi Uygula/)).toBeInTheDocument();
      expect(screen.getByText('Kaydet')).toBeInTheDocument();
      expect(screen.getByText('Temizle')).toBeInTheDocument();
    });

    it('should default to title field and contains operator', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      const operatorSelect = screen.getByLabelText('Operatör');
      
      expect(fieldSelect.value).toBe('title');
      expect(operatorSelect.value).toBe('contains');
    });
  });

  describe('Removing Criteria', () => {
    it('should remove a criterion when X button is clicked', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      let fieldLabels = screen.getAllByText('Alan');
      expect(fieldLabels).toHaveLength(2);
      
      const removeButtons = screen.getAllByTitle('Kriteri Kaldır');
      fireEvent.click(removeButtons[0]);
      
      fieldLabels = screen.getAllByText('Alan');
      expect(fieldLabels).toHaveLength(1);
    });

    it('should show empty state after removing all criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const removeButton = screen.getByTitle('Kriteri Kaldır');
      fireEvent.click(removeButton);
      
      expect(screen.getByText('Henüz filtre kriteri eklenmedi')).toBeInTheDocument();
    });

    it('should clear errors when criterion is removed', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      // Try to apply without value to trigger error
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(screen.getByText('Değer gerekli')).toBeInTheDocument();
      
      // Remove the criterion
      const removeButton = screen.getByTitle('Kriteri Kaldır');
      fireEvent.click(removeButton);
      
      expect(screen.queryByText('Değer gerekli')).not.toBeInTheDocument();
    });
  });

  describe('Updating Criteria', () => {
    it('should update field value', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      expect(fieldSelect.value).toBe('status');
    });

    it('should update operator value', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'equals' } });
      
      expect(operatorSelect.value).toBe('equals');
    });

    it('should update text value', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test value' } });
      
      expect(valueInput.value).toBe('test value');
    });

    it('should reset operator when field type changes', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      // Start with text field (title) and contains operator
      const fieldSelect = screen.getByLabelText('Alan');
      const operatorSelect = screen.getByLabelText('Operatör');
      
      expect(operatorSelect.value).toBe('contains');
      
      // Change to date field
      fireEvent.change(fieldSelect, { target: { value: 'dueDate' } });
      
      // Operator should change to a valid one for date (not contains)
      expect(operatorSelect.value).not.toBe('contains');
    });

    it('should clear value when field changes', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      // Value should be cleared (select shows "Seçiniz")
      const selectInput = screen.getByLabelText('Değer');
      expect(selectInput.value).toBe('');
    });

    it('should clear errors when criterion is updated', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      // Try to apply without value to trigger error
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(screen.getByText('Değer gerekli')).toBeInTheDocument();
      
      // Update the value
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      expect(screen.queryByText('Değer gerekli')).not.toBeInTheDocument();
    });
  });

  describe('Validation', () => {
    it('should show error when applying filter without value', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(screen.getByText('Değer gerekli')).toBeInTheDocument();
      expect(mockOnApply).not.toHaveBeenCalled();
    });

    it('should show error for between operator without start and end', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      // Change to date field and between operator
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'dueDate' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'between' } });
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(screen.getByText('Başlangıç ve bitiş değerleri gerekli')).toBeInTheDocument();
      expect(mockOnApply).not.toHaveBeenCalled();
    });

    it('should show error for in operator without selections', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      // Change to select field
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      // Change to in operator
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'in' } });
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(screen.getByText('En az bir değer seçilmeli')).toBeInTheDocument();
      expect(mockOnApply).not.toHaveBeenCalled();
    });

    it('should validate multiple criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      // Fill first criterion
      const valueInputs = screen.getAllByPlaceholderText('Değer girin...');
      fireEvent.change(valueInputs[0], { target: { value: 'test' } });
      // Leave second empty
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      const errors = screen.getAllByText('Değer gerekli');
      expect(errors).toHaveLength(1);
      expect(mockOnApply).not.toHaveBeenCalled();
    });

    it('should pass validation with valid criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(screen.queryByText('Değer gerekli')).not.toBeInTheDocument();
      expect(mockOnApply).toHaveBeenCalled();
    });
  });

  describe('Apply Filter', () => {
    it('should call onApply with correct criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test value' } });
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(mockOnApply).toHaveBeenCalledWith([
        { field: 'title', operator: 'contains', value: 'test value' }
      ]);
    });

    it('should call onApply with multiple criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      const valueInputs = screen.getAllByPlaceholderText('Değer girin...');
      fireEvent.change(valueInputs[0], { target: { value: 'first' } });
      fireEvent.change(valueInputs[1], { target: { value: 'second' } });
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(mockOnApply).toHaveBeenCalledWith([
        { field: 'title', operator: 'contains', value: 'first' },
        { field: 'title', operator: 'contains', value: 'second' }
      ]);
    });

    it('should show criteria count in apply button', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      expect(screen.getByText(/Filtreyi Uygula \(3 kriter\)/)).toBeInTheDocument();
    });
  });

  describe('Save Filter', () => {
    it('should open save dialog when save button is clicked', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const saveButton = screen.getByText('Kaydet');
      fireEvent.click(saveButton);
      
      expect(screen.getByText('Filtreyi Kaydet')).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/Filtre adı girin/)).toBeInTheDocument();
    });

    it('should not save without filter name', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const saveButton = screen.getByText('Kaydet');
      fireEvent.click(saveButton);
      
      // Try to save without name
      const saveDialogButton = screen.getAllByText('Kaydet')[1];
      fireEvent.click(saveDialogButton);
      
      expect(mockOnSave).not.toHaveBeenCalled();
    });

    it('should call onSave with name and criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const saveButton = screen.getByText('Kaydet');
      fireEvent.click(saveButton);
      
      const nameInput = screen.getByPlaceholderText(/Filtre adı girin/);
      fireEvent.change(nameInput, { target: { value: 'My Filter' } });
      
      const saveDialogButton = screen.getAllByText('Kaydet')[1];
      fireEvent.click(saveDialogButton);
      
      expect(mockOnSave).toHaveBeenCalledWith('My Filter', [
        { field: 'title', operator: 'contains', value: 'test' }
      ]);
    });

    it('should close dialog and clear form after save', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const saveButton = screen.getByText('Kaydet');
      fireEvent.click(saveButton);
      
      const nameInput = screen.getByPlaceholderText(/Filtre adı girin/);
      fireEvent.change(nameInput, { target: { value: 'My Filter' } });
      
      const saveDialogButton = screen.getAllByText('Kaydet')[1];
      fireEvent.click(saveDialogButton);
      
      expect(screen.queryByText('Filtreyi Kaydet')).not.toBeInTheDocument();
      expect(screen.getByText('Henüz filtre kriteri eklenmedi')).toBeInTheDocument();
    });

    it('should close dialog when cancel is clicked', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const saveButton = screen.getByText('Kaydet');
      fireEvent.click(saveButton);
      
      const cancelButton = screen.getByText('İptal');
      fireEvent.click(cancelButton);
      
      expect(screen.queryByText('Filtreyi Kaydet')).not.toBeInTheDocument();
    });

    it('should save on Enter key in name input', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const saveButton = screen.getByText('Kaydet');
      fireEvent.click(saveButton);
      
      const nameInput = screen.getByPlaceholderText(/Filtre adı girin/);
      fireEvent.change(nameInput, { target: { value: 'My Filter' } });
      fireEvent.keyDown(nameInput, { key: 'Enter' });
      
      expect(mockOnSave).toHaveBeenCalledWith('My Filter', [
        { field: 'title', operator: 'contains', value: 'test' }
      ]);
    });

    it('should validate criteria before saving', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      // Don't fill value
      const saveButton = screen.getByText('Kaydet');
      fireEvent.click(saveButton);
      
      const nameInput = screen.getByPlaceholderText(/Filtre adı girin/);
      fireEvent.change(nameInput, { target: { value: 'My Filter' } });
      
      const saveDialogButton = screen.getAllByText('Kaydet')[1];
      fireEvent.click(saveDialogButton);
      
      expect(mockOnSave).not.toHaveBeenCalled();
      expect(screen.getByText('Değer gerekli')).toBeInTheDocument();
    });
  });

  describe('Clear Filters', () => {
    it('should clear all criteria when clear button is clicked', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      const clearButton = screen.getByText('Temizle');
      fireEvent.click(clearButton);
      
      expect(screen.getByText('Henüz filtre kriteri eklenmedi')).toBeInTheDocument();
    });

    it('should call onApply with empty array when cleared', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const clearButton = screen.getByText('Temizle');
      fireEvent.click(clearButton);
      
      expect(mockOnApply).toHaveBeenCalledWith([]);
    });

    it('should clear all errors when cleared', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      // Trigger error
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(screen.getByText('Değer gerekli')).toBeInTheDocument();
      
      const clearButton = screen.getByText('Temizle');
      fireEvent.click(clearButton);
      
      expect(screen.queryByText('Değer gerekli')).not.toBeInTheDocument();
    });
  });

  describe('Filter Operators', () => {
    it('should support equals operator for text fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'equals' } });
      
      expect(operatorSelect.value).toBe('equals');
    });

    it('should support contains operator for text fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const operatorSelect = screen.getByLabelText('Operatör');
      expect(operatorSelect.value).toBe('contains');
    });

    it('should support in operator for select fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'in' } });
      
      expect(operatorSelect.value).toBe('in');
    });

    it('should support gt operator for date fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'dueDate' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'gt' } });
      
      expect(operatorSelect.value).toBe('gt');
    });

    it('should support lt operator for date fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'dueDate' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'lt' } });
      
      expect(operatorSelect.value).toBe('lt');
    });

    it('should support between operator for date fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'dueDate' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'between' } });
      
      expect(operatorSelect.value).toBe('between');
    });

    it('should only show valid operators for field type', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      // Text field should not have 'in' operator
      const operatorSelect = screen.getByLabelText('Operatör');
      const options = Array.from(operatorSelect.options).map(opt => opt.value);
      
      expect(options).toContain('contains');
      expect(options).toContain('equals');
      expect(options).not.toContain('in');
    });
  });

  describe('Value Input Types', () => {
    it('should render text input for text fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      expect(screen.getByPlaceholderText('Değer girin...')).toBeInTheDocument();
    });

    it('should render select input for select fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      const valueSelect = screen.getByLabelText('Değer');
      expect(valueSelect.tagName).toBe('SELECT');
      expect(screen.getByText('Seçiniz')).toBeInTheDocument();
    });

    it('should render date input for date fields', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'dueDate' } });
      
      const dateInput = screen.getByLabelText('Değer');
      expect(dateInput.type).toBe('date');
    });

    it('should render two date inputs for between operator', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'dueDate' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'between' } });
      
      const dateInputs = screen.getAllByPlaceholderText(/Başlangıç|Bitiş/);
      expect(dateInputs).toHaveLength(2);
    });

    it('should render checkboxes for in operator', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'in' } });
      
      const checkboxes = screen.getAllByRole('checkbox');
      expect(checkboxes.length).toBeGreaterThan(0);
    });

    it('should handle multiple selections for in operator', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'in' } });
      
      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[0]);
      fireEvent.click(checkboxes[1]);
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(mockOnApply).toHaveBeenCalledWith([
        expect.objectContaining({
          operator: 'in',
          value: expect.arrayContaining([expect.any(String)])
        })
      ]);
    });
  });

  describe('Error Display', () => {
    it('should display error with icon', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      const errorText = screen.getByText('Değer gerekli');
      expect(errorText).toBeInTheDocument();
      
      // Check for error styling
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      expect(valueInput.className).toContain('border-red-500');
    });

    it('should show error for specific criterion', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      // Fill first, leave second empty
      const valueInputs = screen.getAllByPlaceholderText('Değer girin...');
      fireEvent.change(valueInputs[0], { target: { value: 'test' } });
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      // Only second input should have error
      expect(valueInputs[0].className).not.toContain('border-red-500');
      expect(valueInputs[1].className).toContain('border-red-500');
    });
  });

  describe('Field Types', () => {
    it('should have all expected field options', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      const options = Array.from(fieldSelect.options).map(opt => opt.textContent);
      
      expect(options).toContain('Başlık');
      expect(options).toContain('Açıklama');
      expect(options).toContain('Durum');
      expect(options).toContain('Öncelik');
      expect(options).toContain('Kategori');
      expect(options).toContain('Bitiş Tarihi');
      expect(options).toContain('Oluşturma Tarihi');
      expect(options).toContain('Güncellenme Tarihi');
    });

    it('should handle status field with predefined options', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      const valueSelect = screen.getByLabelText('Değer');
      const options = Array.from(valueSelect.options).map(opt => opt.value).filter(v => v);
      
      expect(options).toContain('pending');
      expect(options).toContain('in_progress');
      expect(options).toContain('completed');
      expect(options).toContain('cancelled');
    });

    it('should handle priority field with predefined options', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'priority' } });
      
      const valueSelect = screen.getByLabelText('Değer');
      const options = Array.from(valueSelect.options).map(opt => opt.value).filter(v => v);
      
      expect(options).toContain('low');
      expect(options).toContain('medium');
      expect(options).toContain('high');
      expect(options).toContain('urgent');
    });
  });

  describe('Complex Scenarios', () => {
    it('should handle mixed field types in multiple criteria', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      const fieldSelects = screen.getAllByLabelText('Alan');
      
      // First: text field
      fireEvent.change(fieldSelects[0], { target: { value: 'title' } });
      const textInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(textInput, { target: { value: 'test' } });
      
      // Second: select field
      fireEvent.change(fieldSelects[1], { target: { value: 'status' } });
      const selectInputs = screen.getAllByLabelText('Değer');
      fireEvent.change(selectInputs[1], { target: { value: 'pending' } });
      
      // Third: date field
      fireEvent.change(fieldSelects[2], { target: { value: 'dueDate' } });
      fireEvent.change(selectInputs[2], { target: { value: '2024-12-31' } });
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(mockOnApply).toHaveBeenCalledWith([
        { field: 'title', operator: 'contains', value: 'test' },
        { field: 'status', operator: 'equals', value: 'pending' },
        { field: 'dueDate', operator: 'equals', value: '2024-12-31' }
      ]);
    });

    it('should handle between operator with both dates', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'dueDate' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      fireEvent.change(operatorSelect, { target: { value: 'between' } });
      
      const dateInputs = screen.getAllByPlaceholderText(/Başlangıç|Bitiş/);
      fireEvent.change(dateInputs[0], { target: { value: '2024-01-01' } });
      fireEvent.change(dateInputs[1], { target: { value: '2024-12-31' } });
      
      const applyButton = screen.getByText(/Filtreyi Uygula/);
      fireEvent.click(applyButton);
      
      expect(mockOnApply).toHaveBeenCalledWith([
        {
          field: 'dueDate',
          operator: 'between',
          value: { start: '2024-01-01', end: '2024-12-31' }
        }
      ]);
    });

    it('should handle adding and removing criteria dynamically', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      
      // Add 3 criteria
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      fireEvent.click(addButton);
      
      let fieldLabels = screen.getAllByText('Alan');
      expect(fieldLabels).toHaveLength(3);
      
      // Remove middle one
      const removeButtons = screen.getAllByTitle('Kriteri Kaldır');
      fireEvent.click(removeButtons[1]);
      
      fieldLabels = screen.getAllByText('Alan');
      expect(fieldLabels).toHaveLength(2);
      
      // Add one more
      fireEvent.click(addButton);
      
      fieldLabels = screen.getAllByText('Alan');
      expect(fieldLabels).toHaveLength(3);
    });

    it('should maintain state when switching between operators', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const fieldSelect = screen.getByLabelText('Alan');
      fireEvent.change(fieldSelect, { target: { value: 'status' } });
      
      const operatorSelect = screen.getByLabelText('Operatör');
      
      // Start with equals
      fireEvent.change(operatorSelect, { target: { value: 'equals' } });
      const selectInput = screen.getByLabelText('Değer');
      fireEvent.change(selectInput, { target: { value: 'pending' } });
      
      // Switch to in operator
      fireEvent.change(operatorSelect, { target: { value: 'in' } });
      
      // Value should be cleared when operator changes
      const checkboxes = screen.getAllByRole('checkbox');
      expect(checkboxes.every(cb => !cb.checked)).toBe(true);
    });
  });

  describe('Accessibility', () => {
    it('should have proper labels for all inputs', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      expect(screen.getByLabelText('Alan')).toBeInTheDocument();
      expect(screen.getByLabelText('Operatör')).toBeInTheDocument();
      expect(screen.getByLabelText('Değer')).toBeInTheDocument();
    });

    it('should have title attribute on remove button', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      expect(screen.getByTitle('Kriteri Kaldır')).toBeInTheDocument();
    });

    it('should have autofocus on filter name input in save dialog', () => {
      render(<FilterBuilder onApply={mockOnApply} onSave={mockOnSave} />);
      
      const addButton = screen.getByText('Kriter Ekle');
      fireEvent.click(addButton);
      
      const valueInput = screen.getByPlaceholderText('Değer girin...');
      fireEvent.change(valueInput, { target: { value: 'test' } });
      
      const saveButton = screen.getByText('Kaydet');
      fireEvent.click(saveButton);
      
      const nameInput = screen.getByPlaceholderText(/Filtre adı girin/);
      expect(nameInput).toHaveAttribute('autoFocus');
    });
  });
});
