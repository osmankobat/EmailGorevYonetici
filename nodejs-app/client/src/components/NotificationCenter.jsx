import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bell, X, Check, Clock, AlertCircle } from 'lucide-react';
import { notificationService } from '../services/notificationService';
import api from '../services/api';

export default function NotificationCenter() {
  const [notifications, setNotifications] = useState([]);
  const [showPanel, setShowPanel] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // Request notification permission
    notificationService.requestPermission().then(granted => {
      setPermissionGranted(granted);
    });

    // Connect to SSE
    notificationService.connect();

    // Listen for notifications
    const unsubscribe = notificationService.addListener((data) => {
      setNotifications(prev => [{ ...data, read: false, receivedAt: new Date() }, ...prev].slice(0, 20));
      setUnreadCount(prev => prev + 1);
    });

    // Fetch upcoming reminders
    fetchUpcoming();

    return () => {
      unsubscribe();
      notificationService.disconnect();
    };
  }, []);

  const fetchUpcoming = async () => {
    try {
      const { data } = await api.get('/notifications/upcoming?minutes=120');
      if (data.length > 0) {
        const upcoming = data.map(r => ({
          type: 'upcoming',
          id: r.id,
          taskId: r.task.id,
          taskTitle: r.task.title,
          priority: r.task.priority,
          message: r.message || `"${r.task.title}" - ${formatTime(r.reminderTime)}`,
          reminderTime: r.reminderTime,
          read: true
        }));
        setNotifications(prev => [...prev, ...upcoming]);
      }
    } catch (error) {
      console.error('Fetch upcoming error:', error);
    }
  };

  const formatTime = (date) => {
    const d = new Date(date);
    const now = new Date();
    const diff = d - now;
    
    if (diff < 0) return 'Geçmiş';
    if (diff < 60000) return 'Şimdi';
    if (diff < 3600000) return `${Math.round(diff / 60000)} dk sonra`;
    return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  };

  const markAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const removeNotification = (id) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const requestPermission = async () => {
    const granted = await notificationService.requestPermission();
    setPermissionGranted(granted);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setShowPanel(!showPanel)}
        className="relative p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {showPanel && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowPanel(false)} />
          <div className="absolute right-0 top-12 w-80 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 z-50 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
              <h3 className="font-semibold">Bildirimler</h3>
              {unreadCount > 0 && (
                <button onClick={markAllRead} className="text-xs text-blue-600 hover:underline">
                  Tümünü okundu işaretle
                </button>
              )}
            </div>

            {!permissionGranted && (
              <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border-b dark:border-gray-700">
                <p className="text-sm text-yellow-700 dark:text-yellow-400 mb-2">
                  Masaüstü bildirimleri kapalı
                </p>
                <button onClick={requestPermission} className="text-xs btn-primary py-1">
                  İzin Ver
                </button>
              </div>
            )}

            <div className="max-h-96 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                  <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p>Bildirim yok</p>
                </div>
              ) : (
                notifications.map(notification => (
                  <div
                    key={`${notification.type}-${notification.id}`}
                    className={`p-3 border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 ${
                      !notification.read ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-full ${
                        notification.type === 'reminder' 
                          ? 'bg-red-100 dark:bg-red-900/30' 
                          : 'bg-blue-100 dark:bg-blue-900/30'
                      }`}>
                        {notification.type === 'reminder' ? (
                          <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                        ) : (
                          <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link
                          to={`/tasks/${notification.taskId}`}
                          onClick={() => setShowPanel(false)}
                          className="text-sm font-medium hover:text-blue-600 block truncate"
                        >
                          {notification.taskTitle}
                        </Link>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{notification.message}</p>
                        {notification.type === 'upcoming' && notification.reminderTime && (
                          <p className="text-xs text-blue-600 mt-1">
                            {formatTime(notification.reminderTime)}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => removeNotification(notification.id)}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
