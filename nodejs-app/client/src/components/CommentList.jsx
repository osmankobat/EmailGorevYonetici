import { useState } from 'react';
import api from '../services/api';

export default function CommentList({ comments, currentUserId, onCommentUpdated, onCommentDeleted }) {
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');

  const formatDate = (date) => {
    const d = new Date(date);
    const now = new Date();
    const diff = now - d;

    if (diff < 60000) return 'Az önce';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} dakika önce`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} saat önce`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)} gün önce`;

    return d.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'short',
      year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
    });
  };

  const startEdit = (comment) => {
    setEditingId(comment.id);
    setEditContent(comment.content);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditContent('');
  };

  const saveEdit = async (commentId) => {
    if (!editContent.trim()) return;

    try {
      const response = await api.put(`/comments/${commentId}`, {
        content: editContent.trim()
      });
      onCommentUpdated?.(response.data);
      cancelEdit();
    } catch (error) {
      console.error('Yorum güncellenirken hata:', error);
      alert('Yorum güncellenemedi');
    }
  };

  const deleteComment = async (commentId) => {
    if (!confirm('Bu yorumu silmek istediğinizden emin misiniz?')) return;

    try {
      await api.delete(`/comments/${commentId}`);
      onCommentDeleted?.(commentId);
    } catch (error) {
      console.error('Yorum silinirken hata:', error);
      alert('Yorum silinemedi');
    }
  };

  // Highlight mentions in content
  const renderContent = (content) => {
    const parts = content.split(/(@\w+)/g);
    return parts.map((part, i) => {
      if (part.startsWith('@')) {
        return (
          <span key={i} className="text-blue-600 dark:text-blue-400 font-medium">
            {part}
          </span>
        );
      }
      return part;
    });
  };

  if (!comments || comments.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500 dark:text-gray-400">
        Henüz yorum yok. İlk yorumu siz yapın!
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {comments.map(comment => (
        <div
          key={comment.id}
          className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4"
        >
          <div className="flex items-start gap-3">
            {/* Avatar */}
            <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center
                            text-white font-medium flex-shrink-0">
              {comment.user?.username?.[0]?.toUpperCase() || 'U'}
            </div>

            <div className="flex-1 min-w-0">
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-900 dark:text-white">
                    {comment.user?.fullName || comment.user?.username || 'Kullanıcı'}
                  </span>
                  <span className="text-sm text-gray-500">
                    {formatDate(comment.createdAt)}
                  </span>
                  {comment.updatedAt !== comment.createdAt && (
                    <span className="text-xs text-gray-400">(düzenlendi)</span>
                  )}
                </div>

                {/* Actions */}
                {comment.userId === currentUserId && editingId !== comment.id && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => startEdit(comment)}
                      className="p-1 text-gray-400 hover:text-blue-600 rounded"
                      title="Düzenle"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => deleteComment(comment.id)}
                      className="p-1 text-gray-400 hover:text-red-600 rounded"
                      title="Sil"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>

              {/* Content */}
              {editingId === comment.id ? (
                <div className="mt-2">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                               bg-white dark:bg-gray-700 text-gray-900 dark:text-white
                               focus:ring-2 focus:ring-blue-500"
                    rows={3}
                  />
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={() => saveEdit(comment.id)}
                      className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                    >
                      Kaydet
                    </button>
                    <button
                      onClick={cancelEdit}
                      className="px-3 py-1 bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200
                                 rounded text-sm hover:bg-gray-300 dark:hover:bg-gray-500"
                    >
                      İptal
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                  {renderContent(comment.content)}
                </p>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
