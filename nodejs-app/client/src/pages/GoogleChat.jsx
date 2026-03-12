import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from '../services/api';
import { notificationService } from '../services/notificationService';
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
  Eye,
  Search,
  Trash2,
  Edit3,
  CornerUpLeft,
  Share2,
  ArrowLeft,
  UserPlus
} from 'lucide-react';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import data from '@emoji-mart/data';
import Picker from '@emoji-mart/react';

// Auth token ile resim yükleyen bileşen
function AuthImage({ src, alt, className, onClick }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const maxRetries = 3;

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    let url = null;

    setError(false);

    // Cleanup old blob URL when src changes
    setBlobUrl(prev => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    axios.get(src, { responseType: 'blob' })
      .then(res => {
        if (cancelled) return;
        url = URL.createObjectURL(res.data);
        setBlobUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setBlobUrl(null);
          setError(true);
        }
      });

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, retryCount]);

  if (error) {
    return (
      <div className={className + ' flex flex-col items-center justify-center bg-gray-100 dark:bg-gray-700 gap-1'}>
        <ImageIcon size={20} className="text-red-400" />
        {retryCount < maxRetries ? (
          <button
            onClick={(e) => { e.stopPropagation(); setError(false); setBlobUrl(null); setRetryCount(c => c + 1); }}
            className="text-xs text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            Tekrar Dene
          </button>
        ) : (
          <span className="text-xs text-gray-400">Yuklenemedi</span>
        )}
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className={className + ' flex items-center justify-center bg-gray-100 dark:bg-gray-700'}>
        <Loader2 size={20} className="text-gray-400 animate-spin" />
      </div>
    );
  }

  return <img src={blobUrl} alt={alt} className={className} onClick={onClick} />;
}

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

  // B1: Thread/Reply
  const [replyingTo, setReplyingTo] = useState(null);

  // B2: Search
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // B3: New DM
  const [showNewDm, setShowNewDm] = useState(false);
  const [contactQuery, setContactQuery] = useState('');
  const [contacts, setContacts] = useState([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [dmEmail, setDmEmail] = useState('');
  const [creatingDm, setCreatingDm] = useState(false);

  // B4-B5: Delete/Edit
  const [deletingMessage, setDeletingMessage] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [editText, setEditText] = useState('');

  // B6: Members
  const [showMembers, setShowMembers] = useState(false);
  const [members, setMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);

  // B7: Forward
  const [forwardingMessage, setForwardingMessage] = useState(null);
  const [forwardSending, setForwardSending] = useState(false);

  // B8: Mobile
  const [mobileShowMessages, setMobileShowMessages] = useState(false);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const selectedSpaceRef = useRef(null);

  // selectedSpace değiştiğinde ref'i güncelle (stale closure önleme)
  useEffect(() => {
    selectedSpaceRef.current = selectedSpace;
  }, [selectedSpace]);

  useEffect(() => {
    checkStatus();
  }, []);

  useEffect(() => {
    if (selectedSpace) {
      loadMessages(selectedSpace.id, 1);
    }
  }, [selectedSpace]);

  // Auto-scroll: sadece kullanıcı en alttayken scroll et
  useEffect(() => {
    if (!messagesEndRef.current || messagesLoading) return;
    const container = messagesEndRef.current.parentElement;
    if (!container) return;
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
    if (isNearBottom) {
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

  // SSE listener: yeni chat mesajı geldiğinde doğrudan mesaj ekle
  useEffect(() => {
    const unsubscribe = notificationService.addListener((data) => {
      if (data.type === 'chat_message') {
        // Herhangi bir space'e mesaj geldi → space listesini güncelle
        loadSpaces();

        if (data.spaceId === selectedSpace?.id && data.fullMessage) {
          // Doğrudan mesajı ekle (anlık görünüm, full reload yok)
          setMessages(prev => {
            if (prev.some(m => m.id === data.fullMessage.id)) return prev;
            return [...prev, data.fullMessage];
          });
        } else if (data.spaceId === selectedSpace?.id) {
          // Fallback: fullMessage yoksa tam yeniden yükle
          loadMessages(selectedSpace.id, 1);
        }
      }
    });

    return () => unsubscribe();
  }, [selectedSpace]);

  // Fallback polling: SSE bağlantısı koptuğunda 30sn'de bir güncelle
  useEffect(() => {
    if (!connected) return;

    const interval = setInterval(() => {
      loadSpaces();
      if (selectedSpace) {
        loadMessages(selectedSpace.id, 1);
      }
    }, 30000); // 30sn fallback polling (SSE zaten real-time)

    return () => clearInterval(interval);
  }, [connected, selectedSpace]);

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

      // selectedSpace varsa güncel bilgileriyle güncelle (stale data önleme)
      const currentSelected = selectedSpaceRef.current;
      if (currentSelected) {
        const updated = response.data.find(s => s.id === currentSelected.id);
        if (updated) {
          setSelectedSpace(prev => prev?.id === updated.id ? { ...updated } : prev);
        }
      } else if (response.data.length > 0) {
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
    // Reset composer & sub-panels
    setInputText('');
    setSelectedFile(null);
    setShowEmojiPicker(false);
    setReplyingTo(null);
    setEditingMessage(null);
    setShowSearch(false);
    setSearchQuery('');
    setSearchResults([]);
    setShowMembers(false);
    setMobileShowMessages(true); // B8: mobilde mesaj alanını göster

    // Mark as read
    if (space.unreadCount > 0) {
      axios.post(`google-chat/spaces/${space.id}/mark-read`).catch(() => {});
      setSpaces(prev => prev.map(s =>
        s.id === space.id ? { ...s, unreadCount: 0, lastReadAt: new Date().toISOString() } : s
      ));
    }
  };

  const loadMessages = async (spaceId, page) => {
    try {
      setMessagesLoading(true);
      const response = await axios.get(`google-chat/spaces/${spaceId}/messages`, {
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

      const current = selectedSpaceRef.current;
      if (current) {
        await loadMessages(current.id, 1);
      }

      // İkinci bir yenileme daha yap (arka plan sync tamamlanmış olabilir)
      setTimeout(async () => {
        try {
          await loadSpaces();
          const latest = selectedSpaceRef.current;
          if (latest) {
            await loadMessages(latest.id, 1);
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
      await axios.post(`google-chat/messages/${messageId}/create-task`);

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

      // B1: Thread/reply desteği
      // threadId DB'de null olabilir - bu durumda mesajin kendi messageId'sini thread olarak kullan
      const threadId = replyingTo?.threadId || replyingTo?.messageId || null;
      if (threadId) {
        formData.append('threadId', threadId);
      }

      let response;
      if (selectedFile) {
        formData.append('file', selectedFile);
        response = await axios.post(`google-chat/spaces/${selectedSpace.id}/send-with-file`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        response = await axios.post(`google-chat/spaces/${selectedSpace.id}/send`, {
          text: inputText.trim(),
          ...(threadId && { threadId })
        });
      }

      // Add new message to list locally (duplicate kontrolü ile)
      if (response.data.message) {
        setMessages(prev => {
          if (prev.some(m => m.id === response.data.message.id)) return prev;
          return [...prev, response.data.message];
        });
      }

      // Reset composer
      setInputText('');
      setSelectedFile(null);
      setReplyingTo(null);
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
        const response = await axios.post(`google-chat/messages/${reactionTarget}/react`, {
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
        const response = await axios.delete(`google-chat/messages/${messageId}/react`, {
          data: { emoji }
        });

        setMessages(prev => prev.map(msg => {
          if (msg.id === messageId) {
            return { ...msg, reactions: JSON.stringify(response.data.reactions) };
          }
          return msg;
        }));
      } else {
        const response = await axios.post(`google-chat/messages/${messageId}/react`, {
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

  // ── B2: Message Search ──────────────────────────────────────
  const handleSearch = async () => {
    if (!searchQuery.trim() || !selectedSpace) return;
    try {
      setSearching(true);
      const response = await axios.get(`google-chat/spaces/${selectedSpace.id}/messages/search`, {
        params: { q: searchQuery.trim() }
      });
      setSearchResults(response.data.messages || []);
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setSearching(false);
    }
  };

  const scrollToMessage = (messageId) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-yellow-400');
      setTimeout(() => el.classList.remove('ring-2', 'ring-yellow-400'), 2000);
    }
    setShowSearch(false);
    setSearchQuery('');
    setSearchResults([]);
  };

  // ── B3: New DM ─────────────────────────────────────────────
  const loadContacts = async (query) => {
    try {
      setContactsLoading(true);
      const response = await axios.get('/google-chat/contacts', { params: { q: query } });
      setContacts(response.data || []);
    } catch (error) {
      console.error('Contacts error:', error);
    } finally {
      setContactsLoading(false);
    }
  };

  const handleCreateDm = async (email) => {
    if (!email?.trim()) return;
    try {
      setCreatingDm(true);
      const response = await axios.post('/google-chat/spaces/create-dm', { email: email.trim() });
      setShowNewDm(false);
      setDmEmail('');
      setContactQuery('');
      setContacts([]);
      await loadSpaces();
      // Select the new space
      if (response.data) {
        selectSpace(response.data);
      }
    } catch (error) {
      console.error('Create DM error:', error);
      alert('DM oluşturulamadı: ' + (error.response?.data?.error || error.message));
    } finally {
      setCreatingDm(false);
    }
  };

  // ── B4: Delete Message ─────────────────────────────────────
  const handleDeleteMessage = async (messageId) => {
    try {
      setDeletingMessage(messageId);
      await axios.delete(`google-chat/messages/${messageId}`);
      setMessages(prev => prev.filter(msg => msg.id !== messageId));
      setConfirmDelete(null);
    } catch (error) {
      console.error('Delete error:', error);
      alert('Mesaj silinemedi: ' + (error.response?.data?.error || error.message));
    } finally {
      setDeletingMessage(null);
    }
  };

  // ── B5: Edit Message ───────────────────────────────────────
  const handleStartEdit = (message) => {
    setEditingMessage(message.id);
    setEditText(message.text || '');
  };

  const handleSaveEdit = async (messageId) => {
    if (!editText.trim()) return;
    try {
      const response = await axios.patch(`google-chat/messages/${messageId}`, {
        text: editText.trim()
      });
      setMessages(prev => prev.map(msg =>
        msg.id === messageId ? { ...response.data.message } : msg
      ));
      setEditingMessage(null);
      setEditText('');
    } catch (error) {
      console.error('Edit error:', error);
      alert('Mesaj düzenlenemedi: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setEditText('');
  };

  // ── B6: Members ────────────────────────────────────────────
  const loadMembers = async () => {
    if (!selectedSpace) return;
    try {
      setMembersLoading(true);
      setShowMembers(true);
      const response = await axios.get(`google-chat/spaces/${selectedSpace.id}/members`);
      setMembers(response.data.members || []);
    } catch (error) {
      console.error('Members error:', error);
    } finally {
      setMembersLoading(false);
    }
  };

  // ── B7: Forward Message ────────────────────────────────────
  const handleForwardMessage = async (targetSpaceId) => {
    if (!forwardingMessage) return;
    try {
      setForwardSending(true);
      const forwardText = `↪️ İletilen mesaj (${forwardingMessage.senderName || 'Bilinmeyen'}):\n${forwardingMessage.text || ''}`;
      await axios.post(`google-chat/spaces/${targetSpaceId}/send`, { text: forwardText });
      setForwardingMessage(null);
      alert('Mesaj iletildi!');
    } catch (error) {
      console.error('Forward error:', error);
      alert('Mesaj iletilemedi: ' + (error.response?.data?.error || error.message));
    } finally {
      setForwardSending(false);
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
    const fname = att.name ? `&filename=${encodeURIComponent(att.name)}` : '';
    if (att.resourceName) {
      return `google-chat/attachment-proxy?resourceName=${encodeURIComponent(att.resourceName)}${fname}`;
    }
    if (att.downloadUrl) {
      return `google-chat/attachment-proxy?url=${encodeURIComponent(att.downloadUrl)}${fname}`;
    }
    return null;
  };

  const getProxyThumbUrl = (att) => {
    if (att.thumbnailUrl) {
      return `google-chat/attachment-proxy?url=${encodeURIComponent(att.thumbnailUrl)}`;
    }
    return getProxyUrl(att);
  };

  const handleDownload = async (url, filename) => {
    try {
      const response = await axios.get(url, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(response.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename || 'download';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch (error) {
      console.error('Download error:', error);
      alert('Dosya indirilemedi');
    }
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
                <AuthImage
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
                    <button
                      onClick={() => handleDownload(proxyUrl, att.name)}
                      className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <Download size={12} /> İndir
                    </button>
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
      <div className={`w-80 border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex flex-col ${mobileShowMessages ? 'hidden lg:flex' : 'flex w-full lg:w-80'}`}>
        <div className="p-4 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex justify-between items-center sticky top-0">
          <h2 className="font-semibold text-gray-800 dark:text-gray-100">Sohbetler</h2>
          <div className="flex items-center gap-1">
            <button
              onClick={() => { setShowNewDm(true); loadContacts(''); }}
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
              title="Yeni DM"
            >
              <UserPlus size={18} className="text-gray-600 dark:text-gray-300" />
            </button>
            <button
              onClick={syncAll}
              disabled={syncing}
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
              title="Eşitle"
            >
              <RefreshCw size={18} className={`text-gray-600 dark:text-gray-300 ${syncing ? 'animate-spin' : ''}`} />
            </button>
          </div>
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
      <div className={`flex-1 flex flex-col min-w-0 bg-white dark:bg-gray-900 ${mobileShowMessages ? 'flex' : 'hidden lg:flex'}`}>
        {selectedSpace ? (
          <>
            {/* Header */}
            <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-white dark:bg-gray-800 shadow-sm z-10">
              <div className="flex items-center">
                {/* B8: Mobile back button */}
                <button
                  onClick={() => { setMobileShowMessages(false); setSelectedSpace(null); }}
                  className="lg:hidden mr-2 p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                >
                  <ArrowLeft size={20} className="text-gray-600 dark:text-gray-300" />
                </button>
                {selectedSpace.spaceType === 'DM' ? (
                  <User className="mr-2 text-blue-600" size={20} />
                ) : (
                  <Users className="mr-2 text-green-600" size={20} />
                )}
                <h3 className="font-semibold text-gray-800 dark:text-gray-100">{selectedSpace.displayName}</h3>
              </div>
              <div className="flex items-center gap-2">
                {/* B2: Search toggle */}
                <button
                  onClick={() => { setShowSearch(!showSearch); setSearchResults([]); setSearchQuery(''); }}
                  className={`p-2 rounded-full transition-colors ${showSearch ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                  title="Mesaj ara"
                >
                  <Search size={18} />
                </button>
                {/* B6: Members button */}
                <button
                  onClick={loadMembers}
                  className={`p-2 rounded-full transition-colors ${showMembers ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                  title="Üyeler"
                >
                  <Users size={18} />
                </button>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {messages.length} mesaj
                </span>
              </div>
            </div>

            {/* B2: Search Bar */}
            {showSearch && (
              <div className="p-3 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="Mesajlarda ara..."
                    className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 outline-none"
                    autoFocus
                  />
                  <button
                    onClick={handleSearch}
                    disabled={searching || !searchQuery.trim()}
                    className="px-3 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  >
                    {searching ? <Loader2 size={16} className="animate-spin" /> : 'Ara'}
                  </button>
                </div>
                {searchResults.length > 0 && (
                  <div className="mt-2 max-h-48 overflow-y-auto space-y-1">
                    {searchResults.map(r => (
                      <button
                        key={r.id}
                        onClick={() => scrollToMessage(r.id)}
                        className="w-full text-left p-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                      >
                        <span className="font-medium text-gray-700 dark:text-gray-200">{r.senderName}</span>
                        <span className="text-gray-400 mx-1">·</span>
                        <span className="text-xs text-gray-400">{formatDate(r.createTime)}</span>
                        <p className="text-xs text-gray-500 truncate">{r.text}</p>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.length === 0 && searchQuery && !searching && (
                  <p className="mt-2 text-xs text-gray-400 text-center">Sonuç bulunamadı</p>
                )}
              </div>
            )}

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

              {messages.map((message, idx) => {
                // Check if message is from me (isSentByMe flag from backend)
                const isMe = message.isSentByMe;
                // B1: Thread grouping - mesajın bir thread'e ait olup olmadığını kontrol et
                const hasThread = !!message.threadId;
                const prevMsg = idx > 0 ? messages[idx - 1] : null;
                const isThreadContinuation = hasThread && prevMsg?.threadId === message.threadId;

                return (
                  <div
                    key={message.id}
                    id={`msg-${message.id}`}
                    className={`group flex gap-3 transition-all ${isMe ? 'flex-row-reverse' : 'flex-row'} ${isThreadContinuation ? 'ml-6 pl-3 border-l-2 border-blue-200 dark:border-blue-800' : ''}`}
                  >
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
                        {/* B5: Inline Edit Mode */}
                        {editingMessage === message.id ? (
                          <div className="space-y-2">
                            <textarea
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSaveEdit(message.id); }
                                if (e.key === 'Escape') handleCancelEdit();
                              }}
                              className="w-full min-h-[60px] p-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 resize-none focus:ring-2 focus:ring-blue-300 outline-none"
                              autoFocus
                            />
                            <div className="flex gap-2 justify-end">
                              <button onClick={handleCancelEdit} className="px-2 py-1 text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                                İptal
                              </button>
                              <button onClick={() => handleSaveEdit(message.id)} className="px-3 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700">
                                Kaydet
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {message.text}

                            {/* B5: Düzenlendi etiketi */}
                            {message.editedAt && (
                              <span className={`text-xs italic ml-1 ${isMe ? 'text-blue-200' : 'text-gray-400'}`}>
                                (düzenlendi)
                              </span>
                            )}
                          </>
                        )}

                        {/* Attachments */}
                        {renderAttachments(message.attachments)}

                        {/* Task Created Badge */}
                        {message.taskCreated && (
                          <div className={`mt-2 flex items-center text-xs ${isMe ? 'text-blue-200' : 'text-green-600'}`}>
                            <CheckCircle size={12} className="mr-1" />
                            Görev oluşturuldu
                          </div>
                        )}

                        {/* Hover Actions - Expanded */}
                        <div className={`absolute top-0 ${isMe ? '-left-28' : '-right-28'} opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 p-1`}>
                          {/* B1: Reply */}
                          <button
                            onClick={() => setReplyingTo(message)}
                            className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300"
                            title="Yanıtla"
                          >
                            <CornerUpLeft size={13} />
                          </button>

                          {/* Reaction */}
                          <button
                            onClick={() => {
                              setReactionTarget(message.id);
                              setShowEmojiPicker(true);
                            }}
                            className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300"
                            title="Tepki ekle"
                          >
                            <Smile size={13} />
                          </button>

                          {/* B7: Forward */}
                          <button
                            onClick={() => setForwardingMessage(message)}
                            className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300"
                            title="İlet"
                          >
                            <Share2 size={13} />
                          </button>

                          {/* Create Task */}
                          {!message.taskCreated && (
                            <button
                              onClick={() => createTaskFromMessage(message.id)}
                              disabled={creatingTask === message.id}
                              className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300"
                              title="Görev Oluştur"
                            >
                              {creatingTask === message.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Plus size={13} />
                              )}
                            </button>
                          )}

                          {/* B5: Edit (own messages) */}
                          {isMe && (
                            <button
                              onClick={() => handleStartEdit(message)}
                              className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300"
                              title="Düzenle"
                            >
                              <Edit3 size={13} />
                            </button>
                          )}

                          {/* B4: Delete (own messages) */}
                          {isMe && (
                            <button
                              onClick={() => setConfirmDelete(message.id)}
                              className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow border border-gray-200 dark:border-gray-700 hover:bg-red-50 dark:hover:bg-red-900/30 text-gray-500 dark:text-gray-300 hover:text-red-500"
                              title="Sil"
                            >
                              <Trash2 size={13} />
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
              {/* B1: Reply indicator */}
              {replyingTo && (
                <div className="mb-2 p-2 bg-blue-50 dark:bg-blue-950/30 border-l-4 border-blue-400 rounded-r-lg flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <CornerUpLeft size={12} className="inline mr-1" />
                      {replyingTo.senderName || 'Bilinmeyen'} kişisine yanıt
                    </p>
                    <p className="text-xs text-gray-500 truncate">{replyingTo.text}</p>
                  </div>
                  <button onClick={() => setReplyingTo(null)} className="ml-2 p-1 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded">
                    <X size={14} className="text-gray-400" />
                  </button>
                </div>
              )}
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
                    className="w-full max-h-32 min-h-[44px] py-3 pl-4 pr-12 bg-transparent border-none resize-none focus:ring-0 focus:outline-none outline-none text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400"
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

      {/* B6: Members Panel (Right Drawer) */}
      {showMembers && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30" onClick={() => setShowMembers(false)} />
          <div className="fixed right-0 top-0 bottom-0 w-80 bg-white dark:bg-gray-800 z-50 shadow-xl border-l border-gray-200 dark:border-gray-700 flex flex-col">
            <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <h3 className="font-semibold text-gray-800 dark:text-gray-100">Üyeler</h3>
              <button onClick={() => setShowMembers(false)} className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
                <X size={20} className="text-gray-500" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {membersLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="animate-spin text-gray-400" size={24} />
                </div>
              ) : members.length === 0 ? (
                <p className="text-center text-gray-400 text-sm py-8">Üye bulunamadı</p>
              ) : (
                members.map((member, idx) => (
                  <div key={idx} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-medium ${member.isMe ? 'bg-blue-600' : 'bg-gray-400'}`}>
                      {(member.name || '?').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                        {member.name}{member.isMe && <span className="text-xs text-blue-500 ml-1">(Sen)</span>}
                      </p>
                      {member.email && (
                        <p className="text-xs text-gray-400 truncate">{member.email}</p>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 capitalize">{member.role?.toLowerCase()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {/* B3: New DM Modal */}
      {showNewDm && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setShowNewDm(false)} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md border border-gray-200 dark:border-gray-700">
              <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <h3 className="font-semibold text-gray-800 dark:text-gray-100">Yeni Sohbet</h3>
                <button onClick={() => setShowNewDm(false)} className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
                  <X size={20} className="text-gray-500" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 block">E-posta adresi</label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={dmEmail}
                      onChange={(e) => setDmEmail(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleCreateDm(dmEmail)}
                      placeholder="kullanici@domain.com"
                      className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 outline-none"
                      autoFocus
                    />
                    <button
                      onClick={() => handleCreateDm(dmEmail)}
                      disabled={!dmEmail.trim() || creatingDm}
                      className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
                    >
                      {creatingDm ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      Başlat
                    </button>
                  </div>
                </div>

                {/* Contact search */}
                <div>
                  <input
                    type="text"
                    value={contactQuery}
                    onChange={(e) => { setContactQuery(e.target.value); loadContacts(e.target.value); }}
                    placeholder="Kişi ara..."
                    className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 outline-none"
                  />
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1">
                  {contactsLoading ? (
                    <div className="flex justify-center py-4"><Loader2 className="animate-spin text-gray-400" size={20} /></div>
                  ) : (
                    contacts.map((contact, idx) => (
                      <button
                        key={idx}
                        onClick={() => { setDmEmail(contact.email); handleCreateDm(contact.email); }}
                        className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-left"
                      >
                        <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs font-medium">
                          {(contact.name || contact.email || '?').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          {contact.name && <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">{contact.name}</p>}
                          <p className="text-xs text-gray-400 truncate">{contact.email}</p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* B4: Delete Confirmation Dialog */}
      {confirmDelete && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setConfirmDelete(null)} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-sm border border-gray-200 dark:border-gray-700 p-6">
              <h3 className="font-semibold text-gray-800 dark:text-gray-100 mb-2">Mesajı Sil</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                Bu mesajı silmek istediğinize emin misiniz? Bu işlem geri alınamaz.
              </p>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                >
                  İptal
                </button>
                <button
                  onClick={() => handleDeleteMessage(confirmDelete)}
                  disabled={deletingMessage === confirmDelete}
                  className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 flex items-center gap-1"
                >
                  {deletingMessage === confirmDelete ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  Sil
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* B7: Forward Dialog */}
      {forwardingMessage && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setForwardingMessage(null)} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md border border-gray-200 dark:border-gray-700">
              <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <h3 className="font-semibold text-gray-800 dark:text-gray-100">Mesajı İlet</h3>
                <button onClick={() => setForwardingMessage(null)} className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
                  <X size={20} className="text-gray-500" />
                </button>
              </div>
              <div className="p-3 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                <p className="text-xs text-gray-400 mb-1">İletilecek mesaj:</p>
                <p className="text-sm text-gray-700 dark:text-gray-200 line-clamp-3">{forwardingMessage.text}</p>
              </div>
              <div className="max-h-64 overflow-y-auto p-2">
                {spaces.filter(s => s.id !== selectedSpace?.id).map(space => (
                  <button
                    key={space.id}
                    onClick={() => handleForwardMessage(space.id)}
                    disabled={forwardSending}
                    className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-left disabled:opacity-50"
                  >
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-medium ${space.spaceType === 'DM' ? 'bg-blue-500' : 'bg-green-500'}`}>
                      {space.spaceType === 'DM' ? (space.displayName?.charAt(0) || '?').toUpperCase() : <Users size={16} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">{space.displayName}</p>
                      <p className="text-xs text-gray-400">{space.spaceType === 'DM' ? 'DM' : 'Grup'}</p>
                    </div>
                    <Share2 size={16} className="text-gray-400 flex-shrink-0" />
                  </button>
                ))}
                {spaces.filter(s => s.id !== selectedSpace?.id).length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-4">Başka sohbet bulunamadı</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}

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
            <AuthImage
              src={previewImageUrl}
              alt="Önizleme"
              className="w-full h-full object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
            <div className="absolute bottom-4 right-4 flex gap-2">
              <button
                onClick={(e) => { e.stopPropagation(); handleDownload(previewImageUrl, 'image'); }}
                className="px-3 py-2 bg-white/90 text-gray-800 rounded-lg text-sm font-medium hover:bg-white flex items-center gap-1.5 shadow"
              >
                <Download size={14} /> İndir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
