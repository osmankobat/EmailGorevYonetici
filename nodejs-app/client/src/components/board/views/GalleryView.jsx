import { useBoardStore } from '../../../store/boardStore';
import PropertyValueCell from '../PropertyValueCell';
import { Plus, MoreHorizontal, Archive, Trash2, Maximize2, Minimize2, Square } from 'lucide-react';
import { useState } from 'react';

const CARD_SIZES = {
  small: { cols: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6', coverH: 'h-20', propCount: 2, label: 'Küçük' },
  medium: { cols: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5', coverH: 'h-32', propCount: 4, label: 'Orta' },
  large: { cols: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3', coverH: 'h-44', propCount: 6, label: 'Büyük' }
};

export default function GalleryView({ onCardClick }) {
  const { currentBoard, currentView, cards, properties, createCard, archiveCard, deleteCard, updateView } = useBoardStore();
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [cardMenu, setCardMenu] = useState(null);
  const [showSizeMenu, setShowSizeMenu] = useState(false);

  if (!currentBoard || !currentView) return null;

  // Card size from view config (stored in rowHeight field for simplicity)
  const cardSize = currentView.rowHeight && CARD_SIZES[currentView.rowHeight] ? currentView.rowHeight : 'medium';
  const sizeConfig = CARD_SIZES[cardSize];

  // Cover image property
  const coverPropId = currentView.coverImageProp ? Number(currentView.coverImageProp) : null;
  const coverProp = properties.find(p => p.id === coverPropId);

  // Visible properties
  let visiblePropIds = properties.map(p => p.id);
  try { if (currentView.visibleProperties) visiblePropIds = JSON.parse(currentView.visibleProperties); } catch { /* */ }
  const visibleProps = properties.filter(p => visiblePropIds.includes(p.id) && p.id !== coverPropId).slice(0, sizeConfig.propCount);

  // Image/URL properties for cover selection
  const imageProps = properties.filter(p => p.type === 'url' || p.type === 'text');

  const handleAdd = async () => {
    if (!newTitle.trim()) return;
    await createCard(currentBoard.id, { title: newTitle.trim() });
    setNewTitle('');
    setShowAdd(false);
  };

  const handleSizeChange = (size) => {
    updateView(currentBoard.id, currentView.id, { rowHeight: size });
    setShowSizeMenu(false);
  };

  const handleCoverPropChange = (propId) => {
    updateView(currentBoard.id, currentView.id, { coverImageProp: propId || null });
  };

  const handleDelete = async (cardId) => {
    if (!confirm('Bu kartı silmek istediğinize emin misiniz?')) return;
    await deleteCard(currentBoard.id, cardId);
    setCardMenu(null);
  };

  const getCoverImage = (card) => {
    // 1. Explicit coverImage field
    if (card.coverImage) return card.coverImage;
    // 2. Cover image from selected property
    if (coverPropId) {
      const pv = card.propertyValues?.find(v => v.propertyId === coverPropId);
      if (pv?.value && (pv.value.startsWith('http') || pv.value.startsWith('/'))) {
        return pv.value;
      }
    }
    return null;
  };

  const sortedCards = [...cards].sort((a, b) => a.orderIndex - b.orderIndex);

  const SizeIcon = cardSize === 'small' ? Minimize2 : cardSize === 'large' ? Maximize2 : Square;

  return (
    <div>
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {imageProps.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-gray-400">Kapak:</span>
              <select
                value={coverPropId || ''}
                onChange={e => handleCoverPropChange(e.target.value)}
                className="text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
              >
                <option value="">Yok</option>
                {imageProps.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => setShowSizeMenu(!showSizeMenu)}
            className="flex items-center gap-1.5 px-2 py-1 text-xs text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
          >
            <SizeIcon className="w-3.5 h-3.5" />
            {sizeConfig.label}
          </button>
          {showSizeMenu && (
            <div className="absolute right-0 top-8 w-28 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 py-1">
              {Object.entries(CARD_SIZES).map(([key, val]) => (
                <button
                  key={key}
                  onClick={() => handleSizeChange(key)}
                  className={`w-full text-left px-3 py-1.5 text-xs ${
                    cardSize === key
                      ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`}
                >
                  {val.label}
                  {cardSize === key && <span className="float-right text-blue-600">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Cards grid */}
      <div className={`grid ${sizeConfig.cols} gap-4`}>
        {sortedCards.map(card => {
          const cover = getCoverImage(card);

          return (
            <div
              key={card.id}
              onClick={() => onCardClick?.(card)}
              className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden cursor-pointer hover:shadow-lg hover:border-blue-300 dark:hover:border-blue-600 transition-all group relative"
            >
              {/* Cover Image */}
              {cover ? (
                <div className={`${sizeConfig.coverH} bg-gray-100 dark:bg-gray-700 overflow-hidden`}>
                  <img src={cover} alt="" className="w-full h-full object-cover" loading="lazy" />
                </div>
              ) : (
                <div className={`${cardSize === 'small' ? 'h-16' : 'h-24'} bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center`}>
                  <span className={`${cardSize === 'small' ? 'text-xl' : 'text-3xl'}`}>{card.icon || '📄'}</span>
                </div>
              )}

              {/* Menu */}
              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={e => { e.stopPropagation(); setCardMenu(cardMenu === card.id ? null : card.id); }}
                  className="p-1 bg-white/80 dark:bg-gray-800/80 rounded-lg hover:bg-white dark:hover:bg-gray-700 shadow-sm"
                >
                  <MoreHorizontal className="w-4 h-4 text-gray-500" />
                </button>
                {cardMenu === card.id && (
                  <div className="absolute right-0 top-8 w-36 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 py-1">
                    <button
                      onClick={e => { e.stopPropagation(); archiveCard(currentBoard.id, card.id, true); setCardMenu(null); }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <Archive className="w-3.5 h-3.5" /> Arşivle
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); handleDelete(card.id); }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Sil
                    </button>
                  </div>
                )}
              </div>

              <div className={`${cardSize === 'small' ? 'p-2' : 'p-3'}`}>
                <h4 className={`${cardSize === 'small' ? 'text-xs' : 'text-sm'} font-medium text-gray-900 dark:text-white mb-1.5 line-clamp-2`}>
                  {card.title}
                </h4>
                {cardSize !== 'small' && (
                  <div className="space-y-1">
                    {visibleProps.map(prop => {
                      const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                      if (!pv?.value) return null;
                      return (
                        <div key={prop.id} className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                          <span className="text-[10px] text-gray-400 w-12 truncate">{prop.name}</span>
                          <PropertyValueCell property={prop} value={pv.value} readOnly compact />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Add card */}
        {showAdd ? (
          <div className="bg-white dark:bg-gray-800 border-2 border-dashed border-blue-400 rounded-xl p-4 flex flex-col justify-center">
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAdd(); if (e.key === 'Escape') setShowAdd(false); }}
              placeholder="Kart başlığı..."
              autoFocus
              className="text-sm bg-transparent text-gray-900 dark:text-white outline-none mb-2"
            />
            <div className="flex gap-2">
              <button onClick={() => setShowAdd(false)} className="text-xs text-gray-500 px-2 py-1">İptal</button>
              <button onClick={handleAdd} disabled={!newTitle.trim()} className="text-xs bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 disabled:opacity-50">Ekle</button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowAdd(true)}
            className={`border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl flex items-center justify-center text-gray-400 hover:border-blue-400 hover:text-blue-500 transition-colors ${
              cardSize === 'small' ? 'p-4 min-h-[100px]' : 'p-8 min-h-[160px]'
            }`}
          >
            <Plus className="w-6 h-6" />
          </button>
        )}
      </div>
    </div>
  );
}
