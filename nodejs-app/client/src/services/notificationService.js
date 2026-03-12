class NotificationService {
  constructor() {
    this.eventSource = null;
    this.listeners = new Set();
    this.permission = 'default';
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.reconnectTimer = null;
  }

  // Browser notification izni iste
  async requestPermission() {
    if (!('Notification' in window)) {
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
        // Başarılı mesaj alındığında reconnect sayacını sıfırla
        this.reconnectAttempts = 0;
        this.handleNotification(data);
      } catch (e) {
        // parse error
      }
    };

    this.eventSource.onerror = () => {
      this.disconnect();
      if (this.reconnectAttempts >= this.maxReconnectAttempts) return;
      const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 60000);
      this.reconnectAttempts++;
      this.reconnectTimer = setTimeout(() => this.connect(), delay);
    };
  }

  disconnect() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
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
      return;
    }

    if (data.type === 'reminder') {
      this.showBrowserNotification(data);
    }

    if (data.type === 'chat_message') {
      this.showChatNotification(data);
    }

    if (data.type === 'notification') {
      this.showGenericNotification(data.payload || data);
    }

    // Tüm eventleri listener'lara ilet
    this.listeners.forEach(listener => listener(data));
  }

  showChatNotification(data) {
    if (this.permission !== 'granted') return;

    const notification = new Notification(`${data.senderName || 'Yeni Mesaj'}`, {
      body: data.text || 'Yeni mesaj',
      icon: '/favicon.ico',
      tag: `chat-${data.messageId}`,
      requireInteraction: false
    });

    notification.onclick = () => {
      window.focus();
      window.location.href = '/google-chat';
      notification.close();
    };

    setTimeout(() => notification.close(), 8000);
  }

  showGenericNotification(data) {
    if (this.permission !== 'granted') return;

    const titles = {
      assignment: 'Görev Atandı',
      task_created: 'Yeni Görev',
    };

    const notification = new Notification(titles[data.type] || 'Bildirim', {
      body: data.message || '',
      icon: '/favicon.ico',
      tag: `notif-${data.taskId || Date.now()}`,
      requireInteraction: false
    });

    notification.onclick = () => {
      window.focus();
      if (data.taskId) window.location.href = `/tasks/${data.taskId}`;
      notification.close();
    };

    setTimeout(() => notification.close(), 8000);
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
