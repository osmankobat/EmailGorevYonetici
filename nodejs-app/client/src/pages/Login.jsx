import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Mail, Lock, User, ArrowLeft, RefreshCw } from 'lucide-react';

export default function Login() {
  const [isRegister, setIsRegister] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', username: '', fullName: '' });
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // 2FA state
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpInputRef = useRef(null);

  const { login, register, isAuthenticated, pendingTwoFactor, twoFactorEmail, verifyOtp, resendOtp, cancelTwoFactor } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/');
    }
  }, [isAuthenticated, navigate]);

  // Focus OTP input when 2FA screen shows
  useEffect(() => {
    if (pendingTwoFactor && otpInputRef.current) {
      otpInputRef.current.focus();
    }
  }, [pendingTwoFactor]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const deviceInfo = `${navigator.userAgent.substring(0, 100)}`;

      if (isRegister) {
        await register({ ...form, deviceInfo });
      } else {
        const result = await login(form.email, form.password, deviceInfo, rememberMe);
        if (result.requires2FA) {
          setResendCooldown(60);
          setLoading(false);
          return;
        }
      }
      navigate('/');
    } catch (err) {
      const errData = err.response?.data;
      if (errData?.details?.length) {
        setError(errData.details.map(d => d.message).join(', '));
      } else {
        setError(errData?.error || 'Bir hata olustu');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setOtpLoading(true);

    try {
      await verifyOtp(otpCode);
      navigate('/');
    } catch (err) {
      const errData = err.response?.data;
      if (errData?.details?.length) {
        setError(errData.details.map(d => d.message).join(', '));
      } else {
        setError(errData?.error || 'Dogrulama hatasi');
      }
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setError('');

    try {
      await resendOtp();
      setResendCooldown(60);
      setOtpCode('');
    } catch (err) {
      setError(err.response?.data?.error || 'Kod gonderme hatasi');
    }
  };

  const handleBack = () => {
    cancelTwoFactor();
    setOtpCode('');
    setError('');
  };

  // 2FA OTP Verification Screen
  if (pendingTwoFactor) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
              <Mail className="w-8 h-8 text-blue-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-800">Dogrulama Kodu</h1>
            <p className="text-gray-500 mt-2">
              Dogrulama kodu <span className="font-medium text-gray-700">{twoFactorEmail}</span> adresine gonderildi
            </p>
          </div>

          {error && (
            <div className="bg-red-50 text-red-600 px-4 py-3 rounded-lg mb-4 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <input
                ref={otpInputRef}
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6 haneli kod"
                className="input text-center text-2xl tracking-widest font-mono"
                value={otpCode}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setOtpCode(val);
                }}
                required
              />
            </div>

            <button
              type="submit"
              disabled={otpLoading || otpCode.length !== 6}
              className="btn-primary w-full"
            >
              {otpLoading ? 'Dogrulanıyor...' : 'Dogrula'}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between">
            <button
              onClick={handleBack}
              className="flex items-center gap-1 text-gray-500 hover:text-gray-700 text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              Geri Don
            </button>

            <button
              onClick={handleResendOtp}
              disabled={resendCooldown > 0}
              className="flex items-center gap-1 text-blue-600 hover:text-blue-700 text-sm disabled:text-gray-400"
            >
              <RefreshCw className="w-4 h-4" />
              {resendCooldown > 0 ? `Tekrar gonder (${resendCooldown}s)` : 'Kodu Tekrar Gonder'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center mb-4">
            <img src="/abc_logo.png" alt="ABC" className="w-32 h-32 object-contain" />
          </div>
          <h1 className="text-2xl font-bold text-gray-800">ABC Gorev Yoneticisi</h1>
          <p className="text-gray-500 mt-2">{isRegister ? 'Hesap olustur' : 'Giris yap'}</p>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 px-4 py-3 rounded-lg mb-4 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Kullanici adi"
                  className="input pl-10"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  required
                />
              </div>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Ad Soyad"
                  className="input pl-10"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                />
              </div>
            </>
          )}

          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="email"
              placeholder="Email"
              className="input pl-10"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>

          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="password"
              placeholder="Sifre"
              className="input pl-10"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
          </div>

          {!isRegister && (
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-600">Beni hatirla</span>
            </label>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Yukleniyor...' : isRegister ? 'Kayit Ol' : 'Giris Yap'}
          </button>
        </form>

        {!isRegister && (
          <div className="text-center mt-3">
            <Link to="/forgot-password" className="text-sm text-blue-600 hover:underline">
              Sifremi unuttum
            </Link>
          </div>
        )}

        <p className="text-center mt-6 text-gray-500">
          {isRegister ? 'Zaten hesabin var mi?' : 'Hesabin yok mu?'}{' '}
          <button onClick={() => setIsRegister(!isRegister)} className="text-blue-600 font-medium hover:underline">
            {isRegister ? 'Giris yap' : 'Kayit ol'}
          </button>
        </p>
      </div>
    </div>
  );
}
