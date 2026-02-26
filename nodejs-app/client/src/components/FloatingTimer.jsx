import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Square, X } from 'lucide-react';
import api from '../services/api';

export default function FloatingTimer() {
  const [runningEntry, setRunningEntry] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    checkRunningTimer();
    const interval = setInterval(checkRunningTimer, 30000); // Check every 30 seconds
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let interval;
    if (runningEntry) {
      interval = setInterval(() => {
        const start = new Date(runningEntry.startTime);
        setElapsed(Math.floor((Date.now() - start.getTime()) / 1000));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [runningEntry]);

  const checkRunningTimer = async () => {
    try {
      const { data } = await api.get('/time-entries/running');
      setRunningEntry(data);
    } catch (error) {
      // Ignore errors
    }
  };

  const stopTimer = async () => {
    if (!runningEntry) return;
    try {
      await api.post(`/time-entries/stop/${runningEntry.id}`);
      setRunningEntry(null);
      setElapsed(0);
    } catch (error) {
      console.error('Timer stop error:', error);
    }
  };

  const formatDuration = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!runningEntry) return null;

  if (minimized) {
    return (
      <button
        onClick={() => setMinimized(false)}
        className="fixed bottom-4 right-4 bg-blue-600 text-white p-3 rounded-full shadow-lg hover:bg-blue-700 z-50 animate-pulse"
      >
        <Clock className="w-5 h-5" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 p-4 z-50 min-w-[250px]">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-blue-600">
          <Clock className="w-4 h-4 animate-pulse" />
          <span className="text-sm font-medium">Timer Çalışıyor</span>
        </div>
        <button onClick={() => setMinimized(true)} className="text-gray-400 hover:text-gray-600">
          <X className="w-4 h-4" />
        </button>
      </div>
      
      <Link 
        to={`/tasks/${runningEntry.taskId}`}
        className="block text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 truncate mb-2"
      >
        {runningEntry.task?.title || 'Görev'}
      </Link>
      
      <div className="flex items-center justify-between">
        <span className="text-2xl font-mono font-bold text-gray-800 dark:text-white">
          {formatDuration(elapsed)}
        </span>
        <button 
          onClick={stopTimer}
          className="bg-red-500 hover:bg-red-600 text-white p-2 rounded-lg"
        >
          <Square className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
