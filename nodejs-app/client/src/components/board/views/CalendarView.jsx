import { useState, useMemo, useCallback } from 'react';
import { useBoardStore } from '../../../store/boardStore';
import PropertyValueCell from '../PropertyValueCell';
import { ChevronLeft, ChevronRight, Plus, X, Calendar, LayoutGrid } from 'lucide-react';

const DAYS_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const DAYS_FULL_TR = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export default function CalendarView({ onCardClick }) {
  const { currentBoard, currentView, cards, properties, setCardPropertyValue, createCard } = useBoardStore();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [dragCard, setDragCard] = useState(null);
  const [dragOverDate, setDragOverDate] = useState(null);
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week'
  const [expandedDay, setExpandedDay] = useState(null);
  const [addingToDate, setAddingToDate] = useState(null);
  const [newTitle, setNewTitle] = useState('');

  if (!currentBoard || !currentView) return null;

  const datePropId = currentView.calendarDateProp ? Number(currentView.calendarDateProp) : null;
  const dateProp = properties.find(p => p.id === datePropId);

  // Get a visible status-like property for card color hints
  const statusProp = properties.find(p => p.type === 'select' && p.id !== datePropId);
  let statusOptions = [];
  try { if (statusProp?.options) statusOptions = JSON.parse(statusProp.options); } catch { /* */ }

  if (!dateProp) {
    return (
      <div className="text-center py-16 text-gray-500 dark:text-gray-400">
        <Calendar className="w-12 h-12 mx-auto mb-3 text-gray-300 dark:text-gray-600" />
        <p className="text-lg font-medium mb-2">Takvim görünümü için bir tarih alanı seçin</p>
        <p className="text-sm">Görünüm ayarlarındaki "Grupla" sekmesinden bir tarih alanı belirleyin</p>
      </div>
    );
  }

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const getDateStr = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // --- Month view days ---
  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = lastDay.getDate();

    const days = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      days.push({ date: d, isCurrentMonth: false });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({ date: new Date(year, month, i), isCurrentMonth: true });
    }
    const remaining = 7 - (days.length % 7);
    if (remaining < 7) {
      for (let i = 1; i <= remaining; i++) {
        days.push({ date: new Date(year, month + 1, i), isCurrentMonth: false });
      }
    }
    return days;
  }, [year, month]);

  // --- Week view days ---
  const weekDays = useMemo(() => {
    const d = new Date(currentDate);
    const dayOfWeek = (d.getDay() + 6) % 7; // Monday=0
    d.setDate(d.getDate() - dayOfWeek);
    const days = [];
    for (let i = 0; i < 7; i++) {
      days.push(new Date(d));
      d.setDate(d.getDate() + 1);
    }
    return days;
  }, [currentDate]);

  const getCardsForDate = useCallback((date) => {
    const dateStr = getDateStr(date);
    return cards.filter(card => {
      const pv = card.propertyValues?.find(v => v.propertyId === datePropId);
      if (!pv?.value) return false;
      return pv.value.startsWith(dateStr);
    });
  }, [cards, datePropId]);

  const getCardColor = (card) => {
    if (!statusProp) return null;
    const pv = card.propertyValues?.find(v => v.propertyId === statusProp.id);
    if (!pv?.value) return null;
    const opt = statusOptions.find(o => o.value === pv.value);
    return opt?.color || null;
  };

  const today = new Date();
  const isToday = (date) =>
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();

  // Drag handlers
  const handleDragStart = (e, card) => {
    setDragCard(card);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(card.id));
  };

  const handleDragOver = (e, date) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverDate(getDateStr(date));
  };

  const handleDragLeave = () => {
    setDragOverDate(null);
  };

  const handleDrop = async (e, date) => {
    e.preventDefault();
    setDragOverDate(null);
    if (!dragCard || !datePropId) return;
    const newDate = getDateStr(date);
    await setCardPropertyValue(currentBoard.id, dragCard.id, datePropId, newDate);
    setDragCard(null);
  };

  // Inline card creation on a date
  const handleAddToDate = async () => {
    if (!newTitle.trim() || !addingToDate) return;
    const card = await createCard(currentBoard.id, {
      title: newTitle.trim(),
      properties: datePropId ? { [datePropId]: addingToDate } : {}
    });
    setNewTitle('');
    setAddingToDate(null);
  };

  // Navigation
  const prevPeriod = () => {
    if (viewMode === 'week') {
      setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() - 7));
    } else {
      setCurrentDate(new Date(year, month - 1, 1));
    }
  };
  const nextPeriod = () => {
    if (viewMode === 'week') {
      setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() + 7));
    } else {
      setCurrentDate(new Date(year, month + 1, 1));
    }
  };
  const goToday = () => setCurrentDate(new Date());

  // Header text
  const headerText = viewMode === 'week'
    ? (() => {
        const start = weekDays[0];
        const end = weekDays[6];
        if (start.getMonth() === end.getMonth()) {
          return `${start.getDate()} - ${end.getDate()} ${MONTHS_TR[start.getMonth()]} ${start.getFullYear()}`;
        }
        return `${start.getDate()} ${MONTHS_TR[start.getMonth()]} - ${end.getDate()} ${MONTHS_TR[end.getMonth()]} ${end.getFullYear()}`;
      })()
    : `${MONTHS_TR[month]} ${year}`;

  // Render a card chip
  const renderCardChip = (card, compact = false) => {
    const color = getCardColor(card);
    return (
      <div
        key={card.id}
        draggable
        onDragStart={e => handleDragStart(e, card)}
        onClick={e => { e.stopPropagation(); onCardClick?.(card); }}
        className={`${compact ? 'text-[11px] px-1.5 py-0.5' : 'text-xs px-2 py-1'} rounded cursor-pointer truncate transition-colors flex items-center gap-1 ${
          dragCard?.id === card.id ? 'opacity-40' : ''
        } ${
          color
            ? 'hover:brightness-110'
            : 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50'
        }`}
        style={color ? { backgroundColor: color + '20', color: color, borderLeft: `3px solid ${color}` } : {}}
      >
        {card.icon && <span className="flex-shrink-0">{card.icon}</span>}
        <span className="truncate">{card.title}</span>
      </div>
    );
  };

  // Render a day cell (shared between month and week)
  const renderDayCell = (date, isCurrentMonth = true, tall = false) => {
    const dayCards = getCardsForDate(date);
    const dateStr = getDateStr(date);
    const isDragOver = dragOverDate === dateStr;
    const maxShow = tall ? 10 : 3;

    return (
      <div
        className={`${tall ? 'min-h-[250px]' : 'min-h-[100px]'} border-r border-b border-gray-200 dark:border-gray-700 p-1 transition-colors ${
          !isCurrentMonth ? 'bg-gray-50 dark:bg-gray-900/30' : 'bg-white dark:bg-gray-800'
        } ${isDragOver ? 'bg-blue-50 dark:bg-blue-900/20 ring-1 ring-inset ring-blue-400' : ''}`}
        onDragOver={e => handleDragOver(e, date)}
        onDragLeave={handleDragLeave}
        onDrop={e => handleDrop(e, date)}
      >
        {/* Day number */}
        <div className="flex items-center justify-between mb-0.5">
          <div className={`text-xs font-medium p-0.5 ${
            isToday(date)
              ? 'bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center'
              : isCurrentMonth ? 'text-gray-700 dark:text-gray-300' : 'text-gray-400 dark:text-gray-600'
          }`}>
            {date.getDate()}
          </div>
          {isCurrentMonth && (
            <button
              onClick={e => { e.stopPropagation(); setAddingToDate(dateStr); setNewTitle(''); }}
              className="p-0.5 text-gray-300 hover:text-blue-500 opacity-0 hover:opacity-100 transition-opacity"
              title="Bu tarihe kart ekle"
            >
              <Plus className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Inline add */}
        {addingToDate === dateStr && (
          <div className="mb-1">
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAddToDate(); if (e.key === 'Escape') setAddingToDate(null); }}
              autoFocus
              placeholder="Başlık..."
              className="w-full text-[11px] bg-white dark:bg-gray-900 border border-blue-400 rounded px-1.5 py-0.5 text-gray-900 dark:text-white outline-none"
            />
          </div>
        )}

        {/* Cards */}
        <div className="space-y-0.5">
          {dayCards.slice(0, maxShow).map(card => renderCardChip(card, !tall))}
          {dayCards.length > maxShow && (
            <button
              onClick={() => setExpandedDay(date)}
              className="text-[10px] text-blue-500 hover:text-blue-600 w-full text-center py-0.5"
            >
              +{dayCards.length - maxShow} daha
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <button onClick={prevPeriod} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
            <ChevronLeft className="w-5 h-5 text-gray-500" />
          </button>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white min-w-[220px] text-center">
            {headerText}
          </h3>
          <button onClick={nextPeriod} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
            <ChevronRight className="w-5 h-5 text-gray-500" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={goToday} className="text-xs px-3 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg text-gray-600 dark:text-gray-300 transition-colors">
            Bugün
          </button>
          <div className="flex bg-gray-100 dark:bg-gray-700 rounded-lg p-0.5">
            <button
              onClick={() => setViewMode('month')}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                viewMode === 'month' ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500'
              }`}
            >
              Ay
            </button>
            <button
              onClick={() => setViewMode('week')}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                viewMode === 'week' ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500'
              }`}
            >
              Hafta
            </button>
          </div>
        </div>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 border-b border-gray-200 dark:border-gray-700">
        {(viewMode === 'week' ? weekDays.map((d, i) => `${DAYS_TR[i]} ${d.getDate()}`) : DAYS_TR).map((day, i) => (
          <div key={i} className="text-center text-xs font-semibold text-gray-500 dark:text-gray-400 py-2">
            {day}
          </div>
        ))}
      </div>

      {/* Grid */}
      {viewMode === 'month' ? (
        <div className="grid grid-cols-7 border-l border-gray-200 dark:border-gray-700">
          {calendarDays.map(({ date, isCurrentMonth }, idx) => (
            <div key={idx}>
              {renderDayCell(date, isCurrentMonth)}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-7 border-l border-gray-200 dark:border-gray-700">
          {weekDays.map((date, idx) => (
            <div key={idx}>
              {renderDayCell(date, true, true)}
            </div>
          ))}
        </div>
      )}

      {/* Expanded Day Modal */}
      {expandedDay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setExpandedDay(null)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {expandedDay.getDate()} {MONTHS_TR[expandedDay.getMonth()]} {expandedDay.getFullYear()} - {DAYS_FULL_TR[(expandedDay.getDay() + 6) % 7]}
              </h3>
              <button onClick={() => setExpandedDay(null)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {getCardsForDate(expandedDay).map(card => (
                <div
                  key={card.id}
                  onClick={() => { onCardClick?.(card); setExpandedDay(null); }}
                  className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                >
                  {card.icon && <span className="text-lg">{card.icon}</span>}
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-medium text-gray-900 dark:text-white truncate">{card.title}</h4>
                    <div className="flex items-center gap-2 mt-1">
                      {properties.filter(p => p.id !== datePropId).slice(0, 3).map(prop => {
                        const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                        if (!pv?.value) return null;
                        return (
                          <div key={prop.id} onClick={e => e.stopPropagation()}>
                            <PropertyValueCell property={prop} value={pv.value} readOnly compact />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
              {getCardsForDate(expandedDay).length === 0 && (
                <p className="text-sm text-gray-400 text-center py-4">Bu tarihte kart bulunmuyor</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
