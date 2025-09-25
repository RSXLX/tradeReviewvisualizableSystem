// 缓存管理器
export interface CacheItem<T> {
  data: T;
  timestamp: number;
  expiry: number;
}

export class CacheManager {
  private cache: Map<string, CacheItem<any>> = new Map();
  private cleanupInterval: NodeJS.Timeout;

  constructor() {
    // 每5分钟清理一次过期缓存
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 5 * 60 * 1000);
  }

  // 设置缓存
  set<T>(key: string, data: T, duration: number): void {
    const now = Date.now();
    const item: CacheItem<T> = {
      data,
      timestamp: now,
      expiry: now + duration,
    };
    this.cache.set(key, item);
  }

  // 获取缓存
  get<T>(key: string): T | null {
    const item = this.cache.get(key);
    if (!item) {
      return null;
    }

    const now = Date.now();
    if (now > item.expiry) {
      this.cache.delete(key);
      return null;
    }

    return item.data as T;
  }

  // 检查缓存是否存在且有效
  has(key: string): boolean {
    const item = this.cache.get(key);
    if (!item) {
      return false;
    }

    const now = Date.now();
    if (now > item.expiry) {
      this.cache.delete(key);
      return false;
    }

    return true;
  }

  // 删除缓存
  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  // 清空所有缓存
  clear(): void {
    this.cache.clear();
  }

  // 清理过期缓存
  private cleanup(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];

    this.cache.forEach((item, key) => {
      if (now > item.expiry) {
        keysToDelete.push(key);
      }
    });

    keysToDelete.forEach(key => {
      this.cache.delete(key);
    });

    console.log(`缓存清理完成，删除了 ${keysToDelete.length} 个过期项`);
  }

  // 获取缓存统计信息
  getStats(): {
    totalItems: number;
    validItems: number;
    expiredItems: number;
  } {
    const now = Date.now();
    let validItems = 0;
    let expiredItems = 0;

    this.cache.forEach((item) => {
      if (now > item.expiry) {
        expiredItems++;
      } else {
        validItems++;
      }
    });

    return {
      totalItems: this.cache.size,
      validItems,
      expiredItems,
    };
  }

  // 销毁缓存管理器
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.cache.clear();
  }
}

// 创建全局缓存管理器实例
export const cacheManager = new CacheManager();

// 缓存装饰器函数
export function withCache<T>(
  key: string,
  duration: number,
  fetchFn: () => Promise<T>
): Promise<T> {
  return new Promise(async (resolve, reject) => {
    try {
      // 先尝试从缓存获取
      const cached = cacheManager.get<T>(key);
      if (cached !== null) {
        resolve(cached);
        return;
      }

      // 缓存未命中，执行获取函数
      const data = await fetchFn();
      
      // 将结果存入缓存
      cacheManager.set(key, data, duration);
      
      resolve(data);
    } catch (error) {
      reject(error);
    }
  });
}