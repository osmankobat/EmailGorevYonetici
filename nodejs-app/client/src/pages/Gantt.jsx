import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import GanttChart from '../components/GanttChart';
import api from '../services/api';
import {
  Calendar,
  Filter,
  RefreshCw,
  AlertCircle,
  Loader2,
  ChevronDown,
  X,
  TrendingUp
} from 'lucide-react';

export default function Gantt() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [dependencies, setDependencies] = useState([]);
  const [criticalPath, setCriticalPath] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Filter states
  const [showFilters, setShowFilters] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [dateRangeFilter, setDateRangeFilter] = useState({
    start: '',
    end: ''
  });

  // Date range for chart
  const [chartDateRange, setChartDateRange] = useState({
    start: null,
    end: null
  });

  // Fetch tasks and dependencies
  const fetchData = async () => {
    try {
      setError(null);
      
      // Fetch lightweight task projection optimized for Gantt
      const tasksResponse = await api.get('/tasks?view=gantt');
      let fetchedTasks = tasksResponse.data;

      // Apply filters
      if (statusFilter !== 'all') {
        fetchedTasks = fetchedTasks.filter(t => t.status === statusFilter);
      }
      if (priorityFilter !== 'all') {
        fetchedTasks = fetchedTasks.filter(t => t.priority === priorityFilter);
      }
      if (dateRangeFilter.start) {
        fetchedTasks = fetchedTasks.filter(t => {
          if (!t.dueDate) return false;
          return new Date(t.dueDate) >= new Date(dateRangeFilter.start);
        });
      }
      if (dateRangeFilter.end) {
        fetchedTasks = fetchedTasks.filter(t => {
          if (!t.dueDate) return false;
          return new Date(t.dueDate) <= new Date(dateRangeFilter.end);
        });
      }

      setTasks(fetchedTasks);

      // Fetch dependencies for all tasks
      const allDependencies = [];
      for (const task of fetchedTasks) {
        try {
          const depResponse = await api.get(`/tasks/${task.id}/dependencies`);
          if (depResponse.data.dependencies) {
            allDependencies.push(...depResponse.data.dependencies.map(d => ({
              ...d,
              taskId: task.id
            })));
          }
        } catch (err) {
          console.error(`Failed to fetch dependencies for task ${task.id}:`, err);
        }
      }
      setDependencies(allDependencies);

      // Calculate critical path
      if (fetchedTasks.length > 0) {
        try {
          const taskIds = fetchedTasks.map(t => t.id);
          const criticalPathResponse = await api.post('/tasks/critical-path', { taskIds });
          setCriticalPath(criticalPathResponse.data.criticalPath || []);
        } catch (err) {
          console.error('Failed to calculate critical path:', err);
          // Don't fail the whole operation if critical path calculation fails
          setCriticalPath([]);
        }
      } else {
        setCriticalPath([]);
      }

    } catch (err) {
      console.error('Failed to fetch data:', err);
      setError(err.response?.data?.error || 'Failed to load Gantt chart data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [statusFilter, priorityFilter, dateRangeFilter]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleTaskClick = (task) => {
    navigate(`/tasks/${task.id}`);
  };

  const handleDependencyClick = (dependency) => {
    // Could open a modal or navigate to dependency details
    console.log('Dependency clicked:', dependency);
  };

  const handleTaskMove = async (taskId, newStart, newEnd) => {
    try {
      await api.put(`/tasks/${taskId}`, {
        startDate: newStart.toISOString(),
        dueDate: newEnd.toISOString()
      });
      
      // Refresh data to show updated positions
      await fetchData();
    } catch (err) {
      console.error('Failed to update task dates:', err);
      setError('Failed to update task dates');
    }
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    setDateRangeFilter({ start: '', end: '' });
    setChartDateRange({ start: null, end: null });
  };

  const hasActiveFilters = statusFilter !== 'all' || 
                          priorityFilter !== 'all' || 
                          dateRangeFilter.start || 
                          dateRangeFilter.end;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600 dark:text-gray-400">Gantt grafiği yükleniyor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
            <Calendar className="w-8 h-8 text-blue-600" />
            Gantt Grafiği
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Görevlerinizi zaman çizelgesinde görüntüleyin ve bağımlılıkları yönetin
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
              showFilters || hasActiveFilters
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600'
            }`}
          >
            <Filter size={20} />
            Filtreler
            {hasActiveFilters && (
              <span className="bg-white text-blue-600 rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold">
                !
              </span>
            )}
          </button>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={20} className={refreshing ? 'animate-spin' : ''} />
            Yenile
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Filtreleme Seçenekleri
            </h3>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="flex items-center gap-2 text-sm text-red-600 hover:text-red-700"
              >
                <X size={16} />
                Filtreleri Temizle
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Status Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Durum
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Tümü</option>
                <option value="pending">Bekliyor</option>
                <option value="in-progress">Devam Ediyor</option>
                <option value="completed">Tamamlandı</option>
                <option value="blocked">Engellendi</option>
              </select>
            </div>

            {/* Priority Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Öncelik
              </label>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Tümü</option>
                <option value="low">Düşük</option>
                <option value="medium">Orta</option>
                <option value="high">Yüksek</option>
                <option value="urgent">Acil</option>
              </select>
            </div>

            {/* Start Date Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Başlangıç Tarihi
              </label>
              <input
                type="date"
                value={dateRangeFilter.start}
                onChange={(e) => setDateRangeFilter(prev => ({ ...prev, start: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* End Date Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Bitiş Tarihi
              </label>
              <input
                type="date"
                value={dateRangeFilter.end}
                onChange={(e) => setDateRangeFilter(prev => ({ ...prev, end: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 border border-gray-200 dark:border-gray-700">
          <div className="text-sm text-gray-600 dark:text-gray-400">Toplam Görev</div>
          <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
            {tasks.length}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 border border-gray-200 dark:border-gray-700">
          <div className="text-sm text-gray-600 dark:text-gray-400">Bağımlılıklar</div>
          <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
            {dependencies.length}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 border border-gray-200 dark:border-gray-700">
          <div className="text-sm text-gray-600 dark:text-gray-400 flex items-center gap-2">
            <TrendingUp size={16} className="text-red-600" />
            Kritik Yol
          </div>
          <div className="text-2xl font-bold text-red-600 mt-1">
            {criticalPath.length} görev
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 border border-gray-200 dark:border-gray-700">
          <div className="text-sm text-gray-600 dark:text-gray-400">Tahmini Süre</div>
          <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
            {criticalPath.reduce((sum, t) => sum + (t.estimatedHours || 1), 0)} saat
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
            <div>
              <p className="text-red-800 dark:text-red-200 font-medium">Hata</p>
              <p className="text-red-600 dark:text-red-300 text-sm">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {tasks.length === 0 && !loading && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-12 text-center border border-gray-200 dark:border-gray-700">
          <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
            Görev Bulunamadı
          </h3>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            {hasActiveFilters
              ? 'Seçili filtrelere uygun görev bulunamadı. Filtreleri değiştirmeyi deneyin.'
              : 'Henüz görev oluşturmadınız. Gantt grafiğini görmek için görev ekleyin.'}
          </p>
          {hasActiveFilters ? (
            <button
              onClick={clearFilters}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Filtreleri Temizle
            </button>
          ) : (
            <button
              onClick={() => navigate('/tasks')}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Görev Ekle
            </button>
          )}
        </div>
      )}

      {/* Gantt Chart */}
      {tasks.length > 0 && (
        <GanttChart
          tasks={tasks}
          dependencies={dependencies}
          criticalPath={criticalPath}
          onTaskClick={handleTaskClick}
          onDependencyClick={handleDependencyClick}
          onTaskMove={handleTaskMove}
          startDate={chartDateRange.start}
          endDate={chartDateRange.end}
        />
      )}

      {/* Info Box */}
      {tasks.length > 0 && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <h4 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">
            💡 İpuçları
          </h4>
          <ul className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
            <li>• Görevleri sürükleyerek tarihlerini değiştirebilirsiniz</li>
            <li>• Kırmızı renkli görevler kritik yol üzerindedir</li>
            <li>• Oklar görevler arasındaki bağımlılıkları gösterir</li>
            <li>• Bir görevin üzerine gelerek detaylarını görebilirsiniz</li>
            <li>• Görevlere tıklayarak detay sayfasına gidebilirsiniz</li>
          </ul>
        </div>
      )}
    </div>
  );
}
