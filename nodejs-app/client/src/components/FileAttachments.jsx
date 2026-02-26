import { useState, useEffect, useRef } from 'react';
import { Paperclip, Upload, Download, Trash2, File, Image, FileText } from 'lucide-react';
import api from '../services/api';

const FILE_ICONS = {
  'image': Image,
  'application/pdf': FileText,
  'default': File
};

export default function FileAttachments({ taskId }) {
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchAttachments();
  }, [taskId]);

  const fetchAttachments = async () => {
    try {
      const { data } = await api.get(`/attachments/task/${taskId}`);
      setAttachments(data);
    } catch (error) {
      console.error('Attachments fetch error:', error);
    }
  };

  const handleUpload = async (files) => {
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);

        await api.post(`/attachments/task/${taskId}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }
      fetchAttachments();
    } catch (error) {
      alert(error.response?.data?.error || 'Yükleme hatası');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Bu dosyayı silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/attachments/${id}`);
      fetchAttachments();
    } catch (error) {
      alert(error.response?.data?.error || 'Silme hatası');
    }
  };

  const handleDownload = async (id, filename) => {
    try {
      const response = await api.get(`/attachments/download/${id}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      alert('İndirme hatası');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleUpload(e.dataTransfer.files);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const formatSize = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getIcon = (fileType) => {
    if (fileType?.startsWith('image')) return FILE_ICONS['image'];
    if (fileType === 'application/pdf') return FILE_ICONS['application/pdf'];
    return FILE_ICONS['default'];
  };

  return (
    <div className="task-card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold flex items-center gap-2">
          <Paperclip className="w-5 h-5" />
          Dosya Ekleri
        </h3>
        <span className="text-sm text-gray-500">{attachments.length} dosya</span>
      </div>

      {/* Upload Area */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors mb-4 ${
          dragOver 
            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
            : 'border-gray-300 dark:border-gray-600 hover:border-blue-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => handleUpload(e.target.files)}
        />
        <Upload className={`w-8 h-8 mx-auto mb-2 ${dragOver ? 'text-blue-500' : 'text-gray-400'}`} />
        <p className="text-sm text-gray-500">
          {uploading ? 'Yükleniyor...' : 'Dosya sürükleyin veya tıklayın'}
        </p>
        <p className="text-xs text-gray-400 mt-1">Max 10MB • PDF, DOC, XLS, PNG, JPG, ZIP, SQL, CSV, JSON, XML, RAR, 7Z</p>
      </div>

      {/* Attachments List */}
      <div className="space-y-2">
        {attachments.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">Henüz dosya eklenmemiş</p>
        ) : (
          attachments.map(attachment => {
            const Icon = getIcon(attachment.fileType);
            return (
              <div 
                key={attachment.id} 
                className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg group"
              >
                <div className="p-2 bg-gray-200 dark:bg-gray-600 rounded">
                  <Icon className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{attachment.filename}</p>
                  <p className="text-xs text-gray-500">
                    {formatSize(attachment.fileSize)} • {new Date(attachment.uploadedAt).toLocaleDateString('tr-TR')}
                  </p>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => handleDownload(attachment.id, attachment.filename)}
                    className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(attachment.id)}
                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
