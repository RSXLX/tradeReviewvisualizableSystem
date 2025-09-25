// IndexedDB数据库服务
// 用于存储和管理交易数据的本地数据库

export interface TradeRecord {
  id?: number;
  importTime: number; // 导入时间戳
  timestamp: string; // 交易时间
  symbol: string; // 交易对
  direction: 'long' | 'short'; // 方向
  openPrice: number; // 开仓价格
  closePrice?: number; // 平仓价格
  quantity: number; // 数量
  pnl?: number; // 盈亏
  fee?: number; // 手续费
  dataSource: string; // 数据来源
  balance?: number; // 余额
}

export interface DatabaseStats {
  totalRecords: number;
  lastImportTime?: number;
  dateRange?: {
    start: string;
    end: string;
  };
  totalPnL?: number;
  symbols: string[];
}

class DatabaseService {
  private dbName = 'TradeAnalysisDB';
  private version = 1;
  private storeName = 'trades';
  private db: IDBDatabase | null = null;

  /**
   * 初始化数据库连接
   */
  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => {
        reject(new Error('数据库打开失败'));
      };

      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        
        // 创建交易数据表
        if (!db.objectStoreNames.contains(this.storeName)) {
          const store = db.createObjectStore(this.storeName, {
            keyPath: 'id',
            autoIncrement: true
          });

          // 创建索引
          store.createIndex('timestamp', 'timestamp', { unique: false });
          store.createIndex('symbol', 'symbol', { unique: false });
          store.createIndex('importTime', 'importTime', { unique: false });
          store.createIndex('direction', 'direction', { unique: false });
        }
      };
    });
  }

  /**
   * 确保数据库已初始化
   */
  private async ensureDB(): Promise<IDBDatabase> {
    if (!this.db) {
      await this.init();
    }
    if (!this.db) {
      throw new Error('数据库未初始化');
    }
    return this.db;
  }

  /**
   * 插入单条交易数据
   */
  async insertTradeData(trade: Omit<TradeRecord, 'id'>): Promise<number> {
    const db = await this.ensureDB();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      
      const request = store.add({
        ...trade,
        importTime: Date.now()
      });

      request.onsuccess = () => {
        resolve(request.result as number);
      };

      request.onerror = () => {
        reject(new Error('插入数据失败'));
      };
    });
  }

  /**
   * 批量插入交易数据
   */
  async insertBatchTradeData(trades: Omit<TradeRecord, 'id'>[]): Promise<void> {
    const db = await this.ensureDB();
    const importTime = Date.now();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      
      let completed = 0;
      const total = trades.length;

      if (total === 0) {
        resolve();
        return;
      }

      trades.forEach(trade => {
        const request = store.add({
          ...trade,
          importTime
        });

        request.onsuccess = () => {
          completed++;
          if (completed === total) {
            resolve();
          }
        };

        request.onerror = () => {
          reject(new Error('批量插入数据失败'));
        };
      });
    });
  }

  /**
   * 获取所有交易数据
   */
  async getAllTradeData(): Promise<TradeRecord[]> {
    const db = await this.ensureDB();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();

      request.onsuccess = () => {
        resolve(request.result || []);
      };

      request.onerror = () => {
        reject(new Error('获取数据失败'));
      };
    });
  }

  /**
   * 根据条件查询交易数据
   */
  async getTradeDataByCondition(condition: {
    symbol?: string;
    direction?: 'long' | 'short';
    dateRange?: { start: string; end: string };
  }): Promise<TradeRecord[]> {
    const allData = await this.getAllTradeData();
    
    return allData.filter(trade => {
      if (condition.symbol && trade.symbol !== condition.symbol) {
        return false;
      }
      
      if (condition.direction && trade.direction !== condition.direction) {
        return false;
      }
      
      if (condition.dateRange) {
        const tradeDate = new Date(trade.timestamp).getTime();
        const startDate = new Date(condition.dateRange.start).getTime();
        const endDate = new Date(condition.dateRange.end).getTime();
        
        if (tradeDate < startDate || tradeDate > endDate) {
          return false;
        }
      }
      
      return true;
    });
  }

  /**
   * 清空所有数据
   */
  async clearAllData(): Promise<void> {
    const db = await this.ensureDB();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.clear();

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(new Error('清空数据失败'));
      };
    });
  }

  /**
   * 获取数据统计信息
   */
  async getDataStats(): Promise<DatabaseStats> {
    const allData = await this.getAllTradeData();
    
    if (allData.length === 0) {
      return {
        totalRecords: 0,
        symbols: []
      };
    }

    // 计算统计信息
    const timestamps = allData.map(trade => new Date(trade.timestamp).getTime());
    const importTimes = allData.map(trade => trade.importTime);
    const symbols = [...new Set(allData.map(trade => trade.symbol))];
    const totalPnL = allData.reduce((sum, trade) => sum + (trade.pnl || 0), 0);

    return {
      totalRecords: allData.length,
      lastImportTime: Math.max(...importTimes),
      dateRange: {
        start: new Date(Math.min(...timestamps)).toISOString().split('T')[0],
        end: new Date(Math.max(...timestamps)).toISOString().split('T')[0]
      },
      totalPnL,
      symbols
    };
  }

  /**
   * 删除指定ID的交易记录
   */
  async deleteTradeData(id: number): Promise<void> {
    const db = await this.ensureDB();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.delete(id);

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(new Error('删除数据失败'));
      };
    });
  }

  /**
   * 更新交易记录
   */
  async updateTradeData(id: number, updates: Partial<TradeRecord>): Promise<void> {
    const db = await this.ensureDB();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      
      // 先获取现有记录
      const getRequest = store.get(id);
      
      getRequest.onsuccess = () => {
        const existingRecord = getRequest.result;
        if (!existingRecord) {
          reject(new Error('记录不存在'));
          return;
        }
        
        // 更新记录
        const updatedRecord = { ...existingRecord, ...updates };
        const putRequest = store.put(updatedRecord);
        
        putRequest.onsuccess = () => {
          resolve();
        };
        
        putRequest.onerror = () => {
          reject(new Error('更新数据失败'));
        };
      };
      
      getRequest.onerror = () => {
        reject(new Error('获取记录失败'));
      };
    });
  }

  /**
   * 关闭数据库连接
   */
  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

// 创建单例实例
const databaseService = new DatabaseService();

export default databaseService;