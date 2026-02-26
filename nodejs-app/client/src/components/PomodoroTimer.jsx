import { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Coffee, Brain } from 'lucide-react';

const MODES = {
  work: { duration: 25 * 60, label: 'Çalışma', color: 'text-red-500', bg: 'bg-red-500' },
  shortBreak: { duration: 5 * 60, label: 'Kısa Mola', color: 'text-green-500', bg: 'bg-green-500' },
  longBreak: { duration: 15 * 60, label: 'Uzun Mola', color: 'text-blue-500', bg: 'bg-blue-500' }
};

export default function PomodoroTimer({ onComplete }) {
  const [mode, setMode] = useState('work');
  const [timeLeft, setTimeLeft] = useState(MODES.work.duration);
  const [isRunning, setIsRunning] = useState(false);
  const [sessions, setSessions] = useState(0);
  const intervalRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    if (isRunning && timeLeft > 0) {
      intervalRef.current = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      handleComplete();
    }

    return () => clearInterval(intervalRef.current);
  }, [isRunning, timeLeft]);

  const handleComplete = () => {
    setIsRunning(false);
    playSound();
    
    if (mode === 'work') {
      const newSessions = sessions + 1;
      setSessions(newSessions);
      onComplete?.();
      
      // After 4 work sessions, take a long break
      if (newSessions % 4 === 0) {
        switchMode('longBreak');
      } else {
        switchMode('shortBreak');
      }
    } else {
      switchMode('work');
    }
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    setTimeLeft(MODES[newMode].duration);
    setIsRunning(false);
  };

  const playSound = () => {
    if (audioRef.current) {
      audioRef.current.play().catch(() => {});
    }
    // Also try browser notification
    if (Notification.permission === 'granted') {
      new Notification('Pomodoro', {
        body: mode === 'work' ? 'Çalışma süresi bitti! Mola zamanı.' : 'Mola bitti! Çalışmaya devam.',
        icon: '/favicon.ico'
      });
    }
  };

  const toggleTimer = () => {
    setIsRunning(!isRunning);
  };

  const resetTimer = () => {
    setIsRunning(false);
    setTimeLeft(MODES[mode].duration);
  };

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const progress = ((MODES[mode].duration - timeLeft) / MODES[mode].duration) * 100;

  return (
    <div className="task-card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold flex items-center gap-2">
          <Brain className="w-5 h-5" />
          Pomodoro Timer
        </h3>
        <span className="text-sm text-gray-500">{sessions} oturum</span>
      </div>

      {/* Mode Tabs */}
      <div className="flex gap-2 mb-6">
        {Object.entries(MODES).map(([key, { label, color }]) => (
          <button
            key={key}
            onClick={() => switchMode(key)}
            className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
              mode === key 
                ? `${MODES[key].bg} text-white` 
                : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Timer Display */}
      <div className="relative flex items-center justify-center mb-6">
        <svg className="w-48 h-48 transform -rotate-90">
          <circle
            cx="96"
            cy="96"
            r="88"
            stroke="currentColor"
            strokeWidth="8"
            fill="none"
            className="text-gray-200 dark:text-gray-700"
          />
          <circle
            cx="96"
            cy="96"
            r="88"
            stroke="currentColor"
            strokeWidth="8"
            fill="none"
            strokeDasharray={2 * Math.PI * 88}
            strokeDashoffset={2 * Math.PI * 88 * (1 - progress / 100)}
            className={MODES[mode].color}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className={`text-5xl font-mono font-bold ${MODES[mode].color}`}>
            {formatTime(timeLeft)}
          </span>
          <span className="text-sm text-gray-500 mt-1">{MODES[mode].label}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-4">
        <button
          onClick={resetTimer}
          className="p-3 rounded-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300"
        >
          <RotateCcw className="w-5 h-5" />
        </button>
        <button
          onClick={toggleTimer}
          className={`p-4 rounded-full text-white ${MODES[mode].bg} hover:opacity-90`}
        >
          {isRunning ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
        </button>
        <button
          onClick={() => switchMode(mode === 'work' ? 'shortBreak' : 'work')}
          className="p-3 rounded-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300"
        >
          <Coffee className="w-5 h-5" />
        </button>
      </div>

      {/* Hidden audio element */}
      <audio ref={audioRef} preload="auto">
        <source src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2teleQAA" type="audio/wav" />
      </audio>
    </div>
  );
}
