// API配置文件
export interface APIConfig {
  baseURL: string;
  timeout: number;
  retries: number;
  retryDelay: number;
  headers?: Record<string, string>;
}

// 市场数据API配置
export const MARKET_DATA_CONFIG = {
  weex: {
    baseURL: 'https://api-contract.weex.com',
    timeout: 10000,
    retries: 3,
    retryDelay: 1000,
  },
  binance: {
    baseURL: '/api/binance',
    timeout: 10000,
    retries: 3,
    retryDelay: 1000,
    headers: {
      'Accept': 'application/json'
    },
  },
} as const;

// AI服务配置
export const AI_CONFIG = {
  tongyi: {
    baseURL: 'https://dashscope.aliyuncs.com/api/v1',
    timeout: 30000,
    retries: 2,
    retryDelay: 2000,
    model: 'qwen-turbo',
  },
} as const;

// 新闻API配置
export const NEWS_CONFIG = {
  blockbeats: {
    baseURL: 'https://api.blockbeats.cn/v2',
    timeout: 15000,
    retries: 3,
    retryDelay: 1000,
    headers: {
      'Lang': 'cn',
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'zh-CN,zh;q=0.9'
    },
  },
  coindesk: {
    baseURL: 'https://api.coindesk.com/v1',
    timeout: 15000,
    retries: 3,
    retryDelay: 1000,
  },
  newsapi: {
    baseURL: 'https://newsapi.org/v2',
    timeout: 15000,
    retries: 3,
    retryDelay: 1000,
  },
} as const;

// 环境变量配置
export const ENV_CONFIG = {
  // AI服务密钥
  TONGYI_API_KEY: import.meta.env.VITE_TONGYI_API_KEY || '',
  
  // 新闻API密钥
  NEWS_API_KEY: import.meta.env.VITE_NEWS_API_KEY || '',
  
  // 缓存配置
  CACHE_DURATION: {
    MARKET_DATA: 30 * 1000, // 30秒
    NEWS: 5 * 60 * 1000, // 5分钟
    AI_RESPONSE: 10 * 60 * 1000, // 10分钟
  },
} as const;

// API响应类型
export interface APIResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: number;
}

// 错误类型
export enum APIErrorType {
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT_ERROR = 'TIMEOUT_ERROR',
  API_ERROR = 'API_ERROR',
  RATE_LIMIT_ERROR = 'RATE_LIMIT_ERROR',
  AUTH_ERROR = 'AUTH_ERROR',
}

export interface APIError {
  type: APIErrorType;
  message: string;
  code?: string | number;
  details?: any;
}