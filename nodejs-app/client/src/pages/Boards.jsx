import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBoardStore } from '../store/boardStore';
import { Plus, LayoutGrid, Trash2, Copy, MoreHorizontal, Search, Users, Calendar, Layers, Upload } from 'lucide-react';
import BoardTemplateGallery from '../components/board/templates/BoardTemplateGallery';
import ImportDialog from '../components/board/import-export/ImportDialog';

export default function Boards() {
  const navigate = useNavigate();
  const { boards, loading, fetchBoards, createBoard, deleteBoard, duplicateBoard } = useBoardStore();
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [search, setSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showImport, setShowImport] = useState(false);

  useEffect(() => { fetchBoards(); }, [fetchBoards]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const board = await createBoard({ title: newTitle.trim(), description: newDesc.trim() || null });
      setShowCreate(false);
      setNewTitle('');
      setNewDesc('');
      navigate(`/boards/${board.id}`);
    } catch { /* handled by store */ }
  };

  const handleDelete = async (id) => {
    if (!confirm('Bu panoyu silmek istediğinize emin misiniz?')) return;
    try { await deleteBoard(id); } catch { /* */ }
    setMenuOpen(null);
  };

  const handleDuplicate = async (id) => {
    try {
      const board = await duplicateBoard(id);
      navigate(`/boards/${board.id}`);
    } catch { /* */ }
    setMenuOpen(null);
  };

  const filtered = boards.filter(b =>
    b.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Panolar</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Projelerinizi ve görevlerinizi panolarla yönetin
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowImport(true)}
            className="flex items-center gap-2 px-4 py-2.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-sm font-medium"
          >
            <Upload className="w-4 h-4" />
            İçe Aktar
          </button>
          <button
            onClick={() => setShowTemplates(true)}
            className="flex items-center gap-2 px-4 py-2.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-sm font-medium"
          >
            <Layers className="w-4 h-4" />
            Şablondan Oluştur
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Yeni Pano
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Pano ara..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>

      {loading && !boards.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-40 bg-gray-200 dark:bg-gray-700 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <LayoutGrid className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-500 dark:text-gray-400">
            {search ? 'Sonuç bulunamadı' : 'Henüz pano yok'}
          </h3>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">
            {search ? 'Farklı bir arama deneyin' : 'İlk panonuzu oluşturun'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(board => (
            <div
              key={board.id}
              className="group bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 hover:shadow-lg hover:border-blue-300 dark:hover:border-blue-600 transition-all cursor-pointer relative"
              onClick={() => navigate(`/boards/${board.id}`)}
            >
              {/* Menu */}
              <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={e => { e.stopPropagation(); setMenuOpen(menuOpen === board.id ? null : board.id); }}
                  className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                >
                  <MoreHorizontal className="w-4 h-4 text-gray-500" />
                </button>
                {menuOpen === board.id && (
                  <div className="absolute right-0 top-8 w-44 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-10 py-1">
                    <button
                      onClick={e => { e.stopPropagation(); handleDuplicate(board.id); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <Copy className="w-4 h-4" /> Kopyala
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); handleDelete(board.id); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                      <Trash2 className="w-4 h-4" /> Sil
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 mb-3">
                <span className="text-2xl">{board.icon || '📋'}</span>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white truncate flex-1">
                  {board.title}
                </h3>
              </div>

              {board.description && (
                <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-2 mb-3">
                  {board.description}
                </p>
              )}

              <div className="flex items-center gap-4 text-xs text-gray-400 dark:text-gray-500">
                <span className="flex items-center gap-1">
                  <LayoutGrid className="w-3.5 h-3.5" />
                  {board._count?.cards || 0} kart
                </span>
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  {board._count?.members || 0}
                </span>
                {board.project && (
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: board.project.color }} />
                    {board.project.name}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setShowCreate(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md mx-4 p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Yeni Pano Oluştur</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Başlık</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="Pano başlığı..."
                  autoFocus
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Açıklama (isteğe bağlı)</label>
                <textarea
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  placeholder="Açıklama..."
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">İptal</button>
                <button type="submit" disabled={!newTitle.trim()} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">Oluştur</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Template Gallery Modal */}
      {showTemplates && (
        <BoardTemplateGallery
          onClose={() => setShowTemplates(false)}
          onCreated={(board) => navigate(`/boards/${board.id}`)}
        />
      )}
      {/* Import Dialog */}
      {showImport && (
        <ImportDialog
          onClose={() => setShowImport(false)}
          onImported={(board) => navigate(`/boards/${board.id}`)}
        />
      )}
    </div>
  );
}
