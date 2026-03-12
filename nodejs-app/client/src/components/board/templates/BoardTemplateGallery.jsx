import { useState, useEffect } from 'react';
import { useBoardStore } from '../../../store/boardStore';
import { X, LayoutGrid, Plus } from 'lucide-react';

export default function BoardTemplateGallery({ onClose, onCreated }) {
  const { templates, fetchTemplates, createFromTemplate } = useBoardStore();
  const [loading, setLoading] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [title, setTitle] = useState('');

  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  const handleCreate = async () => {
    if (!selectedTemplate) return;
    setLoading(true);
    try {
      const board = await createFromTemplate(selectedTemplate.id, {
        title: title.trim() || selectedTemplate.title
      });
      onCreated?.(board);
      onClose();
    } catch { /* */ }
    setLoading(false);
  };

  const getTemplateProps = (template) => {
    return (template.properties || []).map(p => ({
      name: p.name,
      type: p.type,
      optionCount: p.options ? (() => { try { return JSON.parse(p.options).length; } catch { return 0; } })() : 0
    }));
  };

  const getTemplateViews = (template) => {
    return (template.views || []).map(v => v.type);
  };

  const viewLabels = { board: 'Board', table: 'Tablo', gallery: 'Galeri', calendar: 'Takvim', list: 'Liste' };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-3xl mx-4 max-h-[85vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Şablondan Pano Oluştur</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Hazır şablonlardan birini seçerek hızlıca başlayın</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Templates grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {templates.length === 0 ? (
            <div className="text-center py-12">
              <LayoutGrid className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
              <p className="text-gray-500">Henüz şablon bulunmuyor</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {templates.map(template => {
                const isSelected = selectedTemplate?.id === template.id;
                const props = getTemplateProps(template);
                const views = getTemplateViews(template);

                return (
                  <div
                    key={template.id}
                    onClick={() => { setSelectedTemplate(template); setTitle(''); }}
                    className={`border-2 rounded-xl p-4 cursor-pointer transition-all ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                        : 'border-gray-200 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-600 hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-2xl">{template.icon || '📋'}</span>
                      <div>
                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{template.title}</h3>
                        {template.description && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">{template.description}</p>
                        )}
                      </div>
                    </div>

                    {/* Properties preview */}
                    <div className="flex flex-wrap gap-1 mt-2">
                      {props.map((p, i) => (
                        <span key={i} className="text-[10px] px-1.5 py-0.5 bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 rounded">
                          {p.name}
                        </span>
                      ))}
                    </div>

                    {/* Views preview */}
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-[10px] text-gray-400">Görünümler:</span>
                      {views.map((v, i) => (
                        <span key={i} className="text-[10px] px-1.5 py-0.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded">
                          {viewLabels[v] || v}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer with create */}
        {selectedTemplate && (
          <div className="border-t border-gray-200 dark:border-gray-700 p-5">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder={selectedTemplate.title}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <button
                onClick={handleCreate}
                disabled={loading}
                className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm font-medium"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                Oluştur
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
