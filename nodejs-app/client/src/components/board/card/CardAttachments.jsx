import { useState, useEffect, useRef } from 'react';
import { Paperclip, Upload, Trash2, FileText, Image, File } from 'lucide-react';
import api from '../../../services/api';

function getFileIcon(fileType) {
  if (!fileType) return File;
  if (fileType.startsWith('image/')) return Image;
  if (fileType.includes('pdf') || fileType.includes('text') || fileType.includes('document')) return FileText;
  return File;
}

function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CardAttachments({ boardId, cardId, readOnly = false }) {
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    loadAttachments();
  }, [cardId]);

  const loadAttachments = async () => {
    try {
      const { data } = await api.get(`/boards/${boardId}/cards/${cardId}/attachments`);
      setAttachments(data);
    } catch (err) {
      console.error('Error loading attachments:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post(`/boards/${boardId}/cards/${cardId}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setAttachments(prev => [data, ...prev]);
    } catch (err) {
      console.error('Error uploading attachment:', err);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDelete = async (attachmentId) => {
    if (!confirm('Bu dosyayı silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/boards/${boardId}/cards/${cardId}/attachments/${attachmentId}`);
      setAttachments(prev => prev.filter(a => a.id !== attachmentId));
    } catch (err) {
      console.error('Error deleting attachment:', err);
    }
  };

  const apiBase = api.defaults.baseURL?.replace('/api', '') || '';

  if (loading) return <div className="text-sm text-gray-400 animate-pulse">Dosyalar yükleniyor...</div>;

  return (
    <div className="mt-4 border-t border-gray-200 dark:border-gray-700 pt-4">
      <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2 mb-3">
        <Paperclip size={16} />
        Dosyalar ({attachments.length})
      </h4>

      {/* File list */}
      <div className="space-y-2 max-h-48 overflow-y-auto">
        {attachments.map(att => {
          const Icon = getFileIcon(att.fileType);
          return (
            <div key={att.id} className="flex items-center gap-2 p-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
              <Icon size={16} className="text-gray-500 flex-shrink-0" />
              <a href={`${apiBase}${att.filePath}`} target="_blank" rel="noopener noreferrer"
                className="flex-1 text-sm text-blue-600 dark:text-blue-400 hover:underline truncate">
                {att.filename}
              </a>
              <span className="text-xs text-gray-400 flex-shrink-0">{formatSize(att.fileSize)}</span>
              {!readOnly && (
                <button onClick={() => handleDelete(att.id)}
                  className="text-gray-400 hover:text-red-500 p-1 flex-shrink-0">
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          );
        })}
        {attachments.length === 0 && (
          <p className="text-xs text-gray-400 italic">Henüz dosya yok</p>
        )}
      </div>

      {/* Upload button */}
      {!readOnly && (
        <div className="mt-3">
          <input ref={fileRef} type="file" onChange={handleUpload} className="hidden" />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg border border-dashed border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:border-blue-400 hover:text-blue-500 transition disabled:opacity-50"
          >
            <Upload size={14} />
            {uploading ? 'Yükleniyor...' : 'Dosya Ekle'}
          </button>
        </div>
      )}
    </div>
  );
}
