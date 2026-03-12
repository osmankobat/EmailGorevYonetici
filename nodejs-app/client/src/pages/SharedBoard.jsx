import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../services/api';
import PropertyValueCell from '../components/board/PropertyValueCell';
import { LayoutGrid, Globe, Eye, Calendar, List, Table2, Image } from 'lucide-react';

export default function SharedBoard() {
  const { token } = useParams();
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeView, setActiveView] = useState(null);

  useEffect(() => {
    loadBoard();
  }, [token]);

  const loadBoard = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/boards/shared/${token}`);
      setBoard(data);
      setActiveView(data.views?.[0] || null);
    } catch (err) {
      setError(err.response?.status === 404 ? 'Bu paylaşım linki geçersiz veya kaldırılmış.' : 'Bir hata oluştu.');
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="mt-4 text-gray-500">Yükleniyor...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center max-w-md mx-4">
          <Globe className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Pano Bulunamadı</h1>
          <p className="text-gray-500 dark:text-gray-400">{error}</p>
        </div>
      </div>
    );
  }

  if (!board) return null;

  const properties = board.properties || [];
  const cards = board.cards || [];
  const views = board.views || [];

  // Group cards for kanban
  const groupById = activeView?.groupById ? Number(activeView.groupById) : null;
  const groupProp = properties.find(p => p.id === groupById);

  let columns = [];
  if (groupProp && (groupProp.type === 'select' || groupProp.type === 'multiSelect')) {
    try {
      const opts = JSON.parse(groupProp.options || '[]');
      columns = opts.map(o => ({ value: o.value, color: o.color, label: o.value }));
    } catch { /* */ }
  }
  columns.push({ value: '__ungrouped', color: '#94a3b8', label: 'Gruplanmamış' });

  const getCardGroup = (card) => {
    if (!groupProp) return '__ungrouped';
    const pv = card.propertyValues?.find(v => v.propertyId === groupById);
    return pv?.value || '__ungrouped';
  };

  const columnCards = {};
  columns.forEach(c => { columnCards[c.value] = []; });
  cards.forEach(card => {
    const group = getCardGroup(card);
    if (columnCards[group]) columnCards[group].push(card);
    else columnCards['__ungrouped'].push(card);
  });
  Object.keys(columnCards).forEach(k => {
    columnCards[k].sort((a, b) => a.orderIndex - b.orderIndex);
  });

  const visibleProps = properties.filter(p => p.id !== groupById).slice(0, 3);

  const viewIcons = { board: LayoutGrid, table: Table2, gallery: Image, calendar: Calendar, list: List };

  const renderKanban = () => (
    <div className="flex gap-4 overflow-x-auto pb-4" style={{ minHeight: '300px' }}>
      {columns.filter(c => columnCards[c.value]?.length > 0 || c.value !== '__ungrouped').map(col => (
        <div key={col.value} className="flex-shrink-0 w-72 bg-gray-50 dark:bg-gray-900/50 rounded-xl">
          <div className="flex items-center gap-2 px-3 py-2.5">
            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: col.color }} />
            <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">{col.label}</span>
            <span className="text-xs text-gray-400 bg-gray-200 dark:bg-gray-700 rounded-full px-1.5">
              {columnCards[col.value]?.length || 0}
            </span>
          </div>
          <div className="px-2 pb-2 space-y-2">
            {columnCards[col.value]?.map(card => (
              <div key={card.id} className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-3">
                {card.icon && <span className="text-lg mb-1 block">{card.icon}</span>}
                <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-1.5">{card.title}</h4>
                <div className="flex flex-wrap gap-1.5">
                  {visibleProps.map(prop => {
                    const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                    if (!pv?.value) return null;
                    return (
                      <div key={prop.id}>
                        <PropertyValueCell property={prop} value={pv.value} readOnly compact />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  const renderTable = () => (
    <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-xl">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
            <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Başlık</th>
            {properties.map(prop => (
              <th key={prop.id} className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">{prop.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cards.map(card => (
            <tr key={card.id} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
              <td className="px-4 py-2.5 text-gray-900 dark:text-white font-medium">
                {card.icon && <span className="mr-1">{card.icon}</span>}
                {card.title}
              </td>
              {properties.map(prop => {
                const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                return (
                  <td key={prop.id} className="px-4 py-2.5">
                    <PropertyValueCell property={prop} value={pv?.value || ''} readOnly compact />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const renderList = () => (
    <div className="space-y-1">
      {cards.map(card => (
        <div key={card.id} className="flex items-center gap-3 px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
          {card.icon && <span className="text-sm">{card.icon}</span>}
          <span className="text-sm font-medium text-gray-900 dark:text-white flex-1">{card.title}</span>
          <div className="flex items-center gap-3">
            {visibleProps.map(prop => {
              const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
              if (!pv?.value) return null;
              return <PropertyValueCell key={prop.id} property={prop} value={pv.value} readOnly compact />;
            })}
          </div>
        </div>
      ))}
    </div>
  );

  const renderGallery = () => (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
      {cards.map(card => (
        <div key={card.id} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
          {card.coverImage ? (
            <div className="aspect-video bg-gray-100 dark:bg-gray-700">
              <img src={card.coverImage} alt="" className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="aspect-video bg-gradient-to-br from-gray-100 to-gray-50 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center">
              <span className="text-3xl">{card.icon || '📄'}</span>
            </div>
          )}
          <div className="p-3">
            <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-1.5">{card.title}</h4>
            <div className="flex flex-wrap gap-1">
              {visibleProps.map(prop => {
                const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                if (!pv?.value) return null;
                return (
                  <div key={prop.id}>
                    <PropertyValueCell property={prop} value={pv.value} readOnly compact />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  const renderCalendar = () => {
    const calDatePropId = activeView?.calendarDateProp ? Number(activeView.calendarDateProp) : null;
    const dateProp = properties.find(p => p.id === calDatePropId);

    if (!dateProp) {
      return (
        <div className="text-center py-12 text-sm text-gray-400">
          Bu takvim görünümü için tarih alanı belirlenmemiş.
        </div>
      );
    }

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const dayNames = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    const monthNames = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

    // Map cards to days
    const cardsByDay = {};
    cards.forEach(card => {
      const pv = card.propertyValues?.find(v => v.propertyId === calDatePropId);
      if (pv?.value) {
        const d = new Date(pv.value);
        if (d.getFullYear() === year && d.getMonth() === month) {
          const day = d.getDate();
          if (!cardsByDay[day]) cardsByDay[day] = [];
          cardsByDay[day].push(card);
        }
      }
    });

    const startOffset = (firstDay + 6) % 7; // Monday-based
    const totalCells = startOffset + daysInMonth;
    const rows = Math.ceil(totalCells / 7);

    return (
      <div>
        <div className="text-center mb-3">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{monthNames[month]} {year}</h3>
        </div>
        <div className="grid grid-cols-7 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
          {dayNames.map(d => (
            <div key={d} className="text-center text-xs font-semibold text-gray-500 py-2 bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
              {d}
            </div>
          ))}
          {Array.from({ length: rows * 7 }, (_, i) => {
            const dayNum = i - startOffset + 1;
            const isValid = dayNum >= 1 && dayNum <= daysInMonth;
            const isToday = isValid && dayNum === now.getDate();
            const dayCards = isValid ? (cardsByDay[dayNum] || []) : [];

            return (
              <div
                key={i}
                className={`min-h-[80px] p-1 border-b border-r border-gray-100 dark:border-gray-800 ${
                  !isValid ? 'bg-gray-50/50 dark:bg-gray-900/30' : 'bg-white dark:bg-gray-800'
                }`}
              >
                {isValid && (
                  <>
                    <div className={`text-xs font-medium mb-0.5 ${isToday ? 'text-blue-600 font-bold' : 'text-gray-500'}`}>
                      {dayNum}
                    </div>
                    {dayCards.slice(0, 3).map(card => (
                      <div key={card.id} className="text-[11px] text-gray-700 dark:text-gray-300 bg-blue-50 dark:bg-blue-900/20 rounded px-1 py-0.5 mb-0.5 truncate">
                        {card.icon && <span className="mr-0.5">{card.icon}</span>}
                        {card.title}
                      </div>
                    ))}
                    {dayCards.length > 3 && (
                      <div className="text-[10px] text-gray-400">+{dayCards.length - 3} daha</div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderView = () => {
    switch (activeView?.type) {
      case 'table': return renderTable();
      case 'list': return renderList();
      case 'gallery': return renderGallery();
      case 'calendar': return renderCalendar();
      default: return renderKanban();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header bar */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{board.icon || '📋'}</span>
            <div>
              <h1 className="text-lg font-bold text-gray-900 dark:text-white">{board.title}</h1>
              {board.description && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{board.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <Eye className="w-3.5 h-3.5" />
            Salt okunur
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-5">
        {/* View tabs */}
        {views.length > 1 && (
          <div className="flex items-center gap-1 mb-4 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 w-fit">
            {views.map(view => {
              const Icon = viewIcons[view.type] || LayoutGrid;
              return (
                <button
                  key={view.id}
                  onClick={() => setActiveView(view)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm transition-colors ${
                    activeView?.id === view.id
                      ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-medium'
                      : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {view.title}
                </button>
              );
            })}
          </div>
        )}

        {/* Cards count */}
        <div className="text-xs text-gray-400 mb-3">{cards.length} kart</div>

        {renderView()}
      </div>
    </div>
  );
}
