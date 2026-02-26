import { useState } from 'react';
import { Plus, X, Save, AlertCircle } from 'lucide-react';

/**
 * FilterBuilder Component
 * 
 * Feature: advanced-task-manager-improvements
 * Task: 1.7 FilterBuilder.jsx bileşeni oluştur
 * 
 * A React component for building filter criteria with support for:
 * - Multiple filter criteria
 * - Field, operator, and value selection
 * - Removing criteria
 * - Applying filters
 * - Saving filter sets
 * 
 * Design Reference: .kiro/specs/advanced-task-manager-improvements/design.md
 * Section: 1. Gelişmiş Filtreleme Sistemi - Frontend Bileşenleri
 */

const OPERATORS = [
  { value: 'equals', label: 'Eşittir', types: ['text', 'select', 'date', 'number'] },
  { value: 'contains', label: 'İçerir', types: ['text'] },
  { value: 'in', label: 'İçinde (çoklu)', types: ['select'] },
  { value: 'gt', label: 'Büyüktür', types: ['date', 'number'] },
  { value: 'lt', label: 'Küçüktür', types: ['date', 'number'] },
  { value: 'between', label: 'Arasında', types: ['date', 'number'] }
];

const FIELDS = [
  { value: 'title', label: 'Başlık', type: 'text' },
  { value: 'description', label: 'Açıklama', type: 'text' },
  { value: 'status', label: 'Durum', type: 'select', options: ['pending', 'in_progress', 'completed', 'cancelled'] },
  { value: 'priority', label: 'Öncelik', type: 'select', options: ['low', 'medium', 'high', 'urgent'] },
  { value: 'category', label: 'Kategori', type: 'text' },
  { value: 'dueDate', label: 'Bitiş Tarihi', type: 'date' },
  { value: 'createdAt', label: 'Oluşturma Tarihi', type: 'date' },
  { value: 'updatedAt', label: 'Güncellenme Tarihi', type: 'date' }
];

export default function FilterBuilder({ onApply, onSave, savedFilters = [] }) {
  const [criteria, setCriteria] = useState([]);
  const [filterName, setFilterName] = useState('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [errors, setErrors] = useState({});

  const addCriterion = () => {
    setCriteria([...criteria, { field: 'title', operator: 'contains', value: '' }]);
    setErrors({});
  };

  const removeCriterion = (index) => {
    setCriteria(criteria.filter((_, i) => i !== index));
    // Remove error for this criterion
    const newErrors = { ...errors };
    delete newErrors[index];
    setErrors(newErrors);
  };

  const updateCriterion = (index, key, value) => {
    const updated = [...criteria];
    updated[index] = { ...updated[index], [key]: value };
    
    // If field changes, reset operator to a valid one for the new field type
    if (key === 'field') {
      const field = FIELDS.find(f => f.value === value);
      const validOperators = OPERATORS.filter(op => op.types.includes(field?.type));
      if (validOperators.length > 0 && !validOperators.find(op => op.value === updated[index].operator)) {
        updated[index].operator = validOperators[0].value;
      }
      updated[index].value = '';
    }
    
    setCriteria(updated);
    
    // Clear error for this criterion
    const newErrors = { ...errors };
    delete newErrors[index];
    setErrors(newErrors);
  };

  const validateCriteria = () => {
    const newErrors = {};
    let isValid = true;

    criteria.forEach((criterion, index) => {
      if (!criterion.value && criterion.operator !== 'between') {
        newErrors[index] = 'Değer gerekli';
        isValid = false;
      }
      
      if (criterion.operator === 'between') {
        if (!criterion.value?.start || !criterion.value?.end) {
          newErrors[index] = 'Başlangıç ve bitiş değerleri gerekli';
          isValid = false;
        }
      }
      
      if (criterion.operator === 'in' && (!Array.isArray(criterion.value) || criterion.value.length === 0)) {
        newErrors[index] = 'En az bir değer seçilmeli';
        isValid = false;
      }
    });

    setErrors(newErrors);
    return isValid;
  };

  const handleApply = () => {
    if (validateCriteria()) {
      onApply(criteria);
    }
  };

  const handleSave = () => {
    if (!filterName.trim()) {
      return;
    }
    
    if (validateCriteria()) {
      onSave(filterName, criteria);
      setFilterName('');
      setShowSaveDialog(false);
      setCriteria([]);
    }
  };

  const clearFilters = () => {
    setCriteria([]);
    setErrors({});
    onApply([]);
  };

  // Get valid operators for a field
  const getValidOperators = (fieldValue) => {
    const field = FIELDS.find(f => f.value === fieldValue);
    return OPERATORS.filter(op => op.types.includes(field?.type));
  };

  const renderValueInput = (criterion, index) => {
    const field = FIELDS.find(f => f.value === criterion.field);
    const hasError = errors[index];
    const errorClass = hasError ? 'border-red-500 focus:border-red-500 focus:ring-red-500' : '';
    
    // Between operator for dates or numbers
    if (criterion.operator === 'between') {
      if (field?.type === 'date') {
        return (
          <div className="flex-1">
            <div className="flex gap-2">
              <input
                type="date"
                value={criterion.value?.start || ''}
                onChange={(e) => updateCriterion(index, 'value', { ...criterion.value, start: e.target.value })}
                className={`input flex-1 ${errorClass}`}
                placeholder="Başlangıç"
              />
              <span className="self-center text-gray-500 dark:text-gray-400">-</span>
              <input
                type="date"
                value={criterion.value?.end || ''}
                onChange={(e) => updateCriterion(index, 'value', { ...criterion.value, end: e.target.value })}
                className={`input flex-1 ${errorClass}`}
                placeholder="Bitiş"
              />
            </div>
            {hasError && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {hasError}
              </p>
            )}
          </div>
        );
      }
    }

    // In operator for select fields (multi-select)
    if (criterion.operator === 'in' && field?.type === 'select') {
      const selectedValues = Array.isArray(criterion.value) ? criterion.value : [];
      
      return (
        <div className="flex-1">
          <div className="flex flex-wrap gap-2 p-2 border dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900">
            {field.options.map(opt => (
              <label key={opt} className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedValues.includes(opt)}
                  onChange={(e) => {
                    const newValues = e.target.checked
                      ? [...selectedValues, opt]
                      : selectedValues.filter(v => v !== opt);
                    updateCriterion(index, 'value', newValues);
                  }}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700 dark:text-gray-300">{opt}</span>
              </label>
            ))}
          </div>
          {hasError && (
            <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {hasError}
            </p>
          )}
        </div>
      );
    }

    // Select field with equals operator
    if (field?.type === 'select') {
      return (
        <div className="flex-1">
          <select
            value={criterion.value}
            onChange={(e) => updateCriterion(index, 'value', e.target.value)}
            className={`input w-full ${errorClass}`}
          >
            <option value="">Seçiniz</option>
            {field.options.map(opt => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
          {hasError && (
            <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {hasError}
            </p>
          )}
        </div>
      );
    }

    // Date field
    if (field?.type === 'date') {
      return (
        <div className="flex-1">
          <input
            type="date"
            value={criterion.value}
            onChange={(e) => updateCriterion(index, 'value', e.target.value)}
            className={`input w-full ${errorClass}`}
          />
          {hasError && (
            <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {hasError}
            </p>
          )}
        </div>
      );
    }

    // Text field (default)
    return (
      <div className="flex-1">
        <input
          type="text"
          value={criterion.value}
          onChange={(e) => updateCriterion(index, 'value', e.target.value)}
          placeholder="Değer girin..."
          className={`input w-full ${errorClass}`}
        />
        {hasError && (
          <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            {hasError}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white flex items-center gap-2">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
          Gelişmiş Filtre Oluştur
        </h3>
        <button 
          onClick={addCriterion} 
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          Kriter Ekle
        </button>
      </div>

      <div className="space-y-4">
        {criteria.map((criterion, index) => {
          const validOperators = getValidOperators(criterion.field);
          
          return (
            <div key={index} className="flex flex-col sm:flex-row gap-3 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
              {/* Field Selection */}
              <div className="flex-1 min-w-0">
                <label htmlFor={`field-${index}`} className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Alan
                </label>
                <select
                  id={`field-${index}`}
                  value={criterion.field}
                  onChange={(e) => updateCriterion(index, 'field', e.target.value)}
                  className="input w-full"
                >
                  {FIELDS.map(field => (
                    <option key={field.value} value={field.value}>{field.label}</option>
                  ))}
                </select>
              </div>

              {/* Operator Selection */}
              <div className="flex-1 min-w-0">
                <label htmlFor={`operator-${index}`} className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Operatör
                </label>
                <select
                  id={`operator-${index}`}
                  value={criterion.operator}
                  onChange={(e) => updateCriterion(index, 'operator', e.target.value)}
                  className="input w-full"
                >
                  {validOperators.map(op => (
                    <option key={op.value} value={op.value}>{op.label}</option>
                  ))}
                </select>
              </div>

              {/* Value Input */}
              <div className="flex-1 min-w-0">
                <label htmlFor={`value-${index}`} className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Değer
                </label>
                {renderValueInput(criterion, index)}
              </div>

              {/* Remove Button */}
              <div className="flex items-end">
                <button
                  onClick={() => removeCriterion(index)}
                  className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                  title="Kriteri Kaldır"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          );
        })}

        {criteria.length === 0 && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <svg className="w-16 h-16 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            <p className="text-lg font-medium mb-2">Henüz filtre kriteri eklenmedi</p>
            <p className="text-sm">Filtre oluşturmak için yukarıdaki "Kriter Ekle" butonuna tıklayın</p>
          </div>
        )}
      </div>

      {criteria.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3 mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
          <button 
            onClick={handleApply} 
            className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
          >
            Filtreyi Uygula ({criteria.length} kriter)
          </button>
          <button
            onClick={() => setShowSaveDialog(true)}
            className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Save className="w-4 h-4" />
            Kaydet
          </button>
          <button
            onClick={clearFilters}
            className="px-6 py-3 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg font-medium transition-colors"
          >
            Temizle
          </button>
        </div>
      )}

      {/* Save Dialog */}
      {showSaveDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-semibold mb-4 text-gray-800 dark:text-white">
              Filtreyi Kaydet
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Bu filtre setini daha sonra kullanmak üzere kaydedin
            </p>
            <input
              type="text"
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              placeholder="Filtre adı girin (örn: Acil Görevler)"
              className="input w-full mb-6"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            />
            <div className="flex gap-3">
              <button 
                onClick={handleSave} 
                disabled={!filterName.trim()}
                className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                Kaydet
              </button>
              <button
                onClick={() => {
                  setShowSaveDialog(false);
                  setFilterName('');
                }}
                className="flex-1 px-6 py-3 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg font-medium transition-colors"
              >
                İptal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
