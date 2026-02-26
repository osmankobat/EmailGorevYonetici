import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export function useKeyboardShortcuts() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore if typing in input/textarea
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      // Ctrl/Cmd + key shortcuts
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'k':
            e.preventDefault();
            // Open search (could trigger a search modal)
            document.querySelector('[data-search-input]')?.focus();
            break;
          case 'n':
            e.preventDefault();
            // New task - dispatch custom event
            window.dispatchEvent(new CustomEvent('shortcut:newTask'));
            break;
        }
        return;
      }

      // Single key shortcuts (when not in input)
      switch (e.key) {
        case 'g':
          // Wait for second key
          const handleSecondKey = (e2) => {
            switch (e2.key) {
              case 'd': navigate('/'); break;
              case 't': navigate('/tasks'); break;
              case 'k': navigate('/kanban'); break;
              case 'c': navigate('/calendar'); break;
              case 'r': navigate('/reports'); break;
              case 's': navigate('/settings'); break;
            }
            document.removeEventListener('keydown', handleSecondKey);
          };
          document.addEventListener('keydown', handleSecondKey, { once: true });
          setTimeout(() => document.removeEventListener('keydown', handleSecondKey), 1000);
          break;
        case '?':
          window.dispatchEvent(new CustomEvent('shortcut:help'));
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);
}

export const SHORTCUTS = [
  { keys: ['Ctrl', 'K'], description: 'Arama' },
  { keys: ['Ctrl', 'N'], description: 'Yeni görev' },
  { keys: ['G', 'D'], description: 'Dashboard\'a git' },
  { keys: ['G', 'T'], description: 'Görevlere git' },
  { keys: ['G', 'K'], description: 'Kanban\'a git' },
  { keys: ['G', 'C'], description: 'Takvime git' },
  { keys: ['G', 'R'], description: 'Raporlara git' },
  { keys: ['G', 'S'], description: 'Ayarlara git' },
  { keys: ['?'], description: 'Kısayolları göster' }
];
