import { useState, useEffect } from 'react';
import { Plus, X, FileText, Trash2 } from 'lucide-react';
import api from '../../../services/api';

export default function CardTemplateMenu({ boardId, onSelect, onClose }) {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');

  useEffect(() => { loadTemplates(); }, [boardId]);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/boards/${boardId}`);
      setTemplates(data.cardTemplates || []);
    } catch { /* */ }
    setLoading(false);
  };

  const handleCreateTemplate = async () => {
    if (!newTitle.trim()) return;
    try {
      await api.post(`/boards/${boardId}/cards`, {
        title: newTitle.trim()
      });
      // For now, card templates are managed via the board's cardTemplates
      // This is a simplified version - real impl would use a dedicated endpoint
      setNewTitle('');
      setShowCreate(false);
    } catch { /* */ }
  };

  const handleSelect = (template) => {
    onSelect?.({
      title: template.title,
      icon: template.icon,
      properties: template.properties ? JSON.parse(template.properties) : {}
    });
    onClose();
  };

  const handleDelete = async (e, templateId) => {
    e.stopPropagation();
    try {
      await api.delete(`/boards/${boardId}/cards/${templateId}`);
      setTemplates(prev => prev.filter(t => t.id !== templateId));
    } catch { /* */ }
  };

  return (
    <div className="absolute left-0 top-full mt-1 w-56 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-30 py-1">
      <div className="px-3 py-1.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider flex items-center justify-between">
        <span>Kart Şablonları</span>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <X className="w-3 h-3" />
        </button>
      </div>

      {loading ? (
        <div className="px-3 py-4 text-xs text-gray-400 text-center">Yükleniyor...</div>
      ) : templates.length === 0 ? (
        <div className="px-3 py-3 text-xs text-gray-400 text-center">
          <FileText className="w-6 h-6 mx-auto mb-1 text-gray-300" />
          Henüz kart şablonu yok
        </div>
      ) : (
        <div className="max-h-48 overflow-y-auto">
          {templates.map(tmpl => (
            <button
              key={tmpl.id}
              onClick={() => handleSelect(tmpl)}
              className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2 group"
            >
              <span>{tmpl.icon || '📄'}</span>
              <span className="flex-1 truncate">{tmpl.title}</span>
              <button
                onClick={e => handleDelete(e, tmpl.id)}
                className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-300 hover:text-red-500"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </button>
          ))}
        </div>
      )}

      <div className="border-t border-gray-200 dark:border-gray-700 mt-1 pt-1">
        <button
          onClick={() => {
            onSelect?.({ title: '', icon: null, properties: {} });
            onClose();
          }}
          className="w-full text-left px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Boş Kart
        </button>
      </div>
    </div>
  );
}
