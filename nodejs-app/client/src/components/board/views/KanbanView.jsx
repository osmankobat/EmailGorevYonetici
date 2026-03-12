import { useState, useRef } from 'react';
import { useBoardStore } from '../../../store/boardStore';
import PropertyValueCell from '../PropertyValueCell';
import { Plus, MoreHorizontal, GripVertical, Archive, AlertTriangle, Settings2 } from 'lucide-react';
import CardTemplateMenu from '../card/CardTemplateMenu';

export default function KanbanView({ onCardClick }) {
  const { currentBoard, currentView, cards, properties, createCard, setCardPropertyValue, reorderCards, archiveCard, updateView } = useBoardStore();
  const [addingTo, setAddingTo] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [dragCard, setDragCard] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [cardMenu, setCardMenu] = useState(null);
  const [templateMenuCol, setTemplateMenuCol] = useState(null);
  const [wipEditor, setWipEditor] = useState(null);
  const [wipValue, setWipValue] = useState('');

  if (!currentBoard || !currentView) return null;

  const groupById = currentView.groupById ? Number(currentView.groupById) : null;
  const groupProp = properties.find(p => p.id === groupById);

  let columns = [];
  if (groupProp && (groupProp.type === 'select' || groupProp.type === 'multiSelect')) {
    try {
      const opts = JSON.parse(groupProp.options || '[]');
      columns = opts.map(o => ({ value: o.value, color: o.color, label: o.value }));
    } catch { /* */ }
  }
  columns.push({ value: '__ungrouped', color: '#94a3b8', label: 'Gruplanmamış' });

  // Parse hidden groups
  let hiddenGroups = [];
  try { if (currentView.hiddenGroups) hiddenGroups = JSON.parse(currentView.hiddenGroups); } catch { /* */ }

  // Parse WIP limits
  let wipLimits = {};
  try { if (currentView.wipLimits) wipLimits = JSON.parse(currentView.wipLimits); } catch { /* */ }

  const visibleColumns = columns.filter(c => !hiddenGroups.includes(c.value));

  // Group cards into columns
  const getCardGroup = (card) => {
    if (!groupProp) return '__ungrouped';
    const pv = card.propertyValues?.find(v => v.propertyId === groupById);
    return pv?.value || '__ungrouped';
  };

  const columnCards = {};
  for (const col of columns) {
    columnCards[col.value] = [];
  }
  for (const card of cards) {
    const group = getCardGroup(card);
    if (columnCards[group]) {
      columnCards[group].push(card);
    } else {
      columnCards['__ungrouped'].push(card);
    }
  }

  // Sort each column by orderIndex
  for (const key of Object.keys(columnCards)) {
    columnCards[key].sort((a, b) => a.orderIndex - b.orderIndex);
  }

  const handleAddCard = async (colValue) => {
    if (!newTitle.trim()) return;
    // WIP limit check
    const limit = wipLimits[colValue];
    if (limit && columnCards[colValue]?.length >= limit) {
      if (!confirm(`Bu kolonda WIP limiti (${limit}) dolmuştur. Yine de eklemek istiyor musunuz?`)) return;
    }
    await createCard(currentBoard.id, {
      title: newTitle.trim(),
      groupPropertyId: groupById,
      groupValue: colValue === '__ungrouped' ? '' : colValue
    });
    setNewTitle('');
    setAddingTo(null);
  };

  const handleDragStart = (e, card) => {
    setDragCard(card);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', card.id);
  };

  const handleDragOver = (e, colValue) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverCol(colValue);
  };

  const handleDrop = async (e, colValue) => {
    e.preventDefault();
    setDragOverCol(null);
    if (!dragCard || !groupProp) return;

    const currentGroup = getCardGroup(dragCard);
    if (currentGroup !== colValue) {
      // WIP limit check on target column
      const limit = wipLimits[colValue];
      if (limit && columnCards[colValue]?.length >= limit) {
        if (!confirm(`Hedef kolonda WIP limiti (${limit}) dolmuştur. Yine de taşımak istiyor musunuz?`)) {
          setDragCard(null);
          return;
        }
      }
      const newValue = colValue === '__ungrouped' ? '' : colValue;
      await setCardPropertyValue(currentBoard.id, dragCard.id, groupById, newValue);
    }
    setDragCard(null);
  };

  const handleArchive = async (cardId) => {
    await archiveCard(currentBoard.id, cardId, true);
    setCardMenu(null);
  };

  const handleSetWipLimit = async (colValue) => {
    const val = wipValue.trim();
    const newLimits = { ...wipLimits };
    if (val === '' || val === '0') {
      delete newLimits[colValue];
    } else {
      newLimits[colValue] = Number(val);
    }
    await updateView(currentBoard.id, currentView.id, { wipLimits: JSON.stringify(newLimits) });
    setWipEditor(null);
    setWipValue('');
  };

  // Get visible property IDs for card preview
  let visibleProps = properties.filter(p => p.id !== groupById).slice(0, 3);

  return (
    <div className="flex gap-4 overflow-x-auto pb-4" style={{ minHeight: '400px' }}>
      {visibleColumns.map(col => {
        const count = columnCards[col.value]?.length || 0;
        const limit = wipLimits[col.value];
        const isOverLimit = limit && count > limit;
        const isAtLimit = limit && count === limit;

        return (
          <div
            key={col.value}
            className={`flex-shrink-0 w-72 rounded-xl flex flex-col transition-colors ${
              dragOverCol === col.value ? 'ring-2 ring-blue-400 bg-blue-50 dark:bg-blue-900/20' :
              isOverLimit ? 'bg-red-50 dark:bg-red-900/10' :
              'bg-gray-50 dark:bg-gray-900/50'
            }`}
            onDragOver={e => handleDragOver(e, col.value)}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={e => handleDrop(e, col.value)}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between px-3 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: col.color }} />
                <span className="text-sm font-semibold text-gray-700 dark:text-gray-300 truncate">{col.label}</span>
                <span className={`text-xs rounded-full px-1.5 min-w-[20px] text-center ${
                  isOverLimit ? 'bg-red-200 dark:bg-red-800 text-red-700 dark:text-red-300 font-bold' :
                  isAtLimit ? 'bg-amber-200 dark:bg-amber-800 text-amber-700 dark:text-amber-300 font-medium' :
                  'bg-gray-200 dark:bg-gray-700 text-gray-400'
                }`}>
                  {count}{limit ? `/${limit}` : ''}
                </span>
                {isOverLimit && (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" title={`WIP limiti aşıldı (${limit})`} />
                )}
              </div>
              <div className="flex items-center gap-0.5">
                {/* WIP limit editor */}
                <div className="relative">
                  <button
                    onClick={() => { setWipEditor(wipEditor === col.value ? null : col.value); setWipValue(limit ? String(limit) : ''); }}
                    className="p-1 text-gray-300 hover:text-gray-500 dark:hover:text-gray-400 rounded"
                    title="WIP limiti ayarla"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                  </button>
                  {wipEditor === col.value && (
                    <div className="absolute right-0 top-7 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-30 p-3">
                      <label className="text-[10px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider block mb-1">
                        WIP Limiti
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          value={wipValue}
                          onChange={e => setWipValue(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') handleSetWipLimit(col.value); if (e.key === 'Escape') setWipEditor(null); }}
                          placeholder="Limit yok"
                          autoFocus
                          className="w-full px-2 py-1 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <button
                          onClick={() => handleSetWipLimit(col.value)}
                          className="px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700"
                        >
                          Kaydet
                        </button>
                      </div>
                      <p className="text-[10px] text-gray-400 mt-1">0 veya boş = limitsiz</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={() => { setAddingTo(col.value); setNewTitle(''); }}
                  className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* WIP over-limit warning banner */}
            {isOverLimit && (
              <div className="mx-2 mb-1 px-2 py-1 bg-red-100 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded text-[10px] text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                WIP limiti ({limit}) aşıldı
              </div>
            )}

            {/* Cards */}
            <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-2 min-h-[60px]">
              {columnCards[col.value]?.map(card => (
                <div
                  key={card.id}
                  draggable
                  onDragStart={e => handleDragStart(e, card)}
                  onClick={() => onCardClick?.(card)}
                  className={`bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-3 cursor-pointer hover:shadow-md hover:border-blue-300 dark:hover:border-blue-600 transition-all group relative ${
                    dragCard?.id === card.id ? 'opacity-50' : ''
                  }`}
                >
                  <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                    <GripVertical className="w-3.5 h-3.5 text-gray-300 cursor-grab" />
                    <button
                      onClick={e => { e.stopPropagation(); setCardMenu(cardMenu === card.id ? null : card.id); }}
                      className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5 text-gray-400" />
                    </button>
                    {cardMenu === card.id && (
                      <div className="absolute right-0 top-6 w-36 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 py-1">
                        <button
                          onClick={e => { e.stopPropagation(); handleArchive(card.id); }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                        >
                          <Archive className="w-3.5 h-3.5" /> Arşivle
                        </button>
                      </div>
                    )}
                  </div>

                  {card.icon && <span className="text-lg mb-1 block">{card.icon}</span>}
                  <h4 className="text-sm font-medium text-gray-900 dark:text-white pr-8 mb-1.5">{card.title}</h4>

                  {/* Property previews */}
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {visibleProps.map(prop => {
                      const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                      if (!pv?.value) return null;
                      return (
                        <div key={prop.id} onClick={e => e.stopPropagation()}>
                          <PropertyValueCell
                            property={prop}
                            value={pv.value}
                            readOnly
                            compact
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Add card inline */}
              {addingTo === col.value && (
                <div className="bg-white dark:bg-gray-800 rounded-lg border-2 border-blue-400 p-3">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={e => setNewTitle(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleAddCard(col.value); if (e.key === 'Escape') setAddingTo(null); }}
                    placeholder="Kart başlığı..."
                    autoFocus
                    className="w-full text-sm bg-transparent text-gray-900 dark:text-white outline-none placeholder-gray-400"
                  />
                  <div className="flex justify-end gap-2 mt-2">
                    <button onClick={() => setAddingTo(null)} className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1">İptal</button>
                    <button onClick={() => handleAddCard(col.value)} disabled={!newTitle.trim()} className="text-xs bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 disabled:opacity-50">Ekle</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
