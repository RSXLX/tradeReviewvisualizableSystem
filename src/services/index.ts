// 统一的服务入口文件
export * from './config';
export * from './httpClient';
export * from './cacheManager';
export * from './marketDataService';
export * from './aiService';
export * from './newsService';

// 从binanceService导出类型和服务，避免KlineData冲突
export type { BinanceKlineData, Binance24hrStats, BinanceSymbolInfo } from './binanceService';
export { BinanceService, KlineInterval } from './binanceService';

// 导出服务实例
export { marketDataService } from './marketDataService';
export { aiService } from './aiService';
export { newsService } from './newsService';
export { cacheManager } from './cacheManager';
export { binanceService } from './binanceService';

// 服务初始化函数
export const initializeServices = (config?: {
  tongyiApiKey?: string;
  newsApiKey?: string;
}) => {
  if (config?.tongyiApiKey) {
    import('./aiService').then(({ aiService }) => {
      aiService.setApiKey(config.tongyiApiKey!);
    });
  }
  
  if (config?.newsApiKey) {
    import('./newsService').then(({ newsService }) => {
      newsService.setNewsApiKey(config.newsApiKey!);
    });
  }
};

// 服务健康检查
export const checkServicesHealth = async () => {
  const results = {
    marketData: false,
    ai: false,
    news: false,
    cache: false,
  };

  try {
    // 检查市场数据服务 (优先WEEX，备用币安)
    const { marketDataService } = await import('./marketDataService');
    const marketResponse = await marketDataService.getCryptoPrice('cmt_btcusdt');
    results.marketData = marketResponse.success;
  } catch (error) {
    console.warn('Market data service health check failed:', error);
  }

  try {
    // 检查AI服务（使用健康检查方法）
    const { aiService } = await import('./aiService');
    const aiResponse = await aiService.healthCheck();
    results.ai = aiResponse.success;
  } catch (error) {
    console.warn('AI service health check failed:', error);
  }

  try {
    // 检查新闻服务 (BlockBeats)
    const { newsService } = await import('./newsService');
    const newsResponse = await newsService.getCryptoFlash(1, 1);
    results.news = newsResponse.success;
  } catch (error) {
    console.warn('News service health check failed:', error);
  }

  try {
    // 检查缓存服务
    const { cacheManager } = await import('./cacheManager');
    cacheManager.set('health_check', 'test', 1000);
    const cached = cacheManager.get('health_check');
    results.cache = cached === 'test';
    cacheManager.delete('health_check');
  } catch (error) {
    console.warn('Cache service health check failed:', error);
  }

  return results;
};