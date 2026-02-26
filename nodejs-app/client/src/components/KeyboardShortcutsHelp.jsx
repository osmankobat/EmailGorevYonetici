import { useState, useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';
import { SHORTCUTS } from '../hooks/useKeyboardShortcuts';

export default function KeyboardShortcutsHelp() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const handleHelp = () => setShow(true);
    window.addEventListener('shortcut:help', handleHelp);
    return () => window.removeEventListener('shortcut:help', handleHelp);
  }, []);

  if (!show) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShow(false)}>
      <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Keyboard className="w-5 h-5" />
            Klavye Kısayolları
          </h2>
          <button onClick={() => setShow(false)}><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-3">
          {SHORTCUTS.map((shortcut, i) => (
            <div key={i} className="flex items-center justify-between">
              <span className="text-gray-600 dark:text-gray-300">{shortcut.description}</span>
              <div className="flex gap-1">
                {shortcut.keys.map((key, j) => (
                  <span key={j}>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm font-mono">
                      {key}
                    </kbd>
                    {j < shortcut.keys.length - 1 && <span className="mx-1 text-gray-400">+</span>}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="p-4 border-t dark:border-gray-700 text-center text-sm text-gray-500">
          <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded font-mono">?</kbd> tuşuna basarak bu pencereyi açabilirsiniz
        </div>
      </div>
    </div>
  );
}
