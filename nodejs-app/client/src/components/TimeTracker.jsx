import { useState, useEffect } from 'react';
import { Play, Square, Clock, Plus, Trash2 } from 'lucide-react';
import api from '../services/api';

export default function TimeTracker({ taskId, taskTitle }) {
  const [entries, setEntries] = useState([]);
  const [runningEntry, setRunningEntry] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({ startTime: '', endTime: '', description: '' });

  useEffect(() => {
    fetchEntries();
    checkRunningTimer();
  }, [taskId]);

  useEffect(() => {
    let interval;
    if (runningEntry) {
      interval = setInterval(() => {
        const start = new Date(runningEntry.startTime);
        setElapsed(Math.floor((Date.now() - start.getTime()) / 1000));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [runningEntry]);

  const fetchEntries = async () => {
    try {
      const { data } = await api.get(`/time-entries/task/${taskId}`);
      setEntries(data);
    } catch (error) {
      console.error('Time entries fetch error:', error);
    }
  };

  const checkRunningTimer = async () => {
    try {
      const { data } = await api.get('/time-entries/running');
      if (data && data.taskId === parseInt(taskId)) {
        setRunningEntry(data);
      }
    } catch (error) {
      console.error('Running timer check error:', error);
    }
  };

  const startTimer = async () => {
    try {
      const { data } = await api.post('/time-entries/start', { taskId });
      setRunningEntry(data);
      setElapsed(0);
    } catch (error) {
      alert(error.response?.data?.error || 'Timer başlatılamadı');
    }
  };

  const stopTimer = async () => {
    if (!runningEntry) return;
    try {
      await api.post(`/time-entries/stop/${runningEntry.id}`);
      setRunningEntry(null);
      setElapsed(0);
      fetchEntries();
    } catch (error) {
      alert(error.response?.data?.error || 'Timer durdurulamadı');
    }
  };

  const addManualEntry = async (e) => {
    e.preventDefault();
    try {
      await api.post('/time-entries/manual', { taskId, ...manualForm });
      setShowManual(false);
      setManualForm({ startTime: '', endTime: '', description: '' });
      fetchEntries();
    } catch (error) {
      alert(error.response?.data?.error || 'Kayıt eklenemedi');
    }
  };

  const deleteEntry = async (id) => {
    if (!confirm('Bu kaydı silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/time-entries/${id}`);
      fetchEntries();
    } catch (error) {
      alert(error.response?.data?.error || 'Kayıt silinemedi');
    }
  };

  const formatDuration = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const formatMinutes = (minutes) => {
    if (!minutes) return '0dk';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h}s ${m}dk` : `${m}dk`;
  };

  const totalMinutes = entries.reduce((sum, e) => sum + (e.durationMinutes || 0), 0);

  return (
    <div className="task-card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold flex items-center gap-2">
          <Clock className="w-5 h-5" />
          Zaman Takibi
        </h3>
        <span className="text-sm text-gray-500">Toplam: {formatMinutes(totalMinutes)}</span>
      </div>

      {/* Timer Controls */}
      <div className="flex items-center gap-4 mb-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
        {runningEntry ? (
          <>
            <div className="text-3xl font-mono font-bold text-blue-600">{formatDuration(elapsed)}</div>
            <button onClick={stopTimer} className="btn-danger flex items-center gap-2">
              <Square className="w-4 h-4" />
              Durdur
            </button>
          </>
        ) : (
          <>
            <button onClick={startTimer} className="btn-primary flex items-center gap-2">
              <Play className="w-4 h-4" />
              Başlat
            </button>
            <button onClick={() => setShowManual(!showManual)} className="btn-secondary flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Manuel Ekle
            </button>
          </>
        )}
      </div>

      {/* Manual Entry Form */}
      {showManual && (
        <form onSubmit={addManualEntry} className="mb-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm text-gray-500 mb-1">Başlangıç</label>
              <input
                type="datetime-local"
                className="input"
                value={manualForm.startTime}
                onChange={(e) => setManualForm({ ...manualForm, startTime: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm text-gray-500 mb-1">Bitiş</label>
              <input
                type="datetime-local"
                className="input"
                value={manualForm.endTime}
                onChange={(e) => setManualForm({ ...manualForm, endTime: e.target.value })}
                required
              />
            </div>
          </div>
          <input
            type="text"
            className="input"
            placeholder="Açıklama (opsiyonel)"
            value={manualForm.description}
            onChange={(e) => setManualForm({ ...manualForm, description: e.target.value })}
          />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">Kaydet</button>
            <button type="button" onClick={() => setShowManual(false)} className="btn-secondary">İptal</button>
          </div>
        </form>
      )}

      {/* Time Entries List */}
      <div className="space-y-2 max-h-64 overflow-y-auto">
        {entries.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">Henüz zaman kaydı yok</p>
        ) : (
          entries.map(entry => (
            <div key={entry.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
              <div>
                <div className="text-sm font-medium">
                  {new Date(entry.startTime).toLocaleDateString('tr-TR')} - {formatMinutes(entry.durationMinutes)}
                </div>
                {entry.description && <p className="text-xs text-gray-500">{entry.description}</p>}
                <p className="text-xs text-gray-400">
                  {new Date(entry.startTime).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                  {entry.endTime && ` - ${new Date(entry.endTime).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`}
                </p>
              </div>
              <button onClick={() => deleteEntry(entry.id)} className="text-gray-400 hover:text-red-500">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
