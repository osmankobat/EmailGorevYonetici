import { useState, useRef, useEffect } from 'react';
import api from '../services/api';

export default function CommentForm({ taskId, onCommentAdded, users = [] }) {
  const [content, setContent] = useState('');
  const [mentions, setMentions] = useState([]);
  const [showMentionList, setShowMentionList] = useState(false);
  const [mentionSearch, setMentionSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const textareaRef = useRef(null);

  const filteredUsers = users.filter(u =>
    u.username?.toLowerCase().includes(mentionSearch.toLowerCase()) ||
    u.fullName?.toLowerCase().includes(mentionSearch.toLowerCase())
  );

  const handleInput = (e) => {
    const value = e.target.value;
    setContent(value);

    // Check for @ mention trigger
    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = value.substring(0, cursorPos);
    const mentionMatch = textBeforeCursor.match(/@(\w*)$/);

    if (mentionMatch) {
      setMentionSearch(mentionMatch[1]);
      setShowMentionList(true);
    } else {
      setShowMentionList(false);
    }
  };

  const insertMention = (user) => {
    const cursorPos = textareaRef.current.selectionStart;
    const textBeforeCursor = content.substring(0, cursorPos);
    const textAfterCursor = content.substring(cursorPos);
    const mentionStart = textBeforeCursor.lastIndexOf('@');

    const newContent =
      textBeforeCursor.substring(0, mentionStart) +
      `@${user.username} ` +
      textAfterCursor;

    setContent(newContent);
    setMentions([...mentions, user.id]);
    setShowMentionList(false);

    // Focus back on textarea
    setTimeout(() => {
      textareaRef.current.focus();
    }, 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;

    setLoading(true);
    try {
      const response = await api.post(`/tasks/${taskId}/comments`, {
        content: content.trim(),
        mentions: [...new Set(mentions)]
      });

      setContent('');
      setMentions([]);
      onCommentAdded?.(response.data);
    } catch (error) {
      console.error('Yorum eklenirken hata:', error);
      alert('Yorum eklenemedi');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="relative">
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={handleInput}
          placeholder="Yorum yazın... (@kullanıcı ile etiketleyebilirsiniz)"
          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                     bg-white dark:bg-gray-800 text-gray-900 dark:text-white
                     focus:ring-2 focus:ring-blue-500 focus:border-transparent
                     resize-none min-h-[80px]"
          disabled={loading}
        />

        {/* Mention dropdown */}
        {showMentionList && filteredUsers.length > 0 && (
          <div className="absolute bottom-full left-0 mb-1 w-64 max-h-48 overflow-y-auto
                          bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700
                          rounded-lg shadow-lg z-10">
            {filteredUsers.slice(0, 5).map(user => (
              <button
                key={user.id}
                type="button"
                onClick={() => insertMention(user)}
                className="w-full px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700
                           flex items-center gap-2"
              >
                <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center
                                text-white text-sm font-medium">
                  {user.username?.[0]?.toUpperCase() || 'U'}
                </div>
                <div>
                  <div className="text-sm font-medium text-gray-900 dark:text-white">
                    {user.fullName || user.username}
                  </div>
                  <div className="text-xs text-gray-500">@{user.username}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-between items-center mt-2">
        <div className="text-xs text-gray-500">
          {mentions.length > 0 && `${mentions.length} kişi etiketlendi`}
        </div>
        <button
          type="submit"
          disabled={loading || !content.trim()}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700
                     disabled:opacity-50 disabled:cursor-not-allowed
                     flex items-center gap-2"
        >
          {loading ? (
            <>
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Gönderiliyor...
            </>
          ) : (
            'Gönder'
          )}
        </button>
      </div>
    </form>
  );
}
