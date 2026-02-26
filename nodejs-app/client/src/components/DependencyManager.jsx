import { useState, useEffect, useRef } from 'react';
import {
  Link as LinkIcon,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle,
  Clock,
  ArrowRight,
  X,
  Search,
  Network,
  Maximize2,
  Minimize2
} from 'lucide-react';
import api from '../services/api';

const DEPENDENCY_TYPES = [
  { value: 'finish-to-start', label: 'Bitince Başla', description: 'Bağımlı görev bitmeden bu görev başlayamaz' },
  { value: 'start-to-start', label: 'Birlikte Başla', description: 'Her iki görev aynı anda başlamalı' },
  { value: 'finish-to-finish', label: 'Birlikte Bitir', description: 'Her iki görev aynı anda bitmeli' }
];

export default function DependencyManager({ taskId, taskTitle, onUpdate }) {
  const [dependencies, setDependencies] = useState([]);
  const [dependents, setDependents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [availableTasks, setAvailableTasks] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [selectedType, setSelectedType] = useState('finish-to-start');
  const [adding, setAdding] = useState(false);
  const [showGraph, setShowGraph] = useState(false);
  const [graphExpanded, setGraphExpanded] = useState(false);
  const canvasRef = useRef(null);

  // Fetch dependencies
  useEffect(() => {
    fetchDependencies();
  }, [taskId]);

  const fetchDependencies = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get(`/tasks/${taskId}/dependencies`);
      setDependencies(data.dependencies || []);
      setDependents(data.dependents || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Bağımlılıklar yüklenemedi');
    } finally {
      setLoading(false);
    }
  };

  // Fetch available tasks for adding dependencies
  const fetchAvailableTasks = async () => {
    try {
      const { data } = await api.get('/tasks');
      // Filter out current task and already dependent tasks
      const existingDepIds = new Set(dependencies.map(d => d.task.id));
      const filtered = data.filter(t =>
        t.id !== taskId && !existingDepIds.has(t.id)
      );
      setAvailableTasks(filtered);
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
    }
  };

  const handleOpenAddModal = () => {
    setShowAddModal(true);
    fetchAvailableTasks();
  };

  const handleAddDependency = async () => {
    if (!selectedTaskId) return;

    try {
      setAdding(true);
      await api.post(`/tasks/${taskId}/dependencies`, {
        dependsOnTaskId: selectedTaskId,
        type: selectedType
      });
      await fetchDependencies();
      setShowAddModal(false);
      setSelectedTaskId(null);
      setSelectedType('finish-to-start');
      onUpdate?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Bağımlılık eklenemedi');
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveDependency = async (depId) => {
    if (!confirm('Bu bağımlılığı kaldırmak istediğinize emin misiniz?')) return;

    try {
      await api.delete(`/tasks/${taskId}/dependencies/${depId}`);
      await fetchDependencies();
      onUpdate?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Bağımlılık kaldırılamadı');
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircle size={16} className="text-green-500" />;
      case 'in-progress':
        return <Clock size={16} className="text-blue-500" />;
      default:
        return <AlertTriangle size={16} className="text-amber-500" />;
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      completed: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
      'in-progress': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
      pending: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
    };
    const labels = {
      completed: 'Tamamlandı',
      'in-progress': 'Devam Ediyor',
      pending: 'Bekliyor'
    };
    return (
      <span className={`px-2 py-0.5 rounded text-xs ${styles[status] || styles.pending}`}>
        {labels[status] || status}
      </span>
    );
  };

  const filteredTasks = availableTasks.filter(t =>
    t.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Draw dependency graph
  useEffect(() => {
    if (!showGraph || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // Build graph data
    const nodes = new Map();
    const edges = [];

    // Add current task as center node
    nodes.set(taskId, {
      id: taskId,
      title: taskTitle,
      status: 'current',
      x: width / 2,
      y: height / 2
    });

    // Add dependencies (tasks this task depends on) - position on left
    dependencies.forEach((dep, index) => {
      const angle = (Math.PI / (dependencies.length + 1)) * (index + 1) - Math.PI / 2;
      const radius = 150;
      nodes.set(dep.task.id, {
        id: dep.task.id,
        title: dep.task.title,
        status: dep.task.status,
        x: width / 2 - radius * Math.cos(angle),
        y: height / 2 - radius * Math.sin(angle)
      });
      edges.push({
        from: dep.task.id,
        to: taskId,
        type: dep.type
      });
    });

    // Add dependents (tasks that depend on this task) - position on right
    dependents.forEach((dep, index) => {
      const angle = (Math.PI / (dependents.length + 1)) * (index + 1) - Math.PI / 2;
      const radius = 150;
      nodes.set(dep.task.id, {
        id: dep.task.id,
        title: dep.task.title,
        status: dep.task.status,
        x: width / 2 + radius * Math.cos(angle),
        y: height / 2 + radius * Math.sin(angle)
      });
      edges.push({
        from: taskId,
        to: dep.task.id,
        type: dep.type
      });
    });

    // Draw edges
    edges.forEach(edge => {
      const fromNode = nodes.get(edge.from);
      const toNode = nodes.get(edge.to);
      if (!fromNode || !toNode) return;

      ctx.beginPath();
      ctx.moveTo(fromNode.x, fromNode.y);
      ctx.lineTo(toNode.x, toNode.y);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw arrow
      const angle = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);
      const arrowSize = 10;
      ctx.beginPath();
      ctx.moveTo(toNode.x, toNode.y);
      ctx.lineTo(
        toNode.x - arrowSize * Math.cos(angle - Math.PI / 6),
        toNode.y - arrowSize * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        toNode.x - arrowSize * Math.cos(angle + Math.PI / 6),
        toNode.y - arrowSize * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fillStyle = '#94a3b8';
      ctx.fill();
    });

    // Draw nodes
    nodes.forEach(node => {
      const radius = 30;
      
      // Node circle
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
      
      // Color based on status
      if (node.status === 'current') {
        ctx.fillStyle = '#3b82f6';
      } else if (node.status === 'completed') {
        ctx.fillStyle = '#10b981';
      } else if (node.status === 'in-progress') {
        ctx.fillStyle = '#f59e0b';
      } else {
        ctx.fillStyle = '#6b7280';
      }
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Node label
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const maxWidth = radius * 1.5;
      const text = node.title.length > 10 ? node.title.substring(0, 10) + '...' : node.title;
      ctx.fillText(text, node.x, node.y);
    });
  }, [showGraph, dependencies, dependents, taskId, taskTitle]);

  if (loading) {
    return (
      <div className="p-4 text-center text-gray-500">
        <Clock className="animate-spin mx-auto mb-2" size={24} />
        Bağımlılıklar yükleniyor...
      </div>
    );
  }

  return (
    <div className="dependency-manager">
      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg flex items-center gap-2">
          <AlertTriangle size={16} />
          {error}
          <button onClick={() => setError(null)} className="ml-auto">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Dependencies Section */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium flex items-center gap-2">
            <LinkIcon size={18} />
            Bağımlılıklar
            <span className="text-sm text-gray-500">({dependencies.length})</span>
          </h3>
          <button
            onClick={handleOpenAddModal}
            className="flex items-center gap-1 px-3 py-1.5 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
          >
            <Plus size={16} />
            Bağımlılık Ekle
          </button>
        </div>

        {dependencies.length === 0 ? (
          <p className="text-gray-500 text-sm italic">
            Bu görevin başlaması için bekleyen bağımlılık yok
          </p>
        ) : (
          <div className="space-y-2">
            {dependencies.map(dep => (
              <div
                key={dep.id}
                className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
              >
                {getStatusIcon(dep.task.status)}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{dep.task.title}</span>
                    {getStatusBadge(dep.task.status)}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    {DEPENDENCY_TYPES.find(t => t.value === dep.type)?.label || dep.type}
                    {dep.task.dueDate && (
                      <span className="ml-2">
                        Bitiş: {new Date(dep.task.dueDate).toLocaleDateString('tr-TR')}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => handleRemoveDependency(dep.id)}
                  className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
                  title="Bağımlılığı kaldır"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Blocking indicator */}
        {dependencies.some(d => d.task.status !== 'completed') && (
          <div className="mt-3 p-2 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 rounded-lg text-sm flex items-center gap-2">
            <AlertTriangle size={16} />
            Bu görev, tamamlanmamış bağımlılıklar nedeniyle engellenmiş durumda
          </div>
        )}
      </div>

      {/* Dependents Section */}
      <div>
        <h3 className="font-medium flex items-center gap-2 mb-3">
          <ArrowRight size={18} />
          Bu Göreve Bağlı Görevler
          <span className="text-sm text-gray-500">({dependents.length})</span>
        </h3>

        {dependents.length === 0 ? (
          <p className="text-gray-500 text-sm italic">
            Bu göreve bağlı başka görev yok
          </p>
        ) : (
          <div className="space-y-2">
            {dependents.map(dep => (
              <div
                key={dep.id}
                className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
              >
                {getStatusIcon(dep.task.status)}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{dep.task.title}</span>
                    {getStatusBadge(dep.task.status)}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    {DEPENDENCY_TYPES.find(t => t.value === dep.type)?.label || dep.type}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Dependency Graph Visualization */}
      <div className="mt-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium flex items-center gap-2">
            <Network size={18} />
            Bağımlılık Grafiği
          </h3>
          <button
            onClick={() => setShowGraph(!showGraph)}
            className="flex items-center gap-1 px-3 py-1.5 text-sm bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors"
          >
            {showGraph ? (
              <>
                <Minimize2 size={16} />
                Gizle
              </>
            ) : (
              <>
                <Network size={16} />
                Göster
              </>
            )}
          </button>
        </div>

        {showGraph && (
          <div className="relative">
            <div className={`bg-white dark:bg-gray-800 rounded-lg border-2 border-gray-200 dark:border-gray-700 overflow-hidden ${
              graphExpanded ? 'fixed inset-4 z-50' : ''
            }`}>
              <div className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700/50 border-b dark:border-gray-700">
                <div className="flex items-center gap-4 text-xs">
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                    <span>Mevcut Görev</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 rounded-full bg-green-500"></div>
                    <span>Tamamlandı</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                    <span>Devam Ediyor</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 rounded-full bg-gray-500"></div>
                    <span>Bekliyor</span>
                  </div>
                </div>
                <button
                  onClick={() => setGraphExpanded(!graphExpanded)}
                  className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                  title={graphExpanded ? 'Küçült' : 'Tam Ekran'}
                >
                  {graphExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
              </div>
              <canvas
                ref={canvasRef}
                width={graphExpanded ? 1200 : 600}
                height={graphExpanded ? 800 : 400}
                className="w-full"
              />
            </div>
            {graphExpanded && (
              <div 
                className="fixed inset-0 bg-black/50 z-40"
                onClick={() => setGraphExpanded(false)}
              />
            )}
          </div>
        )}

        {showGraph && (dependencies.length === 0 && dependents.length === 0) && (
          <p className="text-gray-500 text-sm italic text-center py-8">
            Bu görev için görselleştirilecek bağımlılık yok
          </p>
        )}
      </div>

      {/* Add Dependency Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-lg mx-4">
            <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
              <h3 className="font-semibold">Bağımlılık Ekle</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4">
              <p className="text-sm text-gray-500 mb-4">
                <strong>{taskTitle}</strong> görevi için bir bağımlılık seçin.
                Seçilen görev tamamlanmadan bu görev başlayamaz.
              </p>

              {/* Search */}
              <div className="relative mb-4">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Görev ara..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {/* Task List */}
              <div className="max-h-48 overflow-y-auto mb-4 border dark:border-gray-700 rounded-lg">
                {filteredTasks.length === 0 ? (
                  <p className="p-4 text-center text-gray-500 text-sm">
                    Eklenebilecek görev bulunamadı
                  </p>
                ) : (
                  filteredTasks.map(task => (
                    <div
                      key={task.id}
                      onClick={() => setSelectedTaskId(task.id)}
                      className={`flex items-center gap-3 p-3 cursor-pointer transition-colors ${
                        selectedTaskId === task.id
                          ? 'bg-blue-50 dark:bg-blue-900/30'
                          : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
                      }`}
                    >
                      {getStatusIcon(task.status)}
                      <div className="flex-1 min-w-0">
                        <span className="font-medium truncate block">{task.title}</span>
                        <span className="text-xs text-gray-500">
                          {task.status === 'completed' ? 'Tamamlandı' : 'Devam ediyor'}
                        </span>
                      </div>
                      {selectedTaskId === task.id && (
                        <CheckCircle size={18} className="text-blue-500" />
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Dependency Type */}
              <div className="mb-4">
                <label className="block text-sm font-medium mb-2">Bağımlılık Türü</label>
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  {DEPENDENCY_TYPES.map(type => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  {DEPENDENCY_TYPES.find(t => t.value === selectedType)?.description}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 p-4 border-t dark:border-gray-700">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                İptal
              </button>
              <button
                onClick={handleAddDependency}
                disabled={!selectedTaskId || adding}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {adding ? 'Ekleniyor...' : 'Bağımlılık Ekle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
