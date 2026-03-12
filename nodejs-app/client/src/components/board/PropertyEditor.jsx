import { useState } from 'react';
import { useBoardStore } from '../../store/boardStore';
import { Plus, X, Trash2, GripVertical } from 'lucide-react';

const PROPERTY_TYPES = [
  { type: 'text', label: 'Metin' },
  { type: 'number', label: 'Sayı' },
  { type: 'select', label: 'Seçim' },
  { type: 'multiSelect', label: 'Çoklu Seçim' },
  { type: 'date', label: 'Tarih' },
  { type: 'dateTime', label: 'Tarih & Saat' },
  { type: 'checkbox', label: 'Onay Kutusu' },
  { type: 'person', label: 'Kişi' },
  { type: 'url', label: 'URL' },
  { type: 'email', label: 'E-posta' },
  { type: 'phone', label: 'Telefon' },
  { type: 'createdTime', label: 'Oluşturulma Zamanı' },
  { type: 'createdBy', label: 'Oluşturan' },
  { type: 'updatedTime', label: 'Güncellenme Zamanı' },
  { type: 'updatedBy', label: 'Güncelleyen' }
];

const COLORS = [
  '#94a3b8', '#3b82f6', '#22c55e', '#ef4444', '#f59e0b',
  '#f97316', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'
];

export default function PropertyEditor({ boardId, property, onClose }) {
  const { createProperty, updateProperty, deleteProperty } = useBoardStore();
  const isNew = !property;

  const [name, setName] = useState(property?.name || '');
  const [type, setType] = useState(property?.type || 'text');
  const [options, setOptions] = useState(() => {
    if (property?.options) {
      try { return JSON.parse(property.options); } catch { return []; }
    }
    return [];
  });

  const needsOptions = type === 'select' || type === 'multiSelect';

  const addOption = () => {
    const id = `opt_${Date.now()}`;
    const color = COLORS[options.length % COLORS.length];
    setOptions([...options, { id, value: '', color }]);
  };

  const updateOption = (index, field, value) => {
    const next = [...options];
    next[index] = { ...next[index], [field]: value };
    setOptions(next);
  };

  const removeOption = (index) => {
    setOptions(options.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    const data = {
      name: name.trim(),
      type,
      ...(needsOptions && { options: options.filter(o => o.value.trim()) })
    };

    if (isNew) {
      await createProperty(boardId, data);
    } else {
      await updateProperty(boardId, property.id, data);
    }
    onClose();
  };

  const handleDelete = async () => {
    if (!property) return;
    if (!confirm('Bu alanı silmek, tüm kartlardaki değerlerini de silecektir. Devam edilsin mi?')) return;
    await deleteProperty(boardId, property.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md mx-4 p-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            {isNew ? 'Yeni Alan Ekle' : 'Alanı Düzenle'}
          </h3>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Alan Adı</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Örn: Durum, Öncelik, Tarih..."
              autoFocus
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tür</label>
            <select
              value={type}
              onChange={e => setType(e.target.value)}
              disabled={!isNew}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-60"
            >
              {PROPERTY_TYPES.map(pt => (
                <option key={pt.type} value={pt.type}>{pt.label}</option>
              ))}
            </select>
          </div>

          {needsOptions && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Seçenekler</label>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {options.map((opt, i) => (
                  <div key={opt.id} className="flex items-center gap-2">
                    <select
                      value={opt.color}
                      onChange={e => updateOption(i, 'color', e.target.value)}
                      className="w-8 h-8 rounded border-0 cursor-pointer p-0"
                      style={{ backgroundColor: opt.color }}
                    >
                      {COLORS.map(c => (
                        <option key={c} value={c} style={{ backgroundColor: c }}>{' '}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={opt.value}
                      onChange={e => updateOption(i, 'value', e.target.value)}
                      placeholder="Seçenek adı..."
                      className="flex-1 px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <button onClick={() => removeOption(i)} className="p-1 text-gray-400 hover:text-red-500">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <button onClick={addOption} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 mt-2">
                <Plus className="w-3 h-3" /> Seçenek Ekle
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between mt-6">
          <div>
            {!isNew && (
              <button onClick={handleDelete} className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700">
                <Trash2 className="w-3.5 h-3.5" /> Alanı Sil
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">İptal</button>
            <button onClick={handleSave} disabled={!name.trim()} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
              {isNew ? 'Ekle' : 'Kaydet'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
