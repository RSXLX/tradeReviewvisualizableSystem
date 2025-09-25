import { HttpClient, createHttpClient } from './httpClient';
import { NEWS_CONFIG, ENV_CONFIG, APIResponse } from './config';
import { cacheManager, withCache } from './cacheManager';

// 新闻数据类型定义
export interface NewsArticle {
  id: string;
  title: string;
  description: string;
  content?: string;
  url: string;
  imageUrl?: string;
  publishedAt: string;
  source: {
    name: string;
    url?: string;
  };
  category: 'crypto' | 'finance' | 'technology' | 'general';
  sentiment?: 'positive' | 'negative' | 'neutral';
  relevanceScore?: number;
}

export interface NewsAnalysis {
  totalArticles: number;
  sentimentDistribution: {
    positive: number;
    negative: number;
    neutral: number;
  };
  topKeywords: string[];
  marketImpact: 'high' | 'medium' | 'low';
  summary: string;
}

// BlockBeats API响应类型 (v2)
interface BlockBeatsFlashResponse {
  code: number;
  msg: string;
  data: {
    list: {
      id: number;
      article_id: number;
      content_id: number;
      type: number;
      is_show_home: number;
      is_detective: number;
      is_top: number;
      is_original: number;
      special_id: number;
      topic_id: number;
      ios: number;
      is_first: number;
      is_hot: number;
      add_time: number;
      img_url: string;
      url: string;
      crypto_token: string;
      title: string;
      lang: string;
      p_id: number;
      abstract: string;
      content: string;
      tag_list: any[];
      collection_status: number;
    }[];
  };
}

interface BlockBeatsArticleResponse {
  status: number;
  message: string;
  data: {
    page: string;
    data: {
      title: string;
      description: string;
      content: string;
      link: string;
      pic: string;
      column: string;
      create_time: string;
      is_original: boolean;
    }[];
  };
}

// CoinDesk API响应类型 (备用)
interface CoinDeskResponse {
  status: string;
  data: {
    id: string;
    title: string;
    description: string;
    url: string;
    created_at: string;
    updated_at: string;
    thumbnail?: string;
  }[];
}

// NewsAPI响应类型
interface NewsAPIResponse {
  status: string;
  totalResults: number;
  articles: {
    source: {
      id: string | null;
      name: string;
    };
    author: string | null;
    title: string;
    description: string;
    url: string;
    urlToImage: string | null;
    publishedAt: string;
    content: string;
  }[];
}

// CryptoNews API响应类型 (备用)
interface CryptoNewsResponse {
  status: string;
  data: {
    id: string;
    title: string;
    text: string;
    url: string;
    image_url: string;
    published_at: string;
    source: string;
  }[];
}

// 新闻服务类
export class NewsService {
  private blockbeatsClient: HttpClient;
  private coindeskClient: HttpClient;
  private newsapiClient: HttpClient;

  constructor() {
    this.blockbeatsClient = createHttpClient(NEWS_CONFIG.blockbeats);
    this.coindeskClient = createHttpClient(NEWS_CONFIG.coindesk);
    this.newsapiClient = createHttpClient(NEWS_CONFIG.newsapi);
    
    // 设置NewsAPI密钥
    if (ENV_CONFIG.NEWS_API_KEY) {
      this.newsapiClient.setHeader('X-API-Key', ENV_CONFIG.NEWS_API_KEY);
    }
  }

  // 设置NewsAPI密钥
  setNewsApiKey(apiKey: string): void {
    this.newsapiClient.setHeader('X-API-Key', apiKey);
  }

  // 获取加密货币快讯 (BlockBeats Flash)
  async getCryptoFlash(page: number = 1, size: number = 10, type: string = 'push'): Promise<APIResponse<NewsArticle[]>> {
    const cacheKey = `blockbeats_flash_${page}_${size}_${type}`;
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.NEWS,
        async () => {
          const currentTime = Math.floor(Date.now() / 1000);
          const response = await this.blockbeatsClient.get<BlockBeatsFlashResponse>(
            '/newsflash/newestList',
            {
              start_time: currentTime,
              ios: -2,
              detective: -2,
              page,
              size
            }
          );
          
          if (!response.success || response.data?.code !== 0) {
            throw new Error(response.data?.msg || '获取BlockBeats快讯失败');
          }

          return response.data.data.list.map((item, index) => ({
            id: `blockbeats_flash_${item.id}`,
            title: item.title,
            description: item.content || item.abstract,
            content: item.content,
            url: item.url || `https://www.theblockbeats.info/flash/${item.id}`,
            imageUrl: item.img_url || undefined,
            publishedAt: new Date(item.add_time * 1000).toISOString(),
            source: {
              name: 'BlockBeats',
              url: 'https://www.theblockbeats.info'
            },
            category: 'crypto' as const,
            sentiment: this.analyzeSentiment(item.title + ' ' + item.content),
            relevanceScore: this.calculateRelevance(item.title + ' ' + item.content, 'crypto')
          }));
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      // 如果BlockBeats API失败，尝试备用方案
      try {
        const fallbackData = await this.getFallbackCryptoNews(size);
        return {
          success: true,
          data: fallbackData,
          timestamp: Date.now(),
        };
      } catch (fallbackError) {
        return {
          success: false,
          error: error instanceof Error ? error.message : '获取加密货币快讯失败',
          timestamp: Date.now(),
        };
      }
    }
  }

  // 获取加密货币文章 (BlockBeats Articles)
  async getCryptoNews(page: number = 1, size: number = 10, type: string = 'push'): Promise<APIResponse<NewsArticle[]>> {
    const cacheKey = `blockbeats_articles_${page}_${size}_${type}`;
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.NEWS,
        async () => {
          const response = await this.blockbeatsClient.get<BlockBeatsArticleResponse>(
            '/open-api/open-information',
            {
              page,
              size,
              type,
              lang: 'cn'
            }
          );
          
          if (!response.success || response.data?.status !== 0) {
            throw new Error(response.data?.message || '获取BlockBeats文章失败');
          }

          return response.data.data.data.map((item, index) => ({
            id: `blockbeats_article_${index}_${Date.now()}`,
            title: item.title,
            description: item.description,
            content: item.content,
            url: item.link,
            imageUrl: item.pic || undefined,
            publishedAt: new Date(parseInt(item.create_time) * 1000).toISOString(),
            source: {
              name: 'BlockBeats',
              url: 'https://www.theblockbeats.info'
            },
            category: 'crypto' as const,
            sentiment: this.analyzeSentiment(item.title + ' ' + item.description),
            relevanceScore: this.calculateRelevance(item.title + ' ' + item.description, 'crypto')
          }));
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now(),
      };
    } catch (error) {
      // 如果BlockBeats API失败，尝试备用方案
      try {
        const fallbackData = await this.getFallbackCryptoNews(size);
        return {
          success: true,
          data: fallbackData,
          timestamp: Date.now(),
        };
      } catch (fallbackError) {
        return {
          success: false,
          error: error instanceof Error ? error.message : '获取加密货币文章失败',
          timestamp: Date.now(),
        };
      }
    }
  }

  // 获取国际财经新闻 (NewsAPI)
  async getFinanceNews(
    query: string = 'cryptocurrency bitcoin ethereum',
    limit: number = 10
  ): Promise<APIResponse<NewsArticle[]>> {
    const cacheKey = `newsapi_finance_${query}_${limit}`;
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.NEWS,
        async () => {
          const response = await this.newsapiClient.get<NewsAPIResponse>('/everything', {
            q: query,
            language: 'en',
            sortBy: 'publishedAt',
            pageSize: limit,
            domains: 'reuters.com,bloomberg.com,cnbc.com,marketwatch.com,coindesk.com'
          });
          
          if (!response.success || !response.data) {
            throw new Error(response.error || '获取财经新闻失败');
          }

          return response.data.articles.map((article, index) => ({
            id: `newsapi_${index}_${Date.now()}`,
            title: article.title,
            description: article.description || '',
            content: article.content,
            url: article.url,
            imageUrl: article.urlToImage || undefined,
            publishedAt: article.publishedAt,
            source: {
              name: article.source.name,
            },
            category: 'finance' as const,
            sentiment: this.analyzeSentiment(article.title + ' ' + article.description),
            relevanceScore: this.calculateRelevance(article.title + ' ' + article.description, query)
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
        error: error instanceof Error ? error.message : '获取财经新闻失败',
        timestamp: Date.now(),
      };
    }
  }

  // 获取综合新闻（加密货币 + 财经）
  async getComprehensiveNews(limit: number = 20): Promise<APIResponse<NewsArticle[]>> {
    try {
      const [cryptoResponse, financeResponse] = await Promise.allSettled([
        this.getCryptoNews(Math.ceil(limit / 2)),
        this.getFinanceNews('cryptocurrency bitcoin ethereum finance', Math.ceil(limit / 2))
      ]);

      const allArticles: NewsArticle[] = [];

      if (cryptoResponse.status === 'fulfilled' && cryptoResponse.value.success) {
        allArticles.push(...cryptoResponse.value.data!);
      }

      if (financeResponse.status === 'fulfilled' && financeResponse.value.success) {
        allArticles.push(...financeResponse.value.data!);
      }

      if (allArticles.length === 0) {
        return {
          success: false,
          error: '无法获取任何新闻数据',
          timestamp: Date.now(),
        };
      }

      // 按发布时间排序
      allArticles.sort((a, b) => 
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      );

      return {
        success: true,
        data: allArticles.slice(0, limit),
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '获取综合新闻失败',
        timestamp: Date.now(),
      };
    }
  }

  // 分析新闻情感和市场影响
  async analyzeNewsImpact(articles: NewsArticle[]): Promise<APIResponse<NewsAnalysis>> {
    try {
      const analysis: NewsAnalysis = {
        totalArticles: articles.length,
        sentimentDistribution: {
          positive: 0,
          negative: 0,
          neutral: 0
        },
        topKeywords: [],
        marketImpact: 'medium',
        summary: ''
      };

      // 统计情感分布
      articles.forEach(article => {
        if (article.sentiment) {
          analysis.sentimentDistribution[article.sentiment]++;
        }
      });

      // 提取关键词
      const allText = articles.map(a => a.title + ' ' + a.description).join(' ');
      analysis.topKeywords = this.extractKeywords(allText);

      // 评估市场影响
      const negativeRatio = analysis.sentimentDistribution.negative / articles.length;
      const positiveRatio = analysis.sentimentDistribution.positive / articles.length;
      
      if (Math.abs(negativeRatio - positiveRatio) > 0.3) {
        analysis.marketImpact = 'high';
      } else if (Math.abs(negativeRatio - positiveRatio) > 0.1) {
        analysis.marketImpact = 'medium';
      } else {
        analysis.marketImpact = 'low';
      }

      // 生成摘要
      analysis.summary = this.generateNewsSummary(articles, analysis);

      return {
        success: true,
        data: analysis,
        timestamp: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '新闻分析失败',
        timestamp: Date.now(),
      };
    }
  }

  // 获取特定主题的新闻
  async getTopicNews(
    topic: string,
    limit: number = 10
  ): Promise<APIResponse<NewsArticle[]>> {
    return this.getFinanceNews(topic, limit);
  }

  // 备用加密货币新闻获取方法
  private async getFallbackCryptoNews(limit: number): Promise<NewsArticle[]> {
    // 使用NewsAPI作为备用源获取加密货币新闻
    const response = await this.getFinanceNews('cryptocurrency bitcoin ethereum blockchain', limit);
    if (response.success && response.data) {
      return response.data.map(article => ({
        ...article,
        category: 'crypto' as const
      }));
    }
    
    // 如果都失败了，返回模拟数据
    return this.getMockCryptoNews(limit);
  }

  // 解析CoinDesk响应
  private parseCoinDeskResponse(data: any): NewsArticle[] {
    // 这里需要根据CoinDesk实际API响应格式调整
    if (Array.isArray(data)) {
      return data.map((item, index) => ({
        id: `coindesk_${item.id || index}`,
        title: item.title || '',
        description: item.description || item.summary || '',
        url: item.url || '',
        imageUrl: item.thumbnail || item.image_url,
        publishedAt: item.created_at || item.published_at || new Date().toISOString(),
        source: {
          name: 'CoinDesk',
          url: 'https://www.coindesk.com'
        },
        category: 'crypto' as const,
        sentiment: this.analyzeSentiment(item.title + ' ' + (item.description || '')),
      }));
    }
    return [];
  }

  // 简单的情感分析
  private analyzeSentiment(text: string): 'positive' | 'negative' | 'neutral' {
    const positiveWords = [
      'rise', 'surge', 'bull', 'gain', 'profit', 'growth', 'increase', 'up', 'high',
      'breakthrough', 'success', 'positive', 'optimistic', 'rally', 'boom'
    ];
    
    const negativeWords = [
      'fall', 'crash', 'bear', 'loss', 'decline', 'decrease', 'down', 'low',
      'drop', 'plunge', 'negative', 'pessimistic', 'dump', 'collapse'
    ];

    const lowerText = text.toLowerCase();
    const positiveCount = positiveWords.reduce((count, word) => 
      count + (lowerText.includes(word) ? 1 : 0), 0);
    const negativeCount = negativeWords.reduce((count, word) => 
      count + (lowerText.includes(word) ? 1 : 0), 0);

    if (positiveCount > negativeCount) return 'positive';
    if (negativeCount > positiveCount) return 'negative';
    return 'neutral';
  }

  // 计算相关性得分
  private calculateRelevance(text: string, query: string): number {
    const queryWords = query.toLowerCase().split(' ');
    const textWords = text.toLowerCase().split(' ');
    
    let matches = 0;
    queryWords.forEach(queryWord => {
      if (textWords.some(textWord => textWord.includes(queryWord))) {
        matches++;
      }
    });

    return (matches / queryWords.length) * 100;
  }

  // 提取关键词
  private extractKeywords(text: string): string[] {
    const commonWords = ['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should'];
    
    const words = text.toLowerCase()
      .replace(/[^a-zA-Z\s]/g, '')
      .split(/\s+/)
      .filter(word => word.length > 3 && !commonWords.includes(word));

    const wordCount: { [key: string]: number } = {};
    words.forEach(word => {
      wordCount[word] = (wordCount[word] || 0) + 1;
    });

    return Object.entries(wordCount)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([word]) => word);
  }

  // 生成新闻摘要
  private generateNewsSummary(articles: NewsArticle[], analysis: NewsAnalysis): string {
    const { sentimentDistribution, totalArticles, marketImpact } = analysis;
    const positiveRatio = (sentimentDistribution.positive / totalArticles * 100).toFixed(1);
    const negativeRatio = (sentimentDistribution.negative / totalArticles * 100).toFixed(1);
    
    return `分析了${totalArticles}篇新闻文章，其中${positiveRatio}%为正面情绪，${negativeRatio}%为负面情绪。市场影响评估为${marketImpact === 'high' ? '高' : marketImpact === 'medium' ? '中' : '低'}。主要关注点包括${analysis.topKeywords.slice(0, 3).join('、')}等。`;
  }

  // 模拟加密货币新闻数据
  private getMockCryptoNews(limit: number): NewsArticle[] {
    const mockNews = [
      {
        id: 'mock_1',
        title: 'Bitcoin Price Analysis: BTC Shows Strong Support at $43,000',
        description: 'Technical analysis suggests Bitcoin is forming a strong support level around $43,000 with potential for upward movement.',
        url: 'https://example.com/btc-analysis',
        publishedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        source: { name: 'Crypto Analysis' },
        category: 'crypto' as const,
        sentiment: 'positive' as const,
      },
      {
        id: 'mock_2',
        title: 'Ethereum Network Upgrade Brings Enhanced Scalability',
        description: 'The latest Ethereum network upgrade promises improved transaction throughput and reduced gas fees.',
        url: 'https://example.com/eth-upgrade',
        publishedAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
        source: { name: 'Blockchain News' },
        category: 'crypto' as const,
        sentiment: 'positive' as const,
      },
      {
        id: 'mock_3',
        title: 'Regulatory Concerns Impact Cryptocurrency Market Sentiment',
        description: 'Recent regulatory discussions have created uncertainty in the cryptocurrency market.',
        url: 'https://example.com/regulatory-news',
        publishedAt: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
        source: { name: 'Financial Times' },
        category: 'crypto' as const,
        sentiment: 'negative' as const,
      },
    ];

    return mockNews.slice(0, limit);
  }
}

// 创建新闻服务实例
export const newsService = new NewsService();