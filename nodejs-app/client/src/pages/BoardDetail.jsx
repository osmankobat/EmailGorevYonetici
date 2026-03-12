import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useBoardStore } from '../store/boardStore';
import BoardHeader from '../components/board/BoardHeader';
import BoardToolbar from '../components/board/BoardToolbar';
import PropertyEditor from '../components/board/PropertyEditor';
import KanbanView from '../components/board/views/KanbanView';
import TableView from '../components/board/views/TableView';
import GalleryView from '../components/board/views/GalleryView';
import CalendarView from '../components/board/views/CalendarView';
import ListView from '../components/board/views/ListView';
import CardDialog from '../components/board/card/CardDialog';
import ActivityHistoryPanel from '../components/board/ActivityHistoryPanel';
import { Plus, Archive, ArchiveRestore, ArrowLeft, History } from 'lucide-react';

export default function BoardDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    currentBoard, currentView, loading, error,
    fetchBoard, resetBoard, properties, cards,
    fetchCards, fetchArchivedCards, archivedCards, archiveCard
  } = useBoardStore();

  const [selectedCard, setSelectedCard] = useState(null);
  const [showPropertyEditor, setShowPropertyEditor] = useState(false);
  const [editingProperty, setEditingProperty] = useState(null);
  const [showArchive, setShowArchive] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    if (id) fetchBoard(Number(id));
    return () => resetBoard();
  }, [id, fetchBoard, resetBoard]);

  // Reload cards when view changes
  useEffect(() => {
    if (currentBoard && currentView) {
      fetchCards(currentBoard.id, currentView.id);
    }
  }, [currentBoard?.id, currentView?.id, fetchCards]);

  // Keyboard shortcut for undo/redo
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        useBoardStore.getState().undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && e.shiftKey) {
        e.preventDefault();
        useBoardStore.getState().redo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleCardClick = useCallback((card) => {
    setSelectedCard(card);
  }, []);

  const handleCardDialogClose = useCallback(() => {
    setSelectedCard(null);
    // Refresh cards to pick up changes
    if (currentBoard && currentView) {
      fetchCards(currentBoard.id, currentView.id);
    }
  }, [currentBoard?.id, currentView?.id, fetchCards]);

  const handleAddProperty = () => {
    setEditingProperty(null);
    setShowPropertyEditor(true);
  };

  const handleEditProperty = (prop) => {
    setEditingProperty(prop);
    setShowPropertyEditor(true);
  };

  const handleToggleArchive = async () => {
    if (!showArchive && currentBoard) {
      await fetchArchivedCards(currentBoard.id);
    }
    setShowArchive(!showArchive);
  };

  const handleRestoreCard = async (cardId) => {
    await archiveCard(currentBoard.id, cardId, false);
    await fetchArchivedCards(currentBoard.id);
  };

  if (loading && !currentBoard) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded-lg w-1/3" />
        <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded-lg w-full" />
        <div className="flex gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="w-72 h-96 bg-gray-200 dark:bg-gray-700 rounded-xl flex-shrink-0" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-16">
        <p className="text-red-500 dark:text-red-400 mb-4">{error}</p>
        <button onClick={() => navigate('/boards')} className="text-blue-600 hover:text-blue-700 text-sm">
          <ArrowLeft className="w-4 h-4 inline mr-1" /> Panolara dön
        </button>
      </div>
    );
  }

  if (!currentBoard) return null;

  const renderView = () => {
    switch (currentView?.type) {
      case 'board': return <KanbanView onCardClick={handleCardClick} />;
      case 'table': return <TableView onCardClick={handleCardClick} />;
      case 'gallery': return <GalleryView onCardClick={handleCardClick} />;
      case 'calendar': return <CalendarView onCardClick={handleCardClick} />;
      case 'list': return <ListView onCardClick={handleCardClick} />;
      default: return <KanbanView onCardClick={handleCardClick} />;
    }
  };

  return (
    <div>
      {/* Back link */}
      <button
        onClick={() => navigate('/boards')}
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-blue-600 mb-3"
      >
        <ArrowLeft className="w-4 h-4" /> Panolar
      </button>

      <BoardHeader />

      {/* Description */}
      {currentBoard.showDescription && currentBoard.description && (
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4 bg-gray-50 dark:bg-gray-900/30 rounded-lg px-4 py-3">
          {currentBoard.description}
        </p>
      )}

      {/* Properties bar */}
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <span className="text-xs font-medium text-gray-400 dark:text-gray-500 uppercase">Alanlar:</span>
        {properties.map(prop => (
          <button
            key={prop.id}
            onClick={() => handleEditProperty(prop)}
            className="text-xs px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-md hover:bg-blue-100 dark:hover:bg-blue-900/30 hover:text-blue-600 transition-colors"
          >
            {prop.name} <span className="text-gray-400 ml-0.5">({prop.type})</span>
          </button>
        ))}
        <button
          onClick={handleAddProperty}
          className="text-xs px-2 py-1 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-md flex items-center gap-0.5"
        >
          <Plus className="w-3 h-3" /> Alan Ekle
        </button>
        <div className="flex items-center gap-1 ml-auto">
          <button
            onClick={handleToggleArchive}
            className={`text-xs px-2 py-1 rounded-md flex items-center gap-1 ${
              showArchive ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700' : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            <Archive className="w-3 h-3" /> Arşiv {archivedCards.length > 0 && `(${archivedCards.length})`}
          </button>
          <button
            onClick={() => setShowHistory(true)}
            className="text-xs px-2 py-1 rounded-md flex items-center gap-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <History className="w-3 h-3" /> Geçmiş
          </button>
        </div>
      </div>

      <BoardToolbar />

      {/* Archive panel */}
      {showArchive && (
        <div className="mb-4 bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400 mb-3 flex items-center gap-2">
            <Archive className="w-4 h-4" /> Arşivlenen Kartlar
          </h3>
          {archivedCards.length === 0 ? (
            <p className="text-xs text-gray-500">Arşivde kart bulunmuyor.</p>
          ) : (
            <div className="space-y-1">
              {archivedCards.map(card => (
                <div key={card.id} className="flex items-center justify-between bg-white dark:bg-gray-800 rounded-lg px-3 py-2">
                  <span className="text-sm text-gray-700 dark:text-gray-300">
                    {card.icon && <span className="mr-1">{card.icon}</span>}
                    {card.title}
                  </span>
                  <button
                    onClick={() => handleRestoreCard(card.id)}
                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" /> Geri Al
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* View content */}
      {renderView()}

      {/* Card dialog */}
      {selectedCard && (
        <CardDialog card={selectedCard} onClose={handleCardDialogClose} />
      )}

      {/* Property editor */}
      {showPropertyEditor && (
        <PropertyEditor
          boardId={currentBoard.id}
          property={editingProperty}
          onClose={() => { setShowPropertyEditor(false); setEditingProperty(null); }}
        />
      )}

      {/* Activity history */}
      {showHistory && (
        <ActivityHistoryPanel onClose={() => setShowHistory(false)} />
      )}
    </div>
  );
}
