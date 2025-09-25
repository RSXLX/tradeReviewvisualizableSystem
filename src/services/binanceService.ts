import { HttpClient, createHttpClient } from './httpClient';
import { APIResponse, MARKET_DATA_CONFIG } from './config';
import { cacheManager } from './cacheManager';

// 币安K线数据接口
export interface BinanceKlineData {
  openTime: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  closeTime: number;
  quoteAssetVolume: string;
  numberOfTrades: number;
  takerBuyBaseAssetVolume: string;
  takerBuyQuoteAssetVolume: string;
  ignore: string;
}

// 转换后的K线数据格式
export interface KlineData {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// 币安交易对信息
export interface BinanceSymbolInfo {
  symbol: string;
  status: string;
  baseAsset: string;
  quoteAsset: string;
  baseAssetPrecision: number;
  quotePrecision: number;
  orderTypes: string[];
  icebergAllowed: boolean;
  ocoAllowed: boolean;
  isSpotTradingAllowed: boolean;
  isMarginTradingAllowed: boolean;
  filters: any[];
  permissions: string[];
}

// 币安24小时价格统计
export interface Binance24hrStats {
  symbol: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  prevClosePrice: string;
  lastPrice: string;
  lastQty: string;
  bidPrice: string;
  askPrice: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  openTime: number;
  closeTime: number;
  firstId: number;
  lastId: number;
  count: number;
}

// K线间隔枚举
export enum KlineInterval {
  ONE_MINUTE = '1m',
  THREE_MINUTES = '3m',
  FIVE_MINUTES = '5m',
  FIFTEEN_MINUTES = '15m',
  THIRTY_MINUTES = '30m',
  ONE_HOUR = '1h',
  TWO_HOURS = '2h',
  FOUR_HOURS = '4h',
  SIX_HOURS = '6h',
  EIGHT_HOURS = '8h',
  TWELVE_HOURS = '12h',
  ONE_DAY = '1d',
  THREE_DAYS = '3d',
  ONE_WEEK = '1w',
  ONE_MONTH = '1M'
}

// 币安服务类
export class BinanceService {
  private client: HttpClient;

  constructor() {
    this.client = createHttpClient(MARKET_DATA_CONFIG.binance);
  }

  // 连接测试 - 类似Python中的binance_client.ping()
  async ping(): Promise<APIResponse<{ success: boolean }>> {
    try {
      console.log('正在测试币安API连接...');
      const response = await this.client.get<{}>('/api/v3/ping');
      
      if (response.success) {
        console.log('币安API连接测试成功');
        return {
          success: true,
          data: { success: true },
          timestamp: Date.now()
        };
      } else {
        console.warn('币安API连接测试失败:', response.error);
        return {
          success: false,
          error: response.error || '连接测试失败',
          timestamp: Date.now()
        };
      }
    } catch (error) {
      console.error('币安API连接测试异常:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '连接测试异常',
        timestamp: Date.now()
      };
    }
  }

  // 获取历史K线数据 - 类似Python中的get_historical_klines
  async getHistoricalKlines(
    symbol: string,
    interval: KlineInterval,
    startTime?: number | string,
    endTime?: number | string,
    limit: number = 1000
  ): Promise<APIResponse<KlineData[]>> {
    try {
      // 生成缓存键
      const cacheKey = `klines_${symbol}_${interval}_${startTime}_${endTime}_${limit}`;
      
      // 尝试从缓存获取数据 (5分钟TTL，类似Python中的@st.cache_data(ttl=60*5))
      const cachedData = cacheManager.get<KlineData[]>(cacheKey);
      if (cachedData) {
        console.log(`从缓存获取${symbol}的K线数据`);
        return {
          success: true,
          data: cachedData,
          timestamp: Date.now()
        };
      }

      const formattedSymbol = this.formatSymbolForBinance(symbol);
      const params: any = {
        symbol: formattedSymbol,
        interval,
        limit: Math.min(limit, 1000)
      };

      // 处理时间参数 - 添加安全验证
      if (startTime) {
        if (typeof startTime === 'string') {
          const parsedTime = new Date(startTime).getTime();
          if (isNaN(parsedTime)) {
            console.warn('Invalid startTime format:', startTime);
            // 使用默认时间：24小时前
            params.startTime = Date.now() - 24 * 60 * 60 * 1000;
          } else {
            params.startTime = parsedTime;
          }
        } else {
          params.startTime = startTime;
        }
      }
      if (endTime) {
        if (typeof endTime === 'string') {
          const parsedTime = new Date(endTime).getTime();
          if (isNaN(parsedTime)) {
            console.warn('Invalid endTime format:', endTime);
            // 使用当前时间
            params.endTime = Date.now();
          } else {
            params.endTime = parsedTime;
          }
        } else {
          params.endTime = endTime;
        }
      }

      console.log(`获取${formattedSymbol}历史K线数据，参数:`, params);
      const response = await this.client.get<BinanceKlineData[]>('/api/v3/klines', params);

      if (!response.success || !response.data) {
        console.error('币安历史K线API调用失败:', response.error);
        throw new Error(response.error || '从币安获取历史K线数据失败');
      }

      // 数据处理 - 兼容数组格式与对象格式返回
      const processedData: KlineData[] = (response.data as any[])
        .map((kline: any) => {
          let openTime: number | string | undefined;
          let open: string | number | undefined;
          let high: string | number | undefined;
          let low: string | number | undefined;
          let close: string | number | undefined;
          let volume: string | number | undefined;

          if (Array.isArray(kline)) {
            // Binance原生返回: [ openTime, open, high, low, close, volume, closeTime, ... ]
            openTime = kline[0];
            open = kline[1];
            high = kline[2];
            low = kline[3];
            close = kline[4];
            volume = kline[5];
          } else if (kline && typeof kline === 'object') {
            // 兼容可能的对象格式
            openTime = (kline as BinanceKlineData).openTime as any;
            open = (kline as BinanceKlineData).open as any;
            high = (kline as BinanceKlineData).high as any;
            low = (kline as BinanceKlineData).low as any;
            close = (kline as BinanceKlineData).close as any;
            volume = (kline as BinanceKlineData).volume as any;
          }

          // 解析时间戳（支持秒/毫秒/字符串）
          let ts: number | undefined;
          if (typeof openTime === 'number') {
            ts = openTime < 1e12 ? openTime * 1000 : openTime; // 秒->毫秒
          } else if (typeof openTime === 'string') {
            const num = Number(openTime);
            if (!Number.isNaN(num)) {
              ts = num < 1e12 ? num * 1000 : num;
            } else {
              const parsed = new Date(openTime).getTime();
              ts = Number.isNaN(parsed) ? undefined : parsed;
            }
          }

          let timeISO: string;
          if (typeof ts === 'number' && Number.isFinite(ts)) {
            const d = new Date(ts);
            timeISO = Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
          } else {
            // 回退为当前时间，避免抛错
            console.warn('未能解析openTime，使用当前时间作为回退:', openTime);
            timeISO = new Date().toISOString();
          }

          return {
            time: timeISO,
            open: typeof open === 'string' ? parseFloat(open) : Number(open),
            high: typeof high === 'string' ? parseFloat(high) : Number(high),
            low: typeof low === 'string' ? parseFloat(low) : Number(low),
            close: typeof close === 'string' ? parseFloat(close) : Number(close),
            volume: typeof volume === 'string' ? parseFloat(volume) : Number(volume),
          } as KlineData;
        })
        .filter(item => {
          // 数据验证 - 类似Python中的pd.to_numeric(errors='coerce')
          return (
            typeof item.time === 'string' && !Number.isNaN(new Date(item.time).getTime()) &&
            !isNaN(item.open) && !isNaN(item.high) && !isNaN(item.low) && !isNaN(item.close) && !isNaN(item.volume)
          );
        });

      // 缓存数据 (5分钟)
      cacheManager.set(cacheKey, processedData, 5 * 60 * 1000);

      return {
        success: true,
        data: processedData,
        timestamp: Date.now()
      };
    } catch (error) {
      console.error('获取历史K线数据失败:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取历史K线数据失败',
        timestamp: Date.now()
      };
    }
  }

  // 转换交易对格式为币安标准格式
  private formatSymbolForBinance(symbol: string): string {
    // 移除cmt_前缀并转换为大写
    let formatted = symbol.replace(/^cmt_/i, '').toUpperCase();
    // 移除斜杠
    formatted = formatted.replace('/', '');
    
    console.log(`符号转换: ${symbol} -> ${formatted}`);
    return formatted;
  }

  // 获取K线数据 - 向后兼容的方法，内部调用getHistoricalKlines
  async getKlineData(
    symbol: string,
    interval: KlineInterval = KlineInterval.ONE_HOUR,
    limit: number = 100,
    startTime?: number,
    endTime?: number
  ): Promise<APIResponse<KlineData[]>> {
    // 直接调用新的getHistoricalKlines方法
    return this.getHistoricalKlines(symbol, interval, startTime, endTime, limit);
  }

  // 获取24小时价格统计
  async get24hrStats(symbol?: string): Promise<APIResponse<Binance24hrStats[]>> {
    try {
      const params = symbol ? { symbol: this.formatSymbolForBinance(symbol) } : {};
      const response = await this.client.get<Binance24hrStats[]>('/api/v3/ticker/24hr', params);

      if (!response.success || !response.data) {
        console.error('币安24小时统计API调用失败:', response.error);
        throw new Error(response.error || '从币安获取24小时统计失败');
      }

      return {
        success: true,
        data: Array.isArray(response.data) ? response.data : [response.data],
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取24小时统计失败',
        timestamp: Date.now()
      };
    }
  }

  // 获取交易对信息
  async getExchangeInfo(): Promise<APIResponse<{ symbols: BinanceSymbolInfo[] }>> {
    try {
      const response = await this.client.get<{ symbols: BinanceSymbolInfo[] }>('/api/v3/exchangeInfo');

      if (!response.success || !response.data) {
        return {
          success: false,
          error: response.error || '获取交易对信息失败',
          timestamp: Date.now()
        };
      }

      return {
        success: true,
        data: response.data,
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取交易对信息失败',
        timestamp: Date.now()
      };
    }
  }

  // 获取当前价格
  async getCurrentPrice(symbol: string): Promise<APIResponse<{ symbol: string; price: string }>> {
    try {
      const response = await this.client.get<{ symbol: string; price: string }>('/api/v3/ticker/price', {
        symbol: this.formatSymbolForBinance(symbol)
      });

      if (!response.success || !response.data) {
        console.error('币安价格API调用失败:', response.error);
        throw new Error(response.error || '从币安获取当前价格失败');
      }

      return {
        success: true,
        data: response.data,
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取当前价格失败',
        timestamp: Date.now()
      };
    }
  }

  // 获取热门交易对
  async getPopularSymbols(limit: number = 20): Promise<APIResponse<string[]>> {
    try {
      const statsResponse = await this.get24hrStats();
      if (!statsResponse.success || !statsResponse.data) {
        return {
          success: false,
          error: statsResponse.error || '获取热门交易对失败',
          timestamp: Date.now()
        };
      }

      // 按成交量排序，获取热门交易对
      const popularSymbols = statsResponse.data
        .filter(item => item.symbol.endsWith('USDT')) // 只要USDT交易对
        .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
        .slice(0, limit)
        .map(item => item.symbol);

      return {
        success: true,
        data: popularSymbols,
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取热门交易对失败',
        timestamp: Date.now()
      };
    }
  }

  // 批量获取多个交易对的K线数据
  async getBatchKlineData(
    symbols: string[],
    interval: KlineInterval = KlineInterval.ONE_HOUR,
    limit: number = 100
  ): Promise<APIResponse<{ [symbol: string]: KlineData[] }>> {
    try {
      const results: { [symbol: string]: KlineData[] } = {};
      const errors: string[] = [];

      // 并发获取多个交易对数据
      const promises = symbols.map(async (symbol) => {
        const response = await this.getKlineData(symbol, interval, limit);
        if (response.success && response.data) {
          results[symbol] = response.data;
        } else {
          errors.push(`${symbol}: ${response.error}`);
        }
      });

      await Promise.all(promises);

      if (Object.keys(results).length === 0) {
        return {
          success: false,
          error: `所有交易对数据获取失败: ${errors.join(', ')}`,
          timestamp: Date.now()
        };
      }

      return {
        success: true,
        data: results,
        timestamp: Date.now(),
        ...(errors.length > 0 && { warnings: errors })
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '批量获取K线数据失败',
        timestamp: Date.now()
      };
    }
  }
}

// 导出单例实例
export const binanceService = new BinanceService();