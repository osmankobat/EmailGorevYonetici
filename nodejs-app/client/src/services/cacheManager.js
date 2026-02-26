// Cache Manager for API responses
class CacheManager {
  constructor() {
    this.memoryCache = new Map();
    this.defaultTTL = 5 * 60 * 1000; // 5 minutes
  }

  generateKey(url, params = {}) {
    const paramStr = Object.keys(params)
      .sort()
      .map(k => `${k}=${params[k]}`)
      .join('&');
    return `${url}${paramStr ? '?' + paramStr : ''}`;
  }

  set(key, data, ttl = this.defaultTTL) {
    this.memoryCache.set(key, {
      data,
      timestamp: Date.now(),
      expiresAt: Date.now() + ttl
    });

    // Also store in localStorage for persistence
    try {
      localStorage.setItem(`cache_${key}`, JSON.stringify({
        data,
        expiresAt: Date.now() + ttl
      }));
    } catch (e) {
      // localStorage might be full or unavailable
      console.warn('LocalStorage cache failed:', e);
    }
  }

  get(key) {
    // Check memory cache first
    const memoryItem = this.memoryCache.get(key);
    if (memoryItem && memoryItem.expiresAt > Date.now()) {
      return memoryItem.data;
    }

    // Check localStorage
    try {
      const stored = localStorage.getItem(`cache_${key}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.expiresAt > Date.now()) {
          // Restore to memory cache
          this.memoryCache.set(key, {
            data: parsed.data,
            timestamp: Date.now(),
            expiresAt: parsed.expiresAt
          });
          return parsed.data;
        } else {
          // Remove expired item
          localStorage.removeItem(`cache_${key}`);
        }
      }
    } catch (e) {
      console.warn('LocalStorage read failed:', e);
    }

    return null;
  }

  has(key) {
    return this.get(key) !== null;
  }

  delete(key) {
    this.memoryCache.delete(key);
    try {
      localStorage.removeItem(`cache_${key}`);
    } catch (e) {
      // Ignore
    }
  }

  invalidate(pattern) {
    // Invalidate all keys matching pattern
    for (const key of this.memoryCache.keys()) {
      if (key.includes(pattern)) {
        this.delete(key);
      }
    }

    // Also check localStorage
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('cache_') && key.includes(pattern)) {
          localStorage.removeItem(key);
        }
      }
    } catch (e) {
      // Ignore
    }
  }

  clear() {
    this.memoryCache.clear();

    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('cache_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));
    } catch (e) {
      // Ignore
    }
  }

  cleanup() {
    const now = Date.now();

    // Clean memory cache
    for (const [key, item] of this.memoryCache.entries()) {
      if (item.expiresAt < now) {
        this.memoryCache.delete(key);
      }
    }

    // Clean localStorage
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('cache_')) {
          const stored = localStorage.getItem(key);
          if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed.expiresAt < now) {
              keysToRemove.push(key);
            }
          }
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));
    } catch (e) {
      // Ignore
    }
  }

  getStats() {
    return {
      memorySize: this.memoryCache.size,
      items: Array.from(this.memoryCache.entries()).map(([key, item]) => ({
        key,
        expiresIn: Math.round((item.expiresAt - Date.now()) / 1000)
      }))
    };
  }
}

export const cacheManager = new CacheManager();

// Cleanup every 5 minutes
setInterval(() => cacheManager.cleanup(), 5 * 60 * 1000);

export default CacheManager;
