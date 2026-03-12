import { useState } from 'react';
import { X, Upload, FileJson, FileText, Trello, LayoutGrid } from 'lucide-react';
import api from '../../../services/api';

const FORMATS = [
  { id: 'json', label: 'JSON', desc: 'Daha önce dışa aktarılmış JSON dosyası', icon: FileJson, color: 'blue' },
  { id: 'csv', label: 'CSV', desc: 'Virgülle ayrılmış değerler dosyası', icon: FileText, color: 'green' },
  { id: 'trello', label: 'Trello', desc: 'Trello JSON export dosyası', icon: LayoutGrid, color: 'indigo' },
  { id: 'asana', label: 'Asana', desc: 'Asana JSON export dosyası', icon: LayoutGrid, color: 'orange' },
  { id: 'notion', label: 'Notion', desc: 'Notion database JSON export', icon: LayoutGrid, color: 'gray' },
  { id: 'todoist', label: 'Todoist', desc: 'Todoist JSON export dosyası', icon: LayoutGrid, color: 'red' }
];

export default function ImportDialog({ onClose, onImported }) {
  const [format, setFormat] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setFileContent(ev.target.result);
      setError('');
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!fileContent || !format) return;
    setLoading(true);
    setError('');

    try {
      let data = fileContent;
      if (format !== 'csv') {
        try {
          data = JSON.parse(fileContent);
        } catch {
          setError('Geçersiz JSON dosyası');
          setLoading(false);
          return;
        }
      }

      const { data: board } = await api.post('/boards/import', {
        format,
        data,
        title: title.trim() || undefined
      });

      onImported?.(board);
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'İçe aktarma başarısız');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-lg mx-4 max-h-[85vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Upload className="w-4 h-4" /> İçe Aktar
          </h2>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Step 1: Format selection */}
          {!format ? (
            <div className="space-y-2">
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">Kaynak formatı seçin:</p>
              {FORMATS.map(f => {
                const Icon = f.icon;
                return (
                  <button
                    key={f.id}
                    onClick={() => setFormat(f.id)}
                    className="w-full flex items-center gap-3 px-4 py-3 border border-gray-200 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 hover:border-blue-300 transition-all text-left"
                  >
                    <div className={`w-9 h-9 rounded-lg bg-${f.color}-100 dark:bg-${f.color}-900/30 flex items-center justify-center`}>
                      <Icon className={`w-4 h-4 text-${f.color}-600 dark:text-${f.color}-400`} />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-gray-900 dark:text-white">{f.label}</div>
                      <div className="text-xs text-gray-500">{f.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* Step 2: File + title */}
              <div>
                <button
                  onClick={() => { setFormat(null); setFileContent(''); setFileName(''); setError(''); }}
                  className="text-xs text-blue-600 hover:text-blue-700 mb-3"
                >
                  &larr; Format değiştir
                </button>

                <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {FORMATS.find(f => f.id === format)?.label} dosyası seçin:
                </div>

                <label className="block border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl p-6 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 dark:hover:bg-blue-900/10 transition-colors">
                  <input
                    type="file"
                    accept={format === 'csv' ? '.csv' : '.json'}
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  {fileName ? (
                    <p className="text-sm text-blue-600 font-medium">{fileName}</p>
                  ) : (
                    <p className="text-sm text-gray-500">
                      Dosya seçmek için tıklayın
                      <br />
                      <span className="text-xs text-gray-400">{format === 'csv' ? '.csv' : '.json'}</span>
                    </p>
                  )}
                </label>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Pano Başlığı (opsiyonel)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="Otomatik algılanacak..."
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {error && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2 text-sm text-red-600 dark:text-red-400">
                  {error}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {format && (
          <div className="border-t border-gray-200 dark:border-gray-700 p-5 flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
            >
              İptal
            </button>
            <button
              onClick={handleImport}
              disabled={!fileContent || loading}
              className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm font-medium"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              İçe Aktar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
