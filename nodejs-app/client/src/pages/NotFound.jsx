import { useNavigate } from 'react-router-dom';

export default function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 p-4">
      <div className="text-center max-w-md">
        <div className="text-8xl font-black text-gray-200 dark:text-gray-700 mb-4">404</div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white mb-2">Sayfa Bulunamadı</h1>
        <p className="text-gray-500 dark:text-gray-400 mb-6 text-sm">
          Aradığınız sayfa mevcut değil veya taşınmış olabilir.
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={() => navigate(-1)}
            className="px-5 py-2.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-sm font-medium"
          >
            Geri Dön
          </button>
          <button
            onClick={() => navigate('/')}
            className="px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
          >
            Ana Sayfaya Git
          </button>
        </div>
      </div>
    </div>
  );
}
