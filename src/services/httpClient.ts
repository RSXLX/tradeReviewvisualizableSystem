import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { APIConfig, APIResponse, APIError, APIErrorType } from './config';

// HTTP客户端类
export class HttpClient {
  private client: AxiosInstance;
  private config: APIConfig;

  constructor(config: APIConfig) {
    this.config = config;
    const defaultHeaders = {
      'Content-Type': 'application/json',
    };
    
    // 合并配置中的headers
    const headers = (config as any).headers ? 
      { ...defaultHeaders, ...(config as any).headers } : 
      defaultHeaders;

    // 过滤浏览器不允许设置的头
    const unsafeHeaders = ['user-agent','referer','origin','accept-encoding','sec-fetch-dest','sec-fetch-mode','sec-fetch-site'];
    Object.keys(headers).forEach((key) => {
      if (unsafeHeaders.includes(key.toLowerCase())) {
        delete (headers as any)[key];
      }
    });
    
    this.client = axios.create({
      baseURL: config.baseURL,
      timeout: config.timeout,
      headers,
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // 请求拦截器
    this.client.interceptors.request.use(
      (config) => {
        // 不添加时间戳，避免影响第三方API
        return config;
      },
      (error) => Promise.reject(error)
    );

    // 响应拦截器
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        const apiError = this.handleError(error);
        return Promise.reject(apiError);
      }
    );
  }

  private handleError(error: any): APIError {
    if (error.code === 'ECONNABORTED') {
      return {
        type: APIErrorType.TIMEOUT_ERROR,
        message: '请求超时，请稍后重试',
        details: error,
      };
    }

    if (!error.response) {
      return {
        type: APIErrorType.NETWORK_ERROR,
        message: '网络连接失败，请检查网络设置',
        details: error,
      };
    }

    const { status, data } = error.response;

    if (status === 429) {
      return {
        type: APIErrorType.RATE_LIMIT_ERROR,
        message: '请求频率过高，请稍后重试',
        code: status,
        details: data,
      };
    }

    if (status === 401 || status === 403) {
      return {
        type: APIErrorType.AUTH_ERROR,
        message: 'API密钥无效或权限不足',
        code: status,
        details: data,
      };
    }

    return {
      type: APIErrorType.API_ERROR,
      message: data?.message || `API请求失败 (${status})`,
      code: status,
      details: data,
    };
  }

  // 带重试的请求方法
  async requestWithRetry<T>(
    config: AxiosRequestConfig,
    retries: number = this.config.retries
  ): Promise<APIResponse<T>> {
    try {
      const response: AxiosResponse<T> = await this.client.request(config);
      return {
        success: true,
        data: response.data,
        timestamp: Date.now(),
      };
    } catch (error) {
      const apiError = error as APIError;
      
      // 如果是网络错误或超时错误，且还有重试次数，则重试
      if (
        retries > 0 &&
        (apiError.type === APIErrorType.NETWORK_ERROR ||
         apiError.type === APIErrorType.TIMEOUT_ERROR)
      ) {
        await this.delay(this.config.retryDelay);
        return this.requestWithRetry<T>(config, retries - 1);
      }

      return {
        success: false,
        error: apiError.message,
        timestamp: Date.now(),
      };
    }
  }

  // GET请求
  async get<T>(url: string, params?: any): Promise<APIResponse<T>> {
    return this.requestWithRetry<T>({
      method: 'GET',
      url,
      params,
    });
  }

  // POST请求
  async post<T>(url: string, data?: any, headers?: any): Promise<APIResponse<T>> {
    return this.requestWithRetry<T>({
      method: 'POST',
      url,
      data,
      headers,
    });
  }

  // 设置认证头
  setAuthHeader(token: string, type: 'Bearer' | 'ApiKey' = 'Bearer') {
    this.client.defaults.headers.common['Authorization'] = `${type} ${token}`;
  }

  // 设置自定义头
  setHeader(key: string, value: string) {
    this.client.defaults.headers.common[key] = value;
  }

  // 延迟函数
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 创建默认的HTTP客户端实例
export const createHttpClient = (config: APIConfig): HttpClient => {
  return new HttpClient(config);
};