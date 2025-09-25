// K线数据类型定义
interface KlineData {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// 模拟K线数据生成器
export class MockDataService {
  // 生成模拟K线数据
  static generateMockKlineData(
    symbol: string = 'BTCUSDT',
    count: number = 100,
    basePrice: number = 45000
  ): KlineData[] {
    const data: KlineData[] = [];
    let currentPrice = basePrice;
    const now = Date.now();
    
    for (let i = count - 1; i >= 0; i--) {
      // 生成随机价格变动
      const volatility = 0.02; // 2%波动率
      const change = (Math.random() - 0.5) * 2 * volatility;
      
      const open = currentPrice;
      const priceChange = open * change;
      const close = open + priceChange;
      
      // 生成高低价
      const range = Math.abs(priceChange) * (1 + Math.random());
      const high = Math.max(open, close) + range * Math.random();
      const low = Math.min(open, close) - range * Math.random();
      
      // 生成成交量
      const volume = 100 + Math.random() * 1000;
      
      // 时间戳（每小时一根K线）
      const time = new Date(now - i * 60 * 60 * 1000).toISOString();
      
      data.push({
        time,
        open: parseFloat(open.toFixed(2)),
        high: parseFloat(high.toFixed(2)),
        low: parseFloat(low.toFixed(2)),
        close: parseFloat(close.toFixed(2)),
        volume: parseFloat(volume.toFixed(2))
      });
      
      currentPrice = close;
    }
    
    return data.reverse(); // 按时间正序排列
  }
  
  // 生成实时价格更新
  static generatePriceUpdate(lastPrice: number): {
    price: number;
    change: number;
    changePercent: number;
  } {
    const volatility = 0.001; // 0.1%波动率
    const change = (Math.random() - 0.5) * 2 * volatility * lastPrice;
    const newPrice = lastPrice + change;
    const changePercent = (change / lastPrice) * 100;
    
    return {
      price: parseFloat(newPrice.toFixed(2)),
      change: parseFloat(change.toFixed(2)),
      changePercent: parseFloat(changePercent.toFixed(2))
    };
  }
  
  // 生成热门交易对列表
  static getPopularSymbols(): string[] {
    return [
      'BTCUSDT',
      'ETHUSDT', 
      'BNBUSDT',
      'ADAUSDT',
      'SOLUSDT',
      'XRPUSDT',
      'DOTUSDT',
      'DOGEUSDT',
      'AVAXUSDT',
      'MATICUSDT',
      'LINKUSDT',
      'LTCUSDT',
      'UNIUSDT',
      'ATOMUSDT',
      'FILUSDT',
      'TRXUSDT',
      'ETCUSDT',
      'XLMUSDT',
      'VETUSDT',
      'ICPUSDT'
    ];
  }
  
  // 生成24小时统计数据
  static generate24hrStats(symbol: string, currentPrice: number) {
    const change24h = (Math.random() - 0.5) * 0.1 * currentPrice; // ±10%变动
    const high24h = currentPrice + Math.abs(change24h) * (1 + Math.random() * 0.5);
    const low24h = currentPrice - Math.abs(change24h) * (1 + Math.random() * 0.5);
    const volume24h = 10000 + Math.random() * 100000;
    
    return {
      symbol,
      price: currentPrice.toFixed(2),
      priceChange: change24h.toFixed(2),
      priceChangePercent: ((change24h / currentPrice) * 100).toFixed(2),
      high: high24h.toFixed(2),
      low: low24h.toFixed(2),
      volume: volume24h.toFixed(2),
      quoteVolume: (volume24h * currentPrice).toFixed(2)
    };
  }
  
  // 模拟延迟
  static async simulateDelay(ms: number = 500): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 预设的基础价格
export const MOCK_BASE_PRICES: Record<string, number> = {
  'BTCUSDT': 45000,
  'ETHUSDT': 2800,
  'BNBUSDT': 320,
  'ADAUSDT': 0.45,
  'SOLUSDT': 95,
  'XRPUSDT': 0.52,
  'DOTUSDT': 6.8,
  'DOGEUSDT': 0.08,
  'AVAXUSDT': 38,
  'MATICUSDT': 0.85,
  'LINKUSDT': 14.5,
  'LTCUSDT': 72,
  'UNIUSDT': 6.2,
  'ATOMUSDT': 9.8,
  'FILUSDT': 4.2,
  'TRXUSDT': 0.11,
  'ETCUSDT': 20,
  'XLMUSDT': 0.12,
  'VETUSDT': 0.025,
  'ICPUSDT': 12.5
};

export default MockDataService;