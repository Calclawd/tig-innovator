import NodeCache from 'node-cache';
import { getLogger } from './logger.js';

const logger = getLogger();

export interface CacheOptions {
  stdTTL?: number; // seconds
  checkperiod?: number;
  useClones?: boolean;
}

export class CacheManager {
  private cache: NodeCache;
  private enabled: boolean;

  constructor(options: CacheOptions = {}) {
    this.cache = new NodeCache({
      stdTTL: options.stdTTL || 3600, // 1 hour default
      checkperiod: options.checkperiod || 600,
      useClones: options.useClones ?? false,
    });
    this.enabled = true;

    // Log cache stats periodically
    this.cache.on('expired', (key, value) => {
      logger.debug(`Cache expired: ${key}`);
    });
  }

  /**
   * Enable cache
   */
  enable(): void {
    this.enabled = true;
  }

  /**
   * Disable cache
   */
  disable(): void {
    this.enabled = false;
    this.cache.flushAll();
  }

  /**
   * Get value from cache
   */
  get<T>(key: string): T | undefined {
    if (!this.enabled) return undefined;

    const value = this.cache.get<T>(key);
    if (value !== undefined) {
      logger.debug(`Cache hit: ${key}`);
    }
    return value;
  }

  /**
   * Set value in cache
   */
  set<T>(key: string, value: T, ttl?: number): boolean {
    if (!this.enabled) return false;

    logger.debug(`Cache set: ${key}`, { ttl });
    return this.cache.set(key, value, ttl || 0);
  }

  /**
   * Delete value from cache
   */
  del(key: string): number {
    return this.cache.del(key);
  }

  /**
   * Check if key exists
   */
  has(key: string): boolean {
    return this.cache.has(key);
  }

  /**
   * Get or fetch value (with automatic caching)
   */
  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttl?: number
  ): Promise<T> {
    // Try cache first
    const cached = this.get<T>(key);
    if (cached !== undefined) {
      return cached;
    }

    // Fetch if not in cache
    logger.debug(`Cache miss: ${key}, fetching...`);
    const value = await fetcher();
    this.set(key, value, ttl);
    return value;
  }

  /**
   * Clear all cache
   */
  flush(): void {
    this.cache.flushAll();
    logger.debug('Cache flushed');
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    keys: number;
    hits: number;
    misses: number;
    ksize: number;
    vsize: number;
  } {
    return this.cache.getStats();
  }

  /**
   * Get all keys
   */
  keys(): string[] {
    return this.cache.keys();
  }
}

// Global cache instance
let globalCache: CacheManager | null = null;

export function getCache(): CacheManager {
  if (!globalCache) {
    globalCache = new CacheManager();
  }
  return globalCache;
}

export function initCache(options: CacheOptions = {}): CacheManager {
  globalCache = new CacheManager(options);
  return globalCache;
}
