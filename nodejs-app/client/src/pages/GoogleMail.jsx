import { useEffect, useState, useRef } from 'react';
import { Mail, RefreshCw, ExternalLink, Loader2, Plus, CheckCircle, Paperclip, Image as ImageIcon, Send, ChevronDown, ChevronUp, PenLine, Search, X, Reply, ReplyAll, Forward, MessageSquare, Trash2 } from 'lucide-react';
import DOMPurify from 'dompurify';
import api from '../services/api';

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function extractEmailAddress(fromStr) {
  if (!fromStr) return '';
  const match = fromStr.match(/<([^>]+)>/);
  return match ? match[1] : fromStr;
}

function extractAllRecipients(toStr, ccStr, myEmail) {
  const all = [];
  const parse = (str) => {
    if (!str) return [];
    return str.split(',').map(s => extractEmailAddress(s.trim())).filter(Boolean);
  };
  all.push(...parse(toStr), ...parse(ccStr));
  return [...new Set(all)].filter(e => e.toLowerCase() !== myEmail?.toLowerCase());
}

export default function GoogleMail() {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [messages, setMessages] = useState([]);
  const [nextPageToken, setNextPageToken] = useState(null);
  const [creatingTask, setCreatingTask] = useState(null);
  const [expandedMessages, setExpandedMessages] = useState(() => new Set());
  const [profileEmail, setProfileEmail] = useState('');
  const [signatureHtml, setSignatureHtml] = useState('');
  const [includeSignature, setIncludeSignature] = useState(true);
  const [composeTo, setComposeTo] = useState('');
  const [composeCc, setComposeCc] = useState('');
  const [composeBcc, setComposeBcc] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [sendingMail, setSendingMail] = useState(false);
  const [mailSendInfo, setMailSendInfo] = useState('');
  const [showCompose, setShowCompose] = useState(false);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [deletingMsg, setDeletingMsg] = useState(null);
  // Reply/Forward state
  const [replyMode, setReplyMode] = useState(null); // { type: 'reply'|'replyAll'|'forward', msg }
  const [replyTo, setReplyTo] = useState('');
  const [replyCc, setReplyCc] = useState('');
  const [replyBcc, setReplyBcc] = useState('');
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [replyAttachments, setReplyAttachments] = useState([]);
  const [sendingReply, setSendingReply] = useState(false);
  const [replySendInfo, setReplySendInfo] = useState('');
  const [showReplyCcBcc, setShowReplyCcBcc] = useState(false);
  // Thread view
  const [threadMessages, setThreadMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(null);
  const [activeThread, setActiveThread] = useState(null);

  const replyFormRef = useRef(null);

  const checkStatusAndLoad = async () => {
    try {
      const { data } = await api.get('/gmail/status');
      const isConnected = !!data?.connected;
      setConnected(isConnected);

      if (isConnected) {
        await Promise.allSettled([loadMessages(), loadProfile()]);
      }
    } catch {
      setConnected(false);
    } finally {
      setLoading(false);
    }
  };

  const connectGmail = async () => {
    setConnecting(true);
    try {
      const { data } = await api.get('/gmail/auth-url');
      window.location.href = data.url;
    } catch {
      setConnecting(false);
    }
  };

  const loadMessages = async ({ append = false, token = null, query = '' } = {}) => {
    try {
      const params = new URLSearchParams({ limit: '30' });
      if (token) {
        params.set('pageToken', token);
      }
      if (query.trim()) {
        params.set('q', query.trim());
      }

      const { data } = await api.get(`/gmail/messages?${params.toString()}`);
      const incoming = data?.messages || [];

      setMessages((prev) => {
        if (!append) {
          return incoming;
        }

        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const msg of incoming) {
          if (!seen.has(msg.id)) {
            merged.push(msg);
          }
        }
        return merged;
      });

      setNextPageToken(data?.nextPageToken || null);
    } catch (error) {
      if (error?.response?.status === 401) {
        setConnected(false);
      }
      console.error('Gmail mesajlari yuklenemedi:', error);
    }
  };

  const handleSearch = async () => {
    setSearching(true);
    try {
      await loadMessages({ query: searchQuery });
    } finally {
      setSearching(false);
    }
  };

  const clearSearch = async () => {
    setSearchQuery('');
    setSearching(true);
    try {
      await loadMessages({ query: '' });
    } finally {
      setSearching(false);
    }
  };

  const loadProfile = async () => {
    try {
      const { data } = await api.get('/gmail/profile');
      setProfileEmail(data?.emailAddress || '');
      setSignatureHtml(data?.signatureHtml || '');
      setIncludeSignature(true);
    } catch (error) {
      if (error?.response?.status === 401) {
        setConnected(false);
      }
      setProfileEmail('');
      setSignatureHtml('');
    }
  };

  const refreshAll = async () => {
    setRefreshing(true);
    try {
      await api.post('/gmail/sync');
      await loadMessages({ append: false, token: null });
    } catch (error) {
      console.error('Gmail senkronizasyon hatasi:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const loadMore = async () => {
    if (!nextPageToken || loadingMore) return;
    setLoadingMore(true);
    try {
      await loadMessages({ append: true, token: nextPageToken });
    } finally {
      setLoadingMore(false);
    }
  };

  const createTaskFromMail = async (messageId) => {
    setCreatingTask(messageId);
    try {
      const { data } = await api.post(`/gmail/messages/${messageId}/create-task`);
      setMessages((prev) => prev.map((msg) => (
        msg.id === messageId
          ? { ...msg, taskCreated: true, task: data.task }
          : msg
      )));
    } catch (error) {
      alert(error?.response?.data?.error || 'Manuel gorev olusturma basarisiz');
    } finally {
      setCreatingTask(null);
    }
  };

  const toggleMessageBody = (messageId) => {
    setExpandedMessages((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) {
        next.delete(messageId);
      } else {
        next.add(messageId);
      }
      return next;
    });
  };

  const deleteMessage = async (messageId) => {
    if (!confirm('Bu maili silmek (çöp kutusuna taşımak) istediğinize emin misiniz?')) return;
    setDeletingMsg(messageId);
    try {
      await api.delete(`/gmail/messages/${messageId}`);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (error) {
      if (error?.response?.status === 401) {
        setConnected(false);
        return;
      }
      alert(error?.response?.data?.error || 'Mail silinemedi');
    } finally {
      setDeletingMsg(null);
    }
  };

  const handleAttachmentChange = (e) => {
    const files = Array.from(e.target.files || []);
    setAttachments((prev) => [...prev, ...files]);
    e.target.value = '';
  };

  const removeAttachment = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleReplyAttachmentChange = (e) => {
    const files = Array.from(e.target.files || []);
    setReplyAttachments((prev) => [...prev, ...files]);
    e.target.value = '';
  };

  const removeReplyAttachment = (index) => {
    setReplyAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const sendMail = async () => {
    if (!composeTo.trim() || sendingMail) return;

    setSendingMail(true);
    setMailSendInfo('');
    try {
      const formData = new FormData();
      formData.append('to', composeTo.trim());
      if (composeCc.trim()) formData.append('cc', composeCc.trim());
      if (composeBcc.trim()) formData.append('bcc', composeBcc.trim());
      formData.append('subject', composeSubject);
      formData.append('body', composeBody);
      formData.append('includeSignature', includeSignature);
      formData.append('signatureHtml', signatureHtml);
      for (const file of attachments) {
        formData.append('attachments', file);
      }
      await api.post('/gmail/send', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setComposeSubject('');
      setComposeBody('');
      setComposeCc('');
      setComposeBcc('');
      setAttachments([]);
      setShowCcBcc(false);
      setMailSendInfo('Mail basariyla gonderildi.');
    } catch (error) {
      if (error?.response?.status === 401) {
        setConnected(false);
        return;
      }
      setMailSendInfo(error?.response?.data?.error || 'Mail gonderimi basarisiz.');
    } finally {
      setSendingMail(false);
    }
  };

  // Reply/Forward handlers
  const openReply = (msg, type) => {
    const fromEmail = extractEmailAddress(msg.from);
    if (type === 'reply') {
      setReplyTo(fromEmail);
      setReplyCc('');
      setReplySubject(msg.subject?.startsWith('Re:') ? msg.subject : `Re: ${msg.subject || ''}`);
    } else if (type === 'replyAll') {
      setReplyTo(fromEmail);
      const others = extractAllRecipients(msg.to || '', msg.cc || '', profileEmail);
      setReplyCc(others.join(', '));
      setReplySubject(msg.subject?.startsWith('Re:') ? msg.subject : `Re: ${msg.subject || ''}`);
    } else if (type === 'forward') {
      setReplyTo('');
      setReplyCc('');
      setReplySubject(msg.subject?.startsWith('Fwd:') ? msg.subject : `Fwd: ${msg.subject || ''}`);
    }
    setReplyBcc('');
    setReplyBody('');
    setReplyAttachments([]);
    setReplySendInfo('');
    setShowReplyCcBcc(false);
    setReplyMode({ type, msg });

    setTimeout(() => {
      replyFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 100);
  };

  const closeReply = () => {
    setReplyMode(null);
    setReplyTo('');
    setReplyCc('');
    setReplyBcc('');
    setReplySubject('');
    setReplyBody('');
    setReplyAttachments([]);
    setReplySendInfo('');
    setShowReplyCcBcc(false);
  };

  const sendReply = async () => {
    if (!replyMode || sendingReply) return;
    const { type, msg } = replyMode;

    if (type === 'forward' && !replyTo.trim()) {
      setReplySendInfo('Alici e-posta gerekli.');
      return;
    }
    if ((type === 'reply' || type === 'replyAll') && !replyTo.trim()) {
      setReplySendInfo('Alici e-posta gerekli.');
      return;
    }

    setSendingReply(true);
    setReplySendInfo('');
    try {
      const formData = new FormData();
      formData.append('messageId', msg.id);
      formData.append('to', replyTo.trim());
      if (replyCc.trim()) formData.append('cc', replyCc.trim());
      if (replyBcc.trim()) formData.append('bcc', replyBcc.trim());
      formData.append('subject', replySubject);
      formData.append('body', replyBody);
      formData.append('includeSignature', includeSignature);
      formData.append('signatureHtml', signatureHtml);
      for (const file of replyAttachments) {
        formData.append('attachments', file);
      }

      if (type === 'forward') {
        await api.post('/gmail/forward', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        if (msg.threadId) formData.append('threadId', msg.threadId);
        if (type === 'replyAll') formData.append('replyAll', 'true');
        await api.post('/gmail/reply', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }

      setReplySendInfo('Basariyla gonderildi.');
      setTimeout(() => closeReply(), 1500);
    } catch (error) {
      if (error?.response?.status === 401) {
        setConnected(false);
        return;
      }
      setReplySendInfo(error?.response?.data?.error || 'Gonderim basarisiz.');
    } finally {
      setSendingReply(false);
    }
  };

  // Thread view
  const openThread = async (threadId) => {
    if (activeThread === threadId) {
      setActiveThread(null);
      setThreadMessages([]);
      return;
    }
    setLoadingThread(threadId);
    try {
      const { data } = await api.get(`/gmail/threads/${threadId}`);
      setThreadMessages(data?.messages || []);
      setActiveThread(threadId);
    } catch (error) {
      console.error('Thread yuklenemedi:', error);
      setThreadMessages([]);
    } finally {
      setLoadingThread(null);
    }
  };

  useEffect(() => {
    checkStatusAndLoad();
  }, []);

  useEffect(() => {
    if (!connected) return undefined;

    const interval = setInterval(() => {
      loadMessages();
    }, 10000);

    return () => clearInterval(interval);
  }, [connected]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="max-w-md mx-auto mt-16 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-full mb-4">
          <Mail className="w-8 h-8 text-blue-600" />
        </div>
        <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-2">Google Mail</h2>
        <p className="text-gray-500 dark:text-gray-400 mb-6">
          Gmail hesabinizi baglayarak mailleri goruntuleyebilir ve manuel gorev olusturabilirsiniz.
        </p>
        <button onClick={connectGmail} disabled={connecting} className="btn-primary flex items-center gap-2 mx-auto">
          <ExternalLink className="w-4 h-4" />
          {connecting ? 'Baglaniyor...' : 'Google Mail Bagla'}
        </button>
      </div>
    );
  }

  const renderMessageContent = (msg, isExpanded) => {
    const hasHtml = !!msg.htmlBody;
    const bodyText = typeof msg.body === 'string' ? msg.body : '';
    const snippetText = typeof msg.snippet === 'string' ? msg.snippet : '';

    if (isExpanded && hasHtml) {
      return (
        <div
          className="mt-2 text-sm text-gray-700 dark:text-gray-300 gmail-html-content prose dark:prose-invert max-w-none prose-sm"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(msg.htmlBody, { ADD_ATTR: ['target'] }) }}
        />
      );
    }

    const previewText = snippetText || (bodyText ? bodyText.slice(0, 280) : '-');
    const fullText = bodyText || previewText;

    return (
      <p className="text-sm text-gray-700 dark:text-gray-300 mt-2 whitespace-pre-wrap break-words">
        {isExpanded ? fullText : previewText}
      </p>
    );
  };

  const handleDownload = async (url, filename) => {
    try {
      const response = await api.get(url, { responseType: 'blob' });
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
    }
  };

  const renderAttachmentsList = (msgAttachments, msgId) => {
    if (!Array.isArray(msgAttachments) || msgAttachments.length === 0) return null;
    return (
      <div className="mt-3">
        <div className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 mb-2">
          <Paperclip className="w-3 h-3" />
          Ekler ({msgAttachments.length})
        </div>
        <div className="space-y-1">
          {msgAttachments.map((attachment) => {
            const filename = attachment.filename || 'dosya';
            const kbSize = attachment.size ? `${Math.max(1, Math.round(attachment.size / 1024))} KB` : '-';
            return (
              <button
                key={`${msgId}-${attachment.id}`}
                onClick={() => handleDownload(attachment.downloadUrl, filename)}
                className="flex items-center justify-between gap-3 px-2 py-1.5 rounded border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs hover:bg-gray-100 dark:hover:bg-gray-700 w-full text-left cursor-pointer"
                title={filename}
              >
                <span className="truncate text-gray-700 dark:text-gray-200">{filename}</span>
                <span className="text-gray-500 whitespace-nowrap">{kbSize}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderInlineImages = (images, msgId) => {
    if (!Array.isArray(images) || images.length === 0) return null;
    return (
      <div className="mt-3">
        <div className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 mb-2">
          <ImageIcon className="w-3 h-3" />
          Resimler ({images.length})
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {images.map((image) => {
            const imageName = image.filename || 'resim';
            const imageUrl = image.downloadUrl;
            return (
              <a
                key={`${msgId}-${image.id}`}
                href={imageUrl}
                target="_blank"
                rel="noreferrer"
                className="group block overflow-hidden rounded border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800"
                title={imageName}
              >
                <img
                  src={imageUrl}
                  alt={imageName}
                  loading="lazy"
                  className="w-full h-24 object-cover group-hover:scale-[1.02] transition-transform"
                />
                <div className="px-2 py-1 text-[10px] text-gray-500 truncate">{imageName}</div>
              </a>
            );
          })}
        </div>
      </div>
    );
  };

  const renderReplyForm = () => {
    if (!replyMode) return null;
    const typeLabel = replyMode.type === 'reply' ? 'Yanitla' : replyMode.type === 'replyAll' ? 'Tumune Yanitla' : 'Ilet';

    return (
      <div ref={replyFormRef} className="mt-3 p-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-900/20 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">{typeLabel}</span>
          <button onClick={closeReply} className="p-1 text-gray-400 hover:text-gray-600 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <input
          type="text"
          value={replyTo}
          onChange={(e) => setReplyTo(e.target.value)}
          placeholder="Alici"
          className="w-full px-3 py-1.5 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
        />

        {!showReplyCcBcc && (
          <button
            onClick={() => setShowReplyCcBcc(true)}
            className="text-xs text-blue-600 hover:underline"
          >
            CC / BCC ekle
          </button>
        )}

        {showReplyCcBcc && (
          <>
            <input
              type="text"
              value={replyCc}
              onChange={(e) => setReplyCc(e.target.value)}
              placeholder="CC"
              className="w-full px-3 py-1.5 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
            />
            <input
              type="text"
              value={replyBcc}
              onChange={(e) => setReplyBcc(e.target.value)}
              placeholder="BCC"
              className="w-full px-3 py-1.5 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
            />
          </>
        )}

        <input
          type="text"
          value={replySubject}
          onChange={(e) => setReplySubject(e.target.value)}
          placeholder="Konu"
          className="w-full px-3 py-1.5 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
        />

        <textarea
          value={replyBody}
          onChange={(e) => setReplyBody(e.target.value)}
          placeholder="Mesajiniz..."
          rows={3}
          className="w-full px-3 py-1.5 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
        />

        {/* Reply Attachments */}
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-2 py-1 text-xs bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded hover:bg-gray-200 dark:hover:bg-gray-600 cursor-pointer">
            <Paperclip className="w-3 h-3" />
            Dosya
            <input type="file" multiple onChange={handleReplyAttachmentChange} className="hidden" />
          </label>
          {replyAttachments.length > 0 && (
            <span className="text-xs text-gray-500">{replyAttachments.length} dosya</span>
          )}
        </div>
        {replyAttachments.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {replyAttachments.map((file, idx) => (
              <div key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-700 dark:text-blue-300">
                <span className="max-w-[100px] truncate">{file.name}</span>
                <button onClick={() => removeReplyAttachment(idx)} className="ml-0.5 hover:text-red-500">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-400">
            {replyMode.type === 'forward' ? 'Orijinal ekler otomatik dahil edilir' : ''}
          </span>
          <button
            onClick={sendReply}
            disabled={sendingReply}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-60"
          >
            {sendingReply ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
            {sendingReply ? 'Gonderiliyor...' : 'Gonder'}
          </button>
        </div>

        {replySendInfo && (
          <div className="text-xs text-gray-600 dark:text-gray-300">{replySendInfo}</div>
        )}
      </div>
    );
  };

  const renderThreadView = (threadId) => {
    if (activeThread !== threadId || threadMessages.length === 0) return null;

    return (
      <div className="mt-3 space-y-2 pl-3 border-l-2 border-blue-200 dark:border-blue-800">
        <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 mb-1">
          Konusma ({threadMessages.length} mesaj)
        </div>
        {threadMessages.map((tmsg) => {
          const hasHtml = !!tmsg.htmlBody;
          return (
            <div key={tmsg.id} className="p-2.5 rounded border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800/60 text-xs">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-medium text-gray-800 dark:text-gray-100 truncate">{tmsg.from}</span>
                <span className="text-gray-400 whitespace-nowrap">{formatDate(tmsg.internalDate)}</span>
              </div>
              {tmsg.to && <div className="text-gray-500 truncate">Kime: {tmsg.to}</div>}
              {tmsg.cc && <div className="text-gray-500 truncate">CC: {tmsg.cc}</div>}

              {hasHtml ? (
                <div
                  className="mt-1.5 text-gray-700 dark:text-gray-300 gmail-html-content prose dark:prose-invert max-w-none prose-xs"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(tmsg.htmlBody, { ADD_ATTR: ['target'] }) }}
                />
              ) : (
                <p className="mt-1.5 text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words">
                  {tmsg.body || tmsg.snippet || '-'}
                </p>
              )}

              {renderAttachmentsList(tmsg.attachments, tmsg.id)}
              {renderInlineImages(tmsg.inlineImages, tmsg.id)}

              {/* Reply/Forward buttons for thread messages */}
              <div className="flex items-center gap-2 mt-2 pt-1.5 border-t border-gray-100 dark:border-gray-700">
                <button
                  onClick={() => openReply(tmsg, 'reply')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                >
                  <Reply className="w-3 h-3" /> Yanitla
                </button>
                <button
                  onClick={() => openReply(tmsg, 'replyAll')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                >
                  <ReplyAll className="w-3 h-3" /> Tumune
                </button>
                <button
                  onClick={() => openReply(tmsg, 'forward')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                >
                  <Forward className="w-3 h-3" /> Ilet
                </button>
              </div>

              {replyMode?.msg?.id === tmsg.id && renderReplyForm()}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Yeni Mail Gonder Toggle Button */}
      <div className="p-3 border-b dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60">
        <button
          onClick={() => setShowCompose(!showCompose)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-medium text-sm shadow-md hover:shadow-lg transition-all duration-200 group"
        >
          <div className="flex items-center gap-2">
            <PenLine className="w-4 h-4 group-hover:scale-110 transition-transform" />
            <span>Yeni Mail Gonder</span>
          </div>
          <div className="flex items-center gap-2">
            {profileEmail && <span className="text-xs text-blue-200 opacity-80 hidden sm:inline">{profileEmail}</span>}
            {showCompose ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>
      </div>

      {/* Compose Form - Collapsible */}
      {showCompose && (
        <div className="p-4 border-b dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 space-y-3 animate-in slide-in-from-top-2">
          <div className="space-y-2">
            <input
              type="email"
              value={composeTo}
              onChange={(e) => setComposeTo(e.target.value)}
              placeholder="Alici e-posta"
              className="w-full px-3 py-2 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
            />

            {!showCcBcc && (
              <button
                onClick={() => setShowCcBcc(true)}
                className="text-xs text-blue-600 hover:underline"
              >
                CC / BCC ekle
              </button>
            )}

            {showCcBcc && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={composeCc}
                  onChange={(e) => setComposeCc(e.target.value)}
                  placeholder="CC (virgul ile ayirin)"
                  className="px-3 py-2 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
                />
                <input
                  type="text"
                  value={composeBcc}
                  onChange={(e) => setComposeBcc(e.target.value)}
                  placeholder="BCC (virgul ile ayirin)"
                  className="px-3 py-2 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
                />
              </div>
            )}

            <input
              type="text"
              value={composeSubject}
              onChange={(e) => setComposeSubject(e.target.value)}
              placeholder="Konu"
              className="w-full px-3 py-2 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
            />
          </div>

          <textarea
            value={composeBody}
            onChange={(e) => setComposeBody(e.target.value)}
            placeholder="Mail icerigi"
            rows={4}
            className="w-full px-3 py-2 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
          />

          {/* Attachments */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded hover:bg-gray-200 dark:hover:bg-gray-600 cursor-pointer transition-colors">
                <Paperclip className="w-3.5 h-3.5" />
                Dosya Ekle
                <input
                  type="file"
                  multiple
                  onChange={handleAttachmentChange}
                  className="hidden"
                />
              </label>
              {attachments.length > 0 && (
                <span className="text-xs text-gray-500">{attachments.length} dosya secildi</span>
              )}
            </div>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((file, idx) => (
                  <div key={idx} className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-700 dark:text-blue-300">
                    <Paperclip className="w-3 h-3" />
                    <span className="max-w-[150px] truncate">{file.name}</span>
                    <span className="text-blue-400">({Math.max(1, Math.round(file.size / 1024))} KB)</span>
                    <button onClick={() => removeAttachment(idx)} className="ml-1 hover:text-red-500">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
              <input
                type="checkbox"
                checked={includeSignature}
                onChange={(e) => setIncludeSignature(e.target.checked)}
              />
              Gmail imzami ekle
            </label>

            <button
              onClick={sendMail}
              disabled={sendingMail || !composeTo.trim()}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-60"
            >
              {sendingMail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {sendingMail ? 'Gonderiliyor...' : 'Mail Gonder'}
            </button>
          </div>

          {mailSendInfo && (
            <div className="text-xs text-gray-600 dark:text-gray-300">{mailSendInfo}</div>
          )}
        </div>
      )}

      <div className="p-4 border-b dark:border-gray-700 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold dark:text-white">Google Mail</h2>
            <p className="text-xs text-gray-500">Ilk 30 e-posta + daha fazla yukleme</p>
          </div>
          <button
            onClick={refreshAll}
            disabled={refreshing}
            className="p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
            title="Senkronize Et"
          >
            {refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          </button>
        </div>

        {/* Search Bar */}
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              placeholder="Mail ara... (orn: from:kamil subject:rapor)"
              className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100 placeholder:text-gray-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 focus:border-blue-400 transition-all"
            />
            {searchQuery && (
              <button
                onClick={clearSearch}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            onClick={handleSearch}
            disabled={searching}
            className="px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            Ara
          </button>
        </div>
      </div>

      <div className="max-h-[calc(100vh-210px)] overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="text-sm text-gray-500 text-center py-10">Mail bulunamadi.</div>
        ) : (
          messages.map((msg) => {
            const isExpanded = expandedMessages.has(msg.id);
            const bodyText = typeof msg.body === 'string' ? msg.body : '';
            const snippetText = typeof msg.snippet === 'string' ? msg.snippet : '';
            const hasHtml = !!msg.htmlBody;
            const canExpand = !!(bodyText || hasHtml) && (bodyText.trim() !== snippetText.trim() || hasHtml);
            const msgAttachments = Array.isArray(msg.attachments) ? msg.attachments : [];
            const inlineImages = Array.isArray(msg.inlineImages) ? msg.inlineImages : [];

            return (
              <div key={msg.id} className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 bg-gray-50 dark:bg-gray-700/40">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      {msg.isUnread && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">YENI</span>
                      )}
                      <span className="text-xs text-gray-500">{formatDate(msg.internalDate)}</span>
                    </div>
                    <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 break-words">{msg.subject || '(Konu yok)'}</p>
                    <p className="text-xs text-gray-500 mt-0.5 break-words">{msg.from}</p>

                    {renderMessageContent(msg, isExpanded)}

                    {canExpand && (
                      <button
                        onClick={() => toggleMessageBody(msg.id)}
                        className="mt-1 text-xs text-blue-600 hover:text-blue-700 hover:underline"
                      >
                        {isExpanded ? 'Daha az goster' : 'Tumunu goruntule'}
                      </button>
                    )}

                    {renderInlineImages(inlineImages, msg.id)}
                    {renderAttachmentsList(msgAttachments, msg.id)}

                    {msg.task && (
                      <a href={`/tasks/${msg.task.id}`} className="inline-flex items-center gap-1 mt-2 text-xs text-blue-600 hover:underline">
                        <CheckCircle className="w-3 h-3" />
                        Gorev: {msg.task.title} ({msg.task.status})
                      </a>
                    )}

                    {/* Action Buttons: Reply, Reply All, Forward, Thread */}
                    <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-gray-200 dark:border-gray-600 flex-wrap">
                      <button
                        onClick={() => openReply(msg, 'reply')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-md border border-gray-200 dark:border-gray-600 transition-colors"
                      >
                        <Reply className="w-3.5 h-3.5" /> Yanitla
                      </button>
                      <button
                        onClick={() => openReply(msg, 'replyAll')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-md border border-gray-200 dark:border-gray-600 transition-colors"
                      >
                        <ReplyAll className="w-3.5 h-3.5" /> Tumune Yanitla
                      </button>
                      <button
                        onClick={() => openReply(msg, 'forward')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-md border border-gray-200 dark:border-gray-600 transition-colors"
                      >
                        <Forward className="w-3.5 h-3.5" /> Ilet
                      </button>

                      {msg.threadId && (
                        <button
                          onClick={() => openThread(msg.threadId)}
                          disabled={loadingThread === msg.threadId}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-md border border-blue-200 dark:border-blue-800 transition-colors"
                        >
                          {loadingThread === msg.threadId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <MessageSquare className="w-3.5 h-3.5" />
                          )}
                          {activeThread === msg.threadId ? 'Konusmayi Kapat' : 'Konusma'}
                        </button>
                      )}
                    </div>

                    {/* Reply/Forward form for this message */}
                    {replyMode?.msg?.id === msg.id && renderReplyForm()}

                    {/* Thread View */}
                    {msg.threadId && renderThreadView(msg.threadId)}
                  </div>

                  <div className="flex flex-col gap-1 flex-shrink-0">
                    {!msg.taskCreated && (
                      <button
                        onClick={() => createTaskFromMail(msg.id)}
                        disabled={creatingTask === msg.id}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                        title="Manuel gorev ekle"
                      >
                        {creatingTask === msg.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                        Manuel Gorev
                      </button>
                    )}
                    <button
                      onClick={() => deleteMessage(msg.id)}
                      disabled={deletingMsg === msg.id}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded border border-red-200 dark:border-red-800 disabled:opacity-50"
                      title="Maili sil"
                    >
                      {deletingMsg === msg.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                      Sil
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="p-3 border-t dark:border-gray-700 flex items-center justify-center">
        {nextPageToken ? (
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-60"
          >
            {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {loadingMore ? 'Yukleniyor...' : 'Daha Fazla Mail Goster'}
          </button>
        ) : (
          <span className="text-xs text-gray-500">Tum uygun mailler yuklendi</span>
        )}
      </div>
    </div>
  );
}
