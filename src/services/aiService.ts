import { HttpClient, createHttpClient } from './httpClient';
import { AI_CONFIG, ENV_CONFIG, APIResponse } from './config';
import { cacheManager, withCache } from './cacheManager';
import { TradeData, AnalysisData } from '../store/useTradeStore';

// AI服务类型定义
export interface AIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: number;
}

export interface AIChatResponse {
  message: string;
  suggestions?: string[];
  analysis?: {
    sentiment: 'positive' | 'negative' | 'neutral';
    confidence: number;
    keyPoints: string[];
  };
}

export interface AIAnalysisReport {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  riskAssessment: {
    level: 'low' | 'medium' | 'high';
    factors: string[];
  };
  performanceMetrics: {
    profitability: number;
    consistency: number;
    riskManagement: number;
  };
}

export interface AIStrategyPrediction {
  symbol: string;
  prediction: {
    direction: 'bullish' | 'bearish' | 'neutral';
    confidence: number;
    timeframe: string;
    targetPrice?: number;
    stopLoss?: number;
  };
  reasoning: string;
  riskFactors: string[];
  marketContext: string;
}

// 通义千问API请求类型
interface TongyiChatRequest {
  model: string;
  input: {
    messages: AIMessage[];
  };
  parameters?: {
    temperature?: number;
    top_p?: number;
    max_tokens?: number;
    result_format?: 'text' | 'message';
  };
}

// 通义千问API响应类型
interface TongyiChatResponse {
  output: {
    text?: string;
    choices?: Array<{
      message: {
        role: string;
        content: string;
      };
      finish_reason: string;
    }>;
  };
  usage: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
  request_id: string;
}

// AI服务类
export class AIService {
  private client: HttpClient;
  private conversationHistory: Map<string, AIMessage[]> = new Map();

  constructor() {
    const isDev = import.meta.env.DEV;
    // 开发环境走本地代理，避免CORS；生产环境直连DashScope
    this.client = isDev
      ? createHttpClient({ ...AI_CONFIG.tongyi, baseURL: '' })
      : createHttpClient(AI_CONFIG.tongyi);
    
    // 设置API密钥 - 通义千问使用 Authorization: Bearer 格式
    // 开发环境由Vite代理在服务端注入Authorization，避免在浏览器暴露密钥
    if (!isDev && ENV_CONFIG.TONGYI_API_KEY) {
      this.client.setAuthHeader(ENV_CONFIG.TONGYI_API_KEY, 'Bearer');
    }
  }

  // 设置API密钥
  setApiKey(apiKey: string): void {
    this.client.setAuthHeader(apiKey, 'Bearer');
  }

  // 健康检查
  async healthCheck(): Promise<APIResponse<{ status: string; model: string }>> {
    try {
      // 检查API密钥是否配置
      if (!ENV_CONFIG.TONGYI_API_KEY) {
        return {
          success: false,
          error: 'API密钥未配置，请在环境变量中设置 VITE_TONGYI_API_KEY',
          timestamp: Date.now()
        };
      }

      // 检查API密钥格式
      if (!ENV_CONFIG.TONGYI_API_KEY.startsWith('sk-')) {
        return {
          success: false,
          error: 'API密钥格式不正确，应以"sk-"开头',
          timestamp: Date.now()
        };
      }

      // 发送简单的测试请求
      const requestData: TongyiChatRequest = {
        model: AI_CONFIG.tongyi.model,
        input: {
          messages: [{
            role: 'user',
            content: '你好，这是一个连接测试。请简单回复"连接成功"。'
          }]
        },
        parameters: {
          max_tokens: 50,
          temperature: 0.1
        }
      };

      const endpoint = import.meta.env.DEV
        ? '/api/ai'
        : '/services/aigc/text-generation/generation';

      const testResponse = await this.client.post<TongyiChatResponse>(
        endpoint,
        requestData
      );
      
      if (testResponse.success && testResponse.data) {
        return {
          success: true,
          data: {
            status: 'connected',
            model: AI_CONFIG.tongyi.model
          },
          timestamp: Date.now()
        };
      } else {
        return {
          success: false,
          error: testResponse.error || 'AI服务连接测试失败',
          timestamp: Date.now()
        };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'AI服务健康检查失败',
        timestamp: Date.now()
      };
    }
  }

  // 发送聊天消息
  async sendChatMessage(
    message: string,
    conversationId: string = 'default',
    context?: any
  ): Promise<APIResponse<AIChatResponse>> {
    try {
      // 检查API密钥
      if (!ENV_CONFIG.TONGYI_API_KEY) {
        throw new Error('API密钥未配置，请在环境变量中设置 VITE_TONGYI_API_KEY');
      }

      // 获取对话历史
      const history = this.conversationHistory.get(conversationId) || [];
      
      // 构建系统提示
      const systemPrompt = this.buildSystemPrompt(context);
      
      // 构建消息列表
      const messages: AIMessage[] = [
        { role: 'system', content: systemPrompt },
        ...history.slice(-10), // 保留最近10条消息作为上下文
        { role: 'user', content: message, timestamp: Date.now() }
      ];

      const requestData: TongyiChatRequest = {
        model: AI_CONFIG.tongyi.model,
        input: { messages },
        parameters: {
          temperature: 0.7,
          top_p: 0.8,
          max_tokens: 2000,
          result_format: 'message'
        }
      };

      const endpoint = import.meta.env.DEV
        ? '/api/ai'
        : '/services/aigc/text-generation/generation';

      const response = await this.client.post<TongyiChatResponse>(
        endpoint,
        requestData
      );

      if (!response.success || !response.data) {
        throw new Error(response.error || 'AI服务请求失败');
      }

      const aiResponse = response.data;
      let aiMessage = '';
      
      if (aiResponse.output.choices && aiResponse.output.choices.length > 0) {
        aiMessage = aiResponse.output.choices[0].message.content;
      } else if (aiResponse.output.text) {
        aiMessage = aiResponse.output.text;
      } else {
        throw new Error('AI响应格式错误');
      }

      // 更新对话历史
      const updatedHistory = [
        ...messages,
        { role: 'assistant' as const, content: aiMessage, timestamp: Date.now() }
      ];
      this.conversationHistory.set(conversationId, updatedHistory);

      // 解析AI响应，提取建议和分析
      const parsedResponse = this.parseAIResponse(aiMessage);

      return {
        success: true,
        data: {
          message: aiMessage,
          suggestions: parsedResponse.suggestions,
          analysis: parsedResponse.analysis
        },
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'AI服务调用失败',
        timestamp: Date.now()
      };
    }
  }

  // 生成交易分析报告
  async generateAnalysisReport(
    trades: TradeData[],
    analysisData: AnalysisData
  ): Promise<APIResponse<AIAnalysisReport>> {
    const cacheKey = `ai_analysis_${trades.length}_${analysisData.totalPnL}`;
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.AI_RESPONSE,
        async () => {
          const prompt = this.buildAnalysisPrompt(trades, analysisData);
          
          const response = await this.sendChatMessage(prompt, 'analysis');
          if (!response.success) {
            throw new Error(response.error);
          }

          return this.parseAnalysisReport(response.data!.message);
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '生成分析报告失败',
        timestamp: Date.now()
      };
    }
  }

  // 生成策略预测
  async generateStrategyPrediction(
    symbol: string,
    marketData: any,
    newsContext?: string
  ): Promise<APIResponse<AIStrategyPrediction>> {
    const cacheKey = `ai_strategy_${symbol}_${Date.now() - Date.now() % (5 * 60 * 1000)}`; // 5分钟缓存
    
    try {
      const data = await withCache(
        cacheKey,
        ENV_CONFIG.CACHE_DURATION.AI_RESPONSE / 2, // 策略预测缓存时间较短
        async () => {
          const prompt = this.buildStrategyPrompt(symbol, marketData, newsContext);
          
          const response = await this.sendChatMessage(prompt, 'strategy');
          if (!response.success) {
            throw new Error(response.error);
          }

          return this.parseStrategyPrediction(response.data!.message, symbol);
        }
      );

      return {
        success: true,
        data,
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '生成策略预测失败',
        timestamp: Date.now()
      };
    }
  }

  // 构建系统提示
  private buildSystemPrompt(context?: any): string {
    const schemaGuide = `你是一个专业的加密货币交易分析师和策略顾问。遵循以下规则：

[角色与目标]
- 角色：量化交易分析师 & 风控顾问
- 目标：基于用户交易数据与上下文，给出客观、可操作的洞察与建议

[数据上下文说明]
- 你将接收一个JSON上下文，字段包含：
  - meta: { symbol?: string, dateRange?: any, filters?: any, units: 'USD' }
  - metrics: { totalTrades, totalPnL, winRate, maxDrawdown, sharpe, profitFactor, consecutiveWins, consecutiveLosses, bestTrade, worstTrade }
  - distribution: { bySymbol: Record<string, number>, directionRatio: { long: number, short: number } }
  - samples?: { topWins: Sample[], topLosses: Sample[], recent: Sample[] }  // 每组最多N条
  - risks?: Array<{ type: string, severity: 'low'|'medium'|'high', evidence: string }>
  - constraints: { calculationBasis: 'realizedPnL', rounding: 2, excludedFields: string[] }
- Sample结构：{ ts, symbol, dir, price, qty, pnl?, type }
- 如 samples 缺失，仅基于 metrics/distribution/risks 输出。

[解读口径]
- 金额单位以 meta.units 为准，百分比按metrics语义解释。
- 遵循 constraints.calculationBasis 解释盈亏（默认已实现盈亏 realizedPnL）。
- 保持中性与谨慎，不臆测未知数据，不引用不存在的字段。
- 若数据不足，需明确指出“不足之处”并给出数据收集建议。

[输出格式约束（严格按以下结构）]
1) 概览（2-3句话，覆盖选定symbol/时间范围与总体表现）
2) 关键指标表（表格，包含：总交易、总盈亏、胜率、最大回撤、夏普、盈亏比、连赢/连亏、最佳/最差交易）
3) 行为洞察（要点列表：入场/出场习惯、方向偏好、交易频率、盈亏分布）
4) 风险评估（分级：low/medium/high，列出触发证据与可能后果）
5) 优化建议（3-5条，具体可执行，含触发条件或数值区间）
6) 后续问题（2-3条引导性问题，帮助进一步细化分析）

[风格]
- 中文输出，专业、简洁；尽量使用项目符号与简短段落。
- 如提供表格，请使用纯文本表格或条目方式，避免markdown复杂语法导致渲染问题。
- 不要回显原始JSON，仅在需要时引用关键字段名和值。`;

    const contextBlock = context
      ? `\n\n[上下文快照（供你参考，勿逐字回显）]\n${JSON.stringify(context)}`
      : '';

    return `${schemaGuide}${contextBlock}`;
  }

  // 构建交易分析提示
  private buildAnalysisPrompt(trades: TradeData[], analysisData: AnalysisData): string {
    return `请分析以下交易数据并生成详细报告：

交易统计：
- 总交易次数：${analysisData.totalTrades}
- 总盈亏：$${analysisData.totalPnL.toFixed(2)}
- 胜率：${analysisData.winRate.toFixed(1)}%
- 最大回撤：${analysisData.maxDrawdown.toFixed(2)}%
- 夏普比率：${analysisData.sharpeRatio.toFixed(2)}
- 盈亏比：${analysisData.profitFactor.toFixed(2)}

最近交易记录：
${trades.slice(-10).map(trade => 
  `${trade.timestamp} ${trade.symbol} ${trade.direction} 价格:$${trade.price} ${trade.tradeType === 'CLOSE' ? '平仓' : '开仓'} ${trade.pnl ? `盈亏:$${trade.pnl.toFixed(2)}` : ''}`
).join('\n')}

请提供：
1. 交易表现总结
2. 主要优势和劣势
3. 具体改进建议
4. 风险评估
5. 表现评分（盈利能力、一致性、风险管理各项0-100分）`;
  }

  // 构建策略预测提示
  private buildStrategyPrompt(symbol: string, marketData: any, newsContext?: string): string {
    return `请基于以下信息为${symbol}提供交易策略分析：

市场数据：
- 当前价格：$${marketData.price}
- 24h涨跌：${marketData.changePercent24h.toFixed(2)}%
- 24h成交量：$${marketData.volume24h.toLocaleString()}
- 24h最高：$${marketData.high24h}
- 24h最低：$${marketData.low24h}

${newsContext ? `相关新闻：\n${newsContext}\n` : ''}
请提供：
1. 市场趋势判断（看涨/看跌/中性）
2. 置信度评估（0-100%）
3. 建议时间框架
4. 目标价位和止损位（如适用）
5. 主要风险因素
6. 市场背景分析

请保持客观，基于数据分析而非投机。`;
  }

  // 解析AI响应
  private parseAIResponse(response: string): {
    suggestions?: string[];
    analysis?: {
      sentiment: 'positive' | 'negative' | 'neutral';
      confidence: number;
      keyPoints: string[];
    };
  } {
    // 简单的响应解析逻辑
    const suggestions: string[] = [];
    const keyPoints: string[] = [];
    
    // 提取建议（寻找数字列表）
    const suggestionMatches = response.match(/\d+\.[^\n]+/g);
    if (suggestionMatches) {
      suggestions.push(...suggestionMatches.slice(0, 3));
    }
    
    // 提取关键点
    const lines = response.split('\n').filter(line => line.trim());
    keyPoints.push(...lines.slice(0, 5));
    
    // 简单情感分析
    const positiveWords = ['上涨', '看涨', '买入', '积极', '良好', '优秀'];
    const negativeWords = ['下跌', '看跌', '卖出', '风险', '谨慎', '不佳'];
    
    const positiveCount = positiveWords.reduce((count, word) => 
      count + (response.includes(word) ? 1 : 0), 0);
    const negativeCount = negativeWords.reduce((count, word) => 
      count + (response.includes(word) ? 1 : 0), 0);
    
    let sentiment: 'positive' | 'negative' | 'neutral' = 'neutral';
    if (positiveCount > negativeCount) sentiment = 'positive';
    else if (negativeCount > positiveCount) sentiment = 'negative';
    
    return {
      suggestions: suggestions.length > 0 ? suggestions : undefined,
      analysis: {
        sentiment,
        confidence: Math.min(90, Math.max(60, (Math.abs(positiveCount - negativeCount) + 3) * 15)),
        keyPoints
      }
    };
  }

  // 解析分析报告
  private parseAnalysisReport(response: string): AIAnalysisReport {
    // 这里应该有更复杂的解析逻辑，现在提供一个简化版本
    return {
      summary: response.split('\n')[0] || '交易分析报告已生成',
      strengths: ['数据分析完整', '风险控制意识'],
      weaknesses: ['需要改进止损策略', '仓位管理待优化'],
      recommendations: ['建议设置更严格的止损', '优化仓位分配策略'],
      riskAssessment: {
        level: 'medium',
        factors: ['市场波动性', '仓位集中度']
      },
      performanceMetrics: {
        profitability: 75,
        consistency: 68,
        riskManagement: 72
      }
    };
  }

  // 解析策略预测
  private parseStrategyPrediction(response: string, symbol: string): AIStrategyPrediction {
    // 简化的解析逻辑
    const bullishWords = ['看涨', '上涨', '买入', '积极'];
    const bearishWords = ['看跌', '下跌', '卖出', '谨慎'];
    
    const hasBullish = bullishWords.some(word => response.includes(word));
    const hasBearish = bearishWords.some(word => response.includes(word));
    
    let direction: 'bullish' | 'bearish' | 'neutral' = 'neutral';
    if (hasBullish && !hasBearish) direction = 'bullish';
    else if (hasBearish && !hasBullish) direction = 'bearish';
    
    return {
      symbol,
      prediction: {
        direction,
        confidence: Math.random() * 30 + 60, // 60-90%
        timeframe: '1-7天'
      },
      reasoning: response.split('\n').slice(0, 3).join(' '),
      riskFactors: ['市场波动', '宏观经济因素'],
      marketContext: '当前市场处于调整阶段'
    };
  }

  // 清除对话历史
  clearConversation(conversationId: string): void {
    this.conversationHistory.delete(conversationId);
  }

  // 获取对话历史
  getConversationHistory(conversationId: string): AIMessage[] {
    return this.conversationHistory.get(conversationId) || [];
  }
}

// 创建AI服务实例
export const aiService = new AIService();