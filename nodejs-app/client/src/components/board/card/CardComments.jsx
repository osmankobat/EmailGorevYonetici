import { useState, useEffect } from 'react';
import { MessageCircle, Send, Pencil, Trash2, X } from 'lucide-react';
import api from '../../../services/api';
import { useAuthStore } from '../../../store/authStore';

export default function CardComments({ boardId, cardId, readOnly = false }) {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [loading, setLoading] = useState(true);
  const { user } = useAuthStore();

  useEffect(() => {
    loadComments();
  }, [cardId]);

  const loadComments = async () => {
    try {
      const { data } = await api.get(`/boards/${boardId}/cards/${cardId}/comments`);
      setComments(data);
    } catch (err) {
      console.error('Error loading comments:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      const { data } = await api.post(`/boards/${boardId}/cards/${cardId}/comments`, {
        content: newComment.trim()
      });
      setComments(prev => [...prev, data]);
      setNewComment('');
    } catch (err) {
      console.error('Error creating comment:', err);
    }
  };

  const handleUpdate = async (commentId) => {
    if (!editContent.trim()) return;
    try {
      const { data } = await api.put(`/boards/${boardId}/cards/${cardId}/comments/${commentId}`, {
        content: editContent.trim()
      });
      setComments(prev => prev.map(c => c.id === commentId ? data : c));
      setEditingId(null);
      setEditContent('');
    } catch (err) {
      console.error('Error updating comment:', err);
    }
  };

  const handleDelete = async (commentId) => {
    if (!confirm('Bu yorumu silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/boards/${boardId}/cards/${cardId}/comments/${commentId}`);
      setComments(prev => prev.filter(c => c.id !== commentId));
    } catch (err) {
      console.error('Error deleting comment:', err);
    }
  };

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  if (loading) return <div className="text-sm text-gray-400 animate-pulse">Yorumlar yükleniyor...</div>;

  return (
    <div className="mt-4 border-t border-gray-200 dark:border-gray-700 pt-4">
      <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2 mb-3">
        <MessageCircle size={16} />
        Yorumlar ({comments.length})
      </h4>

      {/* Comments list */}
      <div className="space-y-3 max-h-64 overflow-y-auto">
        {comments.map(comment => (
          <div key={comment.id} className="flex gap-2">
            <div className="w-7 h-7 rounded-full bg-blue-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0">
              {(comment.user?.fullName || comment.user?.username || '?')[0].toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-gray-800 dark:text-gray-200">
                  {comment.user?.fullName || comment.user?.username}
                </span>
                <span className="text-xs text-gray-400">{formatDate(comment.createdAt)}</span>
                {comment.userId === user?.id && !readOnly && (
                  <div className="flex gap-1 ml-auto">
                    <button onClick={() => { setEditingId(comment.id); setEditContent(comment.content); }}
                      className="text-gray-400 hover:text-blue-500 p-0.5"><Pencil size={12} /></button>
                    <button onClick={() => handleDelete(comment.id)}
                      className="text-gray-400 hover:text-red-500 p-0.5"><Trash2 size={12} /></button>
                  </div>
                )}
              </div>
              {editingId === comment.id ? (
                <div className="mt-1 flex gap-1">
                  <input value={editContent} onChange={e => setEditContent(e.target.value)}
                    className="flex-1 text-sm px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                    onKeyDown={e => e.key === 'Enter' && handleUpdate(comment.id)} />
                  <button onClick={() => handleUpdate(comment.id)}
                    className="text-blue-500 hover:text-blue-600 p-1"><Send size={14} /></button>
                  <button onClick={() => setEditingId(null)}
                    className="text-gray-400 hover:text-gray-600 p-1"><X size={14} /></button>
                </div>
              ) : (
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5 break-words">{comment.content}</p>
              )}
            </div>
          </div>
        ))}
        {comments.length === 0 && (
          <p className="text-xs text-gray-400 italic">Henüz yorum yok</p>
        )}
      </div>

      {/* New comment form */}
      {!readOnly && (
        <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
          <input
            value={newComment}
            onChange={e => setNewComment(e.target.value)}
            placeholder="Yorum yaz..."
            className="flex-1 text-sm px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <button type="submit" disabled={!newComment.trim()}
            className="px-3 py-1.5 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed">
            <Send size={14} />
          </button>
        </form>
      )}
    </div>
  );
}
