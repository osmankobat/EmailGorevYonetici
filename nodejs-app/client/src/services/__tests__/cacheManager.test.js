import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CacheManager, { cacheManager } from '../cacheManager';

describe('CacheManager', () => {
  let cache;

  beforeEach(() => {
    cache = new CacheManager();
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('constructor', () => {
    it('should initialize with empty memory cache', () => {
      const stats = cache.getStats();
      expect(stats.memorySize).toBe(0);
      expect(stats.items).toEqual([]);
    });

    it('should have a default TTL of 5 minutes', () => {
      expect(cache.defaultTTL).toBe(5 * 60 * 1000);
    });
  });

  describe('generateKey', () => {
    it('should generate key from URL without params', () => {
      const key = cache.generateKey('/api/tasks');
      expect(key).toBe('/api/tasks');
    });

    it('should generate key from URL with sorted params', () => {
      const key = cache.generateKey('/api/tasks', { status: 'open', priority: 'high' });
      expect(key).toBe('/api/tasks?priority=high&status=open');
    });

    it('should generate same key regardless of param order', () => {
      const key1 = cache.generateKey('/api/tasks', { b: '2', a: '1' });
      const key2 = cache.generateKey('/api/tasks', { a: '1', b: '2' });
      expect(key1).toBe(key2);
    });

    it('should handle empty params object', () => {
      const key = cache.generateKey('/api/tasks', {});
      expect(key).toBe('/api/tasks');
    });
  });

  describe('set', () => {
    it('should store data in memory cache', () => {
      cache.set('key1', { name: 'test' });

      const result = cache.get('key1');
      expect(result).toEqual({ name: 'test' });
    });

    it('should store data in localStorage', () => {
      cache.set('key1', { name: 'test' });

      const stored = JSON.parse(localStorage.getItem('cache_key1'));
      expect(stored.data).toEqual({ name: 'test' });
      expect(stored.expiresAt).toBeGreaterThan(Date.now());
    });

    it('should use default TTL when none specified', () => {
      const now = Date.now();
      cache.set('key1', 'data');

      const stored = JSON.parse(localStorage.getItem('cache_key1'));
      // Default TTL is 5 minutes
      expect(stored.expiresAt).toBeGreaterThanOrEqual(now + 5 * 60 * 1000 - 100);
      expect(stored.expiresAt).toBeLessThanOrEqual(now + 5 * 60 * 1000 + 100);
    });

    it('should use custom TTL when specified', () => {
      const now = Date.now();
      const customTTL = 10 * 1000; // 10 seconds
      cache.set('key1', 'data', customTTL);

      const stored = JSON.parse(localStorage.getItem('cache_key1'));
      expect(stored.expiresAt).toBeGreaterThanOrEqual(now + customTTL - 100);
      expect(stored.expiresAt).toBeLessThanOrEqual(now + customTTL + 100);
    });

    it('should overwrite existing cache entry', () => {
      cache.set('key1', 'first');
      cache.set('key1', 'second');

      expect(cache.get('key1')).toBe('second');
    });

    it('should handle localStorage failure gracefully', () => {
      const originalSetItem = localStorage.setItem;
      localStorage.setItem = vi.fn(() => {
        throw new Error('QuotaExceededError');
      });

      // Should not throw
      expect(() => cache.set('key1', 'data')).not.toThrow();

      // Memory cache should still work
      expect(cache.get('key1')).toBe('data');

      localStorage.setItem = originalSetItem;
    });
  });

  describe('get', () => {
    it('should return data from memory cache', () => {
      cache.set('key1', { value: 42 });
      expect(cache.get('key1')).toEqual({ value: 42 });
    });

    it('should return null for non-existent key', () => {
      expect(cache.get('nonexistent')).toBeNull();
    });

    it('should return null for expired memory cache entry', () => {
      cache.set('key1', 'data', 1000); // 1 second TTL

      // Advance time past expiration
      vi.advanceTimersByTime(1001);

      expect(cache.get('key1')).toBeNull();
    });

    it('should fall back to localStorage if memory cache is expired', () => {
      // Manually set localStorage with a future expiration
      const futureExpiry = Date.now() + 60000;
      localStorage.setItem('cache_key1', JSON.stringify({
        data: 'from-storage',
        expiresAt: futureExpiry,
      }));

      expect(cache.get('key1')).toBe('from-storage');
    });

    it('should restore localStorage data to memory cache', () => {
      const futureExpiry = Date.now() + 60000;
      localStorage.setItem('cache_key1', JSON.stringify({
        data: 'from-storage',
        expiresAt: futureExpiry,
      }));

      // First get restores to memory
      cache.get('key1');

      // Remove from localStorage to prove memory is used
      localStorage.removeItem('cache_key1');

      expect(cache.get('key1')).toBe('from-storage');
    });

    it('should return null and remove expired localStorage entry', () => {
      const pastExpiry = Date.now() - 1000;
      localStorage.setItem('cache_key1', JSON.stringify({
        data: 'expired',
        expiresAt: pastExpiry,
      }));

      expect(cache.get('key1')).toBeNull();
      expect(localStorage.getItem('cache_key1')).toBeNull();
    });

    it('should handle localStorage read failure gracefully', () => {
      const originalGetItem = localStorage.getItem;
      localStorage.getItem = vi.fn(() => {
        throw new Error('SecurityError');
      });

      expect(cache.get('key1')).toBeNull();

      localStorage.getItem = originalGetItem;
    });
  });

  describe('has', () => {
    it('should return true for existing non-expired key', () => {
      cache.set('key1', 'data');
      expect(cache.has('key1')).toBe(true);
    });

    it('should return false for non-existent key', () => {
      expect(cache.has('nonexistent')).toBe(false);
    });

    it('should return false for expired key', () => {
      cache.set('key1', 'data', 500);
      vi.advanceTimersByTime(501);
      expect(cache.has('key1')).toBe(false);
    });
  });

  describe('delete', () => {
    it('should remove key from memory cache', () => {
      cache.set('key1', 'data');
      cache.delete('key1');
      expect(cache.get('key1')).toBeNull();
    });

    it('should remove key from localStorage', () => {
      cache.set('key1', 'data');
      cache.delete('key1');
      expect(localStorage.getItem('cache_key1')).toBeNull();
    });

    it('should not throw for non-existent key', () => {
      expect(() => cache.delete('nonexistent')).not.toThrow();
    });

    it('should handle localStorage delete failure gracefully', () => {
      cache.set('key1', 'data');

      const originalRemoveItem = localStorage.removeItem;
      localStorage.removeItem = vi.fn(() => {
        throw new Error('SecurityError');
      });

      expect(() => cache.delete('key1')).not.toThrow();

      localStorage.removeItem = originalRemoveItem;
    });
  });

  describe('invalidate', () => {
    it('should invalidate all keys matching pattern', () => {
      cache.set('/api/tasks?status=open', 'data1');
      cache.set('/api/tasks?status=done', 'data2');
      cache.set('/api/users', 'data3');

      cache.invalidate('/api/tasks');

      expect(cache.get('/api/tasks?status=open')).toBeNull();
      expect(cache.get('/api/tasks?status=done')).toBeNull();
      expect(cache.get('/api/users')).toBe('data3');
    });

    it('should also invalidate matching keys in localStorage', () => {
      cache.set('/api/tasks', 'data1');
      cache.set('/api/tasks/1', 'data2');

      cache.invalidate('/api/tasks');

      expect(localStorage.getItem('cache_/api/tasks')).toBeNull();
      expect(localStorage.getItem('cache_/api/tasks/1')).toBeNull();
    });

    it('should not affect non-matching keys', () => {
      cache.set('users', 'data1');
      cache.set('tasks', 'data2');

      cache.invalidate('users');

      expect(cache.get('users')).toBeNull();
      expect(cache.get('tasks')).toBe('data2');
    });
  });

  describe('clear', () => {
    it('should clear all memory cache entries', () => {
      cache.set('key1', 'data1');
      cache.set('key2', 'data2');
      cache.set('key3', 'data3');

      cache.clear();

      expect(cache.get('key1')).toBeNull();
      expect(cache.get('key2')).toBeNull();
      expect(cache.get('key3')).toBeNull();
    });

    it('should clear all cache_ prefixed localStorage entries', () => {
      cache.set('key1', 'data1');
      cache.set('key2', 'data2');

      // Add a non-cache localStorage item
      localStorage.setItem('other_key', 'should remain');

      cache.clear();

      expect(localStorage.getItem('cache_key1')).toBeNull();
      expect(localStorage.getItem('cache_key2')).toBeNull();
      expect(localStorage.getItem('other_key')).toBe('should remain');
    });

    it('should report zero size after clear', () => {
      cache.set('key1', 'data1');
      cache.set('key2', 'data2');

      cache.clear();

      const stats = cache.getStats();
      expect(stats.memorySize).toBe(0);
      expect(stats.items).toEqual([]);
    });
  });

  describe('cleanup', () => {
    it('should remove expired entries from memory cache', () => {
      cache.set('short', 'data1', 1000);  // 1 second
      cache.set('long', 'data2', 60000);  // 60 seconds

      vi.advanceTimersByTime(1500); // 1.5 seconds

      cache.cleanup();

      expect(cache.get('short')).toBeNull();
      expect(cache.get('long')).toBe('data2');
    });

    it('should remove expired entries from localStorage', () => {
      cache.set('expiring', 'data', 1000);

      vi.advanceTimersByTime(1500);

      cache.cleanup();

      expect(localStorage.getItem('cache_expiring')).toBeNull();
    });

    it('should keep non-expired entries', () => {
      cache.set('valid', 'data', 60000);

      vi.advanceTimersByTime(30000);

      cache.cleanup();

      expect(cache.get('valid')).toBe('data');
    });
  });

  describe('getStats', () => {
    it('should return correct memory size', () => {
      cache.set('key1', 'data1');
      cache.set('key2', 'data2');

      const stats = cache.getStats();
      expect(stats.memorySize).toBe(2);
    });

    it('should return items with expiration info', () => {
      cache.set('key1', 'data1', 10000);

      const stats = cache.getStats();
      expect(stats.items).toHaveLength(1);
      expect(stats.items[0].key).toBe('key1');
      expect(stats.items[0].expiresIn).toBeGreaterThan(0);
      expect(stats.items[0].expiresIn).toBeLessThanOrEqual(10);
    });

    it('should return empty stats for empty cache', () => {
      const stats = cache.getStats();
      expect(stats.memorySize).toBe(0);
      expect(stats.items).toEqual([]);
    });
  });

  describe('TTL behavior', () => {
    it('should serve data within TTL window', () => {
      cache.set('key1', 'data', 5000);

      vi.advanceTimersByTime(4999);
      expect(cache.get('key1')).toBe('data');
    });

    it('should not serve data after TTL expires', () => {
      cache.set('key1', 'data', 5000);

      vi.advanceTimersByTime(5001);
      expect(cache.get('key1')).toBeNull();
    });

    it('should support very short TTL', () => {
      cache.set('key1', 'data', 100);

      vi.advanceTimersByTime(50);
      expect(cache.get('key1')).toBe('data');

      vi.advanceTimersByTime(51);
      expect(cache.get('key1')).toBeNull();
    });
  });

  describe('different data types', () => {
    it('should cache strings', () => {
      cache.set('str', 'hello');
      expect(cache.get('str')).toBe('hello');
    });

    it('should cache numbers', () => {
      cache.set('num', 42);
      expect(cache.get('num')).toBe(42);
    });

    it('should cache objects', () => {
      const obj = { key: 'value', nested: { a: 1 } };
      cache.set('obj', obj);
      expect(cache.get('obj')).toEqual(obj);
    });

    it('should cache arrays', () => {
      const arr = [1, 2, 3, { a: 'b' }];
      cache.set('arr', arr);
      expect(cache.get('arr')).toEqual(arr);
    });

    it('should cache booleans', () => {
      cache.set('bool', true);
      expect(cache.get('bool')).toBe(true);
    });

    it('should cache null value', () => {
      // Note: null cached value is indistinguishable from cache miss
      // since get() returns null on miss. This is a known edge case.
      cache.set('nil', null);
      // Memory cache will store it but get() checks if data is null
      // and the has() method uses get(), so caching null is tricky
      // The actual behavior: memory cache stores {data: null, ...}
      // and get returns memoryItem.data which is null
      expect(cache.get('nil')).toBeNull();
    });
  });
});

describe('cacheManager singleton', () => {
  beforeEach(() => {
    cacheManager.clear();
  });

  it('should be an instance of CacheManager', () => {
    expect(cacheManager).toBeInstanceOf(CacheManager);
  });

  it('should persist across imports (singleton)', () => {
    cacheManager.set('singleton-test', 'data');
    expect(cacheManager.get('singleton-test')).toBe('data');
  });
});
