import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { CheckCircle, Clock, AlertCircle, ListTodo, RefreshCw, Mail, GripVertical, Plus, X, Settings, Trophy, Flame, Target, FolderKanban } from 'lucide-react';
import api from '../services/api';
import ActivityFeed from '../components/ActivityFeed';
import PomodoroTimer from '../components/PomodoroTimer';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

// Available widget types
const WIDGET_TYPES = {
  stats: { name: 'İstatistikler', icon: ListTodo, size: 'full' },
  categoryChart: { name: 'Kategori Grafiği', icon: PieChart, size: 'half' },
  priorityChart: { name: 'Öncelik Grafiği', icon: BarChart, size: 'half' },
  recentTasks: { name: 'Son Görevler', icon: CheckCircle, size: 'large' },
  pomodoro: { name: 'Pomodoro Timer', icon: Clock, size: 'small' },
  activity: { name: 'Aktiviteler', icon: AlertCircle, size: 'full' },
  streak: { name: 'Günlük Seri', icon: Flame, size: 'small' },
  projects: { name: 'Projeler', icon: FolderKanban, size: 'half' }
};

const DEFAULT_LAYOUT = ['stats', 'categoryChart', 'priorityChart', 'recentTasks', 'pomodoro', 'activity'];

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [layout, setLayout] = useState(() => {
    const saved = localStorage.getItem('dashboard_layout');
    return saved ? JSON.parse(saved) : DEFAULT_LAYOUT;
  });
  const [editMode, setEditMode] = useState(false);
  const [draggedWidget, setDraggedWidget] = useState(null);
  const [gamificationStats, setGamificationStats] = useState(null);
  const [projects, setProjects] = useState([]);

  const fetchStats = async () => {
    try {
      const [statsRes, gamificationRes, projectsRes] = await Promise.all([
        api.get('/stats'),
        api.get('/gamification/stats').catch(() => ({ data: null })),
        api.get('/projects').catch(() => ({ data: [] }))
      ]);
      setStats(statsRes.data);
      setGamificationStats(gamificationRes.data);
      setProjects(projectsRes.data || []);
    } catch (error) {
      console.error('Stats fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const syncEmails = async () => {
    setSyncing(true);
    try {
      const { data } = await api.post('/gmail/sync');
      alert(`${data.synced} yeni görev oluşturuldu!`);
      fetchStats();
    } catch (error) {
      alert(error.response?.data?.error || 'Senkronizasyon hatası');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    localStorage.setItem('dashboard_layout', JSON.stringify(layout));
  }, [layout]);

  const handleDragStart = (e, widgetId) => {
    setDraggedWidget(widgetId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
  };

  const handleDrop = (e, targetIndex) => {
    e.preventDefault();
    if (!draggedWidget) return;

    const currentIndex = layout.indexOf(draggedWidget);
    if (currentIndex === targetIndex) return;

    const newLayout = [...layout];
    newLayout.splice(currentIndex, 1);
    newLayout.splice(targetIndex, 0, draggedWidget);
    setLayout(newLayout);
    setDraggedWidget(null);
  };

  const removeWidget = (widgetId) => {
    setLayout(layout.filter(w => w !== widgetId));
  };

  const addWidget = (widgetId) => {
    if (!layout.includes(widgetId)) {
      setLayout([...layout, widgetId]);
    }
  };

  const resetLayout = () => {
    setLayout(DEFAULT_LAYOUT);
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64">Yükleniyor...</div>;
  }

  const statCards = [
    { label: 'Toplam Görev', value: stats?.overview?.total || 0, icon: ListTodo, color: 'blue' },
    { label: 'Bekleyen', value: stats?.overview?.pending || 0, icon: Clock, color: 'yellow' },
    { label: 'Devam Eden', value: stats?.overview?.inProgress || 0, icon: AlertCircle, color: 'orange' },
    { label: 'Tamamlanan', value: stats?.overview?.completed || 0, icon: CheckCircle, color: 'green' }
  ];

  const renderWidget = (widgetId, index) => {
    const widgetClass = editMode ? 'ring-2 ring-dashed ring-blue-300 dark:ring-blue-700' : '';

    switch (widgetId) {
      case 'stats':
        return (
          <div
            key={widgetId}
            draggable={editMode}
            onDragStart={(e) => handleDragStart(e, widgetId)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            className={`col-span-full ${widgetClass}`}
          >
            {editMode && <WidgetHeader title="İstatistikler" onRemove={() => removeWidget(widgetId)} />}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {statCards.map(({ label, value, icon: Icon, color }) => (
                <div key={label} className="task-card">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
                      <p className="text-3xl font-bold text-gray-800 dark:text-white mt-1">{value}</p>
                    </div>
                    <div className={`p-3 rounded-full bg-${color}-100 dark:bg-${color}-900/30`}>
                      <Icon className={`w-6 h-6 text-${color}-600`} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'categoryChart':
        return (
          <div
            key={widgetId}
            draggable={editMode}
            onDragStart={(e) => handleDragStart(e, widgetId)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            className={`task-card ${widgetClass}`}
          >
            {editMode && <WidgetHeader title="Kategori Grafiği" onRemove={() => removeWidget(widgetId)} />}
            <h3 className="text-lg font-semibold mb-4 text-gray-800 dark:text-white">Kategorilere Göre</h3>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={stats?.byCategory || []}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ name, count }) => `${name}: ${count}`}
                >
                  {(stats?.byCategory || []).map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        );

      case 'priorityChart':
        return (
          <div
            key={widgetId}
            draggable={editMode}
            onDragStart={(e) => handleDragStart(e, widgetId)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            className={`task-card ${widgetClass}`}
          >
            {editMode && <WidgetHeader title="Öncelik Grafiği" onRemove={() => removeWidget(widgetId)} />}
            <h3 className="text-lg font-semibold mb-4 text-gray-800 dark:text-white">Önceliğe Göre</h3>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={stats?.byPriority || []}>
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        );

      case 'recentTasks':
        return (
          <div
            key={widgetId}
            draggable={editMode}
            onDragStart={(e) => handleDragStart(e, widgetId)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            className={`lg:col-span-2 task-card ${widgetClass}`}
          >
            {editMode && <WidgetHeader title="Son Görevler" onRemove={() => removeWidget(widgetId)} />}
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white">Son Görevler</h3>
              <Link to="/tasks" className="text-blue-600 hover:underline text-sm">Tümünü Gör</Link>
            </div>
            <div className="space-y-3">
              {(stats?.recentTasks || []).slice(0, 5).map(task => (
                <Link key={task.id} to={`/tasks/${task.id}`} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
                  <div>
                    <p className="font-medium text-gray-800 dark:text-white">{task.title}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{new Date(task.createdAt).toLocaleDateString('tr-TR')}</p>
                  </div>
                  <span className={`badge badge-${task.priority}`}>{task.priority}</span>
                </Link>
              ))}
            </div>
          </div>
        );

      case 'pomodoro':
        return (
          <div
            key={widgetId}
            draggable={editMode}
            onDragStart={(e) => handleDragStart(e, widgetId)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            className={widgetClass}
          >
            {editMode && <WidgetHeader title="Pomodoro" onRemove={() => removeWidget(widgetId)} />}
            <PomodoroTimer />
          </div>
        );

      case 'activity':
        return (
          <div
            key={widgetId}
            draggable={editMode}
            onDragStart={(e) => handleDragStart(e, widgetId)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            className={`col-span-full ${widgetClass}`}
          >
            {editMode && <WidgetHeader title="Aktiviteler" onRemove={() => removeWidget(widgetId)} />}
            <ActivityFeed limit={10} />
          </div>
        );

      case 'streak':
        return (
          <div
            key={widgetId}
            draggable={editMode}
            onDragStart={(e) => handleDragStart(e, widgetId)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            className={`task-card ${widgetClass}`}
          >
            {editMode && <WidgetHeader title="Günlük Seri" onRemove={() => removeWidget(widgetId)} />}
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
                <Flame className="w-8 h-8 text-orange-500" />
              </div>
              <p className="text-3xl font-bold text-gray-800 dark:text-white">{gamificationStats?.stats?.currentStreak || 0}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">Günlük Seri</p>
              <div className="mt-3 flex items-center justify-center gap-4 text-xs text-gray-500 dark:text-gray-400">
                <span>Seviye {gamificationStats?.stats?.level || 1}</span>
                <span>•</span>
                <span>{gamificationStats?.stats?.xp || 0} XP</span>
              </div>
            </div>
          </div>
        );

      case 'projects':
        return (
          <div
            key={widgetId}
            draggable={editMode}
            onDragStart={(e) => handleDragStart(e, widgetId)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            className={`task-card ${widgetClass}`}
          >
            {editMode && <WidgetHeader title="Projeler" onRemove={() => removeWidget(widgetId)} />}
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white">Projeler</h3>
              <Link to="/projects" className="text-blue-600 hover:underline text-sm">Tümü</Link>
            </div>
            <div className="space-y-2">
              {projects.slice(0, 4).map(project => (
                <Link key={project.id} to={`/projects/${project.id}`} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: project.color }} />
                  <span className="flex-1 text-sm text-gray-700 dark:text-gray-200 truncate">{project.name}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{project.stats?.total || 0}</span>
                </Link>
              ))}
              {projects.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-4">Proje yok</p>
              )}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const availableWidgets = Object.keys(WIDGET_TYPES).filter(w => !layout.includes(w));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Dashboard</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditMode(!editMode)}
            className={`btn-secondary flex items-center gap-2 ${editMode ? 'ring-2 ring-blue-500' : ''}`}
          >
            <Settings className="w-4 h-4" />
            {editMode ? 'Kaydet' : 'Düzenle'}
          </button>
          <button onClick={syncEmails} disabled={syncing} className="btn-primary flex items-center gap-2">
            {syncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
            <span className="hidden sm:inline">{syncing ? 'Senkronize ediliyor...' : 'Email Senkronize Et'}</span>
          </button>
        </div>
      </div>

      {/* Edit Mode Toolbar */}
      {editMode && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-blue-700 dark:text-blue-300">Widget Ekle:</span>
              {availableWidgets.map(widgetId => (
                <button
                  key={widgetId}
                  onClick={() => addWidget(widgetId)}
                  className="px-3 py-1 text-xs bg-white dark:bg-gray-800 border border-blue-300 dark:border-blue-700 rounded-full hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                >
                  + {WIDGET_TYPES[widgetId].name}
                </button>
              ))}
            </div>
            <button onClick={resetLayout} className="text-sm text-blue-600 hover:underline">
              Varsayılana Sıfırla
            </button>
          </div>
          <p className="text-xs text-blue-600 dark:text-blue-400 mt-2">
            Widget'ları sürükleyerek sıralayabilir veya X ile kaldırabilirsiniz.
          </p>
        </div>
      )}

      {/* Dynamic Widget Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {layout.map((widgetId, index) => renderWidget(widgetId, index))}
      </div>
    </div>
  );
}

function WidgetHeader({ title, onRemove }) {
  return (
    <div className="flex items-center justify-between mb-2 pb-2 border-b border-dashed border-blue-300 dark:border-blue-700">
      <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
        <GripVertical className="w-4 h-4 cursor-grab" />
        <span className="text-xs font-medium">{title}</span>
      </div>
      <button onClick={onRemove} className="p-1 hover:bg-red-100 dark:hover:bg-red-900/30 rounded text-red-500">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
