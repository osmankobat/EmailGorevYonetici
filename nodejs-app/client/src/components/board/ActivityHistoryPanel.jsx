import { useState, useEffect } from 'react';
import { useBoardStore } from '../../store/boardStore';
import { History, X, ChevronDown, Plus, Pencil, Trash2, Archive, Share2, Users, Eye, LayoutGrid, Columns, ArchiveRestore } from 'lucide-react';

const ACTION_LABELS = {
  create: 'oluşturdu',
  update: 'güncelledi',
  delete: 'sildi',
  archive: 'arşivledi',
  unarchive: 'arşivden çıkardı',
  duplicate: 'kopyaladı',
  share: 'paylaştı',
  unshare: 'paylaşımı kaldırdı',
  add_member: 'üye ekledi',
  remove_member: 'üye çıkardı',
  create_from_template: 'şablondan oluşturdu',
  reorder: 'sıraladı'
};

const ENTITY_LABELS = {
  board: 'Pano',
  card: 'Kart',
  view: 'Görünüm',
  property: 'Alan',
  block: 'Blok'
};

const ACTION_ICONS = {
  create: Plus,
  update: Pencil,
  delete: Trash2,
  archive: Archive,
  unarchive: ArchiveRestore,
  duplicate: Columns,
  share: Share2,
  unshare: Share2,
  add_member: Users,
  remove_member: Users,
  create_from_template: LayoutGrid
};

const ACTION_COLORS = {
  create: 'text-green-500 bg-green-50 dark:bg-green-900/20',
  update: 'text-blue-500 bg-blue-50 dark:bg-blue-900/20',
  delete: 'text-red-500 bg-red-50 dark:bg-red-900/20',
  archive: 'text-amber-500 bg-amber-50 dark:bg-amber-900/20',
  unarchive: 'text-green-500 bg-green-50 dark:bg-green-900/20',
  duplicate: 'text-purple-500 bg-purple-50 dark:bg-purple-900/20',
  share: 'text-cyan-500 bg-cyan-50 dark:bg-cyan-900/20',
  unshare: 'text-gray-500 bg-gray-50 dark:bg-gray-800',
  add_member: 'text-blue-500 bg-blue-50 dark:bg-blue-900/20',
  remove_member: 'text-red-500 bg-red-50 dark:bg-red-900/20',
  create_from_template: 'text-purple-500 bg-purple-50 dark:bg-purple-900/20'
};

function timeAgo(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'az önce';
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} sa önce`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} gün önce`;
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function ActivityHistoryPanel({ onClose }) {
  const { currentBoard, history, historyTotal, fetchHistory } = useBoardStore();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (currentBoard) {
      setLoading(true);
      fetchHistory(currentBoard.id, 0).finally(() => setLoading(false));
    }
  }, [currentBoard?.id]);

  const handleLoadMore = async () => {
    if (!currentBoard) return;
    setLoading(true);
    await fetchHistory(currentBoard.id, history.length);
    setLoading(false);
  };

  const getEntityName = (entry) => {
    if (entry.newData?.title) return entry.newData.title;
    if (entry.oldData?.title) return entry.oldData.title;
    if (entry.newData?.name) return entry.newData.name;
    if (entry.oldData?.name) return entry.oldData.name;
    return '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-lg mx-4 max-h-[80vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4" /> Aktivite Geçmişi
          </h2>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loading && history.length === 0 ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="flex items-center gap-3 animate-pulse">
                  <div className="w-8 h-8 bg-gray-200 dark:bg-gray-700 rounded-full" />
                  <div className="flex-1 space-y-1">
                    <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                    <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="p-8 text-center">
              <History className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
              <p className="text-sm text-gray-500 dark:text-gray-400">Henüz aktivite kaydı yok</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
              {history.map((entry, i) => {
                const Icon = ACTION_ICONS[entry.actionType] || Eye;
                const colorClass = ACTION_COLORS[entry.actionType] || 'text-gray-500 bg-gray-50 dark:bg-gray-800';
                const entityName = getEntityName(entry);

                return (
                  <div key={entry.id || i} className="flex items-start gap-3 px-5 py-3 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors">
                    {/* Icon */}
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${colorClass}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-700 dark:text-gray-300">
                        <span className="font-medium text-gray-900 dark:text-white">
                          {entry.user?.fullName || entry.user?.username || 'Sistem'}
                        </span>
                        {' '}
                        <span className="text-gray-500">
                          {ENTITY_LABELS[entry.entityType] || entry.entityType}
                        </span>
                        {entityName && (
                          <span className="font-medium"> &ldquo;{entityName}&rdquo;</span>
                        )}
                        {' '}
                        <span className="text-gray-500">
                          {ACTION_LABELS[entry.actionType] || entry.actionType}
                        </span>
                      </p>
                      <p className="text-[11px] text-gray-400 mt-0.5">{timeAgo(entry.createdAt)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Load more */}
          {history.length < historyTotal && (
            <div className="p-4 text-center border-t border-gray-100 dark:border-gray-700/50">
              <button
                onClick={handleLoadMore}
                disabled={loading}
                className="text-sm text-blue-600 hover:text-blue-700 font-medium disabled:opacity-50 flex items-center gap-1 mx-auto"
              >
                {loading ? (
                  <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                Daha fazla yükle ({historyTotal - history.length} kalan)
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 dark:border-gray-700 px-5 py-3 text-xs text-gray-400 text-center">
          Toplam {historyTotal} aktivite
        </div>
      </div>
    </div>
  );
}
