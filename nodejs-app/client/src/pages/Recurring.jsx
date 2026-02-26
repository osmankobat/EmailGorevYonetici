import { useEffect, useState } from 'react';
import { Repeat, Plus, Trash2, Pause, Play, X } from 'lucide-react';
import api from '../services/api';

const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const FREQUENCIES = {
  daily: 'Günlük',
  weekly: 'Haftalık',
  monthly: 'Aylık'
};

export default function Recurring() {
  const [recurring, setRecurring] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'medium',
    category: 'general',
    frequency: 'weekly',
    dayOfWeek: 1,
    dayOfMonth: 1,
    time: '09:00'
  });

  useEffect(() => {
    fetchRecurring();
  }, []);

  const fetchRecurring = async () => {
    try {
      const { data } = await api.get('/recurring');
      setRecurring(data);
    } catch (error) {
      console.error('Recurring fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const createRecurring = async (e) => {
    e.preventDefault();
    try {
      await api.post('/recurring', form);
      setShowForm(false);
      resetForm();
      fetchRecurring();
    } catch (error) {
      alert(error.response?.data?.error || 'Oluşturulamadı');
    }
  };

  const toggleActive = async (id) => {
    try {
      await api.patch(`/recurring/${id}/toggle`);
      fetchRecurring();
    } catch (error) {
      alert('Güncelleme hatası');
    }
  };

  const deleteRecurring = async (id) => {
    if (!confirm('Bu tekrarlayan görevi silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/recurring/${id}`);
      fetchRecurring();
    } catch (error) {
      alert('Silme hatası');
    }
  };

  const resetForm = () => {
    setForm({
      title: '', description: '', priority: 'medium', category: 'general',
      frequency: 'weekly', dayOfWeek: 1, dayOfMonth: 1, time: '09:00'
    });
  };

  const formatNextDue = (date) => {
    if (!date) return '-';
    return new Date(date).toLocaleString('tr-TR', {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });
  };

  if (loading) return <div className="text-center py-12">Yükleniyor...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Tekrarlayan Görevler</h1>
        <button onClick={() => setShowForm(true)} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Yeni Tekrarlayan Görev
        </button>
      </div>

      {/* Recurring List */}
      <div className="space-y-3">
        {recurring.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            Henüz tekrarlayan görev oluşturulmamış
          </div>
        ) : (
          recurring.map(item => (
            <div key={item.id} className={`task-card ${!item.isActive ? 'opacity-60' : ''}`}>
              <div className="flex items-start gap-4">
                <div className={`p-2 rounded-full ${item.isActive ? 'bg-green-100 dark:bg-green-900/30' : 'bg-gray-100 dark:bg-gray-700'}`}>
                  <Repeat className={`w-5 h-5 ${item.isActive ? 'text-green-600' : 'text-gray-400'}`} />
                </div>
                <div className="flex-1">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-medium">{item.title}</h3>
                      {item.description && <p className="text-sm text-gray-500 mt-1">{item.description}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`badge badge-${item.priority}`}>{item.priority}</span>
                      <span className="badge bg-gray-100 dark:bg-gray-700">{item.category}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
                    <span className="font-medium text-blue-600">{FREQUENCIES[item.frequency]}</span>
                    {item.frequency === 'weekly' && <span>{DAYS[item.dayOfWeek]}</span>}
                    {item.frequency === 'monthly' && <span>Her ayın {item.dayOfMonth}. günü</span>}
                    {item.time && <span>Saat {item.time}</span>}
                    <span>Sonraki: {formatNextDue(item.nextDue)}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => toggleActive(item.id)} className={`p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700 ${item.isActive ? 'text-yellow-600' : 'text-green-600'}`}>
                    {item.isActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button onClick={() => deleteRecurring(item.id)} className="p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-red-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-lg">
            <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
              <h2 className="text-lg font-semibold">Yeni Tekrarlayan Görev</h2>
              <button onClick={() => { setShowForm(false); resetForm(); }}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={createRecurring} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Başlık</label>
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Açıklama</label>
                <textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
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
              <div>
                <label className="block text-sm font-medium mb-1">Tekrar Sıklığı</label>
                <select className="input" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
                  <option value="daily">Günlük</option>
                  <option value="weekly">Haftalık</option>
                  <option value="monthly">Aylık</option>
                </select>
              </div>
              {form.frequency === 'weekly' && (
                <div>
                  <label className="block text-sm font-medium mb-1">Gün</label>
                  <select className="input" value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: parseInt(e.target.value) })}>
                    {DAYS.map((day, i) => <option key={i} value={i}>{day}</option>)}
                  </select>
                </div>
              )}
              {form.frequency === 'monthly' && (
                <div>
                  <label className="block text-sm font-medium mb-1">Ayın Günü</label>
                  <select className="input" value={form.dayOfMonth} onChange={(e) => setForm({ ...form, dayOfMonth: parseInt(e.target.value) })}>
                    {Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium mb-1">Saat</label>
                <input type="time" className="input" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="btn-secondary">İptal</button>
                <button type="submit" className="btn-primary">Oluştur</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
