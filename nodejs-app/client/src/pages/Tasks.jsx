import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTaskStore } from '../store/taskStore';
import { useFilterStore } from '../store/filterStore';
import { Plus, Search, Calendar, Tag, CheckCircle2, Circle, Clock, Trash2, CheckSquare, Square, MoreHorizontal, X, Filter as FilterIcon, Mail, MessageSquare, FileText, LayoutTemplate } from 'lucide-react';
import TaskModal from '../components/TaskModal';
import FilterBuilder from '../components/FilterBuilder';
import SavedFilters from '../components/SavedFilters';
import api from '../services/api';

const STATUS_ICONS = {
  pending: Circle,
  in_progress: Clock,
  completed: CheckCircle2
};

const STATUS_LABELS = {
  pending: 'Bekliyor',
  in_progress: 'Devam Ediyor',
  completed: 'Tamamlandı'
};

const SOURCE_CONFIG = {
  manual: { label: 'Manuel', icon: FileText, color: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300' },
  email: { label: 'E-posta', icon: Mail, color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  chat: { label: 'Chat', icon: MessageSquare, color: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' },
  template: { label: 'Şablon', icon: LayoutTemplate, color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' }
};

export default function Tasks() {
  const { tasks, loading, fetchTasks, filters, setFilters, deleteTask } = useTaskStore();
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const { savedFilters, fetchSavedFilters, saveFilterSet, deleteFilterSet, applyFilters } = useFilterStore();
  const [showModal, setShowModal] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const [selectedTasks, setSelectedTasks] = useState(new Set());
  const [showBulkMenu, setShowBulkMenu] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [allTags, setAllTags] = useState([]);
  const [selectedTag, setSelectedTag] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [filteredTasksFromAdvanced, setFilteredTasksFromAdvanced] = useState(null);

  useEffect(() => {
    if (!filteredTasksFromAdvanced) {
      fetchTasks();
    }
    fetchTags();
    fetchSavedFilters();
  }, [filters]);

  const fetchTags = async () => {
    try {
      const { data } = await api.get('/tags');
      setAllTags(data);
    } catch (error) {
      console.error('Tags fetch error:', error);
    }
  };

  const handleEdit = (task) => {
    setEditTask(task);
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (confirm('Bu görevi silmek istediğinize emin misiniz?')) {
      await deleteTask(id);
    }
  };

  const handleModalClose = () => {
    setShowModal(false);
    setEditTask(null);
    fetchTasks();
  };

  // Bulk selection
  const toggleSelect = (id) => {
    const newSelected = new Set(selectedTasks);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedTasks(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedTasks.size === filteredTasks.length) {
      setSelectedTasks(new Set());
    } else {
      setSelectedTasks(new Set(filteredTasks.map(t => t.id)));
    }
  };

  // Filter by tag
  const displayTasks = filteredTasksFromAdvanced || safeTasks;
  const filteredTasks = selectedTag
    ? displayTasks.filter(t => t.taskTags?.some(tt => tt.tag.id === parseInt(selectedTag)))
    : displayTasks;

  const clearSelection = () => {
    setSelectedTasks(new Set());
    setShowBulkMenu(false);
  };

  // Advanced filter handlers
  const handleApplyAdvancedFilters = async (criteria) => {
    try {
      const result = await applyFilters(criteria);
      setFilteredTasksFromAdvanced(result);
    } catch (error) {
      alert('Filtre uygulama hatası');
    }
  };

  const handleSaveFilter = async (name, criteria) => {
    try {
      await saveFilterSet(name, criteria);
      alert('Filtre kaydedildi!');
    } catch (error) {
      alert('Filtre kaydetme hatası');
    }
  };

  const handleSelectSavedFilter = async (filterId) => {
    try {
      // Find the filter by ID
      const filter = savedFilters.find(f => f.id === filterId);
      if (!filter) {
        throw new Error('Filter not found');
      }
      
      // Parse criteria if it's a JSON string
      const criteria = typeof filter.criteria === 'string' 
        ? JSON.parse(filter.criteria) 
        : filter.criteria;
      
      const result = await applyFilters(criteria);
      setFilteredTasksFromAdvanced(result);
    } catch (error) {
      console.error('Filter application error:', error);
      throw error; // Re-throw so SavedFilters component can show error
    }
  };

  const handleDeleteSavedFilter = async (id) => {
    try {
      await deleteFilterSet(id);
      // Refresh the saved filters list
      await fetchSavedFilters();
    } catch (error) {
      console.error('Filter deletion error:', error);
      throw error; // Re-throw so SavedFilters component can show error
    }
  };

  const clearAdvancedFilters = () => {
    setFilteredTasksFromAdvanced(null);
    fetchTasks();
  };

  // Bulk actions
  const bulkUpdateStatus = async (status) => {
    if (selectedTasks.size === 0) return;
    setBulkLoading(true);
    try {
      await api.post('/tasks/bulk/status', { 
        ids: Array.from(selectedTasks), 
        status,
        completedAt: status === 'completed' ? new Date().toISOString() : null
      });
      clearSelection();
      fetchTasks();
    } catch (error) {
      alert('Toplu güncelleme hatası');
    } finally {
      setBulkLoading(false);
    }
  };

  const bulkUpdatePriority = async (priority) => {
    if (selectedTasks.size === 0) return;
    setBulkLoading(true);
    try {
      await api.post('/tasks/bulk/priority', { ids: Array.from(selectedTasks), priority });
      clearSelection();
      fetchTasks();
    } catch (error) {
      alert('Toplu güncelleme hatası');
    } finally {
      setBulkLoading(false);
    }
  };

  const bulkDelete = async () => {
    if (selectedTasks.size === 0) return;
    if (!confirm(`${selectedTasks.size} görevi silmek istediğinize emin misiniz?`)) return;
    setBulkLoading(true);
    try {
      await api.post('/tasks/bulk/delete', { ids: Array.from(selectedTasks) });
      clearSelection();
      fetchTasks();
    } catch (error) {
      alert('Toplu silme hatası');
    } finally {
      setBulkLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Görevler</h1>
        <div className="flex gap-2">
          <button 
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)} 
            className="btn-secondary flex items-center gap-2"
          >
            <FilterIcon className="w-4 h-4" />
            Gelişmiş Filtreler
          </button>
          <button onClick={() => setShowModal(true)} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Yeni Görev
          </button>
        </div>
      </div>

      {/* Advanced Filters Section */}
      {showAdvancedFilters && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <FilterBuilder 
              onApply={handleApplyAdvancedFilters}
              onSave={handleSaveFilter}
            />
          </div>
          <div>
            <SavedFilters
              filters={savedFilters}
              onSelect={handleSelectSavedFilter}
              onDelete={handleDeleteSavedFilter}
            />
          </div>
        </div>
      )}

      {/* Active Filter Indicator */}
      {filteredTasksFromAdvanced && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3 flex items-center justify-between">
          <span className="text-sm text-blue-700 dark:text-blue-300">
            Gelişmiş filtre aktif - {filteredTasks.length} görev gösteriliyor
          </span>
          <button onClick={clearAdvancedFilters} className="text-sm text-blue-600 hover:underline">
            Filtreyi Temizle
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="task-card">
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px] relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Görev ara..."
              className="input pl-10"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
          <select
            className="input w-auto"
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">Tüm Durumlar</option>
            <option value="pending">Bekliyor</option>
            <option value="in_progress">Devam Ediyor</option>
            <option value="completed">Tamamlandı</option>
          </select>
          <select
            className="input w-auto"
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
          >
            <option value="">Tüm Öncelikler</option>
            <option value="high">Yüksek</option>
            <option value="medium">Orta</option>
            <option value="low">Düşük</option>
          </select>
          <select
            className="input w-auto"
            value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          >
            <option value="">Tüm Kategoriler</option>
            <option value="invoice">Fatura</option>
            <option value="meeting">Toplantı</option>
            <option value="development">Geliştirme</option>
            <option value="test">Test</option>
            <option value="urgent">Acil</option>
          </select>
          {allTags.length > 0 && (
            <select
              className="input w-auto"
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
            >
              <option value="">Tüm Etiketler</option>
              {allTags.map(tag => (
                <option key={tag.id} value={tag.id}>{tag.name}</option>
              ))}
            </select>
          <select
            className="input w-auto"
            value={filters.source || ''}
            onChange={(e) => setFilters({ ...filters, source: e.target.value })}
          >
            <option value="">Tüm Kaynaklar</option>
            <option value="manual">Manuel</option>
            <option value="email">E-posta</option>
            <option value="chat">Chat</option>
            <option value="template">Şablon</option>
          </select>
          )}
        </div>
        {selectedTag && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-sm text-gray-500 dark:text-gray-400">Etiket filtresi:</span>
            <span 
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs text-white"
              style={{ backgroundColor: allTags.find(t => t.id === parseInt(selectedTag))?.color }}
            >
              {allTags.find(t => t.id === parseInt(selectedTag))?.name}
              <button onClick={() => setSelectedTag('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          </div>
        )}
      </div>

      {/* Bulk Actions Bar */}
      {selectedTasks.size > 0 && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="font-medium text-blue-700 dark:text-blue-300">
              {selectedTasks.size} görev seçildi
            </span>
            <button onClick={clearSelection} className="text-sm text-blue-600 hover:underline">
              Seçimi Temizle
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button 
                onClick={() => setShowBulkMenu(!showBulkMenu)}
                disabled={bulkLoading}
                className="btn-secondary flex items-center gap-2"
              >
                <MoreHorizontal className="w-4 h-4" />
                İşlemler
              </button>
              {showBulkMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowBulkMenu(false)} />
                  <div className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-gray-800 rounded-lg shadow-xl border dark:border-gray-700 z-50 py-2">
                    <div className="px-3 py-1 text-xs text-gray-500 dark:text-gray-400 uppercase">Durum Değiştir</div>
                    <button onClick={() => bulkUpdateStatus('pending')} className="w-full px-4 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700 text-sm text-gray-700 dark:text-gray-200">
                      Bekliyor
                    </button>
                    <button onClick={() => bulkUpdateStatus('in_progress')} className="w-full px-4 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700 text-sm text-gray-700 dark:text-gray-200">
                      Devam Ediyor
                    </button>
                    <button onClick={() => bulkUpdateStatus('completed')} className="w-full px-4 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700 text-sm text-gray-700 dark:text-gray-200">
                      Tamamlandı
                    </button>
                    <div className="border-t dark:border-gray-700 my-2" />
                    <div className="px-3 py-1 text-xs text-gray-500 dark:text-gray-400 uppercase">Öncelik Değiştir</div>
                    <button onClick={() => bulkUpdatePriority('high')} className="w-full px-4 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700 text-sm text-gray-700 dark:text-gray-200">
                      Yüksek
                    </button>
                    <button onClick={() => bulkUpdatePriority('medium')} className="w-full px-4 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700 text-sm text-gray-700 dark:text-gray-200">
                      Orta
                    </button>
                    <button onClick={() => bulkUpdatePriority('low')} className="w-full px-4 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700 text-sm text-gray-700 dark:text-gray-200">
                      Düşük
                    </button>
                  </div>
                </>
              )}
            </div>
            <button onClick={bulkDelete} disabled={bulkLoading} className="btn-danger flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Sil
            </button>
          </div>
        </div>
      )}

      {/* Task List */}
      {loading ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">Yükleniyor...</div>
      ) : safeTasks.length === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">Görev bulunamadı</div>
      ) : (
        <div className="space-y-3">
          {/* Select All */}
          <div className="flex items-center gap-3 px-4 py-2 text-sm text-gray-500 dark:text-gray-400">
            <button onClick={toggleSelectAll} className="hover:text-blue-600">
              {selectedTasks.size === filteredTasks.length ? (
                <CheckSquare className="w-5 h-5 text-blue-600" />
              ) : (
                <Square className="w-5 h-5" />
              )}
            </button>
            <span>{selectedTasks.size === filteredTasks.length ? 'Tümünü Kaldır' : 'Tümünü Seç'}</span>
          </div>

          {filteredTasks.map(task => {
            const StatusIcon = STATUS_ICONS[task.status] || Circle;
            const isSelected = selectedTasks.has(task.id);
            return (
              <div key={task.id} className={`task-card ${isSelected ? 'ring-2 ring-blue-500' : ''}`}>
                <div className="flex items-start gap-4">
                  <button onClick={() => toggleSelect(task.id)} className="mt-1">
                    {isSelected ? (
                      <CheckSquare className="w-5 h-5 text-blue-600" />
                    ) : (
                      <Square className="w-5 h-5 text-gray-400 hover:text-blue-600" />
                    )}
                  </button>
                  <StatusIcon className={`w-5 h-5 mt-1 ${task.status === 'completed' ? 'text-green-500' : 'text-gray-400'}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <Link to={`/tasks/${task.id}`} className="font-medium text-gray-800 dark:text-white hover:text-blue-600">
                          {task.title}
                        </Link>
                        {task.description && (
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">{task.description}</p>
                        )}
                        <div className="flex items-center gap-3 mt-2 text-sm text-gray-500 dark:text-gray-400">
                          {task.dueDate && (
                            <span className="flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              {new Date(task.dueDate).toLocaleDateString('tr-TR')}
                            </span>
                          )}
                          {task.category && (
                            <span className="flex items-center gap-1">
                              <Tag className="w-4 h-4" />
                              {task.category}
                            </span>
                          )}
                          {task._count?.notes > 0 && (
                            <span>{task._count.notes} not</span>
                          )}
                          {task.taskTags?.length > 0 && (
                            <div className="flex gap-1">
                              {task.taskTags.slice(0, 3).map(tt => (
                                <span 
                                  key={tt.tag.id}
                                  className="px-2 py-0.5 rounded-full text-xs text-white"
                                  style={{ backgroundColor: tt.tag.color }}
                                >
                                  {tt.tag.name}
                                </span>
                              ))}
                              {task.taskTags.length > 3 && (
                                <span className="text-xs text-gray-400">+{task.taskTags.length - 3}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`badge badge-${task.priority}`}>{task.priority}</span>
                        <span className="badge bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                          {STATUS_LABELS[task.status]}
                        </span>
                        {task.source && task.source !== 'manual' && (() => {
                          const cfg = SOURCE_CONFIG[task.source];
                          if (!cfg) return null;
                          const SourceIcon = cfg.icon;
                          return (
                            <span className={`badge ${cfg.color} flex items-center gap-1`}>
                              <SourceIcon className="w-3 h-3" />
                              {cfg.label}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    {task.progress > 0 && (
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-gray-500 dark:text-gray-400">İlerleme</span>
                          <span className="font-medium text-gray-700 dark:text-gray-200">{task.progress}%</span>
                        </div>
                        <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-500 rounded-full" style={{ width: `${task.progress}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => handleEdit(task)} className="text-gray-400 hover:text-blue-600">Düzenle</button>
                    <button onClick={() => handleDelete(task.id)} className="text-gray-400 hover:text-red-600">Sil</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && <TaskModal task={editTask} onClose={handleModalClose} />}
    </div>
  );
}
