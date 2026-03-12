import { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { Mail, Key, ExternalLink, Save, Download, Upload, FileJson, FileSpreadsheet, RefreshCw, Unlink, MessageSquare, ChevronDown, ChevronUp, Clock, CheckCircle, XCircle, Loader2, Plus, Copy, Trash2, Shield } from 'lucide-react';
import api from '../services/api';

const CONNECTION_ERROR_MESSAGES = {
  oauth_invalid_grant: 'Yetkilendirme kodu gecersiz veya suresi dolmus. Bilgisayarin tarih/saat ayarini kontrol edip tekrar baglayin.',
  invalid_state: 'Baglanti oturumu dogrulanamadi. Ayarlar sayfasindan tekrar deneyin.',
  missing_code: 'Google tarafindan yetkilendirme kodu donmedi. Tekrar baglanin.',
  access_denied: 'Google izin adimi iptal edildi.',
  redirect_uri_mismatch: 'OAuth redirect URI ayari hatali. Sunucu ayarlari kontrol edilmeli.',
  unauthorized_client: 'OAuth istemcisi bu islem icin yetkili degil.',
  invalid_client: 'OAuth istemci kimligi veya sirri gecersiz.',
  oauth_callback_failed: 'Google baglanti adimi tamamlanamadi. Lutfen tekrar deneyin.'
};

function formatConnectionError(providerName, rawCode) {
  const normalizedCode = typeof rawCode === 'string' ? rawCode.trim().toLowerCase() : '';
  const detail = CONNECTION_ERROR_MESSAGES[normalizedCode];

  if (detail) {
    return `${providerName} baglanti hatasi: ${detail}`;
  }

  if (!normalizedCode) {
    return `${providerName} baglanti hatasi`;
  }

  return `${providerName} baglanti hatasi: Beklenmeyen OAuth hatasi (${normalizedCode})`;
}

export default function Settings() {
  const { user } = useAuthStore();
  const [connecting, setConnecting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);

  // AI Settings state
  const [aiSettings, setAiSettings] = useState(null);
  const [aiLoading, setAiLoading] = useState(true);
  const [aiForm, setAiForm] = useState({ provider: 'gemini', geminiKey: '', openaiKey: '' });
  const [aiSaving, setAiSaving] = useState(false);

  // Gmail state
  const [gmailStatus, setGmailStatus] = useState(null);
  const [gmailLoading, setGmailLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncHistoryOpen, setSyncHistoryOpen] = useState(false);
  const [disconnectConfirm, setDisconnectConfirm] = useState(null); // 'gmail' | 'chat' | null

  // Chat state
  const [chatStatus, setChatStatus] = useState(null);
  const [chatLoading, setChatLoading] = useState(true);
  const [connectingChat, setConnectingChat] = useState(false);

  // API Keys state
  const [apiKeys, setApiKeys] = useState([]);
  const [apiKeysLoading, setApiKeysLoading] = useState(true);
  const [showCreateKey, setShowCreateKey] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyPermissions, setNewKeyPermissions] = useState('read_write');
  const [newKeyExpiry, setNewKeyExpiry] = useState('never');
  const [creatingKey, setCreatingKey] = useState(false);
  const [createdKey, setCreatedKey] = useState(null);
  const [keyCopied, setKeyCopied] = useState(false);
  const [revokingKeyId, setRevokingKeyId] = useState(null);

  // Load Gmail status
  useEffect(() => {
    loadGmailStatus();
    loadChatStatus();
    loadAiSettings();
    loadApiKeys();
  }, []);

  // Check URL params for connection results
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('gmail') === 'connected') {
      setMessage({ type: 'success', text: 'Gmail basariyla baglandi!' });
      loadGmailStatus();
      window.history.replaceState({}, '', '/settings');
    } else if (params.get('gmail') === 'error') {
      setMessage({ type: 'error', text: formatConnectionError('Gmail', params.get('message')) });
      window.history.replaceState({}, '', '/settings');
    }
    if (params.get('chat') === 'connected') {
      setMessage({ type: 'success', text: 'Google Chat basariyla baglandi!' });
      loadChatStatus();
      window.history.replaceState({}, '', '/settings');
    } else if (params.get('chat') === 'error') {
      setMessage({ type: 'error', text: formatConnectionError('Google Chat', params.get('message')) });
      window.history.replaceState({}, '', '/settings');
    }
  }, []);

  const loadGmailStatus = async () => {
    try {
      const { data } = await api.get('/gmail/status');
      setGmailStatus(data);
    } catch (error) {
      console.error('Gmail status error:', error);
    } finally {
      setGmailLoading(false);
    }
  };

  const loadChatStatus = async () => {
    try {
      const { data } = await api.get('/google-chat/status');
      setChatStatus(data);
    } catch (error) {
      console.error('Chat status error:', error);
    } finally {
      setChatLoading(false);
    }
  };

  const connectGmail = async () => {
    setConnecting(true);
    try {
      const { data } = await api.get('/gmail/auth-url');
      window.location.href = data.url;
    } catch (error) {
      setMessage({ type: 'error', text: 'Gmail baglanti hatasi' });
      setConnecting(false);
    }
  };

  const connectChat = async () => {
    setConnectingChat(true);
    try {
      const { data } = await api.get('/google-chat/auth-url');
      window.location.href = data.url;
    } catch (error) {
      setMessage({ type: 'error', text: 'Google Chat baglanti hatasi' });
      setConnectingChat(false);
    }
  };

  const syncGmail = async () => {
    setSyncing(true);
    try {
      const { data } = await api.post('/gmail/sync');
      setMessage({ type: 'success', text: `${data.emailsProcessed} email islendi, ${data.synced} gorev olusturuldu` });
      loadGmailStatus();
    } catch (error) {
      const errMsg = error.response?.data?.error;
      setMessage({ type: 'error', text: typeof errMsg === 'string' ? errMsg : 'Senkronizasyon hatasi' });
    } finally {
      setSyncing(false);
    }
  };

  const updateGmailSettings = async (autoSync, syncInterval, autoTaskCreation) => {
    try {
      const payload = {};
      if (typeof autoSync === 'boolean') payload.autoSync = autoSync;
      if (syncInterval !== undefined) payload.syncInterval = syncInterval;
      if (typeof autoTaskCreation === 'boolean') payload.autoTaskCreation = autoTaskCreation;
      await api.put('/gmail/settings', payload);
      loadGmailStatus();
    } catch (error) {
      setMessage({ type: 'error', text: 'Ayar guncelleme hatasi' });
    }
  };

  const disconnectGmail = async () => {
    try {
      await api.delete('/gmail/disconnect');
      setGmailStatus({ connected: false });
      setDisconnectConfirm(null);
      setMessage({ type: 'success', text: 'Gmail baglantisi kesildi' });
    } catch (error) {
      setMessage({ type: 'error', text: 'Baglanti kesme hatasi' });
    }
  };

  const disconnectChat = async () => {
    try {
      await api.delete('/google-chat/disconnect');
      setChatStatus({ connected: false });
      setDisconnectConfirm(null);
      setMessage({ type: 'success', text: 'Google Chat baglantisi kesildi' });
    } catch (error) {
      setMessage({ type: 'error', text: 'Baglanti kesme hatasi' });
    }
  };

  const loadAiSettings = async () => {
    try {
      const { data } = await api.get('/auth/ai-settings');
      setAiSettings(data);
      setAiForm({ provider: data.provider || 'gemini', geminiKey: '', openaiKey: '' });
    } catch (error) {
      setAiSettings(null);
    } finally {
      setAiLoading(false);
    }
  };

  const saveAiSettings = async (e) => {
    e.preventDefault();
    setAiSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const payload = { provider: aiForm.provider };
      if (aiForm.geminiKey.trim()) payload.geminiKey = aiForm.geminiKey.trim();
      if (aiForm.openaiKey.trim()) payload.openaiKey = aiForm.openaiKey.trim();

      await api.put('/auth/ai-settings', payload);
      setMessage({ type: 'success', text: 'AI ayarlari kaydedildi' });
      setAiForm(prev => ({ ...prev, geminiKey: '', openaiKey: '' }));
      loadAiSettings();
    } catch (error) {
      const errMsg = error.response?.data?.error;
      setMessage({ type: 'error', text: typeof errMsg === 'string' ? errMsg : 'AI ayarlari kaydedilemedi' });
    } finally {
      setAiSaving(false);
    }
  };

  const exportJSON = () => {
    window.open('/api/export/tasks/json', '_blank');
  };

  const exportCSV = () => {
    window.open('/api/export/tasks/csv', '_blank');
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);

      const { data: result } = await api.post('/export/tasks/json', data);
      setMessage({
        type: 'success',
        text: `${result.imported}/${result.total} gorev ice aktarildi${result.errors.length > 0 ? ` (${result.errors.length} hata)` : ''}`
      });
    } catch (error) {
      setMessage({ type: 'error', text: 'Ice aktarma hatasi: Gecersiz dosya formati' });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // API Keys functions
  const loadApiKeys = async () => {
    try {
      const { data } = await api.get('/auth/api-keys');
      setApiKeys(data);
    } catch (error) {
      console.error('API keys load error:', error);
    } finally {
      setApiKeysLoading(false);
    }
  };

  const createApiKey = async () => {
    if (!newKeyName.trim()) return;
    setCreatingKey(true);
    try {
      const { data } = await api.post('/auth/api-keys', {
        name: newKeyName.trim(),
        permissions: newKeyPermissions,
        expiresIn: newKeyExpiry === 'never' ? null : newKeyExpiry
      });
      setCreatedKey(data);
      setNewKeyName('');
      setNewKeyPermissions('read_write');
      setNewKeyExpiry('never');
      setShowCreateKey(false);
      loadApiKeys();
    } catch (error) {
      const errMsg = error.response?.data?.error;
      setMessage({ type: 'error', text: typeof errMsg === 'string' ? errMsg : 'API key olusturulamadi' });
    } finally {
      setCreatingKey(false);
    }
  };

  const revokeApiKey = async (id) => {
    setRevokingKeyId(id);
    try {
      await api.delete(`/auth/api-keys/${id}`);
      setMessage({ type: 'success', text: 'API key iptal edildi' });
      loadApiKeys();
    } catch (error) {
      const errMsg = error.response?.data?.error;
      setMessage({ type: 'error', text: typeof errMsg === 'string' ? errMsg : 'API key iptal edilemedi' });
    } finally {
      setRevokingKeyId(null);
    }
  };

  const copyToClipboard = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setKeyCopied(true);
      setTimeout(() => setKeyCopied(false), 2000);
    } catch {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setKeyCopied(true);
      setTimeout(() => setKeyCopied(false), 2000);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('tr-TR');
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Ayarlar</h1>

      {message.text && (
        <div className={`p-4 rounded-lg ${message.type === 'success' ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400' : 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'}`}>
          {typeof message.text === 'string' ? message.text : JSON.stringify(message.text)}
        </div>
      )}

      {/* Gmail Integration */}
      <div className="task-card">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Mail className="w-5 h-5" /> Gmail Entegrasyonu
        </h2>

        {gmailLoading ? (
          <div className="flex items-center gap-2 text-gray-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Yukleniyor...
          </div>
        ) : gmailStatus?.connected ? (
          <div className="space-y-4">
            {/* Connection status */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                  <CheckCircle className="w-3 h-3" /> Bagli
                </span>
                {gmailStatus.connectedAt && (
                  <span className="text-xs text-gray-500">{formatDate(gmailStatus.connectedAt)}</span>
                )}
              </div>
            </div>

            {/* Last sync info */}
            {gmailStatus.recentSyncs?.length > 0 && (
              <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3 text-sm">
                <p className="text-gray-600 dark:text-gray-300">
                  <span className="font-medium">Son senkronizasyon:</span> {formatDate(gmailStatus.recentSyncs[0].syncedAt)}
                </p>
                <p className="text-gray-500 dark:text-gray-400 text-xs mt-1">
                  {gmailStatus.recentSyncs[0].emailsProcessed} email islendi, {gmailStatus.recentSyncs[0].tasksCreated} gorev olusturuldu
                  {gmailStatus.recentSyncs[0].status === 'error' && (
                    <span className="text-red-500 ml-2">Hata: {gmailStatus.recentSyncs[0].errorMessage}</span>
                  )}
                </p>
              </div>
            )}

            {/* Sync button */}
            <button onClick={syncGmail} disabled={syncing} className="btn-primary flex items-center gap-2">
              {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              {syncing ? 'Senkronize ediliyor...' : 'Simdi Senkronize Et'}
            </button>

            {/* Auto sync settings */}
            <div className="border-t dark:border-gray-600 pt-4">
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-medium">Otomatik Senkronizasyon</label>
                <button
                  onClick={() => updateGmailSettings(!gmailStatus.autoSync)}
                  className={`relative w-11 h-6 rounded-full transition-colors ${gmailStatus.autoSync ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${gmailStatus.autoSync ? 'translate-x-5' : ''}`} />
                </button>
              </div>

              {gmailStatus.autoSync && (
                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-600 dark:text-gray-400">Aralik:</label>
                  <select
                    value={gmailStatus.syncInterval}
                    onChange={(e) => updateGmailSettings(true, Number(e.target.value))}
                    className="input w-auto text-sm"
                  >
                    <option value={15}>15 saniye</option>
                    <option value={30}>30 saniye</option>
                    <option value={300}>5 dakika</option>
                    <option value={600}>10 dakika</option>
                    <option value={900}>15 dakika</option>
                    <option value={1800}>30 dakika</option>
                    <option value={3600}>1 saat</option>
                  </select>
                </div>
              )}
            </div>

            {/* Auto Task Creation toggle */}
            <div className="border-t dark:border-gray-600 pt-4">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="text-sm font-medium">Otomatik Gorev Olusturma</label>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Kapali olursa, emailler goruntulenir ancak otomatik gorev olusturulmaz
                  </p>
                </div>
                <button
                  onClick={() => updateGmailSettings(undefined, undefined, !(gmailStatus.autoTaskCreation !== false))}
                  className={`relative w-11 h-6 rounded-full transition-colors ${gmailStatus.autoTaskCreation !== false ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${gmailStatus.autoTaskCreation !== false ? 'translate-x-5' : ''}`} />
                </button>
              </div>
            </div>

            {/* Sync history */}
            {gmailStatus.recentSyncs?.length > 1 && (
              <div className="border-t dark:border-gray-600 pt-4">
                <button
                  onClick={() => setSyncHistoryOpen(!syncHistoryOpen)}
                  className="flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:text-gray-800"
                >
                  <Clock className="w-4 h-4" />
                  Senkronizasyon Gecmisi ({gmailStatus.recentSyncs.length})
                  {syncHistoryOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {syncHistoryOpen && (
                  <div className="mt-2 space-y-2">
                    {gmailStatus.recentSyncs.map((sync) => (
                      <div key={sync.id} className="flex items-center justify-between text-xs bg-gray-50 dark:bg-gray-700/50 rounded p-2">
                        <div className="flex items-center gap-2">
                          {sync.status === 'success' ? (
                            <CheckCircle className="w-3 h-3 text-green-500" />
                          ) : sync.status === 'error' ? (
                            <XCircle className="w-3 h-3 text-red-500" />
                          ) : (
                            <Loader2 className="w-3 h-3 text-blue-500 animate-spin" />
                          )}
                          <span className="text-gray-600 dark:text-gray-400">{formatDate(sync.syncedAt)}</span>
                        </div>
                        <span className="text-gray-500">
                          {sync.emailsProcessed} email, {sync.tasksCreated} gorev
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Disconnect */}
            <div className="border-t dark:border-gray-600 pt-4">
              {disconnectConfirm === 'gmail' ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-red-600">Emin misiniz?</span>
                  <button onClick={disconnectGmail} className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700">Evet</button>
                  <button onClick={() => setDisconnectConfirm(null)} className="px-3 py-1 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300">Iptal</button>
                </div>
              ) : (
                <button
                  onClick={() => setDisconnectConfirm('gmail')}
                  className="flex items-center gap-2 text-sm text-red-600 hover:text-red-700"
                >
                  <Unlink className="w-4 h-4" /> Gmail Baglantisini Kes
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <p className="text-gray-500 mb-4">Gmail hesabinizi baglayarak e-postalarinizdan otomatik gorev olusturabilirsiniz.</p>
            <button onClick={connectGmail} disabled={connecting} className="btn-primary flex items-center gap-2">
              <ExternalLink className="w-4 h-4" />
              {connecting ? 'Baglaniyor...' : 'Gmail Bagla'}
            </button>
          </div>
        )}
      </div>

      {/* Google Chat Integration */}
      <div className="task-card">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <MessageSquare className="w-5 h-5" /> Google Chat Entegrasyonu
        </h2>

        {chatLoading ? (
          <div className="flex items-center gap-2 text-gray-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Yukleniyor...
          </div>
        ) : chatStatus?.connected ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                <CheckCircle className="w-3 h-3" /> Bagli
              </span>
              {chatStatus.connectedAt && (
                <span className="text-xs text-gray-500">{formatDate(chatStatus.connectedAt)}</span>
              )}
            </div>

            <p className="text-sm text-gray-500 dark:text-gray-400">
              Google Chat mesajlarinizi goruntulemek ve gorev olusturmak icin <a href="/google-chat" className="text-blue-600 hover:underline">Google Chat sayfasina</a> gidin.
            </p>

            {disconnectConfirm === 'chat' ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-red-600">Emin misiniz?</span>
                <button onClick={disconnectChat} className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700">Evet</button>
                <button onClick={() => setDisconnectConfirm(null)} className="px-3 py-1 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300">Iptal</button>
              </div>
            ) : (
              <button
                onClick={() => setDisconnectConfirm('chat')}
                className="flex items-center gap-2 text-sm text-red-600 hover:text-red-700"
              >
                <Unlink className="w-4 h-4" /> Google Chat Baglantisini Kes
              </button>
            )}
          </div>
        ) : (
          <div>
            <p className="text-gray-500 mb-4">Google Chat hesabinizi baglayarak mesajlarinizdan gorev olusturabilirsiniz.</p>
            <button onClick={connectChat} disabled={connectingChat} className="btn-primary flex items-center gap-2">
              <ExternalLink className="w-4 h-4" />
              {connectingChat ? 'Baglaniyor...' : 'Google Chat Bagla'}
            </button>
          </div>
        )}
      </div>

      {/* Export/Import */}
      <div className="task-card">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Download className="w-5 h-5" /> Disa/Ice Aktar
        </h2>
        <p className="text-gray-500 mb-4">Gorevlerinizi yedekleyin veya baska bir kaynaktan ice aktarin.</p>

        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-medium mb-2">Disa Aktar</h3>
            <div className="flex gap-2">
              <button onClick={exportJSON} className="btn-secondary flex items-center gap-2">
                <FileJson className="w-4 h-4" />
                JSON
              </button>
              <button onClick={exportCSV} className="btn-secondary flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4" />
                CSV
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-medium mb-2">Ice Aktar</h3>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImport}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="btn-secondary flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              {importing ? 'Ice aktariliyor...' : 'JSON Dosyasi Sec'}
            </button>
            <p className="text-xs text-gray-500 mt-2">Sadece JSON formati desteklenir</p>
          </div>
        </div>
      </div>

      {/* AI Settings */}
      {!aiLoading && aiSettings && (
        <div className="task-card">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Key className="w-5 h-5" /> AI Yapilandirmasi
          </h2>

          {/* Current status */}
          <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg text-sm space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-gray-500">Aktif Saglayici:</span>
              <span className="font-medium capitalize">{aiSettings.provider}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-gray-500">Gemini Key:</span>
              {aiSettings.hasGeminiKey ? (
                <span className="flex items-center gap-1 text-green-600 dark:text-green-400">
                  <CheckCircle className="w-3 h-3" /> {aiSettings.geminiKeyMasked}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-red-500">
                  <XCircle className="w-3 h-3" /> Ayarlanmamis
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-gray-500">OpenAI Key:</span>
              {aiSettings.hasOpenaiKey ? (
                <span className="flex items-center gap-1 text-green-600 dark:text-green-400">
                  <CheckCircle className="w-3 h-3" /> {aiSettings.openaiKeyMasked}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-gray-400">
                  <XCircle className="w-3 h-3" /> Ayarlanmamis
                </span>
              )}
            </div>
          </div>

          <form onSubmit={saveAiSettings} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">AI Saglayici</label>
              <select
                value={aiForm.provider}
                onChange={(e) => setAiForm({ ...aiForm, provider: e.target.value })}
                className="input w-auto"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Gemini API Key</label>
              <input
                type="password"
                className="input"
                value={aiForm.geminiKey}
                onChange={(e) => setAiForm({ ...aiForm, geminiKey: e.target.value })}
                placeholder={aiSettings.hasGeminiKey ? 'Degistirmek icin yeni key girin' : 'AIzaSy...'}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">OpenAI API Key</label>
              <input
                type="password"
                className="input"
                value={aiForm.openaiKey}
                onChange={(e) => setAiForm({ ...aiForm, openaiKey: e.target.value })}
                placeholder={aiSettings.hasOpenaiKey ? 'Degistirmek icin yeni key girin' : 'sk-...'}
              />
            </div>

            <button type="submit" disabled={aiSaving} className="btn-primary flex items-center gap-2">
              <Save className="w-4 h-4" />
              {aiSaving ? 'Kaydediliyor...' : 'AI Ayarlarini Kaydet'}
            </button>
          </form>
        </div>
      )}

      {/* API Keys */}
      <div className="task-card">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Shield className="w-5 h-5" /> API Anahtarlari
        </h2>
        <p className="text-gray-500 text-sm mb-4">
          Harici sistemler (Claude, GPT, n8n, vb.) icin API anahtarlari olusturun ve yonetin.
        </p>

        {/* Created key display */}
        {createdKey && (
          <div className="mb-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <p className="text-sm font-medium text-yellow-800 dark:text-yellow-300 mb-2">
              API anahtariniz olusturuldu. Bu anahtari simdi kaydedin, tekrar gosterilemez!
            </p>
            <div className="flex items-center gap-2 mb-3">
              <code className="flex-1 p-2 bg-white dark:bg-gray-800 rounded border text-xs font-mono break-all">
                {createdKey.key}
              </code>
              <button
                onClick={() => copyToClipboard(createdKey.key)}
                className="btn-secondary flex items-center gap-1 shrink-0"
              >
                <Copy className="w-4 h-4" />
                {keyCopied ? 'Kopyalandi!' : 'Kopyala'}
              </button>
            </div>
            <div className="text-xs text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 rounded p-2 font-mono">
              curl -H "x-api-key: {createdKey.key}" http://localhost:3001/api/v1/tasks
            </div>
            <button
              onClick={() => setCreatedKey(null)}
              className="mt-3 text-xs text-gray-500 hover:text-gray-700"
            >
              Bu mesaji kapat
            </button>
          </div>
        )}

        {/* Create new key */}
        {showCreateKey ? (
          <div className="mb-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-3">
            <div>
              <label className="block text-sm font-medium mb-1">Anahtar Adi</label>
              <input
                type="text"
                className="input"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Ornek: Claude Desktop, n8n Workflow"
                maxLength={100}
              />
            </div>
            <div className="flex gap-4">
              <div className="flex-1">
                <label className="block text-sm font-medium mb-1">Yetki</label>
                <select
                  value={newKeyPermissions}
                  onChange={(e) => setNewKeyPermissions(e.target.value)}
                  className="input"
                >
                  <option value="read_write">Okuma-Yazma</option>
                  <option value="read_only">Salt Okunur</option>
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-sm font-medium mb-1">Gecerlilik Suresi</label>
                <select
                  value={newKeyExpiry}
                  onChange={(e) => setNewKeyExpiry(e.target.value)}
                  className="input"
                >
                  <option value="never">Suresiz</option>
                  <option value="30d">30 gun</option>
                  <option value="90d">90 gun</option>
                  <option value="1y">1 yil</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={createApiKey}
                disabled={creatingKey || !newKeyName.trim()}
                className="btn-primary flex items-center gap-2"
              >
                {creatingKey ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {creatingKey ? 'Olusturuluyor...' : 'Olustur'}
              </button>
              <button
                onClick={() => setShowCreateKey(false)}
                className="btn-secondary"
              >
                Iptal
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowCreateKey(true)}
            className="btn-primary flex items-center gap-2 mb-4"
          >
            <Plus className="w-4 h-4" /> Yeni Anahtar Olustur
          </button>
        )}

        {/* Key list */}
        {apiKeysLoading ? (
          <div className="flex items-center gap-2 text-gray-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Yukleniyor...
          </div>
        ) : apiKeys.length === 0 ? (
          <p className="text-sm text-gray-400">Henuz API anahtari olusturulmamis.</p>
        ) : (
          <div className="space-y-2">
            {apiKeys.map((key) => (
              <div
                key={key.id}
                className={`flex items-center justify-between p-3 rounded-lg border ${
                  key.isRevoked
                    ? 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 opacity-60'
                    : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm truncate">{key.name}</span>
                    <code className="text-xs text-gray-500 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">
                      {key.keyPrefix}...
                    </code>
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${
                      key.permissions === 'read_only'
                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                        : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                    }`}>
                      {key.permissions === 'read_only' ? 'Salt Okunur' : 'Okuma-Yazma'}
                    </span>
                    {key.isRevoked && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
                        Iptal Edildi
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span>Olusturulma: {formatDate(key.createdAt)}</span>
                    <span>Son Kullanim: {key.lastUsedAt ? formatDate(key.lastUsedAt) : 'Hic'}</span>
                    {key.expiresAt && (
                      <span className={new Date(key.expiresAt) < new Date() ? 'text-red-500' : ''}>
                        Bitis: {formatDate(key.expiresAt)}
                      </span>
                    )}
                  </div>
                </div>
                {!key.isRevoked && (
                  <button
                    onClick={() => revokeApiKey(key.id)}
                    disabled={revokingKeyId === key.id}
                    className="ml-2 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded shrink-0"
                    title="Anahtari Iptal Et"
                  >
                    {revokingKeyId === key.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
