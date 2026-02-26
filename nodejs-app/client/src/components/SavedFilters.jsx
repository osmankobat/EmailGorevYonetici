import { useState } from 'react';
import { Trash2, Filter, Calendar, AlertCircle } from 'lucide-react';
import api from '../services/api';

/**
 * SavedFilters Component
 * 
 * Feature: advanced-task-manager-improvements
 * Task: 1.8 SavedFilters.jsx bileşeni oluştur
 * 
 * A React component for displaying and managing saved filter sets.
 * Allows users to:
 * - View all saved filter sets
 * - Select a filter set to apply it
 * - Delete filter sets
 * - See filter details (criteria count, creation date)
 * 
 * Design Reference: .kiro/specs/advanced-task-manager-improvements/design.md
 * Section: 1. Gelişmiş Filtreleme Sistemi - Frontend Bileşenleri
 * 
 * @param {Object} props - Component props
 * @param {Array} props.filters - Array of saved filter sets
 * @param {Function} props.onSelect - Callback when a filter is selected (receives filterId)
 * @param {Function} props.onDelete - Callback when a filter is deleted (receives filterId)
 * @param {Function} props.onRefresh - Optional callback to refresh the filter list
 */
export default function SavedFilters({ filters = [], onSelect, onDelete, onRefresh }) {
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  /**
   * Handle filter selection
   * @param {string|number} filterId - The ID of the filter to select
   */
  const handleSelect = async (filterId) => {
    try {
      setError(null);
      setSelectedId(filterId);
      
      // Find the filter set
      const filterSet = filters.find(f => f.id === filterId);
      if (!filterSet) {
        throw new Error('Filter set not found');
      }
      
      // Call the onSelect callback with the filter ID
      await onSelect(filterId);
    } catch (err) {
      setError(err.message || 'Failed to apply filter');
      setSelectedId(null);
    }
  };

  /**
   * Handle filter deletion with confirmation
   * @param {string|number} filterId - The ID of the filter to delete
   * @param {Event} e - Click event
   */
  const handleDelete = async (filterId, e) => {
    e.stopPropagation(); // Prevent triggering the select action
    
    // Confirm deletion
    const filterSet = filters.find(f => f.id === filterId);
    if (!filterSet) return;
    
    const confirmed = window.confirm(
      `"${filterSet.name}" filtre setini silmek istediğinizden emin misiniz?`
    );
    
    if (!confirmed) return;
    
    try {
      setError(null);
      setDeletingId(filterId);
      
      // Call the onDelete callback
      await onDelete(filterId);
      
      // If there's a refresh callback, call it
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      setError(err.message || 'Failed to delete filter');
    } finally {
      setDeletingId(null);
    }
  };

  /**
   * Format date to readable string
   * @param {string|Date} date - Date to format
   * @returns {string} Formatted date string
   */
  const formatDate = (date) => {
    if (!date) return 'Bilinmiyor';
    
    try {
      const d = new Date(date);
      const now = new Date();
      const diffTime = Math.abs(now - d);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      // If less than 7 days, show relative time
      if (diffDays === 0) return 'Bugün';
      if (diffDays === 1) return 'Dün';
      if (diffDays < 7) return `${diffDays} gün önce`;
      
      // Otherwise show formatted date
      return d.toLocaleDateString('tr-TR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch (err) {
      return 'Geçersiz tarih';
    }
  };

  /**
   * Get criteria count from filter set
   * @param {Object} filterSet - Filter set object
   * @returns {number} Number of criteria
   */
  const getCriteriaCount = (filterSet) => {
    if (!filterSet.criteria) return 0;
    
    // Handle both JSON string and parsed object
    try {
      const criteria = typeof filterSet.criteria === 'string' 
        ? JSON.parse(filterSet.criteria) 
        : filterSet.criteria;
      
      return Array.isArray(criteria) ? criteria.length : 0;
    } catch (err) {
      return 0;
    }
  };

  /**
   * Get a preview of filter criteria
   * @param {Object} filterSet - Filter set object
   * @returns {string} Preview text
   */
  const getCriteriaPreview = (filterSet) => {
    try {
      const criteria = typeof filterSet.criteria === 'string' 
        ? JSON.parse(filterSet.criteria) 
        : filterSet.criteria;
      
      if (!Array.isArray(criteria) || criteria.length === 0) {
        return 'Kriter yok';
      }
      
      // Show first criterion as preview
      const first = criteria[0];
      const fieldLabels = {
        title: 'Başlık',
        description: 'Açıklama',
        status: 'Durum',
        priority: 'Öncelik',
        category: 'Kategori',
        dueDate: 'Bitiş Tarihi',
        createdAt: 'Oluşturma Tarihi',
        updatedAt: 'Güncellenme Tarihi'
      };
      
      const operatorLabels = {
        equals: 'eşittir',
        contains: 'içerir',
        in: 'içinde',
        gt: 'büyüktür',
        lt: 'küçüktür',
        between: 'arasında'
      };
      
      const field = fieldLabels[first.field] || first.field;
      const operator = operatorLabels[first.operator] || first.operator;
      
      let preview = `${field} ${operator}`;
      
      if (criteria.length > 1) {
        preview += ` +${criteria.length - 1} daha`;
      }
      
      return preview;
    } catch (err) {
      return 'Geçersiz kriter';
    }
  };

  // Show empty state if no filters
  if (!filters || filters.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-8">
        <div className="text-center text-gray-500 dark:text-gray-400">
          <Filter className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p className="text-lg font-medium mb-2">Kayıtlı filtre yok</p>
          <p className="text-sm">
            Filtre oluşturup kaydettiğinizde burada görünecektir
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white flex items-center gap-2">
          <Filter className="w-5 h-5" />
          Kayıtlı Filtreler
          <span className="text-sm font-normal text-gray-500 dark:text-gray-400">
            ({filters.length})
          </span>
        </h3>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mx-4 mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-start gap-2">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-red-800 dark:text-red-200">Hata</p>
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          </div>
          <button
            onClick={() => setError(null)}
            className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Filter List */}
      <div className="divide-y divide-gray-200 dark:divide-gray-700">
        {filters.map((filter) => {
          const criteriaCount = getCriteriaCount(filter);
          const isDeleting = deletingId === filter.id;
          const isSelected = selectedId === filter.id;
          
          return (
            <div
              key={filter.id}
              onClick={() => !isDeleting && handleSelect(filter.id)}
              className={`
                p-4 cursor-pointer transition-colors
                hover:bg-gray-50 dark:hover:bg-gray-700/50
                ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20' : ''}
                ${isDeleting ? 'opacity-50 cursor-not-allowed' : ''}
              `}
            >
              <div className="flex items-start justify-between gap-4">
                {/* Filter Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-medium text-gray-900 dark:text-white truncate">
                      {filter.name}
                    </h4>
                    {isSelected && (
                      <span className="px-2 py-0.5 text-xs font-medium bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 rounded">
                        Aktif
                      </span>
                    )}
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600 dark:text-gray-400">
                    {/* Criteria Count */}
                    <div className="flex items-center gap-1">
                      <Filter className="w-4 h-4" />
                      <span>{criteriaCount} kriter</span>
                    </div>
                    
                    {/* Creation Date */}
                    <div className="flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      <span>{formatDate(filter.createdAt)}</span>
                    </div>
                  </div>
                  
                  {/* Criteria Preview */}
                  <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 truncate">
                    {getCriteriaPreview(filter)}
                  </p>
                </div>

                {/* Delete Button */}
                <button
                  onClick={(e) => handleDelete(filter.id, e)}
                  disabled={isDeleting}
                  className={`
                    p-2 rounded-lg transition-colors flex-shrink-0
                    ${isDeleting 
                      ? 'text-gray-400 cursor-not-allowed' 
                      : 'text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 dark:text-red-400'
                    }
                  `}
                  title="Filtreyi Sil"
                >
                  {isDeleting ? (
                    <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                  ) : (
                    <Trash2 className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
