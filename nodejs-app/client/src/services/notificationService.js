class NotificationService {
  constructor() {
    this.eventSource = null;
    this.listeners = new Set();
    this.permission = 'default';
  }

  // Browser notification izni iste
  async requestPermission() {
    if (!('Notification' in window)) {
      console.warn('Browser does not support notifications');
      return false;
    }

    if (Notification.permission === 'granted') {
      this.permission = 'granted';
      return true;
    }

    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      this.permission = permission;
      return permission === 'granted';
    }

    return false;
  }

  // SSE bağlantısı başlat
  connect() {
    if (this.eventSource) return;

    const token = this.getToken();
    if (!token) return;

    this.eventSource = new EventSource(`/api/notifications/stream?token=${token}`);

    this.eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.handleNotification(data);
      } catch (e) {
        console.error('Notification parse error:', e);
      }
    };

    this.eventSource.onerror = () => {
      this.disconnect();
      // Reconnect after 5 seconds
      setTimeout(() => this.connect(), 5000);
    };
  }

  disconnect() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  getToken() {
    try {
      const authStorage = localStorage.getItem('auth-storage');
      if (authStorage) {
        const { state } = JSON.parse(authStorage);
        return state?.token;
      }
    } catch (e) {}
    return null;
  }

  handleNotification(data) {
    if (data.type === 'connected') {
      console.log('🔔 Notification stream connected');
      return;
    }

    if (data.type === 'reminder') {
      // Browser notification
      this.showBrowserNotification(data);
      
      // Notify listeners (for in-app notifications)
      this.listeners.forEach(listener => listener(data));
    }
  }

  showBrowserNotification(data) {
    if (this.permission !== 'granted') return;

    const notification = new Notification('Görev Hatırlatması', {
      body: data.message,
      icon: '/favicon.ico',
      tag: `reminder-${data.id}`,
      requireInteraction: true
    });

    notification.onclick = () => {
      window.focus();
      window.location.href = `/tasks/${data.taskId}`;
      notification.close();
    };

    // Auto close after 10 seconds
    setTimeout(() => notification.close(), 10000);
  }

  // In-app notification listener
  addListener(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }
}

export const notificationService = new NotificationService();
