import { useState } from 'react';
import { useBoardStore } from '../../../store/boardStore';
import { X, Download, FileJson, FileText } from 'lucide-react';
import api from '../../../services/api';

export default function ExportDialog({ onClose }) {
  const { currentBoard } = useBoardStore();
  const [loading, setLoading] = useState(false);

  if (!currentBoard) return null;

  const handleExport = async (format) => {
    setLoading(true);
    try {
      const response = await api.get(`/boards/${currentBoard.id}/export?format=${format}`, {
        responseType: format === 'csv' ? 'text' : 'json'
      });

      const content = format === 'csv' ? response.data : JSON.stringify(response.data, null, 2);
      const mimeType = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
      const ext = format === 'csv' ? 'csv' : 'json';

      const blob = new Blob([format === 'csv' ? '\ufeff' + content : content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentBoard.title.replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u0400-\u04FF]/g, '_')}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      onClose();
    } catch (err) {
      alert(err.response?.data?.error || 'Dışa aktarma başarısız');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-sm mx-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Download className="w-4 h-4" /> Dışa Aktar
          </h2>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
            <strong>{currentBoard.title}</strong> panosunu dışa aktarın.
          </p>

          <button
            onClick={() => handleExport('json')}
            disabled={loading}
            className="w-full flex items-center gap-3 px-4 py-3 border border-gray-200 dark:border-gray-700 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-900/10 hover:border-blue-300 dark:hover:border-blue-700 transition-all disabled:opacity-50"
          >
            <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
              <FileJson className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="text-left">
              <div className="text-sm font-medium text-gray-900 dark:text-white">JSON</div>
              <div className="text-xs text-gray-500">Tam veri: kartlar, alanlar, görünümler, içerikler</div>
            </div>
          </button>

          <button
            onClick={() => handleExport('csv')}
            disabled={loading}
            className="w-full flex items-center gap-3 px-4 py-3 border border-gray-200 dark:border-gray-700 rounded-xl hover:bg-green-50 dark:hover:bg-green-900/10 hover:border-green-300 dark:hover:border-green-700 transition-all disabled:opacity-50"
          >
            <div className="w-10 h-10 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
              <FileText className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
            <div className="text-left">
              <div className="text-sm font-medium text-gray-900 dark:text-white">CSV</div>
              <div className="text-xs text-gray-500">Excel uyumlu tablo formatı</div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
