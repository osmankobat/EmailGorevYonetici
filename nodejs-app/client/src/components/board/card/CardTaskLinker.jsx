import { useState, useEffect } from 'react';
import { X, Search, Link2, Unlink, ExternalLink } from 'lucide-react';
import api from '../../../services/api';

export default function CardTaskLinker({ card, boardId, onLinked, onClose }) {
  const [tasks, setTasks] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/tasks?status=pending&status=in_progress');
      setTasks(Array.isArray(data) ? data : []);
    } catch { /* */ }
    setLoading(false);
  };

  const handleLink = async (taskId) => {
    try {
      const { data } = await api.post(`/boards/${boardId}/cards/from-task/${taskId}`);
      onLinked?.(data);
      onClose();
    } catch (err) {
      alert(err.response?.data?.error || 'Bağlama başarısız');
    }
  };

  const handleUnlink = async () => {
    if (!card?.taskId) return;
    try {
      await api.put(`/boards/${boardId}/cards/${card.id}`, { taskId: null });
      onLinked?.({ ...card, taskId: null, task: null });
      onClose();
    } catch { /* */ }
  };

  const filtered = tasks.filter(t =>
    t.title.toLowerCase().includes(search.toLowerCase()) ||
    (t.emailSubject || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md mx-4 max-h-[70vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Link2 className="w-4 h-4" /> Göreve Bağla
          </h3>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current link */}
        {card?.taskId && card?.task && (
          <div className="px-4 pt-3">
            <div className="flex items-center justify-between bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg px-3 py-2">
              <div className="flex items-center gap-2 text-sm text-blue-700 dark:text-blue-300 min-w-0">
                <Link2 className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">Görev #{card.task.id}: {card.task.title}</span>
              </div>
              <button
                onClick={handleUnlink}
                className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 ml-2 flex-shrink-0"
              >
                <Unlink className="w-3 h-3" /> Kaldır
              </button>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="px-4 pt-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Görev ara..."
              autoFocus
              className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Task list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map(i => <div key={i} className="h-10 bg-gray-100 dark:bg-gray-700 rounded animate-pulse" />)}
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">
              {search ? 'Sonuç bulunamadı' : 'Bağlanabilecek görev yok'}
            </p>
          ) : (
            filtered.slice(0, 50).map(task => (
              <button
                key={task.id}
                onClick={() => handleLink(task.id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 text-left transition-colors group"
              >
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  task.priority === 'high' || task.priority === 'urgent' ? 'bg-red-500' :
                  task.priority === 'medium' ? 'bg-amber-500' : 'bg-gray-400'
                }`} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-gray-900 dark:text-white truncate">{task.title}</div>
                  <div className="text-[11px] text-gray-400 flex items-center gap-2">
                    <span>#{task.id}</span>
                    <span className="capitalize">{task.status}</span>
                    {task.dueDate && <span>{new Date(task.dueDate).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span>}
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
