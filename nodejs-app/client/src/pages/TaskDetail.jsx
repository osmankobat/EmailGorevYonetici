import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTaskStore } from '../store/taskStore';
import { ArrowLeft, Calendar, Tag, Clock, CheckCircle2, Circle, Plus, Send, Edit2, Trash2, Check, X } from 'lucide-react';
import api from '../services/api';
import TimeTracker from '../components/TimeTracker';
import TaskReminders from '../components/TaskReminders';
import FileAttachments from '../components/FileAttachments';
import TagManager from '../components/TagManager';
import DependencyManager from '../components/DependencyManager';

export default function TaskDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentTask, fetchTask, updateTask, addNote, addSubtask, toggleSubtask } = useTaskStore();
  const [noteContent, setNoteContent] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingProgress, setEditingProgress] = useState(false);
  const [progressValue, setProgressValue] = useState(0);
  const [editingSubtask, setEditingSubtask] = useState(null);
  const [editSubtaskTitle, setEditSubtaskTitle] = useState('');

  useEffect(() => {
    fetchTask(id).finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (currentTask) {
      setProgressValue(currentTask.progress || 0);
    }
  }, [currentTask]);

  const handleStatusChange = async (status) => {
    await updateTask(id, { status, completedAt: status === 'completed' ? new Date() : null });
    fetchTask(id);
  };

  const handleProgressUpdate = async () => {
    await updateTask(id, { progress: progressValue });
    setEditingProgress(false);
    fetchTask(id);
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    await addNote(id, noteContent);
    setNoteContent('');
    fetchTask(id);
  };

  const handleAddSubtask = async (e) => {
    e.preventDefault();
    if (!subtaskTitle.trim()) return;
    await addSubtask(id, subtaskTitle);
    setSubtaskTitle('');
    fetchTask(id);
  };

  const handleEditSubtask = async (subtaskId) => {
    if (!editSubtaskTitle.trim()) return;
    try {
      await api.patch(`/tasks/subtasks/${subtaskId}`, { title: editSubtaskTitle.trim() });
      setEditingSubtask(null);
      setEditSubtaskTitle('');
      fetchTask(id);
    } catch (error) {
      alert('Alt görev düzenlenemedi: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    if (!confirm('Bu alt görevi silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/tasks/subtasks/${subtaskId}`);
      fetchTask(id);
    } catch (error) {
      alert('Alt görev silinemedi: ' + (error.response?.data?.error || error.message));
    }
  };

  if (loading) return <div className="text-center py-12">Yükleniyor...</div>;
  if (!currentTask) return <div className="text-center py-12">Görev bulunamadı</div>;

  const task = currentTask;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <button onClick={() => navigate('/tasks')} className="flex items-center gap-2 text-gray-500 hover:text-gray-700">
        <ArrowLeft className="w-4 h-4" /> Geri
      </button>

      <div className="task-card">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-800 dark:text-white">{task.title}</h1>
            {task.emailFrom && <p className="text-sm text-gray-500 mt-1">📧 {task.emailFrom}</p>}
            <div className="flex flex-wrap gap-3 mt-2">
              {task.createdBy && (
                <span className="text-sm text-gray-500">
                  Oluşturan: {task.createdBy.fullName || task.createdBy.username}
                </span>
              )}
              {task.assignee && (
                <span className="text-sm text-gray-500">
                  Atanan: {task.assignee.fullName || task.assignee.username}
                </span>
              )}
            </div>
          </div>
          <select value={task.status} onChange={(e) => handleStatusChange(e.target.value)} className="input w-auto">
            <option value="pending">Bekliyor</option>
            <option value="in_progress">Devam Ediyor</option>
            <option value="completed">Tamamlandı</option>
          </select>
        </div>

        {task.description && <p className="text-gray-600 dark:text-gray-300 mb-4">{task.description}</p>}

        <div className="flex flex-wrap gap-4 text-sm">
          <span className={`badge badge-${task.priority}`}>{task.priority}</span>
          <span className="badge bg-gray-100 dark:bg-gray-700">{task.category}</span>
          {task.dueDate && (
            <span className="flex items-center gap-1 text-gray-500">
              <Calendar className="w-4 h-4" />
              {new Date(task.dueDate).toLocaleDateString('tr-TR')}
            </span>
          )}
          {task.estimatedHours > 0 && (
            <span className="flex items-center gap-1 text-gray-500">
              <Clock className="w-4 h-4" />
              {task.estimatedHours}h tahmini
            </span>
          )}
        </div>

        {task.progress > 0 && (
          <div className="mt-4">
            <div className="flex justify-between text-sm mb-1">
              <span>İlerleme</span>
              {editingProgress ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={progressValue}
                    onChange={(e) => setProgressValue(Math.min(100, Math.max(0, parseInt(e.target.value) || 0)))}
                    className="w-16 px-2 py-0.5 text-sm border rounded"
                  />
                  <button onClick={handleProgressUpdate} className="text-green-600 text-xs">Kaydet</button>
                  <button onClick={() => setEditingProgress(false)} className="text-gray-400 text-xs">İptal</button>
                </div>
              ) : (
                <button onClick={() => setEditingProgress(true)} className="flex items-center gap-1 hover:text-blue-600">
                  <span>{task.progress}%</span>
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full">
              <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${task.progress}%` }} />
            </div>
          </div>
        )}

        {task.progress === 0 && (
          <div className="mt-4">
            <button 
              onClick={() => setEditingProgress(true)} 
              className="text-sm text-blue-600 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> İlerleme ekle
            </button>
            {editingProgress && (
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={progressValue}
                  onChange={(e) => setProgressValue(parseInt(e.target.value))}
                  className="flex-1"
                />
                <span className="text-sm w-12">{progressValue}%</span>
                <button onClick={handleProgressUpdate} className="text-green-600 text-xs">Kaydet</button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Subtasks */}
      <div className="task-card">
        <h3 className="font-semibold mb-4">Alt Görevler</h3>
        <div className="space-y-2 mb-4">
          {(task.subtasks || []).map(st => (
            <div key={st.id} className="flex items-center gap-3 p-2 bg-gray-50 dark:bg-gray-700/50 rounded group">
              <button onClick={() => { toggleSubtask(st.id); fetchTask(id); }}>
                {st.completed ? <CheckCircle2 className="w-5 h-5 text-green-500" /> : <Circle className="w-5 h-5 text-gray-400" />}
              </button>
              {editingSubtask === st.id ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    className="input flex-1 text-sm py-1"
                    value={editSubtaskTitle}
                    onChange={(e) => setEditSubtaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleEditSubtask(st.id);
                      if (e.key === 'Escape') { setEditingSubtask(null); setEditSubtaskTitle(''); }
                    }}
                    autoFocus
                  />
                  <button onClick={() => handleEditSubtask(st.id)} className="text-green-600 hover:text-green-700">
                    <Check className="w-4 h-4" />
                  </button>
                  <button onClick={() => { setEditingSubtask(null); setEditSubtaskTitle(''); }} className="text-gray-400 hover:text-gray-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <span className={`flex-1 ${st.completed ? 'line-through text-gray-400' : ''}`}>{st.title}</span>
                  <div className="hidden group-hover:flex items-center gap-1">
                    <button
                      onClick={() => { setEditingSubtask(st.id); setEditSubtaskTitle(st.title); }}
                      className="p-1 text-gray-400 hover:text-blue-600 rounded"
                      title="Düzenle"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteSubtask(st.id)}
                      className="p-1 text-gray-400 hover:text-red-600 rounded"
                      title="Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
        <form onSubmit={handleAddSubtask} className="flex gap-2">
          <input className="input flex-1" placeholder="Yeni alt görev..." value={subtaskTitle} onChange={(e) => setSubtaskTitle(e.target.value)} />
          <button type="submit" className="btn-primary"><Plus className="w-4 h-4" /></button>
        </form>
      </div>

      {/* Notes */}
      <div className="task-card">
        <h3 className="font-semibold mb-4">Notlar</h3>
        <div className="space-y-3 mb-4 max-h-64 overflow-y-auto">
          {(task.notes || []).map(note => (
            <div key={note.id} className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded">
              <p className="text-sm">{note.content}</p>
              <p className="text-xs text-gray-400 mt-1">{new Date(note.createdAt).toLocaleString('tr-TR')}</p>
            </div>
          ))}
        </div>
        <form onSubmit={handleAddNote} className="flex gap-2">
          <input className="input flex-1" placeholder="Not ekle..." value={noteContent} onChange={(e) => setNoteContent(e.target.value)} />
          <button type="submit" className="btn-primary"><Send className="w-4 h-4" /></button>
        </form>
      </div>

      {/* History */}
      {task.history?.length > 0 && (
        <div className="task-card">
          <h3 className="font-semibold mb-4">Değişiklik Geçmişi</h3>
          <div className="space-y-2 text-sm">
            {task.history.slice(0, 10).map(h => (
              <div key={h.id} className="flex justify-between text-gray-500">
                <div className="flex flex-col">
                  <span>{h.changeDescription || `${h.fieldName}: ${h.oldValue} → ${h.newValue}`}</span>
                  <span className="text-xs text-gray-400">
                    {h.changedByUser
                      ? (h.changedByUser.fullName || h.changedByUser.username)
                      : h.changedBy}
                    {' — '}
                    {new Date(h.changedAt).toLocaleString('tr-TR')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Time Tracking & Reminders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TimeTracker taskId={id} taskTitle={task.title} />
        <TaskReminders taskId={id} />
      </div>

      {/* File Attachments */}
      <FileAttachments taskId={id} />

      {/* Tags */}
      <TagManager taskId={id} />

      {/* Dependencies */}
      <div className="task-card">
        <h3 className="font-semibold mb-4">Görev Bağımlılıkları</h3>
        <DependencyManager 
          taskId={parseInt(id)} 
          taskTitle={task.title}
          onUpdate={() => fetchTask(id)}
        />
      </div>
    </div>
  );
}
