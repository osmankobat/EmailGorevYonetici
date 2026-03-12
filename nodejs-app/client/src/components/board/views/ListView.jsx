import { useState } from 'react';
import { useBoardStore } from '../../../store/boardStore';
import PropertyValueCell from '../PropertyValueCell';
import { Plus, ChevronDown, ChevronRight, MoreHorizontal, Archive, Trash2, GripVertical } from 'lucide-react';

export default function ListView({ onCardClick }) {
  const { currentBoard, currentView, cards, properties, createCard, archiveCard, deleteCard, setCardPropertyValue, reorderCards } = useBoardStore();
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [addingRow, setAddingRow] = useState(false);
  const [addingToGroup, setAddingToGroup] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [cardMenu, setCardMenu] = useState(null);
  const [dragCard, setDragCard] = useState(null);
  const [dragOverCard, setDragOverCard] = useState(null);

  if (!currentBoard || !currentView) return null;

  const groupById = currentView.groupById ? Number(currentView.groupById) : null;
  const groupProp = properties.find(p => p.id === groupById);

  let visiblePropIds = properties.map(p => p.id);
  try { if (currentView.visibleProperties) visiblePropIds = JSON.parse(currentView.visibleProperties); } catch { /* */ }
  const visibleProps = properties.filter(p => visiblePropIds.includes(p.id) && p.id !== groupById).slice(0, 5);

  // Parse group options for colors
  let groupOptions = [];
  try { if (groupProp?.options) groupOptions = JSON.parse(groupProp.options); } catch { /* */ }

  const getGroupColor = (groupKey) => {
    const opt = groupOptions.find(o => o.value === groupKey);
    return opt?.color || '#94a3b8';
  };

  // Group cards
  const groups = {};
  if (groupProp) {
    for (const opt of groupOptions) groups[opt.value] = [];
    groups['Gruplanmamış'] = [];

    for (const card of cards) {
      const pv = card.propertyValues?.find(v => v.propertyId === groupById);
      const val = pv?.value || 'Gruplanmamış';
      if (!groups[val]) groups[val] = [];
      groups[val].push(card);
    }
  } else {
    groups['Tümü'] = [...cards];
  }

  // Sort each group
  for (const key of Object.keys(groups)) {
    groups[key].sort((a, b) => a.orderIndex - b.orderIndex);
  }

  const toggleGroup = (key) => {
    setCollapsedGroups(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAdd = async (groupKey) => {
    if (!newTitle.trim()) return;
    const cardData = { title: newTitle.trim() };
    if (groupProp && groupKey && groupKey !== 'Gruplanmamış' && groupKey !== 'Tümü') {
      cardData.groupPropertyId = groupById;
      cardData.groupValue = groupKey;
    }
    await createCard(currentBoard.id, cardData);
    setNewTitle('');
    setAddingRow(false);
    setAddingToGroup(null);
  };

  const handleArchive = async (cardId) => {
    await archiveCard(currentBoard.id, cardId, true);
    setCardMenu(null);
  };

  const handleDelete = async (cardId) => {
    if (!confirm('Bu kartı silmek istediğinize emin misiniz?')) return;
    await deleteCard(currentBoard.id, cardId);
    setCardMenu(null);
  };

  // Drag-drop reordering
  const handleDragStart = (e, card) => {
    setDragCard(card);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(card.id));
  };

  const handleDragOver = (e, card) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (card.id !== dragCard?.id) {
      setDragOverCard(card.id);
    }
  };

  const handleDragLeave = () => {
    setDragOverCard(null);
  };

  const handleDrop = async (e, targetCard) => {
    e.preventDefault();
    setDragOverCard(null);
    if (!dragCard || dragCard.id === targetCard.id) {
      setDragCard(null);
      return;
    }

    // Reorder: move dragCard to targetCard's position
    const allCards = [...cards].sort((a, b) => a.orderIndex - b.orderIndex);
    const fromIdx = allCards.findIndex(c => c.id === dragCard.id);
    const toIdx = allCards.findIndex(c => c.id === targetCard.id);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = allCards.splice(fromIdx, 1);
    allCards.splice(toIdx, 0, moved);

    const cardOrders = allCards.map((c, i) => ({ id: c.id, orderIndex: i }));
    await reorderCards(currentBoard.id, cardOrders);
    setDragCard(null);
  };

  const handleDragEnd = () => {
    setDragCard(null);
    setDragOverCard(null);
  };

  // Count total cards
  const totalCards = Object.values(groups).reduce((sum, g) => sum + g.length, 0);

  return (
    <div className="space-y-3">
      {/* Summary */}
      <div className="flex items-center justify-between text-xs text-gray-400 px-1">
        <span>{totalCards} kart</span>
        {groupProp && <span>{Object.keys(groups).filter(k => groups[k].length > 0).length} grup</span>}
      </div>

      {Object.entries(groups).map(([groupKey, groupCards]) => {
        if (groupCards.length === 0 && groupKey === 'Gruplanmamış') return null;
        const isCollapsed = collapsedGroups[groupKey];
        const groupColor = getGroupColor(groupKey);

        return (
          <div key={groupKey} className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
            {/* Group header */}
            <button
              onClick={() => toggleGroup(groupKey)}
              className="w-full flex items-center gap-2 px-4 py-2.5 bg-gray-50 dark:bg-gray-900/50 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              {isCollapsed ? <ChevronRight className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              {groupProp && groupKey !== 'Tümü' && (
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: groupColor }} />
              )}
              <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">{groupKey}</span>
              <span className="text-xs text-gray-400 bg-gray-200 dark:bg-gray-700 rounded-full px-2 py-0.5">{groupCards.length}</span>
              {/* Add button in group header */}
              <div className="ml-auto" onClick={e => e.stopPropagation()}>
                <button
                  onClick={() => { setAddingToGroup(groupKey); setNewTitle(''); }}
                  className="p-1 text-gray-300 hover:text-blue-500 transition-colors"
                  title="Bu gruba kart ekle"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </button>

            {/* Items */}
            {!isCollapsed && (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {groupCards.map(card => (
                  <div
                    key={card.id}
                    draggable
                    onDragStart={e => handleDragStart(e, card)}
                    onDragOver={e => handleDragOver(e, card)}
                    onDragLeave={handleDragLeave}
                    onDrop={e => handleDrop(e, card)}
                    onDragEnd={handleDragEnd}
                    onClick={() => onCardClick?.(card)}
                    className={`flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 cursor-pointer transition-all group ${
                      dragCard?.id === card.id ? 'opacity-40' : ''
                    } ${
                      dragOverCard === card.id ? 'border-t-2 border-blue-400' : ''
                    }`}
                  >
                    {/* Drag handle */}
                    <div className="cursor-grab opacity-0 group-hover:opacity-100 transition-opacity">
                      <GripVertical className="w-3.5 h-3.5 text-gray-300" />
                    </div>

                    {card.icon && <span className="text-sm flex-shrink-0">{card.icon}</span>}
                    <span className="text-sm font-medium text-gray-900 dark:text-white flex-1 truncate">{card.title}</span>

                    {/* Inline property values */}
                    <div className="flex items-center gap-3 flex-shrink-0">
                      {visibleProps.map(prop => {
                        const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                        return (
                          <div key={prop.id} onClick={e => e.stopPropagation()} className="min-w-[60px]">
                            <PropertyValueCell
                              property={prop}
                              value={pv?.value || ''}
                              onChange={val => setCardPropertyValue(currentBoard.id, card.id, prop.id, val)}
                              compact
                            />
                          </div>
                        );
                      })}
                    </div>

                    {/* Action menu */}
                    <div className="relative flex-shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => setCardMenu(cardMenu === card.id ? null : card.id)}
                        className="p-1 opacity-0 group-hover:opacity-100 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-opacity"
                      >
                        <MoreHorizontal className="w-4 h-4 text-gray-400" />
                      </button>
                      {cardMenu === card.id && (
                        <div className="absolute right-0 top-8 w-36 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 py-1">
                          <button
                            onClick={() => handleArchive(card.id)}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                          >
                            <Archive className="w-3.5 h-3.5" /> Arşivle
                          </button>
                          <button
                            onClick={() => handleDelete(card.id)}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Sil
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Inline add within group */}
                {addingToGroup === groupKey && (
                  <div className="flex items-center gap-3 px-4 py-2 bg-blue-50/50 dark:bg-blue-900/10">
                    <Plus className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                    <input
                      type="text"
                      value={newTitle}
                      onChange={e => setNewTitle(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') handleAdd(groupKey); if (e.key === 'Escape') setAddingToGroup(null); }}
                      placeholder="Kart başlığı..."
                      autoFocus
                      className="flex-1 text-sm bg-transparent text-gray-900 dark:text-white outline-none"
                    />
                    <button onClick={() => setAddingToGroup(null)} className="text-xs text-gray-500 px-2 py-1">İptal</button>
                    <button onClick={() => handleAdd(groupKey)} disabled={!newTitle.trim()} className="text-xs bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 disabled:opacity-50">Ekle</button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Global add row */}
      {!addingToGroup && (
        addingRow ? (
          <div className="border-2 border-dashed border-blue-400 rounded-xl p-3 flex items-center gap-3">
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAdd(null); if (e.key === 'Escape') setAddingRow(false); }}
              placeholder="Kart başlığı..."
              autoFocus
              className="flex-1 text-sm bg-transparent text-gray-900 dark:text-white outline-none"
            />
            <button onClick={() => setAddingRow(false)} className="text-xs text-gray-500 px-2 py-1">İptal</button>
            <button onClick={() => handleAdd(null)} disabled={!newTitle.trim()} className="text-xs bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 disabled:opacity-50">Ekle</button>
          </div>
        ) : (
          <button
            onClick={() => { setAddingRow(true); setNewTitle(''); }}
            className="flex items-center gap-1 text-sm text-gray-400 hover:text-blue-600 px-4 py-2 transition-colors"
          >
            <Plus className="w-4 h-4" /> Yeni kart ekle
          </button>
        )
      )}
    </div>
  );
}
