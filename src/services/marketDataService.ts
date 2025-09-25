import { HttpClient, createHttpClient } from './httpClient';
import { MARKET_DATA_CONFIG, ENV_CONFIG, APIResponse } from './config';
import { cacheManager, withCache } from './cacheManager';
import { binanceService, KlineInterval, BinanceService } from './binanceService';
import { MockDataService, MOCK_BASE_PRICES } from './mockDataService';

// 市场数据类型定义
export interface CryptoPriceData {
  symbol: string;
  price: number;
  change24h: number;
  changePercent24h: number;
  volume24h: number;
  marketCap?: number;
  high24h: number;
  low24h: number;
  lastUpdated: string;
}

export interface HistoricalPriceData {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface KlineData {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ContractInfo {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  minOrderSize: string;
  maxOrderSize: string;
  tickSize: string;
  maxLeverage: number;
  isActive: boolean;
}

export interface MarketOverview {
  totalMarketCap: number;
  totalVolume24h: number;
  btcDominance: number;
  activeCoins: number;
  marketCapChange24h: number;
}

// WEEX API响应类型
interface WeexServerTimeResponse {
  epoch: string;
  iso: string;
  timestamp: number;
}

interface WeexContractInfoResponse {
  symbol: string;
  underlying_index: string;
  quote_currency: string;
  coin: string;
  contract_val: string;
  listing: string | null;
  delivery: string[];
  size_increment: string;
  tick_size: string;
  forwardContractFlag: boolean;
  priceEndStep: number;
  minLeverage: number;
  maxLeverage: number;
  buyLimitPriceRatio: string;
  sellLimitPriceRatio: string;
  makerFeeRate: string;
  takerFeeRate: string;
  minOrderSize: string;
  maxOrderSize: string;
  maxPositionSize: string;
}

interface WeexKlineResponse {
  data: Array<{
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }>;
}

interface WeexOpenInterestResponse {
  symbol: string;
  amount: string;
  base_volume: string;
  target_volume: string;
  timestamp: string;
  forwardContractFlag: boolean;
}

// 币安API响应类型 (备用)
interface BinanceTickerResponse {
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

interface BinanceKlineResponse {
  [key: number]: string | number;
}



// 市场数据服务类
export class MarketDataService {
  private weexClient: HttpClient;
  private binanceClient: HttpClient;
  private binanceService: BinanceService;

  constructor() {
    this.weexClient = createHttpClient(MARKET_DATA_CONFIG.weex);
    this.binanceClient = createHttpClient(MARKET_DATA_CONFIG.binance);
    this.binanceService = binanceService;
  }

  // 本地持久化缓存（localStorage）工具方法
  // 用于减少频繁请求线上K线数据，提升复盘加载速度
  private getPersistentCache<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { data: T; expiry: number };
      if (!parsed || typeof parsed.expiry !== 'number') return null;
      if (Date.now() > parsed.expiry) {
        localStorage.removeItem(key);
        return null;
      }
      return parsed.data;
    } catch {
      return null;
    }
  }

  private setPersistentCache<T>(key: string, data: T, durationMs: number): void {
    try {
      const payload = JSON.stringify({ data, expiry: Date.now() + durationMs });
      localStorage.setItem(key, payload);
    } catch {
      // 忽略本地存储错误
    }
  }

  // 获取K线数据 - 类似Python中的fetch_kline_data函数，支持缓存和多数据源
  async getKlineData(
    symbol: string,
    interval: string = '1d',
    limit: number = 100,
    startTime?: number | string,
    endTime?: number | string
  ): Promise<APIResponse<KlineData[]>> {
    // 生成缓存键，包含所有参数 - 类似Python中的缓存机制
    const cacheKey = `klines_${symbol}_${interval}_${startTime}_${endTime}_${limit}`;
    const persistentKey = `persist_${cacheKey}`;

    // 优先读取本地持久化缓存（默认有效期12小时）
    const persisted = this.getPersistentCache<KlineData[]>(persistentKey);
    if (persisted && persisted.length > 0) {
      return {
        success: true,
        data: persisted,
        timestamp: Date.now(),
      };
    }

    try {
      // 使用5分钟内存缓存，未命中则请求远端
      const data = await withCache(
        cacheKey,
        5 * 60 * 1000, // 5分钟缓存
        async () => {
          console.log(`获取K线数据: ${symbol}, 周期: ${interval}, 数量: ${limit}`);

          // 首先尝试币安API - 使用新的getHistoricalKlines方法
          const binanceInterval = this.convertIntervalToBinance(interval);
          const binanceResponse = await this.binanceService.getHistoricalKlines(
            symbol,
            binanceInterval,
            startTime,
            endTime,
            limit
          );

          if (binanceResponse.success && binanceResponse.data && binanceResponse.data.length > 0) {
            console.log(`币安API成功返回${binanceResponse.data.length}条K线数据`);
            // 数据处理和验证 - 类似Python中的DataFrame处理
            const processedData = this.processKlineData(binanceResponse.data);
            // 将结果写入本地持久化缓存（12小时）
            this.setPersistentCache(persistentKey, processedData, 12 * 60 * 60 * 1000);
            return processedData;
          }

          // 如果币安API失败或返回空数据，则直接抛出错误
          const errorMessage = `从Binance获取${symbol}的K线数据失败: ${binanceResponse.error || '返回数据为空'}`;
          console.error(errorMessage);
          throw new Error(errorMessage);
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      // 如果发生错误（包括API调用失败），返回失败响应
      console.error(`获取${symbol}的K线数据时发生严重错误:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取K线数据失败',
        timestamp: Date.now(),
      };
    }
  }

  // 数据处理和验证 - 类似Python中的pandas数据处理
  private processKlineData(rawData: KlineData[]): KlineData[] {
    return rawData
      .filter(item => {
        // 数据验证 - 类似Python中的pd.to_numeric(errors='coerce')
        const hasValidNumbers = !isNaN(item.open) && !isNaN(item.high) && 
               !isNaN(item.low) && !isNaN(item.close) && !isNaN(item.volume) &&
               item.open > 0 && item.high > 0 && item.low > 0 && item.close > 0;

        // 时间验证 - 确保时间可以正确解析
        const hasValidTime = this.isValidTimeValue(item.time);

        return hasValidNumbers && hasValidTime;
      })
      .map(item => ({
        // 时间转换和数据类型处理 - 类似Python中的pd.to_datetime
        time: this.normalizeTimeValue(item.time),
        open: Math.round(item.open * 100) / 100,
        high: Math.round(item.high * 100) / 100,
        low: Math.round(item.low * 100) / 100,
        close: Math.round(item.close * 100) / 100,
        volume: Math.round(item.volume)
      }))
      .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
  }
  
  // 验证时间值是否有效
  private isValidTimeValue(timeValue: any): boolean {
    if (!timeValue) return false;
    
    // 如果是数字，检查是否为有效的时间戳
    if (typeof timeValue === 'number') {
      return timeValue > 0 && timeValue < 9999999999999; // 合理的时间戳范围
    }
    
    // 如果是字符串，尝试解析
    if (typeof timeValue === 'string') {
      const date = new Date(timeValue);
      return !isNaN(date.getTime());
    }
    
    return false;
  }
  
  // 标准化时间值
  private normalizeTimeValue(timeValue: any): string {
    try {
      // 如果是数字时间戳
      if (typeof timeValue === 'number') {
        // 如果是毫秒时间戳（13位）
        if (timeValue > 9999999999) {
          return new Date(timeValue).toISOString();
        }
        // 如果是秒时间戳（10位），转换为毫秒
        else {
          return new Date(timeValue * 1000).toISOString();
        }
      }
      
      // 如果是字符串，直接解析
      if (typeof timeValue === 'string') {
        const date = new Date(timeValue);
        if (!isNaN(date.getTime())) {
          return date.toISOString();
        }
      }
      
      // 如果解析失败，返回当前时间
      console.warn('时间解析失败，使用当前时间:', timeValue);
      return new Date().toISOString();
      
    } catch (error) {
      console.error('时间标准化失败:', error, timeValue);
      return new Date().toISOString();
    }
  }

  // 批量获取多个交易对的K线数据 - 类似Python中的批量处理
  async getBatchKlineData(
    symbols: string[],
    interval: string = '1d',
    limit: number = 100,
    startTime?: number | string,
    endTime?: number | string
  ): Promise<APIResponse<{ [symbol: string]: KlineData[] }>> {
    try {
      console.log(`批量获取K线数据，交易对数量: ${symbols.length}`);
      
      const results: { [symbol: string]: KlineData[] } = {};
      const errors: string[] = [];

      // 并发获取多个交易对数据 - 类似Python中的并发处理
      const promises = symbols.map(async (symbol) => {
        try {
          const response = await this.getKlineData(symbol, interval, limit, startTime, endTime);
          if (response.success && response.data) {
            results[symbol] = response.data;
          } else {
            errors.push(`${symbol}: ${response.error}`);
          }
        } catch (error) {
          errors.push(`${symbol}: ${error instanceof Error ? error.message : '未知错误'}`);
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

  // 获取支持的时间周期列表 - 类似Python中的周期配置
  getSupportedIntervals(): string[] {
    return [
      '1m', '3m', '5m', '15m', '30m',  // 短期
      '1h', '2h', '4h', '6h', '8h', '12h',  // 中期
      '1d', '3d', '1w', '1M'  // 长期
    ];
  }

  // 转换时间间隔格式为币安格式
  private convertIntervalToBinance(interval: string): KlineInterval {
    const intervalMap: { [key: string]: KlineInterval } = {
      '1m': KlineInterval.ONE_MINUTE,
      '3m': KlineInterval.THREE_MINUTES,
      '5m': KlineInterval.FIVE_MINUTES,
      '15m': KlineInterval.FIFTEEN_MINUTES,
      '30m': KlineInterval.THIRTY_MINUTES,
      '1h': KlineInterval.ONE_HOUR,
      '2h': KlineInterval.TWO_HOURS,
      '4h': KlineInterval.FOUR_HOURS,
      '6h': KlineInterval.SIX_HOURS,
      '8h': KlineInterval.EIGHT_HOURS,
      '12h': KlineInterval.TWELVE_HOURS,
      '1d': KlineInterval.ONE_DAY,
      '3d': KlineInterval.THREE_DAYS,
      '1w': KlineInterval.ONE_WEEK,
      '1M': KlineInterval.ONE_MONTH
    };
    
    return intervalMap[interval] || KlineInterval.ONE_HOUR;
  }



  // 获取持仓量 (WEEX)
  async getOpenInterest(symbol: string): Promise<APIResponse<WeexOpenInterestResponse>> {
    const cacheKey = `weex_open_interest_${symbol}`;
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.MARKET_DATA,
        async () => {
          const response = await this.weexClient.get<WeexOpenInterestResponse[]>('/capi/v2/market/open_interest', { symbol });
          
          if (!response.success || !response.data || response.data.length === 0) {
            throw new Error(response.error || '获取WEEX持仓量失败');
          }

          return response.data[0];
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取持仓量失败',
        timestamp: Date.now(),
      };
    }
  }

  // 获取单个加密货币价格 (币安 - 备用)
  async getCryptoPriceFromBinance(symbol: string): Promise<APIResponse<CryptoPriceData>> {
    const cacheKey = `binance_price_${symbol}`;
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.MARKET_DATA,
        async () => {
          // 使用BinanceService获取24小时统计数据
          const response = await this.binanceService.get24hrStats(symbol);
          
          if (!response.success || !response.data || response.data.length === 0) {
            throw new Error(response.error || '获取币安数据失败');
          }

          const ticker = response.data[0]; // 单个交易对返回数组的第一个元素
          return {
            symbol: ticker.symbol,
            price: parseFloat(ticker.lastPrice),
            change24h: parseFloat(ticker.priceChange),
            changePercent24h: parseFloat(ticker.priceChangePercent),
            volume24h: parseFloat(ticker.quoteVolume),
            high24h: parseFloat(ticker.highPrice),
            low24h: parseFloat(ticker.lowPrice),
            lastUpdated: new Date(ticker.closeTime).toISOString(),
          };
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取价格数据失败',
        timestamp: Date.now(),
      };
    }
  }

  // 获取价格数据 (优先使用WEEX，备用币安)
  async getCryptoPrice(symbol: string): Promise<APIResponse<CryptoPriceData>> {
    // 首先尝试从WEEX获取K线数据来构建价格信息
    try {
      const klineResponse = await this.getKlineData(symbol, '1h', 2);
      if (klineResponse.success && klineResponse.data && klineResponse.data.length >= 2) {
        const latest = klineResponse.data[klineResponse.data.length - 1];
        const previous = klineResponse.data[klineResponse.data.length - 2];
        
        const change24h = latest.close - previous.close;
        const changePercent24h = (change24h / previous.close) * 100;
        
        return {
          success: true,
          data: {
            symbol: symbol.toUpperCase(),
            price: latest.close,
            change24h,
            changePercent24h,
            volume24h: latest.volume,
            high24h: latest.high,
            low24h: latest.low,
            lastUpdated: latest.time,
          },
          timestamp: Date.now(),
        };
      }
    } catch (error) {
      // WEEX失败，尝试币安
      console.warn('WEEX API failed, trying Binance:', error);
    }
    
    // 备用方案：使用币安API
    return this.getCryptoPriceFromBinance(symbol);
  }



  // 获取历史价格数据 (币安K线)
  async getHistoricalPrices(
    symbol: string,
    interval: '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d' = '1d',
    limit: number = 30
  ): Promise<APIResponse<HistoricalPriceData[]>> {
    const cacheKey = `binance_klines_${symbol}_${interval}_${limit}`;
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.MARKET_DATA * 2, // 历史数据缓存时间更长
        async () => {
          // 转换时间间隔格式
          const klineInterval = this.convertToKlineInterval(interval);
          
          // 使用BinanceService获取K线数据
          const response = await this.binanceService.getKlineData(symbol, klineInterval, limit);
          
          if (!response.success || !response.data) {
            throw new Error(response.error || '获取历史数据失败');
          }

          return response.data.map((kline) => ({
            timestamp: new Date(kline.time).getTime(),
            open: kline.open,
            high: kline.high,
            low: kline.low,
            close: kline.close,
            volume: kline.volume,
          }));
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取历史数据失败',
        timestamp: Date.now(),
      };
    }
  }

  // 转换时间间隔格式
  private convertToKlineInterval(interval: string): KlineInterval {
    const intervalMap: { [key: string]: KlineInterval } = {
      '1m': KlineInterval.ONE_MINUTE,
      '5m': KlineInterval.FIVE_MINUTES,
      '15m': KlineInterval.FIFTEEN_MINUTES,
      '30m': KlineInterval.THIRTY_MINUTES,
      '1h': KlineInterval.ONE_HOUR,
      '4h': KlineInterval.FOUR_HOURS,
      '1d': KlineInterval.ONE_DAY,
    };
    return intervalMap[interval] || KlineInterval.ONE_HOUR;
  }

  // 获取市场概览 (使用模拟数据)
  async getMarketOverview(): Promise<APIResponse<MarketOverview>> {
    try {
      // 返回模拟的市场概览数据
      const data: MarketOverview = {
        totalMarketCap: 2500000000000, // 2.5万亿美元
        totalVolume24h: 85000000000,   // 850亿美元
        btcDominance: 52.5,            // BTC市值占比52.5%
        activeCoins: 13500,            // 活跃币种数量
        marketCapChange24h: 2.3,       // 24小时市值变化2.3%
      };

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取市场概览失败',
        timestamp: Date.now(),
      };
    }
  }

  // 获取热门加密货币列表
  async getTrendingCoins(): Promise<APIResponse<CryptoPriceData[]>> {
    const popularSymbols = ['BTCUSDT', 'ETHUSDT', 'ADAUSDT', 'SOLUSDT', 'DOTUSDT', 'LINKUSDT'];
    
    try {
      const results: CryptoPriceData[] = [];
      const errors: string[] = [];
      
      // 批量获取币价数据
      for (const symbol of popularSymbols) {
        try {
          const response = await this.getCryptoPriceFromBinance(symbol);
          if (response.success && response.data) {
            results.push(response.data);
          } else {
            errors.push(response.error || `获取 ${symbol} 价格失败`);
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : '未知错误';
          errors.push(`获取 ${symbol} 价格失败: ${errorMessage}`);
          console.warn(`获取 ${symbol} 价格失败:`, error);
        }
      }
      
      if (results.length === 0) {
        // 如果所有请求都失败，返回一个聚合的错误
        const aggregatedError = `获取所有热门代币数据失败: ${errors.join(', ')}`;
        return {
          success: false,
          data: [],
          error: aggregatedError,
          timestamp: Date.now()
        };
      }
      
      return {
        success: true,
        data: results,
        message: `成功获取 ${results.length} 个币种价格`,
        timestamp: Date.now()
      };
      
    } catch (error) {
      console.error('获取热门币种价格失败:', error);
      return {
        success: false,
        data: [],
        error: `获取热门币种价格失败: ${error instanceof Error ? error.message : '未知错误'}`,
        timestamp: Date.now()
      };
    }
  }

  // 生成模拟历史数据
  private generateMockHistoricalData(symbol: string, limit: number): HistoricalPriceData[] {
    const now = Date.now();
    const data: HistoricalPriceData[] = [];
    let basePrice = 43000; // BTC基准价格
    
    // 根据不同交易对调整基准价格
    if (symbol.includes('ETH')) basePrice = 2500;
    else if (symbol.includes('BNB')) basePrice = 300;
    else if (symbol.includes('ADA')) basePrice = 0.5;
    else if (symbol.includes('SOL')) basePrice = 100;
    
    for (let i = limit - 1; i >= 0; i--) {
      const timestamp = now - (i * 60 * 60 * 1000); // 每小时数据
      const volatility = 0.02; // 2%波动率
      
      const open = basePrice * (1 + (Math.random() - 0.5) * volatility);
      const close = open * (1 + (Math.random() - 0.5) * volatility);
      const high = Math.max(open, close) * (1 + Math.random() * volatility / 2);
      const low = Math.min(open, close) * (1 - Math.random() * volatility / 2);
      const volume = Math.random() * 1000000 + 500000;
      
      data.push({
        timestamp,
        open: Math.round(open * 100) / 100,
        high: Math.round(high * 100) / 100,
        low: Math.round(low * 100) / 100,
        close: Math.round(close * 100) / 100,
        volume: Math.round(volume),
      });
      
      // 为下一个数据点调整基准价格
      basePrice = close;
    }
    
    return data.sort((a, b) => a.timestamp - b.timestamp);
  }



  // 获取默认合约信息
  private getDefaultContractInfo(): ContractInfo[] {
    return [
      {
        symbol: 'cmt_btcusdt',
        baseAsset: 'BTC',
        quoteAsset: 'USDT',
        minOrderSize: '0.001',
        maxOrderSize: '1000',
        tickSize: '0.01',
        maxLeverage: 100,
        isActive: true,
      },
      {
        symbol: 'cmt_ethusdt',
        baseAsset: 'ETH',
        quoteAsset: 'USDT',
        minOrderSize: '0.01',
        maxOrderSize: '1000',
        tickSize: '0.01',
        maxLeverage: 100,
        isActive: true,
      },
      {
        symbol: 'cmt_bnbusdt',
        baseAsset: 'BNB',
        quoteAsset: 'USDT',
        minOrderSize: '0.01',
        maxOrderSize: '1000',
        tickSize: '0.01',
        maxLeverage: 50,
        isActive: true,
      },
    ];
  }

  // 获取所有可用合约列表
  async getAllContracts(): Promise<APIResponse<ContractInfo[]>> {
    const cacheKey = 'weex_all_contracts';
    
    try {
      const data = await withCache(
        cacheKey,
        10 * 60 * 1000, // 10分钟缓存
        async () => {
          try {
            const response = await this.getContractInfo();
            
            if (!response.success || !response.data) {
              throw new Error('获取合约列表失败');
            }

            return response.data.map(contract => ({
              symbol: contract.symbol,
              baseAsset: contract.underlying_index,
              quoteAsset: contract.quote_currency,
              minOrderSize: contract.minOrderSize,
              maxOrderSize: contract.maxOrderSize,
              tickSize: contract.tick_size,
              maxLeverage: contract.maxLeverage,
              isActive: true,
            }));
          } catch (networkError) {
            console.warn('WEEX API不可用，使用默认合约信息:', networkError);
            return this.getDefaultContractInfo();
          }
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      // 如果缓存也失败，返回默认合约信息
      const defaultData = this.getDefaultContractInfo();
      return {
        success: true,
        data: defaultData,
        timestamp: Date.now(),
      };
    }
  }

  // 获取K线数据（格式化为图表组件需要的格式）
  async getFormattedKlineData(
    symbol: string,
    granularity: string = '1h',
    limit: number = 100
  ): Promise<APIResponse<KlineData[]>> {
    try {
      const response = await this.getKlineData(symbol, granularity, limit);
      
      if (!response.success || !response.data) {
        return {
          success: false,
          error: response.error || '获取K线数据失败',
          timestamp: Date.now(),
        };
      }

      const formattedData: KlineData[] = response.data.map(item => ({
        time: item.time, // 已经是日期字符串格式
        open: item.open,
        high: item.high,
        low: item.low,
        close: item.close,
        volume: item.volume,
      }));

      return {
        success: true,
        data: formattedData,
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取K线数据失败',
        timestamp: Date.now(),
      };
    }
  }

  // 批量获取多个交易对的价格数据
  async getBatchPrices(symbols: string[]): Promise<APIResponse<{ [symbol: string]: CryptoPriceData }>> {
    const cacheKey = `batch_prices_${symbols.join(',')}`;
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.MARKET_DATA,
        async () => {
          const pricePromises = symbols.map(async (symbol) => {
            try {
              const response = await this.getCryptoPrice(symbol);
              return response.success ? { symbol, data: response.data } : null;
            } catch {
              return null;
            }
          });

          const results = await Promise.all(pricePromises);
          const priceMap: { [symbol: string]: CryptoPriceData } = {};
          
          results.forEach(result => {
            if (result) {
              priceMap[result.symbol] = result.data;
            }
          });

          return priceMap;
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '批量获取价格失败',
        timestamp: Date.now(),
      };
    }
  }

  // 获取热门交易对列表
  async getPopularTradingPairs(): Promise<APIResponse<string[]>> {
    const cacheKey = 'popular_trading_pairs';
    
    try {
      const data = await withCache(
        cacheKey,
        30 * 60 * 1000, // 30分钟缓存
        async () => {
          const contractsResponse = await this.getAllContracts();
          
          if (!contractsResponse.success || !contractsResponse.data) {
            // 返回默认的热门交易对
            return ['cmt_btcusdt', 'cmt_ethusdt', 'cmt_adausdt', 'cmt_solusdt'];
          }

          // 返回前20个活跃合约
          return contractsResponse.data
            .filter(contract => contract.isActive)
            .slice(0, 20)
            .map(contract => contract.symbol);
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取热门交易对失败',
        timestamp: Date.now(),
      };
    }
  }
}

// 创建市场数据服务实例
export const marketDataService = new MarketDataService();