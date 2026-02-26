import { useEffect, useState } from 'react';
import { FileText, Plus, Trash2, Play, X } from 'lucide-react';
import api from '../services/api';

export default function Templates() {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    defaultTitle: '',
    defaultDesc: '',
    priority: 'medium',
    category: 'general',
    estimatedHours: 0,
    subtasks: [],
    tags: []
  });
  const [newSubtask, setNewSubtask] = useState('');
  const [newTag, setNewTag] = useState('');
  const [taskForm, setTaskForm] = useState({ title: '', dueDate: '' });

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    try {
      const { data } = await api.get('/templates');
      setTemplates(data);
    } catch (error) {
      console.error('Templates fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const createTemplate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/templates', form);
      setShowForm(false);
      resetForm();
      fetchTemplates();
    } catch (error) {
      alert(error.response?.data?.error || 'Şablon oluşturulamadı');
    }
  };

  const deleteTemplate = async (id) => {
    if (!confirm('Bu şablonu silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/templates/${id}`);
      fetchTemplates();
    } catch (error) {
      alert('Silme hatası');
    }
  };

  const createTaskFromTemplate = async (templateId) => {
    try {
      await api.post(`/templates/${templateId}/create-task`, taskForm);
      setShowCreateTask(null);
      setTaskForm({ title: '', dueDate: '' });
      alert('Görev oluşturuldu!');
    } catch (error) {
      alert('Görev oluşturulamadı');
    }
  };

  const resetForm = () => {
    setForm({
      name: '', description: '', defaultTitle: '', defaultDesc: '',
      priority: 'medium', category: 'general', estimatedHours: 0,
      subtasks: [], tags: []
    });
  };

  const addSubtask = () => {
    if (!newSubtask.trim()) return;
    setForm({ ...form, subtasks: [...form.subtasks, newSubtask.trim()] });
    setNewSubtask('');
  };

  const removeSubtask = (index) => {
    setForm({ ...form, subtasks: form.subtasks.filter((_, i) => i !== index) });
  };

  const addTag = () => {
    if (!newTag.trim()) return;
    setForm({ ...form, tags: [...form.tags, newTag.trim()] });
    setNewTag('');
  };

  const removeTag = (index) => {
    setForm({ ...form, tags: form.tags.filter((_, i) => i !== index) });
  };

  if (loading) return <div className="text-center py-12">Yükleniyor...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Görev Şablonları</h1>
        <button onClick={() => setShowForm(true)} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Yeni Şablon
        </button>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {templates.length === 0 ? (
          <div className="col-span-full text-center py-12 text-gray-500">
            Henüz şablon oluşturulmamış
          </div>
        ) : (
          templates.map(template => (
            <div key={template.id} className="task-card">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-600" />
                  <h3 className="font-semibold">{template.name}</h3>
                </div>
                <button onClick={() => deleteTemplate(template.id)} className="text-gray-400 hover:text-red-600">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              
              {template.description && (
                <p className="text-sm text-gray-500 mb-3">{template.description}</p>
              )}

              <div className="space-y-2 text-sm">
                <div><span className="text-gray-500">Başlık:</span> {template.defaultTitle}</div>
                <div className="flex gap-2">
                  <span className={`badge badge-${template.priority}`}>{template.priority}</span>
                  <span className="badge bg-gray-100 dark:bg-gray-700">{template.category}</span>
                </div>
                {template.subtasks?.length > 0 && (
                  <div className="text-gray-500">{template.subtasks.length} alt görev</div>
                )}
                {template.tags?.length > 0 && (
                  <div className="flex gap-1 flex-wrap">
                    {template.tags.map((tag, i) => (
                      <span key={i} className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 rounded-full text-xs">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={() => setShowCreateTask(template)}
                className="mt-4 w-full btn-secondary flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" />
                Görev Oluştur
              </button>
            </div>
          ))
        )}
      </div>

      {/* Create Template Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
              <h2 className="text-lg font-semibold">Yeni Şablon</h2>
              <button onClick={() => { setShowForm(false); resetForm(); }}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={createTemplate} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Şablon Adı</label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Açıklama</label>
                <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Varsayılan Görev Başlığı</label>
                <input className="input" value={form.defaultTitle} onChange={(e) => setForm({ ...form, defaultTitle: e.target.value })} required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Öncelik</label>
                  <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                    <option value="low">Düşük</option>
                    <option value="medium">Orta</option>
                    <option value="high">Yüksek</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Kategori</label>
                  <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    <option value="general">Genel</option>
                    <option value="development">Geliştirme</option>
                    <option value="meeting">Toplantı</option>
                    <option value="test">Test</option>
                  </select>
                </div>
              </div>

              {/* Subtasks */}
              <div>
                <label className="block text-sm font-medium mb-1">Alt Görevler</label>
                <div className="flex gap-2 mb-2">
                  <input className="input flex-1" placeholder="Alt görev ekle..." value={newSubtask} onChange={(e) => setNewSubtask(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSubtask())} />
                  <button type="button" onClick={addSubtask} className="btn-secondary">Ekle</button>
                </div>
                <div className="space-y-1">
                  {form.subtasks.map((st, i) => (
                    <div key={i} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700 rounded">
                      <span className="text-sm">{st}</span>
                      <button type="button" onClick={() => removeSubtask(i)} className="text-red-500"><X className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tags */}
              <div>
                <label className="block text-sm font-medium mb-1">Etiketler</label>
                <div className="flex gap-2 mb-2">
                  <input className="input flex-1" placeholder="Etiket ekle..." value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())} />
                  <button type="button" onClick={addTag} className="btn-secondary">Ekle</button>
                </div>
                <div className="flex gap-1 flex-wrap">
                  {form.tags.map((tag, i) => (
                    <span key={i} className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-600 rounded-full text-sm">
                      {tag}
                      <button type="button" onClick={() => removeTag(i)}><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="btn-secondary">İptal</button>
                <button type="submit" className="btn-primary">Oluştur</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Task from Template Modal */}
      {showCreateTask && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-md p-6">
            <h2 className="text-lg font-semibold mb-4">"{showCreateTask.name}" şablonundan görev oluştur</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Görev Başlığı</label>
                <input 
                  className="input" 
                  placeholder={showCreateTask.defaultTitle}
                  value={taskForm.title} 
                  onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} 
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Bitiş Tarihi</label>
                <input 
                  type="date" 
                  className="input" 
                  value={taskForm.dueDate} 
                  onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} 
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowCreateTask(null)} className="btn-secondary">İptal</button>
              <button onClick={() => createTaskFromTemplate(showCreateTask.id)} className="btn-primary">Oluştur</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
