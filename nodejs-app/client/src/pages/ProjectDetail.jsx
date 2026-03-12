import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft, FolderKanban, Users, Plus, Trash2, Upload, Download, Paperclip,
  File, Image, FileText, Calendar, CheckCircle, Clock, Circle, Edit2, X,
  Send, UserPlus, Activity, FileSpreadsheet
} from 'lucide-react';
import api from '../services/api';

const ACTION_LABELS = {
  created: 'Proje oluşturuldu',
  updated: 'Proje güncellendi',
  member_added: 'Üye eklendi',
  member_removed: 'Üye çıkarıldı',
  task_added: 'Görev eklendi',
  task_removed: 'Görev çıkarıldı',
  file_uploaded: 'Dosya yüklendi',
  file_deleted: 'Dosya silindi',
  note: 'Not'
};

const ACTION_COLORS = {
  created: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  updated: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  member_added: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
  member_removed: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
  task_added: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300',
  task_removed: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  file_uploaded: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300',
  file_deleted: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  note: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300'
};

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('tr-TR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function formatSize(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function getFileIcon(fileType, filename) {
  const ext = filename?.split('.').pop()?.toLowerCase();
  if (fileType?.startsWith('image') || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return Image;
  if (fileType?.includes('pdf') || ext === 'pdf') return FileText;
  if (fileType?.includes('spreadsheet') || ['xls', 'xlsx', 'csv'].includes(ext)) return FileSpreadsheet;
  if (fileType?.includes('word') || ['doc', 'docx'].includes(ext)) return FileText;
  return File;
}

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attachments, setAttachments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [activityNote, setActivityNote] = useState('');
  const [postingNote, setPostingNote] = useState(false);
  const [users, setUsers] = useState([]);
  const [showAddMember, setShowAddMember] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [activeTab, setActiveTab] = useState('files'); // 'files' | 'activity' | 'members'

  useEffect(() => {
    loadAll();
  }, [id]);

  const loadAll = async () => {
    setLoading(true);
    try {
      await Promise.all([loadProject(), loadAttachments(), loadActivities(), loadUsers()]);
    } finally {
      setLoading(false);
    }
  };

  const loadProject = async () => {
    try {
      const { data } = await api.get(`/projects/${id}`);
      setProject(data);
    } catch (error) {
      console.error('Project load error:', error);
    }
  };

  const loadAttachments = async () => {
    try {
      const { data } = await api.get(`/projects/${id}/attachments`);
      setAttachments(data);
    } catch (error) {
      console.error('Attachments load error:', error);
    }
  };

  const loadActivities = async () => {
    try {
      const { data } = await api.get(`/projects/${id}/activities`);
      setActivities(data);
    } catch (error) {
      console.error('Activities load error:', error);
    }
  };

  const loadUsers = async () => {
    try {
      const { data } = await api.get('/auth/users');
      setUsers(data || []);
    } catch { /* no-op */ }
  };

  const handleUpload = async (files) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        await api.post(`/projects/${id}/attachments`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }
      await Promise.all([loadAttachments(), loadActivities()]);
    } catch (error) {
      alert(error.response?.data?.error || 'Dosya yükleme hatası');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (attachId, filename) => {
    try {
      const response = await api.get(`/projects/attachments/download/${attachId}`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      alert('İndirme hatası');
    }
  };

  const handleDeleteAttachment = async (attachId) => {
    if (!confirm('Bu dosyayı silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/projects/${id}/attachments/${attachId}`);
      await Promise.all([loadAttachments(), loadActivities()]);
    } catch (error) {
      alert(error.response?.data?.error || 'Silme hatası');
    }
  };

  const handlePostNote = async (e) => {
    e.preventDefault();
    if (!activityNote.trim() || postingNote) return;
    setPostingNote(true);
    try {
      await api.post(`/projects/${id}/activities`, { details: activityNote.trim() });
      setActivityNote('');
      await loadActivities();
    } catch (error) {
      alert(error.response?.data?.error || 'Not eklenemedi');
    } finally {
      setPostingNote(false);
    }
  };

  const handleAddMember = async () => {
    if (!selectedUserId) return;
    try {
      await api.post(`/projects/${id}/members`, { userId: parseInt(selectedUserId) });
      setSelectedUserId('');
      setShowAddMember(false);
      await Promise.all([loadProject(), loadActivities()]);
    } catch (error) {
      alert(error.response?.data?.error || 'Üye eklenemedi');
    }
  };

  const handleRemoveMember = async (userId) => {
    if (!confirm('Bu üyeyi projeden çıkarmak istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/projects/${id}/members/${userId}`);
      await Promise.all([loadProject(), loadActivities()]);
    } catch (error) {
      alert(error.response?.data?.error || 'Üye çıkarılamadı');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleUpload(e.dataTransfer.files);
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64">Yükleniyor...</div>;
  }

  if (!project) {
    return <div className="text-center py-12">Proje bulunamadı</div>;
  }

  const memberIds = new Set([project.ownerId, ...(project.members || []).map(m => m.userId)]);
  const availableUsers = users.filter(u => !memberIds.has(u.id));

  const taskStats = {
    total: project.tasks?.length || 0,
    pending: project.tasks?.filter(t => t.status === 'pending').length || 0,
    in_progress: project.tasks?.filter(t => t.status === 'in_progress').length || 0,
    completed: project.tasks?.filter(t => t.status === 'completed').length || 0
  };
  const progress = taskStats.total ? Math.round((taskStats.completed / taskStats.total) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <button onClick={() => navigate('/projects')} className="flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
        <ArrowLeft className="w-4 h-4" /> Projeler
      </button>

      <div className="task-card">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{ backgroundColor: project.color + '20' }}>
              <FolderKanban className="w-6 h-6" style={{ color: project.color }} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-800 dark:text-white">{project.name}</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Sahibi: {project.owner?.fullName || project.owner?.username}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className={`px-2 py-1 rounded text-xs font-medium ${
              project.status === 'active' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' :
              project.status === 'completed' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' :
              'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
            }`}>
              {project.status === 'active' ? 'Aktif' : project.status === 'completed' ? 'Tamamlandı' : project.status}
            </span>
          </div>
        </div>

        {project.description && (
          <p className="text-gray-600 dark:text-gray-300 mb-4">{project.description}</p>
        )}

        {/* Progress */}
        <div className="mb-4">
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-500 dark:text-gray-400">İlerleme</span>
            <span className="font-medium text-gray-700 dark:text-gray-200">{progress}%</span>
          </div>
          <div className="h-2.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all" style={{ width: `${progress}%`, backgroundColor: project.color }} />
          </div>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-6 text-sm">
          <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            <Circle className="w-4 h-4" /> {taskStats.pending} Bekliyor
          </div>
          <div className="flex items-center gap-1.5 text-blue-600">
            <Clock className="w-4 h-4" /> {taskStats.in_progress} Devam
          </div>
          <div className="flex items-center gap-1.5 text-green-600">
            <CheckCircle className="w-4 h-4" /> {taskStats.completed} Tamamlandı
          </div>
          <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            <Users className="w-4 h-4" /> {(project.members?.length || 0) + 1} Üye
          </div>
          <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            <Paperclip className="w-4 h-4" /> {attachments.length} Dosya
          </div>
          {(project.startDate || project.endDate) && (
            <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
              <Calendar className="w-4 h-4" />
              {project.startDate && new Date(project.startDate).toLocaleDateString('tr-TR')}
              {project.startDate && project.endDate && ' - '}
              {project.endDate && new Date(project.endDate).toLocaleDateString('tr-TR')}
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {[
          { key: 'files', label: 'Dosyalar', icon: Paperclip, count: attachments.length },
          { key: 'activity', label: 'Aktivite', icon: Activity, count: activities.length },
          { key: 'members', label: 'Üyeler', icon: Users, count: (project.members?.length || 0) + 1 },
          { key: 'tasks', label: 'Görevler', icon: CheckCircle, count: taskStats.total }
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
            <span className="text-xs bg-gray-200 dark:bg-gray-600 px-1.5 py-0.5 rounded-full">{tab.count}</span>
          </button>
        ))}
      </div>

      {/* Files Tab */}
      {activeTab === 'files' && (
        <div className="task-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold flex items-center gap-2 dark:text-white">
              <Paperclip className="w-5 h-5" /> Proje Dosyaları
            </h3>
            <span className="text-sm text-gray-500 dark:text-gray-400">{attachments.length} dosya</span>
          </div>

          {/* Upload Area */}
          <div
            onDrop={handleDrop}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors mb-4 ${
              dragOver
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                : 'border-gray-300 dark:border-gray-600 hover:border-blue-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => handleUpload(e.target.files)}
            />
            <Upload className={`w-8 h-8 mx-auto mb-2 ${dragOver ? 'text-blue-500' : 'text-gray-400'}`} />
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {uploading ? 'Yükleniyor...' : 'Dosya sürükleyin veya tıklayın'}
            </p>
            <p className="text-xs text-gray-400 mt-1">Max 25MB - Tüm dosya türleri desteklenir</p>
          </div>

          {/* Attachments List */}
          <div className="space-y-2">
            {attachments.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-4">Henüz dosya eklenmemiş</p>
            ) : (
              attachments.map(att => {
                const Icon = getFileIcon(att.fileType, att.filename);
                return (
                  <div key={att.id} className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg group">
                    <div className="p-2 bg-gray-200 dark:bg-gray-600 rounded">
                      <Icon className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate dark:text-white">{att.filename}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {formatSize(att.fileSize)} - {att.uploadedBy?.fullName || att.uploadedBy?.username} - {formatDate(att.uploadedAt)}
                      </p>
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleDownload(att.id, att.filename)}
                        className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteAttachment(att.id)}
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Activity Tab */}
      {activeTab === 'activity' && (
        <div className="task-card">
          <h3 className="font-semibold flex items-center gap-2 mb-4 dark:text-white">
            <Activity className="w-5 h-5" /> Proje Aktivite Logu
          </h3>

          {/* Post note form */}
          <form onSubmit={handlePostNote} className="flex gap-2 mb-4">
            <input
              className="input flex-1"
              placeholder="Proje notu veya güncelleme yazın..."
              value={activityNote}
              onChange={(e) => setActivityNote(e.target.value)}
            />
            <button type="submit" disabled={postingNote || !activityNote.trim()} className="btn-primary flex items-center gap-1">
              <Send className="w-4 h-4" />
            </button>
          </form>

          {/* Activity list */}
          <div className="space-y-3 max-h-[500px] overflow-y-auto">
            {activities.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-4">Henüz aktivite yok</p>
            ) : (
              activities.map(act => (
                <div key={act.id} className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40">
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs font-medium">
                      {(act.user?.fullName || act.user?.username || '?').charAt(0).toUpperCase()}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-800 dark:text-gray-100">
                        {act.user?.fullName || act.user?.username}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${ACTION_COLORS[act.action] || 'bg-gray-100 text-gray-600'}`}>
                        {ACTION_LABELS[act.action] || act.action}
                      </span>
                    </div>
                    {act.details && (
                      <p className="text-sm text-gray-600 dark:text-gray-300 mt-0.5">{act.details}</p>
                    )}
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{formatDate(act.createdAt)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Members Tab */}
      {activeTab === 'members' && (
        <div className="task-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold flex items-center gap-2 dark:text-white">
              <Users className="w-5 h-5" /> Proje Üyeleri
            </h3>
            <button
              onClick={() => setShowAddMember(!showAddMember)}
              className="btn-secondary flex items-center gap-1 text-sm"
            >
              <UserPlus className="w-4 h-4" /> Üye Ekle
            </button>
          </div>

          {/* Add member form */}
          {showAddMember && (
            <div className="flex gap-2 mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
              <select
                className="input flex-1"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
              >
                <option value="">Kullanıcı seçin...</option>
                {availableUsers.map(u => (
                  <option key={u.id} value={u.id}>{u.fullName || u.username} ({u.email})</option>
                ))}
              </select>
              <button onClick={handleAddMember} disabled={!selectedUserId} className="btn-primary text-sm">Ekle</button>
              <button onClick={() => setShowAddMember(false)} className="btn-secondary text-sm">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Members list */}
          <div className="space-y-2">
            {/* Owner */}
            <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
              <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-medium">
                {(project.owner?.fullName || project.owner?.username || '?').charAt(0).toUpperCase()}
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium dark:text-white">{project.owner?.fullName || project.owner?.username}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{project.owner?.email}</p>
              </div>
              <span className="text-xs px-2 py-1 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 font-medium">
                Sahip
              </span>
            </div>

            {/* Members */}
            {(project.members || []).map(member => (
              <div key={member.id} className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg group">
                <div className="w-10 h-10 rounded-full bg-gray-400 dark:bg-gray-600 flex items-center justify-center text-white font-medium">
                  {(member.user?.fullName || member.user?.username || '?').charAt(0).toUpperCase()}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium dark:text-white">{member.user?.fullName || member.user?.username}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{member.user?.email}</p>
                </div>
                <span className="text-xs text-gray-500 dark:text-gray-400 capitalize">{member.role}</span>
                <button
                  onClick={() => handleRemoveMember(member.userId)}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tasks Tab */}
      {activeTab === 'tasks' && (
        <div className="task-card">
          <h3 className="font-semibold flex items-center gap-2 mb-4 dark:text-white">
            <CheckCircle className="w-5 h-5" /> Proje Görevleri
          </h3>
          <div className="space-y-2">
            {(project.tasks || []).length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-4">Bu projede henüz görev yok</p>
            ) : (
              project.tasks.map(task => {
                const StatusIcon = task.status === 'completed' ? CheckCircle : task.status === 'in_progress' ? Clock : Circle;
                const statusColor = task.status === 'completed' ? 'text-green-500' : task.status === 'in_progress' ? 'text-blue-500' : 'text-gray-400';
                return (
                  <div key={task.id} className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/80 transition-colors">
                    <StatusIcon className={`w-5 h-5 ${statusColor}`} />
                    <div className="flex-1 min-w-0">
                      <Link to={`/tasks/${task.id}`} className="text-sm font-medium text-gray-800 dark:text-white hover:text-blue-600">
                        {task.title}
                      </Link>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className={`text-xs badge badge-${task.priority}`}>{task.priority}</span>
                        {task.assignee && (
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {task.assignee.fullName || task.assignee.username}
                          </span>
                        )}
                      </div>
                    </div>
                    {task.dueDate && (
                      <span className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(task.dueDate).toLocaleDateString('tr-TR')}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
