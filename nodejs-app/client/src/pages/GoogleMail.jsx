import { useEffect, useState } from 'react';
import { Mail, RefreshCw, ExternalLink, Loader2, Plus, CheckCircle, Paperclip, Image as ImageIcon, Send, ChevronDown, ChevronUp, PenLine, Search, X } from 'lucide-react';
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
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [sendingMail, setSendingMail] = useState(false);
  const [mailSendInfo, setMailSendInfo] = useState('');
  const [showCompose, setShowCompose] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);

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

  const sendMail = async () => {
    if (!composeTo.trim() || sendingMail) return;

    setSendingMail(true);
    setMailSendInfo('');
    try {
      await api.post('/gmail/send', {
        to: composeTo.trim(),
        subject: composeSubject,
        body: composeBody,
        includeSignature,
        signatureHtml
      });
      setComposeSubject('');
      setComposeBody('');
      setMailSendInfo('Mail başarıyla gönderildi.');
    } catch (error) {
      if (error?.response?.status === 401) {
        setConnected(false);
        return;
      }
      setMailSendInfo(error?.response?.data?.error || 'Mail gönderimi başarısız.');
    } finally {
      setSendingMail(false);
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

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Yeni Mail Gönder Toggle Button */}
      <div className="p-3 border-b dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60">
        <button
          onClick={() => setShowCompose(!showCompose)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-medium text-sm shadow-md hover:shadow-lg transition-all duration-200 group"
        >
          <div className="flex items-center gap-2">
            <PenLine className="w-4 h-4 group-hover:scale-110 transition-transform" />
            <span>Yeni Mail Gönder</span>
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input
              type="email"
              value={composeTo}
              onChange={(e) => setComposeTo(e.target.value)}
              placeholder="Alıcı e-posta"
              className="px-3 py-2 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
            />
            <input
              type="text"
              value={composeSubject}
              onChange={(e) => setComposeSubject(e.target.value)}
              placeholder="Konu"
              className="px-3 py-2 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
            />
          </div>

          <textarea
            value={composeBody}
            onChange={(e) => setComposeBody(e.target.value)}
            placeholder="Mail içeriği"
            rows={4}
            className="w-full px-3 py-2 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
          />

          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
              <input
                type="checkbox"
                checked={includeSignature}
                onChange={(e) => setIncludeSignature(e.target.checked)}
              />
              Gmail imzamı ekle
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
            <p className="text-xs text-gray-500">İlk 30 e-posta + daha fazla yükleme</p>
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
              placeholder="Mail ara... (örn: from:kamil subject:rapor)"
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
            const bodyText = typeof msg.body === 'string' ? msg.body : '';
            const snippetText = typeof msg.snippet === 'string' ? msg.snippet : '';
            const isExpanded = expandedMessages.has(msg.id);
            const previewText = snippetText || (bodyText ? bodyText.slice(0, 280) : '-');
            const fullText = bodyText || previewText;
            const canExpand = !!bodyText && bodyText.trim() !== previewText.trim();
            const attachments = Array.isArray(msg.attachments) ? msg.attachments : [];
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
                    <p className="text-sm text-gray-700 dark:text-gray-300 mt-2 whitespace-pre-wrap break-words">
                      {isExpanded ? fullText : previewText}
                    </p>

                    {canExpand && (
                      <button
                        onClick={() => toggleMessageBody(msg.id)}
                        className="mt-1 text-xs text-blue-600 hover:text-blue-700 hover:underline"
                      >
                        {isExpanded ? 'Daha az goster' : 'Tumunu goruntule'}
                      </button>
                    )}

                    {inlineImages.length > 0 && (
                      <div className="mt-3">
                        <div className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 mb-2">
                          <ImageIcon className="w-3 h-3" />
                          Resimler ({inlineImages.length})
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {inlineImages.map((image) => {
                            const imageName = image.filename || 'resim';
                            const imageUrl = image.downloadUrl;
                            return (
                              <a
                                key={`${msg.id}-${image.id}`}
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
                    )}

                    {attachments.length > 0 && (
                      <div className="mt-3">
                        <div className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 mb-2">
                          <Paperclip className="w-3 h-3" />
                          Ekler ({attachments.length})
                        </div>
                        <div className="space-y-1">
                          {attachments.map((attachment) => {
                            const filename = attachment.filename || 'dosya';
                            const kbSize = attachment.size ? `${Math.max(1, Math.round(attachment.size / 1024))} KB` : '-';
                            return (
                              <a
                                key={`${msg.id}-${attachment.id}`}
                                href={attachment.downloadUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between gap-3 px-2 py-1.5 rounded border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs hover:bg-gray-100 dark:hover:bg-gray-700"
                                title={filename}
                              >
                                <span className="truncate text-gray-700 dark:text-gray-200">{filename}</span>
                                <span className="text-gray-500 whitespace-nowrap">{kbSize}</span>
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {msg.task && (
                      <a href={`/tasks/${msg.task.id}`} className="inline-flex items-center gap-1 mt-2 text-xs text-blue-600 hover:underline">
                        <CheckCircle className="w-3 h-3" />
                        Gorev: {msg.task.title} ({msg.task.status})
                      </a>
                    )}
                  </div>

                  {!msg.taskCreated && (
                    <button
                      onClick={() => createTaskFromMail(msg.id)}
                      disabled={creatingTask === msg.id}
                      className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                      title="Manuel gorev ekle"
                    >
                      {creatingTask === msg.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                      Manuel Gorev
                    </button>
                  )}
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
