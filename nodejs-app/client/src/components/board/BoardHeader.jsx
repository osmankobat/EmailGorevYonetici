import { useState } from 'react';
import { useBoardStore } from '../../store/boardStore';
import { Settings, Share2, Users, MoreHorizontal, Download, Upload, History } from 'lucide-react';
import ShareBoardDialog from './sharing/ShareBoardDialog';
import ExportDialog from './import-export/ExportDialog';
import ImportDialog from './import-export/ImportDialog';

export default function BoardHeader() {
  const { currentBoard, updateBoard, fetchBoard } = useBoardStore();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);

  if (!currentBoard) return null;

  const handleTitleSave = async () => {
    if (title.trim() && title.trim() !== currentBoard.title) {
      await updateBoard(currentBoard.id, { title: title.trim() });
    }
    setEditing(false);
  };

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl">{currentBoard.icon || '📋'}</span>
          {editing ? (
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              onBlur={handleTitleSave}
              onKeyDown={e => e.key === 'Enter' && handleTitleSave()}
              autoFocus
              className="text-xl font-bold bg-transparent border-b-2 border-blue-500 text-gray-900 dark:text-white outline-none px-1"
            />
          ) : (
            <h1
              className="text-xl font-bold text-gray-900 dark:text-white cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
              onClick={() => { setTitle(currentBoard.title); setEditing(true); }}
            >
              {currentBoard.title}
            </h1>
          )}
          {currentBoard.project && (
            <span className="text-xs px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: currentBoard.project.color }} />
              {currentBoard.project.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {currentBoard.isPublic && (
            <span className="text-xs px-2 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded-full">
              Paylaşıldı
            </span>
          )}
          <div className="flex -space-x-2">
            {(currentBoard.members || []).slice(0, 4).map(m => (
              <div
                key={m.id}
                title={m.user?.fullName || m.user?.username}
                className="w-8 h-8 rounded-full bg-blue-500 text-white text-xs font-medium flex items-center justify-center border-2 border-white dark:border-gray-800"
              >
                {(m.user?.fullName || m.user?.username || '?')[0].toUpperCase()}
              </div>
            ))}
          </div>

          <div className="relative">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
            >
              <MoreHorizontal className="w-5 h-5 text-gray-500" />
            </button>
            {showMenu && (
              <div className="absolute right-0 top-10 w-52 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 py-1">
                <button
                  onClick={() => { setShowShare(true); setShowMenu(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <Share2 className="w-4 h-4" />
                  Paylaş
                </button>
                <button
                  onClick={() => { setShowExport(true); setShowMenu(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <Download className="w-4 h-4" />
                  Dışa Aktar
                </button>
                <button
                  onClick={() => { setShowImport(true); setShowMenu(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <Upload className="w-4 h-4" />
                  İçe Aktar
                </button>
                <div className="border-t border-gray-200 dark:border-gray-700 my-1" />
                <button
                  onClick={() => { updateBoard(currentBoard.id, { showDescription: !currentBoard.showDescription }); setShowMenu(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <Settings className="w-4 h-4" />
                  {currentBoard.showDescription ? 'Açıklamayı Gizle' : 'Açıklamayı Göster'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dialogs */}
      {showShare && <ShareBoardDialog onClose={() => setShowShare(false)} />}
      {showExport && <ExportDialog onClose={() => setShowExport(false)} />}
      {showImport && (
        <ImportDialog
          onClose={() => setShowImport(false)}
          onImported={() => fetchBoard(currentBoard.id)}
        />
      )}
    </>
  );
}
