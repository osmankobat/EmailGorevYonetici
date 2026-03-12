import { useState } from 'react';
import { useBoardStore } from '../../store/boardStore';
import { Plus, LayoutGrid, Table, GalleryHorizontalEnd, CalendarDays, List, X, Filter, ArrowUpDown, Group, Eye, Pencil, Search } from 'lucide-react';
import api from '../../services/api';

const VIEW_TYPES = [
  { type: 'board', label: 'Board', icon: LayoutGrid },
  { type: 'table', label: 'Tablo', icon: Table },
  { type: 'gallery', label: 'Galeri', icon: GalleryHorizontalEnd },
  { type: 'calendar', label: 'Takvim', icon: CalendarDays },
  { type: 'list', label: 'Liste', icon: List }
];

// Operators organized by property type
const OPERATORS_BY_TYPE = {
  text: [
    { value: 'is', label: 'eşittir' },
    { value: 'isNot', label: 'eşit değil' },
    { value: 'contains', label: 'içerir' },
    { value: 'notContains', label: 'içermez' },
    { value: 'startsWith', label: 'ile başlar' },
    { value: 'endsWith', label: 'ile biter' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ],
  number: [
    { value: 'is', label: 'eşittir' },
    { value: 'isNot', label: 'eşit değil' },
    { value: 'isGreaterThan', label: 'büyüktür' },
    { value: 'isLessThan', label: 'küçüktür' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ],
  select: [
    { value: 'is', label: 'eşittir' },
    { value: 'isNot', label: 'eşit değil' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ],
  multiSelect: [
    { value: 'includes', label: 'içerir' },
    { value: 'notIncludes', label: 'içermez' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ],
  date: [
    { value: 'is', label: 'eşittir' },
    { value: 'isBefore', label: 'öncesi' },
    { value: 'isAfter', label: 'sonrası' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ],
  dateTime: [
    { value: 'is', label: 'eşittir' },
    { value: 'isBefore', label: 'öncesi' },
    { value: 'isAfter', label: 'sonrası' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ],
  checkbox: [
    { value: 'isChecked', label: 'işaretli' },
    { value: 'isNotChecked', label: 'işaretsiz' }
  ],
  person: [
    { value: 'is', label: 'eşittir' },
    { value: 'isNot', label: 'eşit değil' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ],
  url: [
    { value: 'is', label: 'eşittir' },
    { value: 'contains', label: 'içerir' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ],
  email: [
    { value: 'is', label: 'eşittir' },
    { value: 'contains', label: 'içerir' },
    { value: 'isEmpty', label: 'boş' },
    { value: 'isNotEmpty', label: 'dolu' }
  ]
};

function getOperatorsForType(type) {
  return OPERATORS_BY_TYPE[type] || OPERATORS_BY_TYPE.text;
}

const NO_VALUE_OPERATORS = ['isEmpty', 'isNotEmpty', 'isChecked', 'isNotChecked'];

export default function BoardToolbar() {
  const { currentBoard, views, currentView, setCurrentView, createView, deleteView, updateView, properties } = useBoardStore();
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showOptions, setShowOptions] = useState(null); // null | 'filter' | 'sort' | 'group' | 'visible'
  const [renamingView, setRenamingView] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);

  if (!currentBoard) return null;

  // Count active filters/sorts
  let filterCount = 0;
  let sortCount = 0;
  try {
    if (currentView?.filter) {
      const f = JSON.parse(currentView.filter);
      filterCount = f.conditions?.length || 0;
    }
  } catch { /* */ }
  try {
    if (currentView?.sortRules) {
      const s = JSON.parse(currentView.sortRules);
      sortCount = Array.isArray(s) ? s.length : 0;
    }
  } catch { /* */ }

  const handleAddView = async (type) => {
    const labels = { board: 'Board', table: 'Tablo', gallery: 'Galeri', calendar: 'Takvim', list: 'Liste' };
    const view = await createView(currentBoard.id, {
      title: `${labels[type]} Görünümü`,
      type,
      groupById: type === 'board' ? (properties.find(p => p.type === 'select')?.id?.toString() || null) : null,
      calendarDateProp: type === 'calendar' ? (properties.find(p => p.type === 'date' || p.type === 'dateTime')?.id?.toString() || null) : null
    });
    setCurrentView(view);
    setShowAddMenu(false);
  };

  const handleDeleteView = async (viewId) => {
    if (views.length <= 1) return;
    if (!confirm('Bu görünümü silmek istediğinize emin misiniz?')) return;
    await deleteView(currentBoard.id, viewId);
  };

  const handleRenameView = async () => {
    if (renamingView && renameText.trim()) {
      await updateView(currentBoard.id, renamingView, { title: renameText.trim() });
    }
    setRenamingView(null);
  };

  const viewIcon = (type) => {
    const found = VIEW_TYPES.find(v => v.type === type);
    return found ? found.icon : LayoutGrid;
  };

  const toggleOption = (tab) => {
    setShowOptions(prev => prev === tab ? null : tab);
  };

  return (
    <div className="border-b border-gray-200 dark:border-gray-700 mb-4">
      {/* View Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0">
        {views.map(view => {
          const Icon = viewIcon(view.type);
          const isActive = currentView?.id === view.id;
          return (
            <div key={view.id} className="relative group">
              {renamingView === view.id ? (
                <div className="flex items-center border-b-2 border-blue-600 px-1 py-1.5">
                  <Icon className="w-4 h-4 text-blue-600 mr-1" />
                  <input
                    type="text"
                    value={renameText}
                    onChange={e => setRenameText(e.target.value)}
                    onBlur={handleRenameView}
                    onKeyDown={e => { if (e.key === 'Enter') handleRenameView(); if (e.key === 'Escape') setRenamingView(null); }}
                    autoFocus
                    className="text-sm font-medium bg-transparent outline-none text-gray-900 dark:text-white w-28"
                  />
                </div>
              ) : (
                <button
                  onClick={() => setCurrentView(view)}
                  onDoubleClick={() => { setRenamingView(view.id); setRenameText(view.title); }}
                  className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                    isActive
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 hover:border-gray-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {view.title}
                  {isActive && views.length > 1 && (
                    <X
                      className="w-3 h-3 ml-1 opacity-0 group-hover:opacity-100 hover:text-red-500"
                      onClick={e => { e.stopPropagation(); handleDeleteView(view.id); }}
                    />
                  )}
                </button>
              )}
            </div>
          );
        })}

        {/* Add View */}
        <div className="relative">
          <button
            onClick={() => setShowAddMenu(!showAddMenu)}
            className="flex items-center gap-1 px-2 py-2 text-sm text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 border-b-2 border-transparent"
          >
            <Plus className="w-4 h-4" />
          </button>
          {showAddMenu && (
            <div className="absolute left-0 top-10 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 py-1">
              {VIEW_TYPES.map(({ type, label, icon: Icon }) => (
                <button
                  key={type}
                  onClick={() => handleAddView(type)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <Icon className="w-4 h-4" /> {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* View options toggles */}
        <div className="ml-auto flex items-center gap-1 pb-1">
          <button
            onClick={() => toggleOption('filter')}
            className={`flex items-center gap-1 px-2 py-1.5 text-xs rounded-md transition-colors ${
              showOptions === 'filter' || filterCount > 0
                ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600'
                : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            Filtre
            {filterCount > 0 && (
              <span className="bg-blue-600 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">{filterCount}</span>
            )}
          </button>
          <button
            onClick={() => toggleOption('sort')}
            className={`flex items-center gap-1 px-2 py-1.5 text-xs rounded-md transition-colors ${
              showOptions === 'sort' || sortCount > 0
                ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600'
                : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            Sırala
            {sortCount > 0 && (
              <span className="bg-blue-600 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">{sortCount}</span>
            )}
          </button>
          <button
            onClick={() => toggleOption('group')}
            className={`flex items-center gap-1 px-2 py-1.5 text-xs rounded-md transition-colors ${
              showOptions === 'group' || currentView?.groupById
                ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600'
                : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            <Group className="w-3.5 h-3.5" /> Grupla
          </button>
          <button
            onClick={() => toggleOption('visible')}
            className={`flex items-center gap-1 px-2 py-1.5 text-xs rounded-md transition-colors ${
              showOptions === 'visible'
                ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600'
                : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> Alanlar
          </button>

          {/* Search */}
          <div className="relative">
            {showSearch ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={async (e) => {
                    setSearchQuery(e.target.value);
                    if (e.target.value.trim().length > 0) {
                      try {
                        const { data } = await api.get(`/boards/${currentBoard.id}/cards/search?q=${encodeURIComponent(e.target.value.trim())}`);
                        setSearchResults(data);
                      } catch { setSearchResults([]); }
                    } else {
                      setSearchResults(null);
                    }
                  }}
                  placeholder="Kart ara..."
                  autoFocus
                  className="text-xs border border-gray-300 dark:border-gray-600 rounded-md px-2 py-1.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 w-40 outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  onClick={() => { setShowSearch(false); setSearchQuery(''); setSearchResults(null); }}
                  className="text-gray-400 hover:text-gray-600 p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                {searchResults && searchResults.length > 0 && (
                  <div className="absolute right-0 top-full mt-1 w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-30 py-1 max-h-48 overflow-y-auto">
                    {searchResults.map(card => (
                      <div key={card.id} className="px-3 py-1.5 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer">
                        {card.icon && <span className="mr-1">{card.icon}</span>}
                        {card.title}
                      </div>
                    ))}
                  </div>
                )}
                {searchResults && searchResults.length === 0 && searchQuery.trim() && (
                  <div className="absolute right-0 top-full mt-1 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-30 p-3">
                    <p className="text-xs text-gray-400 text-center">Sonuç bulunamadı</p>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => setShowSearch(true)}
                className="flex items-center gap-1 px-2 py-1.5 text-xs rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* View Options Panel */}
      {showOptions && currentView && (
        <ViewOptionsPanel
          view={currentView}
          properties={properties}
          boardId={currentBoard.id}
          activeTab={showOptions}
          onTabChange={setShowOptions}
          onClose={() => setShowOptions(null)}
        />
      )}
    </div>
  );
}

function ViewOptionsPanel({ view, properties, boardId, activeTab, onTabChange, onClose }) {
  const { updateView } = useBoardStore();

  const selectProps = properties.filter(p => p.type === 'select' || p.type === 'multiSelect');
  const dateProps = properties.filter(p => p.type === 'date' || p.type === 'dateTime');

  // Parse current filter
  let currentFilter = { operator: 'and', conditions: [] };
  try { if (view.filter) currentFilter = JSON.parse(view.filter); } catch { /* */ }

  // Parse current sort
  let currentSort = [];
  try { if (view.sortRules) currentSort = JSON.parse(view.sortRules); } catch { /* */ }

  const addFilterCondition = () => {
    const firstProp = properties[0];
    const defaultOp = firstProp ? getOperatorsForType(firstProp.type)[0]?.value || 'is' : 'is';
    const newFilter = {
      ...currentFilter,
      conditions: [...currentFilter.conditions, { propertyId: String(firstProp?.id || ''), operator: defaultOp, value: '' }]
    };
    updateView(boardId, view.id, { filter: newFilter });
  };

  const removeFilterCondition = (index) => {
    const newFilter = {
      ...currentFilter,
      conditions: currentFilter.conditions.filter((_, i) => i !== index)
    };
    updateView(boardId, view.id, { filter: newFilter });
  };

  const clearAllFilters = () => {
    updateView(boardId, view.id, { filter: { operator: 'and', conditions: [] } });
  };

  const updateFilterCondition = (index, field, value) => {
    const newConditions = [...currentFilter.conditions];
    newConditions[index] = { ...newConditions[index], [field]: value };

    // Reset value when changing property or operator
    if (field === 'propertyId') {
      const prop = properties.find(p => String(p.id) === String(value));
      const ops = prop ? getOperatorsForType(prop.type) : getOperatorsForType('text');
      const currentOp = newConditions[index].operator;
      const opValid = ops.some(o => o.value === currentOp);
      if (!opValid) {
        newConditions[index].operator = ops[0]?.value || 'is';
      }
      newConditions[index].value = '';
    }
    if (field === 'operator' && NO_VALUE_OPERATORS.includes(value)) {
      newConditions[index].value = '';
    }

    const newFilter = { ...currentFilter, conditions: newConditions };
    updateView(boardId, view.id, { filter: newFilter });
  };

  const addSortRule = () => {
    const newSort = [...currentSort, { propertyId: String(properties[0]?.id || ''), direction: 'asc' }];
    updateView(boardId, view.id, { sortRules: newSort });
  };

  const removeSortRule = (index) => {
    const newSort = currentSort.filter((_, i) => i !== index);
    updateView(boardId, view.id, { sortRules: newSort });
  };

  const clearAllSorts = () => {
    updateView(boardId, view.id, { sortRules: [] });
  };

  const updateSortRule = (index, field, value) => {
    const newSort = [...currentSort];
    newSort[index] = { ...newSort[index], [field]: value };
    updateView(boardId, view.id, { sortRules: newSort });
  };

  const changeGroupBy = (propId) => {
    updateView(boardId, view.id, { groupById: propId || null });
  };

  const changeCalendarDateProp = (propId) => {
    updateView(boardId, view.id, { calendarDateProp: propId || null });
  };

  return (
    <div className="bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-lg p-4 mt-2 mb-2 animate-in slide-in-from-top-1">
      <div className="flex items-center gap-2 mb-3">
        {['filter', 'sort', 'group', 'visible'].map(tab => (
          <button
            key={tab}
            onClick={() => onTabChange(tab)}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              activeTab === tab ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600' : 'text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700'
            }`}
          >
            {{ filter: 'Filtre', sort: 'Sırala', group: 'Grupla', visible: 'Alanlar' }[tab]}
          </button>
        ))}
        <button onClick={onClose} className="ml-auto p-1 text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
      </div>

      {/* FILTER TAB */}
      {activeTab === 'filter' && (
        <div className="space-y-2">
          {currentFilter.conditions.length > 0 && (
            <div className="flex justify-end mb-1">
              <button onClick={clearAllFilters} className="text-[11px] text-red-500 hover:text-red-600">
                Tümünü Temizle
              </button>
            </div>
          )}

          {currentFilter.conditions.map((cond, i) => {
            const selectedProp = properties.find(p => String(p.id) === String(cond.propertyId));
            const operators = selectedProp ? getOperatorsForType(selectedProp.type) : getOperatorsForType('text');
            const needsValue = !NO_VALUE_OPERATORS.includes(cond.operator);

            return (
              <div key={i} className="flex items-center gap-2 flex-wrap">
                {/* AND/OR connector */}
                {i > 0 && (
                  <select
                    value={currentFilter.operator}
                    onChange={e => updateView(boardId, view.id, { filter: { ...currentFilter, operator: e.target.value } })}
                    className="text-xs border border-gray-300 dark:border-gray-600 rounded px-1.5 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-medium w-16"
                  >
                    <option value="and">VE</option>
                    <option value="or">VEYA</option>
                  </select>
                )}
                {i === 0 && <span className="text-xs text-gray-400 w-16">Eğer</span>}

                {/* Property selector */}
                <select
                  value={cond.propertyId}
                  onChange={e => updateFilterCondition(i, 'propertyId', e.target.value)}
                  className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 max-w-[140px]"
                >
                  {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>

                {/* Operator selector — context-aware */}
                <select
                  value={cond.operator}
                  onChange={e => updateFilterCondition(i, 'operator', e.target.value)}
                  className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                >
                  {operators.map(op => <option key={op.value} value={op.value}>{op.label}</option>)}
                </select>

                {/* Value input — smart per property type */}
                {needsValue && (
                  <FilterValueInput
                    property={selectedProp}
                    value={cond.value}
                    onChange={val => updateFilterCondition(i, 'value', val)}
                  />
                )}

                <button onClick={() => removeFilterCondition(i)} className="text-red-400 hover:text-red-600 p-0.5">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          <button onClick={addFilterCondition} className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1 mt-1">
            <Plus className="w-3 h-3" /> Filtre Ekle
          </button>
        </div>
      )}

      {/* SORT TAB */}
      {activeTab === 'sort' && (
        <div className="space-y-2">
          {currentSort.length > 0 && (
            <div className="flex justify-end mb-1">
              <button onClick={clearAllSorts} className="text-[11px] text-red-500 hover:text-red-600">
                Tümünü Temizle
              </button>
            </div>
          )}

          {currentSort.map((rule, i) => (
            <div key={i} className="flex items-center gap-2">
              {i === 0 ? (
                <span className="text-xs text-gray-400 w-16">Sırala</span>
              ) : (
                <span className="text-xs text-gray-400 w-16">sonra</span>
              )}
              <select
                value={rule.propertyId}
                onChange={e => updateSortRule(i, 'propertyId', e.target.value)}
                className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
              >
                {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select
                value={rule.direction}
                onChange={e => updateSortRule(i, 'direction', e.target.value)}
                className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
              >
                <option value="asc">Artan (A→Z, 1→9)</option>
                <option value="desc">Azalan (Z→A, 9→1)</option>
              </select>
              <button onClick={() => removeSortRule(i)} className="text-red-400 hover:text-red-600 p-0.5">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          <button onClick={addSortRule} className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1 mt-1">
            <Plus className="w-3 h-3" /> Sıralama Ekle
          </button>
        </div>
      )}

      {/* GROUP TAB */}
      {activeTab === 'group' && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Gruplama Alanı</label>
            <select
              value={view.groupById || ''}
              onChange={e => changeGroupBy(e.target.value)}
              className="text-sm border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 w-full max-w-xs"
            >
              <option value="">Gruplama yok</option>
              {selectProps.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              {properties.filter(p => p.type === 'checkbox').map(p => <option key={p.id} value={p.id}>{p.name} (Onay)</option>)}
              {properties.filter(p => p.type === 'person').map(p => <option key={p.id} value={p.id}>{p.name} (Kişi)</option>)}
            </select>
          </div>

          {view.type === 'calendar' && (
            <div>
              <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Takvim Tarih Alanı</label>
              <select
                value={view.calendarDateProp || ''}
                onChange={e => changeCalendarDateProp(e.target.value)}
                className="text-sm border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 w-full max-w-xs"
              >
                <option value="">Seçiniz...</option>
                {dateProps.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          )}

          {view.groupById && (
            <button
              onClick={() => changeGroupBy('')}
              className="text-xs text-red-500 hover:text-red-600 flex items-center gap-1"
            >
              <X className="w-3 h-3" /> Gruplamayı Kaldır
            </button>
          )}
        </div>
      )}

      {/* VISIBLE FIELDS TAB */}
      {activeTab === 'visible' && (
        <div className="space-y-1">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs text-gray-400">Görünür alanları seçin</span>
            <div className="flex gap-2">
              <button
                onClick={() => updateView(boardId, view.id, { visibleProperties: properties.map(p => p.id) })}
                className="text-[11px] text-blue-600 hover:text-blue-700"
              >
                Tümünü Göster
              </button>
              <button
                onClick={() => updateView(boardId, view.id, { visibleProperties: [] })}
                className="text-[11px] text-gray-500 hover:text-gray-600"
              >
                Tümünü Gizle
              </button>
            </div>
          </div>

          {properties.map(prop => {
            let visible = true;
            try {
              if (view.visibleProperties) {
                const vp = JSON.parse(view.visibleProperties);
                visible = vp.includes(prop.id);
              }
            } catch { /* */ }

            const toggleVisible = () => {
              let current = properties.map(p => p.id);
              try { if (view.visibleProperties) current = JSON.parse(view.visibleProperties); } catch { /* */ }
              const next = visible ? current.filter(id => id !== prop.id) : [...current, prop.id];
              updateView(boardId, view.id, { visibleProperties: next });
            };

            const typeLabels = {
              text: 'Metin', number: 'Sayı', select: 'Seçim', multiSelect: 'Çoklu', date: 'Tarih',
              dateTime: 'Tarih/Saat', checkbox: 'Onay', person: 'Kişi', url: 'URL',
              email: 'E-posta', phone: 'Telefon', createdTime: 'Oluşturulma', createdBy: 'Oluşturan',
              updatedTime: 'Güncellenme', updatedBy: 'Güncelleyen'
            };

            return (
              <label key={prop.id} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 rounded px-2 py-1.5 transition-colors">
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={toggleVisible}
                  className="rounded border-gray-300 text-blue-600 w-3.5 h-3.5"
                />
                <span className="flex-1">{prop.name}</span>
                <span className="text-[10px] text-gray-400 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">
                  {typeLabels[prop.type] || prop.type}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Smart filter value input based on property type
function FilterValueInput({ property, value, onChange }) {
  if (!property) {
    return (
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 flex-1 min-w-[120px]"
        placeholder="Değer..."
      />
    );
  }

  // Select / MultiSelect → dropdown of options
  if (property.type === 'select' || property.type === 'multiSelect') {
    let options = [];
    try { options = JSON.parse(property.options || '[]'); } catch { /* */ }

    return (
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 max-w-[160px]"
      >
        <option value="">Seçiniz...</option>
        {options.map(opt => (
          <option key={opt.id} value={opt.value}>{opt.value}</option>
        ))}
      </select>
    );
  }

  // Checkbox → checked/unchecked dropdown
  if (property.type === 'checkbox') {
    return (
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
      >
        <option value="true">İşaretli</option>
        <option value="false">İşaretsiz</option>
      </select>
    );
  }

  // Date / DateTime → date picker
  if (property.type === 'date') {
    return (
      <input
        type="date"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
      />
    );
  }
  if (property.type === 'dateTime') {
    return (
      <input
        type="datetime-local"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
      />
    );
  }

  // Number → number input
  if (property.type === 'number') {
    return (
      <input
        type="number"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 w-24"
        placeholder="0"
      />
    );
  }

  // Email
  if (property.type === 'email') {
    return (
      <input
        type="email"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 flex-1 min-w-[120px]"
        placeholder="ornek@mail.com"
      />
    );
  }

  // URL
  if (property.type === 'url') {
    return (
      <input
        type="url"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 flex-1 min-w-[120px]"
        placeholder="https://..."
      />
    );
  }

  // Default text input
  return (
    <input
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 flex-1 min-w-[120px]"
      placeholder="Değer..."
    />
  );
}
