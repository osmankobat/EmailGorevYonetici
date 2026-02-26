import { useState, useEffect } from 'react';
import { Bell, Plus, Trash2, Clock } from 'lucide-react';
import api from '../services/api';

export default function TaskReminders({ taskId }) {
  const [reminders, setReminders] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ reminderTime: '', reminderType: 'notification', message: '' });

  useEffect(() => {
    fetchReminders();
  }, [taskId]);

  const fetchReminders = async () => {
    try {
      const { data } = await api.get(`/reminders/task/${taskId}`);
      setReminders(data);
    } catch (error) {
      console.error('Reminders fetch error:', error);
    }
  };

  const addReminder = async (e) => {
    e.preventDefault();
    try {
      await api.post('/reminders', { taskId, ...form });
      setShowForm(false);
      setForm({ reminderTime: '', reminderType: 'notification', message: '' });
      fetchReminders();
    } catch (error) {
      alert(error.response?.data?.error || 'Hatırlatıcı eklenemedi');
    }
  };

  const deleteReminder = async (id) => {
    if (!confirm('Bu hatırlatıcıyı silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/reminders/${id}`);
      fetchReminders();
    } catch (error) {
      alert(error.response?.data?.error || 'Hatırlatıcı silinemedi');
    }
  };

  const formatDateTime = (date) => {
    return new Date(date).toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const isUpcoming = (date) => new Date(date) > new Date();
  const isPast = (date) => new Date(date) < new Date();

  return (
    <div className="task-card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold flex items-center gap-2">
          <Bell className="w-5 h-5" />
          Hatırlatıcılar
        </h3>
        <button onClick={() => setShowForm(!showForm)} className="text-blue-600 hover:text-blue-700 text-sm flex items-center gap-1">
          <Plus className="w-4 h-4" />
          Ekle
        </button>
      </div>

      {/* Add Reminder Form */}
      {showForm && (
        <form onSubmit={addReminder} className="mb-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-3">
          <div>
            <label className="block text-sm text-gray-500 mb-1">Hatırlatma Zamanı</label>
            <input
              type="datetime-local"
              className="input"
              value={form.reminderTime}
              onChange={(e) => setForm({ ...form, reminderTime: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">Tür</label>
            <select
              className="input"
              value={form.reminderType}
              onChange={(e) => setForm({ ...form, reminderType: e.target.value })}
            >
              <option value="notification">Bildirim</option>
              <option value="email">E-posta</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">Mesaj (opsiyonel)</label>
            <input
              type="text"
              className="input"
              placeholder="Hatırlatma mesajı..."
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">Kaydet</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">İptal</button>
          </div>
        </form>
      )}

      {/* Reminders List */}
      <div className="space-y-2">
        {reminders.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">Henüz hatırlatıcı yok</p>
        ) : (
          reminders.map(reminder => (
            <div 
              key={reminder.id} 
              className={`flex items-center justify-between p-3 rounded-lg ${
                reminder.sent 
                  ? 'bg-gray-100 dark:bg-gray-700/30' 
                  : isPast(reminder.reminderTime)
                  ? 'bg-red-50 dark:bg-red-900/20'
                  : 'bg-blue-50 dark:bg-blue-900/20'
              }`}
            >
              <div className="flex items-start gap-3">
                <Clock className={`w-4 h-4 mt-0.5 ${
                  reminder.sent ? 'text-gray-400' : isPast(reminder.reminderTime) ? 'text-red-500' : 'text-blue-500'
                }`} />
                <div>
                  <div className="text-sm font-medium">
                    {formatDateTime(reminder.reminderTime)}
                  </div>
                  {reminder.message && <p className="text-xs text-gray-500">{reminder.message}</p>}
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-xs px-2 py-0.5 rounded ${
                      reminder.reminderType === 'email' 
                        ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' 
                        : 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                    }`}>
                      {reminder.reminderType === 'email' ? 'E-posta' : 'Bildirim'}
                    </span>
                    {reminder.sent && (
                      <span className="text-xs text-green-600">✓ Gönderildi</span>
                    )}
                  </div>
                </div>
              </div>
              {!reminder.sent && (
                <button onClick={() => deleteReminder(reminder.id)} className="text-gray-400 hover:text-red-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
