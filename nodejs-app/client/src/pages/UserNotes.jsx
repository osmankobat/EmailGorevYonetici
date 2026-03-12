import { useState, useEffect } from 'react';
import { Plus, Pin, Trash2, Edit3, X, Check, Lock, Unlock, Eye } from 'lucide-react';
import api from '../services/api';

const COLORS = [
  { value: '#fef3c7', label: 'Sarı' },
  { value: '#dbeafe', label: 'Mavi' },
  { value: '#dcfce7', label: 'Yeşil' },
  { value: '#fce7f3', label: 'Pembe' },
  { value: '#f3e8ff', label: 'Mor' },
  { value: '#fed7aa', label: 'Turuncu' },
];

export default function UserNotes() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ title: '', content: '', color: '#fef3c7' });
  const [unlockingId, setUnlockingId] = useState(null);
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockedContents, setUnlockedContents] = useState({});
  const [lockingId, setLockingId] = useState(null);
  const [lockPin, setLockPin] = useState('');
  const [pinError, setPinError] = useState('');

  useEffect(() => { fetchNotes(); }, []);

  const fetchNotes = async () => {
    try {
      const { data } = await api.get('/user-notes');
      setNotes(data);
    } catch (error) {
      console.error('Notes fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!form.content.trim()) return;
    try {
      if (editingId) {
        await api.put(`/user-notes/${editingId}`, form);
      } else {
        await api.post('/user-notes', form);
      }
      setForm({ title: '', content: '', color: '#fef3c7' });
      setShowForm(false);
      setEditingId(null);
      fetchNotes();
    } catch (error) {
      alert('Not kaydedilemedi');
    }
  };

  const handleEdit = (note) => {
    if (note.isLocked && !unlockedContents[note.id]) {
      alert('Düzenlemek için önce kilidi açın');
      return;
    }
    setForm({
      title: note.title || '',
      content: note.isLocked ? unlockedContents[note.id] : note.content,
      color: note.color
    });
    setEditingId(note.id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!confirm('Bu notu silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/user-notes/${id}`);
      fetchNotes();
    } catch (error) {
      alert('Not silinemedi');
    }
  };

  const handleTogglePin = async (note) => {
    try {
      await api.put(`/user-notes/${note.id}`, { isPinned: !note.isPinned });
      fetchNotes();
    } catch (error) {
      console.error('Pin toggle error:', error);
    }
  };

  const handleUnlock = async (noteId) => {
    setPinError('');
    try {
      const { data } = await api.post(`/user-notes/${noteId}/unlock`, { pin: unlockPin });
      setUnlockedContents(prev => ({ ...prev, [noteId]: data.content }));
      setUnlockingId(null);
      setUnlockPin('');
    } catch (error) {
      setPinError(error.response?.data?.error || 'Yanlış PIN');
    }
  };

  const handleSetLock = async (noteId) => {
    setPinError('');
    if (lockPin.length < 4) {
      setPinError('PIN en az 4 karakter olmalı');
      return;
    }
    try {
      await api.post(`/user-notes/${noteId}/lock`, { pin: lockPin });
      setLockingId(null);
      setLockPin('');
      setUnlockedContents(prev => { const n = { ...prev }; delete n[noteId]; return n; });
      fetchNotes();
    } catch (error) {
      setPinError(error.response?.data?.error || 'Hata');
    }
  };

  const handleRemoveLock = async (noteId) => {
    try {
      await api.post(`/user-notes/${noteId}/lock`, { unlock: true });
      setUnlockedContents(prev => { const n = { ...prev }; delete n[noteId]; return n; });
      fetchNotes();
    } catch (error) {
      alert('Kilit kaldırılamadı');
    }
  };

  const handleCancel = () => {
    setForm({ title: '', content: '', color: '#fef3c7' });
    setShowForm(false);
    setEditingId(null);
  };

  const getNoteContent = (note) => {
    if (note.isLocked) {
      return unlockedContents[note.id] || null;
    }
    return note.content;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Notlarım</h1>
        <button onClick={() => setShowForm(true)} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Yeni Not
        </button>
      </div>

      {showForm && (
        <div className="task-card">
          <input type="text" placeholder="Başlık (isteğe bağlı)" className="input mb-3"
            value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea placeholder="Not içeriği..." className="input mb-3" rows={4}
            value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              {COLORS.map(c => (
                <button key={c.value} onClick={() => setForm({ ...form, color: c.value })}
                  className={`w-6 h-6 rounded-full border-2 ${form.color === c.value ? 'border-gray-800 dark:border-white' : 'border-transparent'}`}
                  style={{ backgroundColor: c.value }} title={c.label} />
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={handleCancel} className="btn-secondary flex items-center gap-1">
                <X className="w-4 h-4" /> İptal
              </button>
              <button onClick={handleSave} className="btn-primary flex items-center gap-1">
                <Check className="w-4 h-4" /> {editingId ? 'Güncelle' : 'Kaydet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-500">Yükleniyor...</div>
      ) : notes.length === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">Henüz not eklenmemiş</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {notes.map(note => {
            const content = getNoteContent(note);
            const isUnlocked = note.isLocked && !!unlockedContents[note.id];
            return (
              <div key={note.id} className="rounded-lg p-4 shadow-sm border border-gray-200 dark:border-gray-700 relative group"
                style={{ backgroundColor: note.color }}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1">
                    {note.isPinned && <Pin className="w-4 h-4 text-gray-600" />}
                    {note.isLocked && <Lock className="w-4 h-4 text-red-500" />}
                  </div>
                </div>
                {note.title && <h3 className="font-semibold text-gray-800 mb-2">{note.title}</h3>}

                {note.isLocked && !content ? (
                  <div className="text-center py-4">
                    {unlockingId === note.id ? (
                      <div className="space-y-2">
                        <input type="password" placeholder="PIN girin..." className="input text-center text-sm"
                          value={unlockPin} onChange={(e) => setUnlockPin(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleUnlock(note.id)} autoFocus />
                        {pinError && <p className="text-xs text-red-600">{pinError}</p>}
                        <div className="flex gap-2 justify-center">
                          <button onClick={() => { setUnlockingId(null); setUnlockPin(''); setPinError(''); }}
                            className="text-xs text-gray-500 hover:underline">İptal</button>
                          <button onClick={() => handleUnlock(note.id)}
                            className="text-xs text-blue-600 hover:underline">Aç</button>
                        </div>
                      </div>
                    ) : (
                      <button onClick={() => { setUnlockingId(note.id); setPinError(''); }}
                        className="flex items-center gap-2 mx-auto text-sm text-gray-600 hover:text-blue-600">
                        <Eye className="w-4 h-4" /> Kilidi Aç
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{content}</p>
                )}

                {/* Lock PIN dialog */}
                {lockingId === note.id && (
                  <div className="mt-2 p-2 bg-white/50 rounded space-y-2">
                    <input type="password" placeholder="Yeni PIN (min 4 karakter)" className="input text-sm"
                      value={lockPin} onChange={(e) => setLockPin(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSetLock(note.id)} autoFocus />
                    {pinError && <p className="text-xs text-red-600">{pinError}</p>}
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => { setLockingId(null); setLockPin(''); setPinError(''); }}
                        className="text-xs text-gray-500 hover:underline">İptal</button>
                      <button onClick={() => handleSetLock(note.id)}
                        className="text-xs text-blue-600 hover:underline">Kilitle</button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-300/30">
                  <span className="text-xs text-gray-500">
                    {new Date(note.updatedAt).toLocaleString('tr-TR')}
                  </span>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => handleTogglePin(note)}
                      className={`p-1 rounded hover:bg-black/10 ${note.isPinned ? 'text-blue-600' : 'text-gray-500'}`}
                      title={note.isPinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}>
                      <Pin className="w-4 h-4" />
                    </button>
                    {note.isLocked ? (
                      <button onClick={() => handleRemoveLock(note.id)}
                        className="p-1 rounded hover:bg-black/10 text-red-500" title="Kilidi kaldır">
                        <Unlock className="w-4 h-4" />
                      </button>
                    ) : (
                      <button onClick={() => { setLockingId(note.id); setPinError(''); }}
                        className="p-1 rounded hover:bg-black/10 text-gray-500" title="Kilitle">
                        <Lock className="w-4 h-4" />
                      </button>
                    )}
                    <button onClick={() => handleEdit(note)}
                      className="p-1 rounded hover:bg-black/10 text-gray-500" title="Düzenle">
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(note.id)}
                      className="p-1 rounded hover:bg-black/10 text-red-500" title="Sil">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
