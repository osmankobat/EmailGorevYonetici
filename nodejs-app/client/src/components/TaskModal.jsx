import { useState, useRef, useEffect } from 'react';
import { X, Paperclip, Trash2, File } from 'lucide-react';
import { useTaskStore } from '../store/taskStore';
import api from '../services/api';

export default function TaskModal({ task, defaultDate, onClose }) {
  const { createTask, updateTask } = useTaskStore();
  
  const getDefaultDueDate = () => {
    if (task?.dueDate) return task.dueDate.split('T')[0];
    if (defaultDate) {
      const d = new Date(defaultDate);
      return d.toISOString().split('T')[0];
    }
    return '';
  };

  const [form, setForm] = useState({
    title: task?.title || '',
    description: task?.description || '',
    priority: task?.priority || 'medium',
    status: task?.status || 'pending',
    category: task?.category || 'general',
    dueDate: getDefaultDueDate(),
    estimatedHours: task?.estimatedHours || 0,
    assigneeId: task?.assigneeId || null
  });
  const [loading, setLoading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const fileInputRef = useRef(null);
  const [users, setUsers] = useState([]);

  useEffect(() => {
    api.get('/auth/users').then(res => setUsers(res.data || [])).catch(() => {});
  }, []);

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files);
    setSelectedFiles(prev => [...prev, ...files]);
    e.target.value = '';
  };

  const removeFile = (index) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const formatSize = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const uploadFiles = async (taskId) => {
    for (const file of selectedFiles) {
      const formData = new FormData();
      formData.append('file', file);
      await api.post(`/attachments/task/${taskId}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = { ...form, dueDate: form.dueDate ? new Date(form.dueDate) : null };
      if (task) {
        await updateTask(task.id, data);
        if (selectedFiles.length > 0) {
          await uploadFiles(task.id);
        }
      } else {
        const created = await createTask(data);
        if (selectedFiles.length > 0) {
          await uploadFiles(created.id);
        }
      }
      onClose();
    } catch (error) {
      alert('Hata: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{task ? 'Görevi Düzenle' : 'Yeni Görev'}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Başlık</label>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Açıklama</label>
            <textarea className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Öncelik</label>
              <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="low">Düşük</option>
                <option value="medium">Orta</option>
                <option value="high">Yüksek</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Durum</label>
              <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="pending">Bekliyor</option>
                <option value="in_progress">Devam Ediyor</option>
                <option value="completed">Tamamlandı</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Kategori</label>
              <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="general">Genel</option>
                <option value="invoice">Fatura</option>
                <option value="meeting">Toplantı</option>
                <option value="development">Geliştirme</option>
                <option value="test">Test</option>
                <option value="urgent">Acil</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Bitiş Tarihi</label>
              <input type="date" className="input" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Tahmini Süre (saat)</label>
              <input type="number" className="input" min="0" step="0.5" value={form.estimatedHours} onChange={(e) => setForm({ ...form, estimatedHours: parseFloat(e.target.value) || 0 })} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Atanan Kişi</label>
              <select className="input" value={form.assigneeId || ''} onChange={(e) => setForm({ ...form, assigneeId: e.target.value ? parseInt(e.target.value) : null })}>
                <option value="">Bana ata (varsayılan)</option>
                {users.map(user => (
                  <option key={user.id} value={user.id}>
                    {user.fullName || user.username} (@{user.username})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* File Attachments */}
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-200">Dosya Ekleri</label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-4 text-center cursor-pointer hover:border-blue-400 transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileSelect}
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.txt,.zip"
              />
              <Paperclip className="w-5 h-5 mx-auto mb-1 text-gray-400" />
              <p className="text-sm text-gray-500">Dosya eklemek için tıklayın</p>
              <p className="text-xs text-gray-400 mt-1">Max 10MB - PDF, DOC, XLS, PNG, JPG, ZIP</p>
            </div>
            {selectedFiles.length > 0 && (
              <div className="mt-2 space-y-1">
                {selectedFiles.map((file, index) => (
                  <div key={index} className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-700/50 rounded text-sm">
                    <File className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span className="flex-1 truncate text-gray-700 dark:text-gray-300">{file.name}</span>
                    <span className="text-xs text-gray-500 flex-shrink-0">{formatSize(file.size)}</span>
                    <button type="button" onClick={() => removeFile(index)} className="text-gray-400 hover:text-red-500 flex-shrink-0">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={onClose} className="btn-secondary">İptal</button>
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? (selectedFiles.length > 0 ? 'Kaydediliyor ve dosyalar yükleniyor...' : 'Kaydediliyor...') : 'Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
