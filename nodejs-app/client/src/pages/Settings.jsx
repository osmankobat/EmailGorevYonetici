import { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { Mail, Key, User, ExternalLink, Save, Eye, EyeOff, Download, Upload, FileJson, FileSpreadsheet, Shield, RefreshCw, Unlink, MessageSquare, ChevronDown, ChevronUp, Clock, CheckCircle, XCircle, AlertCircle, Loader2 } from 'lucide-react';
import api from '../services/api';

export default function Settings() {
  const { user } = useAuthStore();
  const [connecting, setConnecting] = useState(false);
  const [profile, setProfile] = useState({ fullName: '', email: '' });
  const [passwords, setPasswords] = useState({ current: '', new: '', confirm: '' });
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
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

  useEffect(() => {
    if (user) {
      setProfile({ fullName: user.fullName || '', email: user.email || '' });
    }
  }, [user]);

  // Load Gmail status
  useEffect(() => {
    loadGmailStatus();
    loadChatStatus();
    loadAiSettings();
  }, []);

  // Check URL params for connection results
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('gmail') === 'connected') {
      setMessage({ type: 'success', text: 'Gmail basariyla baglandi!' });
      loadGmailStatus();
      window.history.replaceState({}, '', '/settings');
    } else if (params.get('gmail') === 'error') {
      setMessage({ type: 'error', text: `Gmail baglanti hatasi: ${params.get('message') || ''}` });
      window.history.replaceState({}, '', '/settings');
    }
    if (params.get('chat') === 'connected') {
      setMessage({ type: 'success', text: 'Google Chat basariyla baglandi!' });
      loadChatStatus();
      window.history.replaceState({}, '', '/settings');
    } else if (params.get('chat') === 'error') {
      setMessage({ type: 'error', text: `Google Chat baglanti hatasi: ${params.get('message') || ''}` });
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
      setMessage({ type: 'error', text: error.response?.data?.error || 'Senkronizasyon hatasi' });
    } finally {
      setSyncing(false);
    }
  };

  const updateGmailSettings = async (autoSync, syncInterval) => {
    try {
      await api.put('/gmail/settings', { autoSync, syncInterval });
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
      // Non-admin users will get 403, just hide the section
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
      setMessage({ type: 'error', text: error.response?.data?.error || 'AI ayarlari kaydedilemedi' });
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

  const updateProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      await api.put('/auth/profile', profile);
      setMessage({ type: 'success', text: 'Profil guncellendi' });
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.error || 'Guncelleme hatasi' });
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (passwords.new !== passwords.confirm) {
      setMessage({ type: 'error', text: 'Sifreler eslesmiyor' });
      return;
    }
    if (passwords.new.length < 6) {
      setMessage({ type: 'error', text: 'Sifre en az 6 karakter olmali' });
      return;
    }
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      await api.put('/auth/password', { currentPassword: passwords.current, newPassword: passwords.new });
      setMessage({ type: 'success', text: 'Sifre degistirildi' });
      setPasswords({ current: '', new: '', confirm: '' });
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.error || 'Sifre degistirme hatasi' });
    } finally {
      setSaving(false);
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
          {message.text}
        </div>
      )}

      {/* Profile */}
      <div className="task-card">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <User className="w-5 h-5" /> Profil Bilgileri
        </h2>
        <form onSubmit={updateProfile} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Ad Soyad</label>
            <input
              type="text"
              className="input"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input type="email" className="input bg-gray-100 dark:bg-gray-700" value={profile.email} disabled />
            <p className="text-xs text-gray-500 mt-1">Email degistirilemez</p>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Kullanici Adi</label>
            <input type="text" className="input bg-gray-100 dark:bg-gray-700" value={user?.username} disabled />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Rol</label>
            <input type="text" className="input bg-gray-100 dark:bg-gray-700 capitalize" value={user?.role} disabled />
          </div>
          <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
            <Save className="w-4 h-4" />
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </form>
      </div>

      {/* 2FA */}
      <div className="task-card">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Shield className="w-5 h-5" /> Iki Faktorlu Dogrulama (2FA)
        </h2>
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${user?.twoFactorEnabled ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'}`}>
              {user?.twoFactorEnabled ? (
                <><CheckCircle className="w-3 h-3" /> Aktif</>
              ) : (
                <><XCircle className="w-3 h-3" /> Pasif</>
              )}
            </span>
          </div>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {user?.twoFactorEnabled
            ? 'Giris yaparken email adresinize gonderilen 6 haneli dogrulama kodunu girmeniz gerekecektir.'
            : 'Iki faktorlu dogrulama aktif degil.'}
        </p>
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-2 flex items-center gap-1">
          <AlertCircle className="w-3 h-3" />
          Bu ayar yonetici tarafindan kontrol edilmektedir
        </p>
      </div>

      {/* Change Password */}
      <div className="task-card">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Key className="w-5 h-5" /> Sifre Degistir
        </h2>
        <form onSubmit={changePassword} className="space-y-4">
          <div className="relative">
            <label className="block text-sm font-medium mb-1">Mevcut Sifre</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              className="input pr-10"
              value={passwords.current}
              onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
              required
            />
          </div>
          <div className="relative">
            <label className="block text-sm font-medium mb-1">Yeni Sifre</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              className="input pr-10"
              value={passwords.new}
              onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
              required
              minLength={6}
            />
          </div>
          <div className="relative">
            <label className="block text-sm font-medium mb-1">Yeni Sifre (Tekrar)</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              className="input pr-10"
              value={passwords.confirm}
              onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
              required
            />
            <button
              type="button"
              onClick={() => setShowPasswords(!showPasswords)}
              className="absolute right-3 top-8 text-gray-400 hover:text-gray-600"
            >
              {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'Degistiriliyor...' : 'Sifreyi Degistir'}
          </button>
        </form>
      </div>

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
    </div>
  );
}
