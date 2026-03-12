import { useState, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { User, Key, Save, Eye, EyeOff, Shield, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import api from '../services/api';

export default function Profile() {
  const { user } = useAuthStore();
  const [profile, setProfile] = useState({ fullName: '', email: '' });
  const [passwords, setPasswords] = useState({ current: '', new: '', confirm: '' });
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    if (user) {
      setProfile({ fullName: user.fullName || '', email: user.email || '' });
    }
  }, [user]);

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

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Profil</h1>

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
    </div>
  );
}
