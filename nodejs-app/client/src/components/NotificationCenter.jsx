import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bell, X, Check, Clock, AlertCircle, MessageSquare, UserPlus, ChevronDown } from 'lucide-react';
import { notificationService } from '../services/notificationService';
import api from '../services/api';

function formatRelativeTime(date) {
  if (!date) return '';
  const now = new Date();
  const d = new Date(date);
  const diff = now - d;
  if (diff < 0) return 'simdi';
  if (diff < 60000) return 'az once';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} dk once`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} saat once`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} gun once`;
  return d.toLocaleDateString('tr-TR');
}

export default function NotificationCenter() {
  const [notifications, setNotifications] = useState([]);
  const [showPanel, setShowPanel] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    // Request notification permission
    notificationService.requestPermission().then(granted => {
      setPermissionGranted(granted);
    });

    // Connect to SSE
    notificationService.connect();

    // Listen for notifications (with SSE dedup)
    const unsubscribe = notificationService.addListener((data) => {
      if (data.type === 'chat_message') {
        setNotifications(prev => {
          if (data.id && prev.some(n => n.id === data.id)) return prev;
          return [{
            ...data,
            type: 'chat_message',
            read: false,
            receivedAt: new Date(),
            message: `${data.senderName}: ${data.text || 'Yeni mesaj'}`
          }, ...prev].slice(0, 30);
        });
      } else {
        setNotifications(prev => {
          if (data.id && prev.some(n => n.id === data.id)) return prev;
          return [{ ...data, read: false, receivedAt: new Date() }, ...prev].slice(0, 30);
        });
      }
      setUnreadCount(prev => prev + 1);
    });

    // Fetch persisted notifications from DB
    fetchPersistedNotifications(1);

    // Fetch upcoming reminders
    fetchUpcoming();

    return () => {
      unsubscribe();
      notificationService.disconnect();
    };
  }, []);

  const fetchPersistedNotifications = async (page) => {
    try {
      const { data } = await api.get(`/notifications?limit=20&page=${page}`);
      setNotifications(prev => {
        const existingIds = new Set(prev.map(n => n.id));
        const persisted = (data.data || [])
          .filter(n => !existingIds.has(n.id))
          .map(n => ({
            ...n,
            taskTitle: n.task?.title || n.taskTitle,
            taskId: n.taskId || n.task?.id,
          }));
        return [...prev, ...persisted];
      });
      if (typeof data.unreadCount === 'number') {
        setUnreadCount(data.unreadCount);
      }
      setHasMore(data.pagination?.hasNext || false);
      setCurrentPage(page);
    } catch (error) {
      console.error('Bildirimleri yukleme hatasi:', error);
    }
  };

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      await fetchPersistedNotifications(currentPage + 1);
    } finally {
      setLoadingMore(false);
    }
  };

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

    if (diff < 0) return 'Gecmis';
    if (diff < 60000) return 'Simdi';
    if (diff < 3600000) return `${Math.round(diff / 60000)} dk sonra`;
    return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  };

  const markAllRead = async () => {
    try { await api.patch('/notifications/read-all'); } catch {}
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const markAsRead = async (id) => {
    try { await api.patch(`/notifications/${id}/read`); } catch {}
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
  };

  const removeNotification = async (id) => {
    try { await api.delete(`/notifications/${id}`); } catch {}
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
                  Tumunu okundu isaretl
                </button>
              )}
            </div>

            {!permissionGranted && (
              <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border-b dark:border-gray-700">
                <p className="text-sm text-yellow-700 dark:text-yellow-400 mb-2">
                  Masaustu bildirimleri kapali
                </p>
                <button onClick={requestPermission} className="text-xs btn-primary py-1">
                  Izin Ver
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
                <>
                  {notifications.map(notification => (
                    <div
                      key={`${notification.type}-${notification.id}`}
                      className={`p-3 border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 ${
                        !notification.read ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Icon with unread dot */}
                        <div className="relative">
                          {!notification.read && (
                            <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-blue-500 rounded-full" />
                          )}
                          <div className={`p-2 rounded-full ${
                            notification.type === 'chat_message'
                              ? 'bg-green-100 dark:bg-green-900/30'
                              : notification.type === 'reminder'
                                ? 'bg-red-100 dark:bg-red-900/30'
                                : notification.type === 'assignment'
                                  ? 'bg-purple-100 dark:bg-purple-900/30'
                                  : 'bg-blue-100 dark:bg-blue-900/30'
                          }`}>
                            {notification.type === 'chat_message' ? (
                              <MessageSquare className="w-4 h-4 text-green-600 dark:text-green-400" />
                            ) : notification.type === 'reminder' ? (
                              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                            ) : notification.type === 'assignment' ? (
                              <UserPlus className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                            ) : (
                              <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                            )}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <Link
                            to={notification.type === 'chat_message' ? '/google-chat' : `/tasks/${notification.taskId}`}
                            onClick={() => {
                              if (!notification.read) markAsRead(notification.id);
                              setShowPanel(false);
                            }}
                            className={`text-sm hover:text-blue-600 block truncate ${
                              !notification.read ? 'font-semibold' : 'font-normal'
                            }`}
                          >
                            {notification.type === 'chat_message' ? (notification.spaceName || 'Google Chat') : notification.taskTitle}
                          </Link>
                          <p className={`text-xs mt-0.5 ${!notification.read ? 'text-gray-600 dark:text-gray-300' : 'text-gray-500 dark:text-gray-400 opacity-60'}`}>
                            {notification.message}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            {notification.type === 'upcoming' && notification.reminderTime && (
                              <span className="text-xs text-blue-600">
                                {formatTime(notification.reminderTime)}
                              </span>
                            )}
                            <span className="text-xs text-gray-400">
                              {formatRelativeTime(notification.createdAt || notification.receivedAt)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {!notification.read && (
                            <button
                              onClick={(e) => { e.stopPropagation(); markAsRead(notification.id); }}
                              className="text-gray-400 hover:text-blue-600 mr-0.5"
                              title="Okundu isaretle"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => removeNotification(notification.id)}
                            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Load More */}
                  {hasMore && (
                    <div className="p-3 text-center">
                      <button
                        onClick={loadMore}
                        disabled={loadingMore}
                        className="text-sm text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 mx-auto"
                      >
                        <ChevronDown className="w-4 h-4" />
                        {loadingMore ? 'Yukleniyor...' : 'Daha Fazla Yukle'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
