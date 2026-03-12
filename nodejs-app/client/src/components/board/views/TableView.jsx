import { useState, useEffect, useCallback } from 'react';
import { useBoardStore } from '../../../store/boardStore';
import PropertyValueCell from '../PropertyValueCell';
import CalculationRow from './CalculationRow';
import { Plus, GripVertical, MoreHorizontal, Trash2, Archive, AlignJustify, AlignCenter, AlignStartVertical } from 'lucide-react';

const ROW_HEIGHTS = {
  compact: { py: 'py-1', text: 'text-xs', label: 'Sıkışık' },
  medium: { py: 'py-2', text: 'text-sm', label: 'Orta' },
  tall: { py: 'py-3.5', text: 'text-sm', label: 'Geniş' }
};

export default function TableView({ onCardClick }) {
  const { currentBoard, currentView, cards, properties, createCard, setCardPropertyValue, deleteCard, archiveCard, updateView } = useBoardStore();
  const [addingRow, setAddingRow] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [resizing, setResizing] = useState(null);
  const [cardMenu, setCardMenu] = useState(null);
  const [showHeightMenu, setShowHeightMenu] = useState(false);
  const [dragResizeWidth, setDragResizeWidth] = useState(null);

  if (!currentBoard || !currentView) return null;

  const rowHeight = currentView.rowHeight || 'medium';
  const rh = ROW_HEIGHTS[rowHeight] || ROW_HEIGHTS.medium;

  // Parse column widths
  let columnWidths = {};
  try { if (currentView.columnWidths) columnWidths = JSON.parse(currentView.columnWidths); } catch { /* */ }

  // Parse visible properties
  let visiblePropIds = properties.map(p => p.id);
  try { if (currentView.visibleProperties) visiblePropIds = JSON.parse(currentView.visibleProperties); } catch { /* */ }

  const visibleProps = properties.filter(p => visiblePropIds.includes(p.id));

  // Parse calculations
  let calculations = {};
  try { if (currentView.calculations) calculations = JSON.parse(currentView.calculations); } catch { /* */ }

  const hasCalculations = Object.keys(calculations).length > 0;

  const getColWidth = (propId) => dragResizeWidth?.propId === propId ? dragResizeWidth.width : (columnWidths[propId] || 150);

  const handleResizeStart = (e, propId) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = columnWidths[propId] || 150;

    const handleMouseMove = (moveE) => {
      const diff = moveE.clientX - startX;
      const newWidth = Math.max(80, startWidth + diff);
      setDragResizeWidth({ propId, width: newWidth });
    };

    const handleMouseUp = () => {
      setDragResizeWidth(prev => {
        if (prev) {
          const newWidths = { ...columnWidths, [prev.propId]: prev.width };
          updateView(currentBoard.id, currentView.id, { columnWidths: newWidths });
        }
        return null;
      });
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleAddRow = async () => {
    if (!newTitle.trim()) return;
    await createCard(currentBoard.id, { title: newTitle.trim() });
    setNewTitle('');
    setAddingRow(false);
  };

  const handleRowHeightChange = (height) => {
    updateView(currentBoard.id, currentView.id, { rowHeight: height });
    setShowHeightMenu(false);
  };

  const handleCalculationChange = (propId, calcType) => {
    const newCalcs = { ...calculations };
    if (calcType) {
      newCalcs[propId] = calcType;
    } else {
      delete newCalcs[propId];
    }
    updateView(currentBoard.id, currentView.id, { calculations: newCalcs });
  };

  const sortedCards = [...cards].sort((a, b) => a.orderIndex - b.orderIndex);

  // Row height icon
  const HeightIcon = rowHeight === 'compact' ? AlignStartVertical : rowHeight === 'tall' ? AlignJustify : AlignCenter;

  return (
    <div className="space-y-2">
      {/* Row height toggle */}
      <div className="flex justify-end">
        <div className="relative">
          <button
            onClick={() => setShowHeightMenu(!showHeightMenu)}
            className="flex items-center gap-1.5 px-2 py-1 text-xs text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
            title="Satır yüksekliği"
          >
            <HeightIcon className="w-3.5 h-3.5" />
            {rh.label}
          </button>
          {showHeightMenu && (
            <div className="absolute right-0 top-8 w-32 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 py-1">
              {Object.entries(ROW_HEIGHTS).map(([key, val]) => (
                <button
                  key={key}
                  onClick={() => handleRowHeightChange(key)}
                  className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between ${
                    rowHeight === key
                      ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`}
                >
                  {val.label}
                  {rowHeight === key && <span className="text-blue-600">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-xl">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-gray-50 dark:bg-gray-900/50">
              <th className="sticky left-0 z-10 bg-gray-50 dark:bg-gray-900/50 border-b border-r border-gray-200 dark:border-gray-700 px-3 py-2 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 w-8">
                #
              </th>
              <th className="border-b border-r border-gray-200 dark:border-gray-700 px-3 py-2 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 min-w-[200px]">
                Başlık
              </th>
              {visibleProps.map(prop => (
                <th
                  key={prop.id}
                  className="border-b border-r border-gray-200 dark:border-gray-700 px-3 py-2 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 relative select-none"
                  style={{ width: getColWidth(prop.id), minWidth: 80 }}
                >
                  <div className="flex items-center justify-between">
                    <span className="truncate">{prop.name}</span>
                    <span className="text-[10px] text-gray-300 dark:text-gray-600 ml-1">{prop.type}</span>
                  </div>
                  <div
                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-400 active:bg-blue-500 transition-colors"
                    onMouseDown={e => handleResizeStart(e, prop.id)}
                  />
                </th>
              ))}
              <th className="border-b border-gray-200 dark:border-gray-700 px-3 py-2 w-10" />
            </tr>
          </thead>
          <tbody>
            {sortedCards.map((card, idx) => (
              <tr
                key={card.id}
                className="hover:bg-blue-50/50 dark:hover:bg-blue-900/10 group transition-colors"
              >
                <td className={`sticky left-0 z-10 bg-white dark:bg-gray-800 group-hover:bg-blue-50/50 dark:group-hover:bg-blue-900/10 border-b border-r border-gray-200 dark:border-gray-700 px-3 ${rh.py} ${rh.text} text-gray-400 text-center`}>
                  {idx + 1}
                </td>
                <td
                  className={`border-b border-r border-gray-200 dark:border-gray-700 px-3 ${rh.py} cursor-pointer`}
                  onClick={() => onCardClick?.(card)}
                >
                  <div className="flex items-center gap-2">
                    {card.icon && <span className={rh.text}>{card.icon}</span>}
                    <span className={`${rh.text} font-medium text-gray-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400`}>
                      {card.title}
                    </span>
                  </div>
                </td>
                {visibleProps.map(prop => {
                  const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                  return (
                    <td
                      key={prop.id}
                      className={`border-b border-r border-gray-200 dark:border-gray-700 px-3 ${rh.py}`}
                      style={{ width: getColWidth(prop.id) }}
                    >
                      <PropertyValueCell
                        property={prop}
                        value={pv?.value || ''}
                        onChange={val => setCardPropertyValue(currentBoard.id, card.id, prop.id, val)}
                      />
                    </td>
                  );
                })}
                <td className={`border-b border-gray-200 dark:border-gray-700 px-1 ${rh.py} relative`}>
                  <button
                    onClick={() => setCardMenu(cardMenu === card.id ? null : card.id)}
                    className="p-1 opacity-0 group-hover:opacity-100 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-opacity"
                  >
                    <MoreHorizontal className="w-4 h-4 text-gray-400" />
                  </button>
                  {cardMenu === card.id && (
                    <div className="absolute right-0 top-8 w-36 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 py-1">
                      <button
                        onClick={() => { archiveCard(currentBoard.id, card.id, true); setCardMenu(null); }}
                        className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        <Archive className="w-3.5 h-3.5" /> Arşivle
                      </button>
                      <button
                        onClick={() => { deleteCard(currentBoard.id, card.id); setCardMenu(null); }}
                        className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Sil
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}

            {/* Add row */}
            {addingRow ? (
              <tr>
                <td className="border-b border-r border-gray-200 dark:border-gray-700 px-3 py-2" />
                <td className="border-b border-r border-gray-200 dark:border-gray-700 px-3 py-1" colSpan={visibleProps.length + 1}>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={e => setNewTitle(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleAddRow(); if (e.key === 'Escape') setAddingRow(false); }}
                    placeholder="Kart başlığı..."
                    autoFocus
                    className="w-full text-sm bg-transparent text-gray-900 dark:text-white outline-none py-1"
                  />
                </td>
              </tr>
            ) : (
              <tr>
                <td colSpan={visibleProps.length + 3} className="px-3 py-2">
                  <button
                    onClick={() => setAddingRow(true)}
                    className="flex items-center gap-1 text-xs text-gray-400 hover:text-blue-600"
                  >
                    <Plus className="w-3.5 h-3.5" /> Yeni satır
                  </button>
                </td>
              </tr>
            )}
          </tbody>

          {/* Calculation Row */}
          <tfoot>
            <CalculationRow
              cards={sortedCards}
              visibleProps={visibleProps}
              calculations={calculations}
              onCalculationChange={handleCalculationChange}
            />
          </tfoot>
        </table>
      </div>
    </div>
  );
}
