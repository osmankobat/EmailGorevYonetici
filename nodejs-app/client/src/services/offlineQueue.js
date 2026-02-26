// Offline Queue using IndexedDB
const DB_NAME = 'TaskManagerDB';
const DB_VERSION = 1;
const QUEUE_STORE = 'offlineQueue';
const CACHE_STORE = 'dataCache';

class OfflineQueue {
  constructor() {
    this.db = null;
    this.isOnline = navigator.onLine;
    this.syncInProgress = false;

    window.addEventListener('online', () => this.handleOnline());
    window.addEventListener('offline', () => this.handleOffline());
  }

  async init() {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        // Offline queue store
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          const queueStore = db.createObjectStore(QUEUE_STORE, {
            keyPath: 'id',
            autoIncrement: true
          });
          queueStore.createIndex('timestamp', 'timestamp');
          queueStore.createIndex('type', 'type');
        }

        // Data cache store
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          const cacheStore = db.createObjectStore(CACHE_STORE, { keyPath: 'key' });
          cacheStore.createIndex('expiresAt', 'expiresAt');
        }
      };
    });
  }

  handleOnline() {
    this.isOnline = true;
    this.syncQueue();
  }

  handleOffline() {
    this.isOnline = false;
  }

  async addToQueue(action) {
    await this.init();

    const item = {
      ...action,
      timestamp: Date.now(),
      retries: 0
    };

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(QUEUE_STORE, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE);
      const request = store.add(item);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async getQueueItems() {
    await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(QUEUE_STORE, 'readonly');
      const store = tx.objectStore(QUEUE_STORE);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async removeFromQueue(id) {
    await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(QUEUE_STORE, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE);
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async syncQueue() {
    if (!this.isOnline || this.syncInProgress) return;

    this.syncInProgress = true;
    const items = await this.getQueueItems();

    for (const item of items) {
      try {
        const response = await fetch(item.url, {
          method: item.method,
          headers: {
            'Content-Type': 'application/json',
            ...item.headers
          },
          body: item.body ? JSON.stringify(item.body) : undefined
        });

        if (response.ok) {
          await this.removeFromQueue(item.id);
        } else if (item.retries < 3) {
          // Update retry count
          await this.updateRetryCount(item.id, item.retries + 1);
        } else {
          // Max retries reached, remove from queue
          await this.removeFromQueue(item.id);
          console.error('Max retries reached for:', item);
        }
      } catch (error) {
        console.error('Sync error:', error);
      }
    }

    this.syncInProgress = false;
  }

  async updateRetryCount(id, retries) {
    await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(QUEUE_STORE, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE);
      const request = store.get(id);

      request.onsuccess = () => {
        const item = request.result;
        if (item) {
          item.retries = retries;
          store.put(item);
        }
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  // Cache methods
  async cacheData(key, data, ttlMinutes = 60) {
    await this.init();

    const item = {
      key,
      data,
      cachedAt: Date.now(),
      expiresAt: Date.now() + ttlMinutes * 60 * 1000
    };

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(CACHE_STORE, 'readwrite');
      const store = tx.objectStore(CACHE_STORE);
      const request = store.put(item);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getCachedData(key) {
    await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(CACHE_STORE, 'readonly');
      const store = tx.objectStore(CACHE_STORE);
      const request = store.get(key);

      request.onsuccess = () => {
        const item = request.result;
        if (item && item.expiresAt > Date.now()) {
          resolve(item.data);
        } else {
          resolve(null);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  async clearExpiredCache() {
    await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(CACHE_STORE, 'readwrite');
      const store = tx.objectStore(CACHE_STORE);
      const index = store.index('expiresAt');
      const range = IDBKeyRange.upperBound(Date.now());
      const request = index.openCursor(range);

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          resolve();
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  getQueueCount() {
    return this.getQueueItems().then(items => items.length);
  }
}

export const offlineQueue = new OfflineQueue();
export default OfflineQueue;
