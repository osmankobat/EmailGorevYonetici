import { useState, useEffect } from 'react';
import { Tag, Plus, X, Check } from 'lucide-react';
import api from '../services/api';

const COLORS = [
  '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', 
  '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1'
];

export default function TagManager({ taskId, compact = false }) {
  const [tags, setTags] = useState([]);
  const [taskTags, setTaskTags] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(COLORS[0]);
  const [showNewTag, setShowNewTag] = useState(false);

  useEffect(() => {
    fetchTags();
    if (taskId) fetchTaskTags();
  }, [taskId]);

  const fetchTags = async () => {
    try {
      const { data } = await api.get('/tags');
      setTags(data);
    } catch (error) {
      console.error('Tags fetch error:', error);
    }
  };

  const fetchTaskTags = async () => {
    try {
      const { data } = await api.get(`/tags/task/${taskId}`);
      setTaskTags(data);
    } catch (error) {
      console.error('Task tags fetch error:', error);
    }
  };

  const createTag = async () => {
    if (!newTagName.trim()) return;
    try {
      await api.post('/tags', { name: newTagName.trim(), color: newTagColor });
      setNewTagName('');
      setShowNewTag(false);
      fetchTags();
    } catch (error) {
      alert(error.response?.data?.error || 'Etiket oluşturulamadı');
    }
  };

  const addTagToTask = async (tagId) => {
    try {
      await api.post(`/tags/task/${taskId}`, { tagId });
      fetchTaskTags();
    } catch (error) {
      console.error('Add tag error:', error);
    }
  };

  const removeTagFromTask = async (tagId) => {
    try {
      await api.delete(`/tags/task/${taskId}/${tagId}`);
      fetchTaskTags();
    } catch (error) {
      console.error('Remove tag error:', error);
    }
  };

  const isTagAdded = (tagId) => taskTags.some(t => t.id === tagId);

  if (compact) {
    return (
      <div className="flex flex-wrap gap-1">
        {taskTags.map(tag => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs text-white"
            style={{ backgroundColor: tag.color }}
          >
            {tag.name}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="task-card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold flex items-center gap-2">
          <Tag className="w-5 h-5" />
          Etiketler
        </h3>
        <button 
          onClick={() => setShowDropdown(!showDropdown)}
          className="text-blue-600 hover:text-blue-700 text-sm flex items-center gap-1"
        >
          <Plus className="w-4 h-4" />
          Ekle
        </button>
      </div>

      {/* Current Tags */}
      <div className="flex flex-wrap gap-2 mb-4">
        {taskTags.length === 0 ? (
          <p className="text-sm text-gray-500">Henüz etiket eklenmemiş</p>
        ) : (
          taskTags.map(tag => (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm text-white group"
              style={{ backgroundColor: tag.color }}
            >
              {tag.name}
              <button 
                onClick={() => removeTagFromTask(tag.id)}
                className="opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))
        )}
      </div>

      {/* Dropdown */}
      {showDropdown && (
        <div className="border dark:border-gray-700 rounded-lg p-3 space-y-3">
          {/* Existing Tags */}
          <div className="flex flex-wrap gap-2">
            {tags.filter(t => !isTagAdded(t.id)).map(tag => (
              <button
                key={tag.id}
                onClick={() => addTagToTask(tag.id)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm text-white hover:opacity-80"
                style={{ backgroundColor: tag.color }}
              >
                <Plus className="w-3 h-3" />
                {tag.name}
              </button>
            ))}
            {tags.filter(t => !isTagAdded(t.id)).length === 0 && !showNewTag && (
              <p className="text-sm text-gray-500">Tüm etiketler ekli</p>
            )}
          </div>

          {/* New Tag Form */}
          {showNewTag ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                className="input flex-1"
                placeholder="Etiket adı..."
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && createTag()}
              />
              <div className="flex gap-1">
                {COLORS.slice(0, 5).map(color => (
                  <button
                    key={color}
                    onClick={() => setNewTagColor(color)}
                    className={`w-6 h-6 rounded-full ${newTagColor === color ? 'ring-2 ring-offset-2 ring-gray-400' : ''}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
              <button onClick={createTag} className="p-2 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 rounded">
                <Check className="w-4 h-4" />
              </button>
              <button onClick={() => setShowNewTag(false)} className="p-2 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowNewTag(true)}
              className="text-sm text-blue-600 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              Yeni etiket oluştur
            </button>
          )}
        </div>
      )}
    </div>
  );
}
