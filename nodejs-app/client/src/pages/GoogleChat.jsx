import React, { useState, useEffect, useRef } from 'react';
import axios from '../services/api';
import {
  MessageSquare,
  RefreshCw,
  Users,
  User,
  CheckCircle,
  Loader2,
  ExternalLink,
  Plus,
  ChevronLeft,
  ChevronRight,
  Send,
  Paperclip,
  Smile,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  File,
  X,
  Download,
  Eye
} from 'lucide-react';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import data from '@emoji-mart/data';
import Picker from '@emoji-mart/react';

export default function GoogleChat() {
  // Data state
  const [spaces, setSpaces] = useState([]);
  const [selectedSpace, setSelectedSpace] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 0 });

  // UI state
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [creatingTask, setCreatingTask] = useState(null);

  // Composer state
  const [inputText, setInputText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const [reactionTarget, setReactionTarget] = useState(null); // messageId for reaction picker
  const [dragActive, setDragActive] = useState(false);
  const [selectedImagePreview, setSelectedImagePreview] = useState(null);
  const [previewImageUrl, setPreviewImageUrl] = useState(null);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    checkStatus();
  }, []);

  useEffect(() => {
    if (selectedSpace) {
      loadMessages(selectedSpace.id, 1);
    }
  }, [selectedSpace]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (messagesEndRef.current && !messagesLoading) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, messagesLoading]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [inputText]);

  useEffect(() => {
    if (!selectedFile) {
      setSelectedImagePreview(null);
      return;
    }

    if (selectedFile.type?.startsWith('image/')) {
      const objectUrl = URL.createObjectURL(selectedFile);
      setSelectedImagePreview(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }

    setSelectedImagePreview(null);
  }, [selectedFile]);

  const checkStatus = async () => {
    try {
      const response = await axios.get('/google-chat/status');
      setConnected(response.data.connected);
      if (response.data.connected) {
        loadSpaces();
      }
    } catch (error) {
      console.error('Status check error:', error);
    } finally {
      setLoading(false);
    }
  };

  const connectChat = async () => {
    try {
      setConnecting(true);
      const response = await axios.get('/google-chat/auth-url');
      window.location.href = response.data.url;
    } catch (error) {
      console.error('Auth URL error:', error);
      alert('Bağlantı başlatılamadı: ' + (error.response?.data?.error || error.message));
      setConnecting(false);
    }
  };

  const loadSpaces = async () => {
    try {
      const response = await axios.get('/google-chat/spaces');
      setSpaces(response.data);
      if (response.data.length > 0 && !selectedSpace) {
        selectSpace(response.data[0]);
      }
    } catch (error) {
      console.error('Error loading spaces:', error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        setConnected(false);
      }
    }
  };

  const selectSpace = (space) => {
    setSelectedSpace(space);
    setMessages([]);
    setPagination({ page: 1, limit: 50, total: 0, totalPages: 0 });
    // Reset composer
    setInputText('');
    setSelectedFile(null);
    setShowEmojiPicker(false);

    // Mark as read
    if (space.unreadCount > 0) {
      axios.post(`/google-chat/spaces/${space.id}/mark-read`).catch(() => {});
      // Update local state immediately
      setSpaces(prev => prev.map(s =>
        s.id === space.id ? { ...s, unreadCount: 0, lastReadAt: new Date().toISOString() } : s
      ));
    }
  };

  const loadMessages = async (spaceId, page) => {
    try {
      setMessagesLoading(true);
      const response = await axios.get(`/google-chat/spaces/${spaceId}/messages`, {
        params: { page, limit: 50 }
      });

      setMessages(response.data.messages.reverse()); // Show oldest at top, newest at bottom
      setPagination(response.data.pagination);
    } catch (error) {
      console.error('Error loading messages:', error);
      if (error.response?.status === 401) {
        setConnected(false);
        setSelectedSpace(null);
      }
    } finally {
      setMessagesLoading(false);
    }
  };

  const syncAll = async () => {
    try {
      setSyncing(true);
      await axios.post('/google-chat/sync');
      
      // Sync arka planda çalışıyor, kısa bir bekleme sonrası space'leri yenile
      await new Promise(resolve => setTimeout(resolve, 3000));
      await loadSpaces();
      
      if (selectedSpace) {
        await loadMessages(selectedSpace.id, 1);
      }

      // İkinci bir yenileme daha yap (arka plan sync tamamlanmış olabilir)
      setTimeout(async () => {
        try {
          await loadSpaces();
          if (selectedSpace) {
            await loadMessages(selectedSpace.id, 1);
          }
        } catch {}
      }, 10000);
    } catch (error) {
      console.error('Sync error:', error);
      alert('Eşitleme hatası: ' + (error.response?.data?.error || error.message));
    } finally {
      setSyncing(false);
    }
  };

  const createTaskFromMessage = async (messageId) => {
    try {
      setCreatingTask(messageId);
      await axios.post(`/google-chat/messages/${messageId}/create-task`);

      // Update message state locally to show "Task Created" badge
      setMessages(prev => prev.map(msg =>
        msg.id === messageId ? { ...msg, taskCreated: true } : msg
      ));

      alert('Görev başarıyla oluşturuldu!');
    } catch (error) {
      console.error('Task creation error:', error);
      alert('Görev oluşturulamadı: ' + (error.response?.data?.error || error.message));
    } finally {
      setCreatingTask(null);
    }
  };

  const handleSendMessage = async () => {
    if ((!inputText.trim() && !selectedFile) || !selectedSpace || sending) return;

    try {
      setSending(true);
      const formData = new FormData();

      if (inputText.trim()) {
        formData.append('text', inputText.trim());
      }

      // Thread ID mantığı eklenebilir (şu an düz mesaj)
      // formData.append('threadId', ...);

      let response;
      if (selectedFile) {
        formData.append('file', selectedFile);
        response = await axios.post(`/google-chat/spaces/${selectedSpace.id}/send-with-file`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        response = await axios.post(`/google-chat/spaces/${selectedSpace.id}/send`, {
          text: inputText.trim()
        });
      }

      // Add new message to list locally
      if (response.data.message) {
        setMessages(prev => [...prev, response.data.message]);
      }

      // Reset composer
      setInputText('');
      setSelectedFile(null);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }

    } catch (error) {
      console.error('Send error:', error);
      alert('Mesaj gönderilemedi: ' + (error.response?.data?.error || error.message));
    } finally {
      setSending(false);
    }
  };

  const selectFile = (file) => {
    if (!file) return;

    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      alert('Dosya boyutu 10MB limitini asamaz.');
      return;
    }

    setSelectedFile(file);
    setDragActive(false);
  };

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
      selectFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();

    const droppedFile = e.dataTransfer?.files?.[0];
    selectFile(droppedFile);
  };

  // Clipboard paste handler for images
  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) {
          // Create a named file from the blob
          const namedFile = new File([file], `yapistirilan-${Date.now()}.png`, { type: file.type });
          selectFile(namedFile);
        }
        return;
      }
    }
  };

  const handleEmojiSelect = async (emoji) => {
    if (reactionTarget) {
      // Add reaction to message
      try {
        const response = await axios.post(`/google-chat/messages/${reactionTarget}/react`, {
          emoji: emoji.native
        });

        // Update message reactions locally
        setMessages(prev => prev.map(msg => {
          if (msg.id === reactionTarget) {
            return { ...msg, reactions: JSON.stringify(response.data.reactions) };
          }
          return msg;
        }));
      } catch (error) {
        console.error('Reaction error:', error);
        alert('Tepki eklenemedi: ' + (error.response?.data?.error || error.message));
      } finally {
        setReactionTarget(null);
        setShowEmojiPicker(false);
      }
    } else {
      // Add emoji to text input
      setInputText(prev => prev + emoji.native);
    }
  };

  const handleReactionClick = async (messageId, emoji, isReactedByMe) => {
    try {
      if (isReactedByMe) {
        // Remove reaction
        const response = await axios.delete(`/google-chat/messages/${messageId}/react`, {
          data: { emoji }
        });

        setMessages(prev => prev.map(msg => {
          if (msg.id === messageId) {
            return { ...msg, reactions: JSON.stringify(response.data.reactions) };
          }
          return msg;
        }));
      } else {
        // Add reaction (same emoji, new user)
        const response = await axios.post(`/google-chat/messages/${messageId}/react`, {
          emoji
        });

        setMessages(prev => prev.map(msg => {
          if (msg.id === messageId) {
            return { ...msg, reactions: JSON.stringify(response.data.reactions) };
          }
          return msg;
        }));
      }
    } catch (error) {
      console.error('Reaction toggle error:', error);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const isToday = date.getDate() === now.getDate() &&
                    date.getMonth() === now.getMonth() &&
                    date.getFullYear() === now.getFullYear();

    if (isToday) {
      return format(date, 'HH:mm', { locale: tr });
    }
    return format(date, 'd MMM HH:mm', { locale: tr });
  };

  const formatRelativeTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now - date;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHour = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return 'Simdi';
    if (diffMin < 60) return `${diffMin}dk`;
    if (diffHour < 24) return `${diffHour}sa`;
    if (diffDay < 7) {
      const dayNames = ['Pazar', 'Pazartesi', 'Sali', 'Carsamba', 'Persembe', 'Cuma', 'Cumartesi'];
      return dayNames[date.getDay()];
    }
    return format(date, 'd MMM', { locale: tr });
  };

  const getFileIcon = (contentType, fileName) => {
    const ext = fileName?.split('.').pop()?.toLowerCase();

    if (contentType?.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
      return <ImageIcon size={20} className="text-purple-600" />;
    }
    if (contentType?.includes('pdf') || ext === 'pdf') {
      return <FileText size={20} className="text-red-600" />;
    }
    if (contentType?.includes('spreadsheet') || contentType?.includes('excel') || ['xls', 'xlsx', 'csv'].includes(ext)) {
      return <FileSpreadsheet size={20} className="text-green-600" />;
    }
    if (contentType?.includes('word') || contentType?.includes('document') || ['doc', 'docx'].includes(ext)) {
      return <FileText size={20} className="text-blue-600" />;
    }
    return <File size={20} className="text-gray-600" />;
  };

  const getProxyUrl = (att) => {
    if (att.resourceName) {
      return `/api/google-chat/attachment-proxy?resourceName=${encodeURIComponent(att.resourceName)}`;
    }
    if (att.downloadUrl) {
      return `/api/google-chat/attachment-proxy?url=${encodeURIComponent(att.downloadUrl)}`;
    }
    return null;
  };

  const getProxyThumbUrl = (att) => {
    if (att.thumbnailUrl) {
      return `/api/google-chat/attachment-proxy?url=${encodeURIComponent(att.thumbnailUrl)}`;
    }
    return getProxyUrl(att);
  };

  const renderAttachments = (attachmentsJson) => {
    if (!attachmentsJson) return null;
    let attachments = [];
    try {
      attachments = JSON.parse(attachmentsJson);
    } catch {
      return null;
    }

    if (!Array.isArray(attachments) || attachments.length === 0) return null;

    return (
      <div className="flex flex-wrap gap-2 mt-2">
        {attachments.map((att, index) => {
          const proxyUrl = getProxyUrl(att);
          const thumbUrl = getProxyThumbUrl(att);
          const isImage = att.contentType?.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(att.name || '');

          return (
            <div key={index} className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg max-w-sm">
              {isImage && thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt={att.name}
                  className="w-16 h-16 object-cover rounded cursor-pointer hover:opacity-80 transition-opacity"
                  onClick={() => setPreviewImageUrl(proxyUrl || thumbUrl)}
                />
              ) : (
                <div className="p-2 bg-white dark:bg-gray-700 rounded shadow-sm">
                  {getFileIcon(att.contentType, att.name)}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200 truncate">{att.name}</p>
                <div className="flex items-center gap-2 mt-1">
                  {isImage && proxyUrl && (
                    <button
                      onClick={() => setPreviewImageUrl(proxyUrl)}
                      className="text-xs text-purple-600 hover:underline flex items-center gap-1"
                    >
                      <Eye size={12} /> Önizle
                    </button>
                  )}
                  {proxyUrl && (
                    <a
                      href={proxyUrl}
                      target="_blank"
                      rel="noreferrer"
                      download={att.name}
                      className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <Download size={12} /> İndir
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderReactions = (message) => {
    if (!message.reactions) return null;
    let reactions = [];
    try {
      reactions = JSON.parse(message.reactions);
    } catch {
      return null;
    }

    if (!Array.isArray(reactions) || reactions.length === 0) return null;

    return (
      <div className="flex flex-wrap gap-1 mt-1">
        {reactions.map((r, i) => {
          const isReactedByMe = r.userNames?.includes('Ben') || false; // Backend 'Ben' olarak kaydediyor
          return (
            <button
              key={i}
              onClick={() => handleReactionClick(message.id, r.emoji, isReactedByMe)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${
                isReactedByMe
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
              }`}
            >
              <span>{r.emoji}</span>
              {r.count > 0 && <span>{r.count}</span>}
            </button>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin text-blue-500" size={32} />
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mb-4">
          <MessageSquare className="text-blue-600" size={32} />
        </div>
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Google Chat Bağlantısı</h2>
        <p className="text-gray-600 mb-6 max-w-md">
          Mesajlarınızı okumak, yanıtlamak ve görevlere dönüştürmek için Google Chat hesabınızı bağlayın.
          <br/><span className="text-xs text-gray-500 mt-2 block">(Mesaj gönderme ve dosya yükleme izinleri gerektirir)</span>
        </p>
        <button
          onClick={connectChat}
          disabled={connecting}
          className="flex items-center px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {connecting ? <Loader2 className="animate-spin mr-2" size={20} /> : <ExternalLink className="mr-2" size={20} />}
          Google Chat Bağla
        </button>
      </div>
    );
  }

  // Group spaces
  const chatRequests = spaces.filter(s => s.spaceType === 'DM' && s.hasReplied === false && s._count?.messages > 0);
  const dms = spaces.filter(s => s.spaceType === 'DM' && (s.hasReplied !== false || s._count?.messages === 0));
  const rooms = spaces.filter(s => s.spaceType !== 'DM');

  return (
    <div className="flex h-[calc(100vh-6rem)] bg-white dark:bg-gray-900 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Sidebar - Space List */}
      <div className="w-80 border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex flex-col">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex justify-between items-center sticky top-0">
          <h2 className="font-semibold text-gray-800 dark:text-gray-100">Sohbetler</h2>
          <button
            onClick={syncAll}
            disabled={syncing}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
            title="Eşitle"
          >
            <RefreshCw size={18} className={`text-gray-600 dark:text-gray-300 ${syncing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {/* Direct Messages */}
          {dms.length > 0 && (
            <div>
              <div className="px-3 py-1 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                Direkt Mesajlar
              </div>
              <div className="space-y-0.5">
                {dms.map(space => {
                  const hasUnread = space.unreadCount > 0;
                  return (
                    <button
                      key={space.id}
                      onClick={() => selectSpace(space)}
                      className={`w-full flex items-start px-3 py-2.5 rounded-lg text-left transition-colors ${
                        selectedSpace?.id === space.id
                          ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200'
                          : 'hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200'
                      }`}
                    >
                      <div className="relative mr-3 flex-shrink-0 mt-0.5">
                        {space.avatarUrl ? (
                          <img src={space.avatarUrl} alt="" className="w-10 h-10 rounded-full" />
                        ) : (
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-medium ${hasUnread ? 'bg-blue-600' : 'bg-blue-500'}`}>
                            {space.displayName?.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className={`truncate text-sm ${hasUnread ? 'font-bold text-gray-900 dark:text-white' : 'font-medium'}`}>
                            {space.displayName}
                          </span>
                          {space.lastMessageAt && (
                            <span className={`ml-2 text-xs flex-shrink-0 ${hasUnread ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-gray-400 dark:text-gray-500'}`}>
                              {formatRelativeTime(space.lastMessageAt)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-0.5">
                          <p className={`text-xs truncate ${hasUnread ? 'text-gray-700 dark:text-gray-300 font-medium' : 'text-gray-400 dark:text-gray-500'}`}>
                            {space.lastMessageText
                              ? `${space.lastMessageSender ? space.lastMessageSender.split(' ')[0] + ': ' : ''}${space.lastMessageText}`
                              : '\u00A0'}
                          </p>
                          {hasUnread && (
                            <span className="ml-2 flex-shrink-0 min-w-[20px] h-5 px-1.5 bg-blue-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                              {space.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rooms/Groups */}
          {rooms.length > 0 && (
            <div>
              <div className="px-3 py-1 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                Gruplar
              </div>
              <div className="space-y-0.5">
                {rooms.map(space => {
                  const hasUnread = space.unreadCount > 0;
                  return (
                    <button
                      key={space.id}
                      onClick={() => selectSpace(space)}
                      className={`w-full flex items-start px-3 py-2.5 rounded-lg text-left transition-colors ${
                        selectedSpace?.id === space.id
                          ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200'
                          : 'hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200'
                      }`}
                    >
                      <div className="mr-3 flex-shrink-0 mt-0.5">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${hasUnread ? 'bg-green-600' : 'bg-gray-400 dark:bg-gray-600'}`}>
                          <Users size={18} className="text-white" />
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className={`truncate text-sm ${hasUnread ? 'font-bold text-gray-900 dark:text-white' : 'font-medium'}`}>
                            {space.displayName}
                          </span>
                          {space.lastMessageAt && (
                            <span className={`ml-2 text-xs flex-shrink-0 ${hasUnread ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-gray-400 dark:text-gray-500'}`}>
                              {formatRelativeTime(space.lastMessageAt)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-0.5">
                          <p className={`text-xs truncate ${hasUnread ? 'text-gray-700 dark:text-gray-300 font-medium' : 'text-gray-400 dark:text-gray-500'}`}>
                            {space.lastMessageText
                              ? `${space.lastMessageSender ? space.lastMessageSender.split(' ')[0] + ': ' : ''}${space.lastMessageText}`
                              : '\u00A0'}
                          </p>
                          {hasUnread && (
                            <span className="ml-2 flex-shrink-0 min-w-[20px] h-5 px-1.5 bg-blue-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                              {space.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Chat Requests - Unanswered conversations */}
          {chatRequests.length > 0 && (
            <div>
              <div className="px-3 py-1 text-xs font-semibold text-orange-500 dark:text-orange-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                <MessageSquare size={12} />
                Sohbet Istekleri
                <span className="ml-auto bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-300 text-xs px-1.5 py-0.5 rounded-full">
                  {chatRequests.length}
                </span>
              </div>
              <div className="space-y-0.5">
                {chatRequests.map(space => {
                  const hasUnread = space.unreadCount > 0;
                  return (
                    <button
                      key={space.id}
                      onClick={() => selectSpace(space)}
                      className={`w-full flex items-start px-3 py-2.5 rounded-lg text-left transition-colors ${
                        selectedSpace?.id === space.id
                          ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-800 dark:text-orange-200'
                          : 'hover:bg-orange-50 dark:hover:bg-orange-900/20 text-gray-700 dark:text-gray-200'
                      }`}
                    >
                      <div className="relative mr-3 flex-shrink-0 mt-0.5">
                        <div className="w-10 h-10 rounded-full bg-orange-400 flex items-center justify-center text-white text-sm font-medium">
                          {space.displayName?.charAt(0).toUpperCase()}
                        </div>
                        <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-orange-500 rounded-full border-2 border-white dark:border-gray-800" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-bold truncate text-sm text-gray-900 dark:text-white">
                            {space.displayName}
                          </span>
                          {space.lastMessageAt && (
                            <span className="ml-2 text-xs flex-shrink-0 text-orange-500 dark:text-orange-400 font-semibold">
                              {formatRelativeTime(space.lastMessageAt)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-0.5">
                          <p className="text-xs truncate text-orange-500 dark:text-orange-400 font-medium">
                            {space.lastMessageText
                              ? `${space.lastMessageSender ? space.lastMessageSender.split(' ')[0] + ': ' : ''}${space.lastMessageText}`
                              : 'Yanit bekliyor'}
                          </p>
                          {hasUnread && (
                            <span className="ml-2 flex-shrink-0 min-w-[20px] h-5 px-1.5 bg-orange-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                              {space.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-gray-900">
        {selectedSpace ? (
          <>
            {/* Header */}
            <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-white dark:bg-gray-800 shadow-sm z-10">
              <div className="flex items-center">
                {selectedSpace.spaceType === 'DM' ? (
                  <User className="mr-2 text-blue-600" size={20} />
                ) : (
                  <Users className="mr-2 text-green-600" size={20} />
                )}
                <h3 className="font-semibold text-gray-800 dark:text-gray-100">{selectedSpace.displayName}</h3>
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                {messages.length} mesaj
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50 dark:bg-gray-900">
              {messagesLoading && (
                <div className="flex justify-center py-4">
                  <Loader2 className="animate-spin text-gray-400" size={24} />
                </div>
              )}

              {/* Load More Button */}
              {pagination.page < pagination.totalPages && (
                <div className="flex justify-center">
                  <button
                    onClick={() => loadMessages(selectedSpace.id, pagination.page + 1)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline bg-white dark:bg-gray-800 px-3 py-1 rounded-full border border-gray-200 dark:border-gray-700 shadow-sm"
                  >
                    Daha eski mesajları yükle
                  </button>
                </div>
              )}

              {messages.length === 0 && !messagesLoading && (
                <div className="text-center text-gray-500 dark:text-gray-400 py-10">
                  Bu alanda henüz mesaj yok.
                </div>
              )}

              {messages.map((message) => {
                // Check if message is from me (isSentByMe flag from backend)
                const isMe = message.isSentByMe;

                return (
                  <div key={message.id} className={`group flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                    {/* Avatar */}
                    <div className="flex-shrink-0 mt-1">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs text-white font-medium ${
                        isMe ? 'bg-blue-600' : 'bg-gray-400'
                      }`}>
                        {(message.senderName || '?').charAt(0).toUpperCase()}
                      </div>
                    </div>

                    {/* Message Bubble */}
                    <div className={`flex flex-col max-w-[75%] ${isMe ? 'items-end' : 'items-start'}`}>
                      <div className="flex items-baseline gap-2 mb-1">
                        <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          {message.senderName || 'Bilinmeyen'}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {formatDate(message.createTime)}
                        </span>
                      </div>

                      <div className={`relative px-4 py-2 rounded-2xl shadow-sm text-sm whitespace-pre-wrap break-words ${
                        isMe
                          ? 'bg-blue-600 text-white rounded-tr-none'
                          : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-100 dark:border-gray-700 rounded-tl-none'
                      }`}>
                        {message.text}

                        {/* Attachments */}
                        {renderAttachments(message.attachments)}

                        {/* Task Created Badge */}
                        {message.taskCreated && (
                          <div className={`mt-2 flex items-center text-xs ${isMe ? 'text-blue-200' : 'text-green-600'}`}>
                            <CheckCircle size={12} className="mr-1" />
                            Görev oluşturuldu
                          </div>
                        )}

                        {/* Hover Actions */}
                        <div className={`absolute top-0 ${isMe ? '-left-16' : '-right-16'} opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 p-1`}>
                          <button
                            onClick={() => {
                              setReactionTarget(message.id);
                              setShowEmojiPicker(true);
                            }}
                            className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300"
                            title="Tepki ekle"
                          >
                            <Smile size={14} />
                          </button>

                          {!message.taskCreated && (
                            <button
                              onClick={() => createTaskFromMessage(message.id)}
                              disabled={creatingTask === message.id}
                               className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300"
                              title="Görev Oluştur"
                            >
                              {creatingTask === message.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Plus size={14} />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Reactions */}
                      {renderReactions(message)}
                    </div>
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>

            {/* Composer Area */}
            <div
              className={`p-4 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 transition-colors ${dragActive ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700' : ''}`}
              onDragOver={handleDragOver}
              onDragEnter={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {/* Selected File Preview */}
              {selectedFile && (
                <div className="mb-2 p-2 bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-800 rounded-lg">
                  <div className="flex items-center gap-2 w-fit">
                    <div className="p-1 bg-white dark:bg-gray-800 rounded">
                      {getFileIcon(selectedFile.type, selectedFile.name)}
                    </div>
                    <div className="text-sm truncate max-w-xs text-gray-800 dark:text-gray-100">{selectedFile.name}</div>
                    <button
                      onClick={() => setSelectedFile(null)}
                      className="p-1 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-full text-gray-500 dark:text-gray-300"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  {selectedImagePreview && (
                    <img
                      src={selectedImagePreview}
                      alt={selectedFile.name}
                      className="mt-2 max-h-40 rounded border border-blue-100 dark:border-blue-800 object-contain bg-white dark:bg-gray-800"
                    />
                  )}
                </div>
              )}

              {dragActive && (
                <div className="mb-2 rounded-lg border-2 border-dashed border-blue-400 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-700 dark:text-blue-300">
                  Dosyayi buraya birakin
                </div>
              )}

              <div className="flex items-end gap-2">
                <div className="flex-1 relative bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl focus-within:ring-2 focus-within:ring-blue-100 dark:focus-within:ring-blue-900/40 focus-within:border-blue-400 transition-all">
                  <textarea
                    ref={textareaRef}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    onPaste={handlePaste}
                    placeholder={`Google Chat'te mesaj yazın...`}
                    className="w-full max-h-32 min-h-[44px] py-3 pl-4 pr-12 bg-transparent border-none resize-none focus:ring-0 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400"
                    rows={1}
                  />

                  {/* Composer Actions */}
                  <div className="absolute right-2 bottom-1.5 flex items-center gap-1">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="p-2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors"
                      title="Dosya ekle"
                    >
                      <Paperclip size={18} />
                    </button>
                    <button
                      onClick={() => {
                        setReactionTarget(null);
                        setShowEmojiPicker(!showEmojiPicker);
                      }}
                      className={`p-2 rounded-full transition-colors ${showEmojiPicker && !reactionTarget ? 'text-blue-500 bg-blue-50 dark:bg-blue-900/30' : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'}`}
                      title="Emoji ekle"
                    >
                      <Smile size={18} />
                    </button>
                  </div>

                  {/* Emoji Picker Popup */}
                  {showEmojiPicker && (
                    <div className="absolute bottom-full right-0 mb-2 z-50 shadow-xl rounded-lg">
                      <div className="fixed inset-0 z-40" onClick={() => setShowEmojiPicker(false)}></div>
                      <div className="relative z-50">
                        <Picker
                          data={data}
                          onEmojiSelect={handleEmojiSelect}
                          locale="tr"
                          theme="light"
                          previewPosition="none"
                          skinTonePosition="none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleSendMessage}
                  disabled={(!inputText.trim() && !selectedFile) || sending}
                  className={`p-3 rounded-full flex-shrink-0 transition-all ${
                    (inputText.trim() || selectedFile) && !sending
                      ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-md transform hover:scale-105'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  }`}
                >
                  {sending ? (
                    <Loader2 size={20} className="animate-spin" />
                  ) : (
                    <Send size={20} className={inputText.trim() || selectedFile ? 'ml-0.5' : ''} />
                  )}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-gray-400 dark:text-gray-500">
            <MessageSquare size={48} className="mb-4 opacity-20" />
            <p>Sohbet başlatmak için soldan bir kişi veya grup seçin.</p>
          </div>
        )}
      </div>

      {/* Fullscreen Image Preview Modal */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-[9999] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] w-full">
            <button
              onClick={() => setPreviewImageUrl(null)}
              className="absolute -top-10 right-0 text-white hover:text-gray-300 transition-colors"
            >
              <X size={28} />
            </button>
            <img
              src={previewImageUrl}
              alt="Önizleme"
              className="w-full h-full object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
            <div className="absolute bottom-4 right-4 flex gap-2">
              <a
                href={previewImageUrl}
                target="_blank"
                rel="noreferrer"
                download
                onClick={(e) => e.stopPropagation()}
                className="px-3 py-2 bg-white/90 text-gray-800 rounded-lg text-sm font-medium hover:bg-white flex items-center gap-1.5 shadow"
              >
                <Download size={14} /> İndir
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
