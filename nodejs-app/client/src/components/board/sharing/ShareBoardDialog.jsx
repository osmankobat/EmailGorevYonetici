import { useState } from 'react';
import { useBoardStore } from '../../../store/boardStore';
import { X, Share2, Copy, Link2, Globe, Lock, Check } from 'lucide-react';

export default function ShareBoardDialog({ onClose }) {
  const { currentBoard, shareBoard, unshareBoard } = useBoardStore();
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!currentBoard) return null;

  const shareUrl = currentBoard.shareToken
    ? `${window.location.origin}/shared/${currentBoard.shareToken}`
    : null;

  const handleToggleShare = async () => {
    setLoading(true);
    try {
      if (currentBoard.shareToken) {
        await unshareBoard(currentBoard.id);
      } else {
        await shareBoard(currentBoard.id);
      }
    } catch { /* */ }
    setLoading(false);
  };

  const handleCopy = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md mx-4"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Share2 className="w-4 h-4" /> Pano Paylaşımı
          </h2>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Public toggle */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {currentBoard.shareToken ? (
                <div className="w-10 h-10 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                  <Globe className="w-5 h-5 text-green-600 dark:text-green-400" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                  <Lock className="w-5 h-5 text-gray-400" />
                </div>
              )}
              <div>
                <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                  {currentBoard.shareToken ? 'Herkese Açık' : 'Gizli'}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {currentBoard.shareToken
                    ? 'Linke sahip herkes görüntüleyebilir'
                    : 'Sadece üyeler erişebilir'}
                </p>
              </div>
            </div>
            <button
              onClick={handleToggleShare}
              disabled={loading}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                currentBoard.shareToken ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
              } ${loading ? 'opacity-50' : ''}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                currentBoard.shareToken ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </div>

          {/* Share link */}
          {shareUrl && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400">Paylaşım Linki</label>
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2">
                  <Link2 className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <span className="text-sm text-gray-700 dark:text-gray-300 truncate">{shareUrl}</span>
                </div>
                <button
                  onClick={handleCopy}
                  className={`flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    copied
                      ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Kopyalandı' : 'Kopyala'}
                </button>
              </div>
              <p className="text-[11px] text-gray-400">
                Bu linke sahip herkes panoyu salt okunur olarak görüntüleyebilir.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
