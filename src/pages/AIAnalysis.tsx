import React, { useState, useEffect } from 'react';
import { Card, Input, Button, List, Avatar, Typography, Space, Divider, Tag, Alert, Spin, Radio, InputNumber } from 'antd';
import { SendOutlined, RobotOutlined, UserOutlined, BulbOutlined, ReloadOutlined } from '@ant-design/icons';
import { useTradeStore } from '../store/useTradeStore';
import { aiService, AIMessage, AIChatResponse } from '../services';

const { TextArea } = Input;
const { Title, Text, Paragraph } = Typography;

interface ExtendedMessage extends AIMessage {
  id: string;
  suggestions?: string[];
  analysis?: {
    sentiment: 'positive' | 'negative' | 'neutral';
    confidence: number;
    keyPoints: string[];
  };
}

const quickSuggestions = [
  '分析我最近的交易表现',
  '我的主要亏损原因是什么？',
  '给我一些风险控制建议',
  '分析我的交易习惯',
  '哪个交易对表现最好？',
  '当前市场趋势如何？',
  '我应该如何优化交易策略？',
];

export default function AIAnalysis() {
  const { trades, analysisData, getFilteredTrades, selectedSymbol, dateRange } = useTradeStore();
  const [messages, setMessages] = useState<ExtendedMessage[]>([
    {
      id: '1',
      role: 'assistant',
      content: '您好！我是您的AI交易分析助手。我可以帮您分析交易数据、发现问题、提供改进建议。请告诉我您想了解什么？',
      timestamp: Date.now(),
      suggestions: quickSuggestions
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId] = useState('main');
  const [aiConnected, setAiConnected] = useState(false);

  // 上下文设置：摘要/样本开关与样本条数N（默认各3条）
  const [contextMode, setContextMode] = useState<'summary' | 'summary+samples'>('summary+samples');
  const [sampleCount, setSampleCount] = useState<number>(3);

  // 检查AI服务连接状态
  useEffect(() => {
    const checkAIConnection = async () => {
      try {
        console.log('正在检查AI服务连接状态...');
        const response = await aiService.healthCheck();
        
        setAiConnected(response.success);
        
        if (response.success) {
          console.log('AI服务连接成功:', response.data);
          setError(null);
        } else {
          console.warn('AI服务连接失败:', response.error);
          setError(response.error || 'AI服务连接失败，请检查API密钥配置');
        }
      } catch (err) {
        console.error('AI服务连接检查异常:', err);
        setAiConnected(false);
        setError(err instanceof Error ? err.message : 'AI服务不可用');
      }
    };
    
    checkAIConnection();
    
    // 设置定期检查（每5分钟）
    const interval = setInterval(checkAIConnection, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // 构建交易摘要上下文（遵循当前筛选条件）
  const buildSummaryContext = () => {
    const filtered = getFilteredTrades();
    const hasData = filtered.length > 0 && !!analysisData;

    // 指标区
    const metrics = analysisData ? {
      totalTrades: analysisData.totalTrades,
      totalPnL: Number(analysisData.totalPnL?.toFixed?.(2) ?? analysisData.totalPnL),
      winRate: Number(analysisData.winRate?.toFixed?.(2) ?? analysisData.winRate),
      maxDrawdown: Number(analysisData.maxDrawdown?.toFixed?.(2) ?? analysisData.maxDrawdown),
      sharpe: Number(analysisData.sharpeRatio?.toFixed?.(2) ?? analysisData.sharpeRatio),
      profitFactor: Number(analysisData.profitFactor?.toFixed?.(2) ?? analysisData.profitFactor),
      consecutiveWins: analysisData.consecutiveWins,
      consecutiveLosses: analysisData.consecutiveLosses,
      bestTrade: Number(analysisData.bestTrade?.toFixed?.(2) ?? analysisData.bestTrade),
      worstTrade: Number(analysisData.worstTrade?.toFixed?.(2) ?? analysisData.worstTrade)
    } : null;

    // 分布
    const bySymbol = filtered.reduce<Record<string, number>>((acc, t) => {
      acc[t.symbol] = (acc[t.symbol] || 0) + 1;
      return acc;
    }, {});
    const longCount = filtered.filter(t => (t.direction || '').includes('LONG')).length;
    const shortCount = filtered.filter(t => (t.direction || '').includes('SHORT')).length;
    const directionRatio = { long: longCount, short: shortCount };

    // 代表样本
    const completed = filtered.filter(t => typeof t.pnl === 'number');
    const sortedByPnLDesc = [...completed].sort((a, b) => (b.pnl || 0) - (a.pnl || 0));
    const sortedByPnLAsc = [...completed].sort((a, b) => (a.pnl || 0) - (b.pnl || 0));
    const recent = [...filtered].slice(-Math.max(1, sampleCount));

    const mapSample = (t: any) => ({
      ts: t.timestamp,
      symbol: t.symbol,
      dir: t.direction,
      price: t.price,
      qty: t.quantity,
      pnl: typeof t.pnl === 'number' ? Number(t.pnl.toFixed(2)) : undefined,
      type: t.tradeType
    });

    const samples = contextMode === 'summary+samples' ? {
      topWins: sortedByPnLDesc.slice(0, sampleCount).map(mapSample),
      topLosses: sortedByPnLAsc.slice(0, sampleCount).map(mapSample),
      recent: recent.map(mapSample)
    } : undefined;

    // 风险事件（简单启发式）
    const risks: Array<{type: string; severity: 'low'|'medium'|'high'; evidence: string}> = [];
    if (analysisData) {
      if (analysisData.maxDrawdown > 20) {
        risks.push({ type: '高回撤', severity: analysisData.maxDrawdown > 40 ? 'high' : 'medium', evidence: `最大回撤 ${analysisData.maxDrawdown.toFixed(2)}%` });
      }
      if (analysisData.profitFactor < 1) {
        risks.push({ type: '盈亏比偏低', severity: 'medium', evidence: `盈亏比 ${analysisData.profitFactor.toFixed(2)}` });
      }
    }

    return {
      meta: {
        symbol: selectedSymbol,
        dateRange,
        filters: { symbol: selectedSymbol, dateRange },
        units: 'USD'
      },
      metrics,
      distribution: { bySymbol, directionRatio },
      samples,
      risks,
      constraints: {
        calculationBasis: 'realizedPnL',
        rounding: 2,
        excludedFields: []
      }
    };
  };

  const handleSendMessage = async (content: string) => {
    if (!content.trim()) return;
    if (!aiConnected) {
      setError('AI服务未连接，请检查配置');
      return;
    }

    // 添加用户消息
    const userMessage: ExtendedMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: content.trim(),
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setLoading(true);
    setError(null);

    try {
      // 构建上下文信息（基于当前筛选 + 上下文设置）
      const context = buildSummaryContext();

      // 调用AI服务
      const response = await aiService.sendChatMessage(
        content.trim(),
        conversationId,
        context
      );

      if (response.success && response.data) {
        const aiMessage: ExtendedMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: response.data.message,
          timestamp: Date.now(),
          suggestions: response.data.suggestions,
            analysis: response.data.analysis
        };

        setMessages(prev => [...prev, aiMessage]);
      } else {
        // AI服务调用失败，显示错误信息
        const errorMessage: ExtendedMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `抱歉，AI服务暂时不可用：${response.error}\n\n请稍后重试，或检查API密钥配置。`,
          timestamp: Date.now(),
          suggestions: ['重新发送消息', '检查网络连接', '联系技术支持']
        };
        setMessages(prev => [...prev, errorMessage]);
        setError(response.error || 'AI服务调用失败');
      }
    } catch (err) {
      const errorMessage: ExtendedMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: '抱歉，发生了意外错误。请稍后重试。',
        timestamp: Date.now(),
        suggestions: ['重新发送消息', '刷新页面', '检查网络连接']
      };
      setMessages(prev => [...prev, errorMessage]);
      setError(err instanceof Error ? err.message : '发送消息失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    handleSendMessage(suggestion);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between">
          <div>
            <Title level={2}>AI 分析助手</Title>
            <Text type="secondary">
              与AI助手对话，获得个性化的交易分析和改进建议
            </Text>
          </div>
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${
              aiConnected ? 'bg-green-500' : 'bg-red-500'
            }`}></div>
            <Text type={aiConnected ? 'success' : 'danger'}>
              {aiConnected ? 'AI服务已连接' : 'AI服务未连接'}
            </Text>
            <ReloadOutlined 
              className="cursor-pointer text-blue-500"
              onClick={() => window.location.reload()}
              title="重新连接"
            />
          </div>
        </div>
      </div>

      {error && (
        <Alert
          message="AI服务错误"
          description={error}
          type="error"
          showIcon
          closable
          onClose={() => setError(null)}
          action={
            <Button size="small" onClick={() => {
              setError(null);
              setAiConnected(false);
              // 重新检查连接
              aiService.sendChatMessage('测试连接', 'health_check')
                .then(response => setAiConnected(response.success));
            }}>
              重试
            </Button>
          }
        />
      )}

      {!aiConnected && (
        <Alert
          message="AI服务配置"
          description="请在环境变量中配置 VITE_TONGYI_API_KEY 以启用AI分析功能"
          type="warning"
          showIcon
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* 对话区域 */}
        <div className="lg:col-span-3">
          <Card className="shadow-sm">
            <div className="h-96 overflow-y-auto mb-4 p-4 bg-gray-50 rounded">
              <List
                dataSource={messages}
                renderItem={(message) => (
                  <List.Item className="border-none">
                    <div className={`w-full flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] ${message.role === 'user' ? 'order-2' : 'order-1'}`}>
                        <div className="flex items-start space-x-2">
                          {message.role === 'assistant' && (
                            <Avatar icon={<RobotOutlined />} className="bg-blue-500" />
                          )}
                          <div className={`p-3 rounded-lg ${
                            message.role === 'user' 
                              ? 'bg-blue-500 text-white ml-2' 
                              : 'bg-white border mr-2'
                          }`}>
                            <Paragraph 
                              className={`mb-0 whitespace-pre-line ${
                                message.role === 'user' ? 'text-white' : 'text-gray-800'
                              }`}
                            >
                              {message.content}
                            </Paragraph>
                            
                            {message.analysis && message.role === 'assistant' && (
                              <div className="mt-3 pt-3 border-t border-gray-200">
                                <div className="flex items-center space-x-2 mb-2">
                                  <Text type="secondary" className="text-xs">情感分析：</Text>
                                  <Tag color={
                                    message.analysis.sentiment === 'positive' ? 'green' :
                                    message.analysis.sentiment === 'negative' ? 'red' : 'blue'
                                  }>
                                    {message.analysis.sentiment === 'positive' ? '积极' :
                                     message.analysis.sentiment === 'negative' ? '消极' : '中性'}
                                  </Tag>
                                  <Text type="secondary" className="text-xs">
                                    置信度: {message.analysis.confidence}%
                                  </Text>
                                </div>
                              </div>
                            )}
                            
                            {message.suggestions && (
                              <div className="mt-3 pt-3 border-t border-gray-200">
                                <Text type="secondary" className="text-xs">建议问题：</Text>
                                <div className="mt-2 space-y-1">
                                  {message.suggestions.map((suggestion, index) => (
                                    <Tag 
                                      key={index}
                                      className="cursor-pointer hover:bg-blue-50 mb-1"
                                      onClick={() => handleSuggestionClick(suggestion)}
                                    >
                                      {suggestion}
                                    </Tag>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                          {message.role === 'user' && (
                            <Avatar icon={<UserOutlined />} className="bg-green-500" />
                          )}
                        </div>
                        <div className={`text-xs text-gray-400 mt-1 ${
                          message.role === 'user' ? 'text-right' : 'text-left'
                        }`}>
                          {new Date(message.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>
                  </List.Item>
                )}
              />
              {loading && (
                <div className="flex justify-start">
                  <div className="flex items-center space-x-2">
                    <Avatar icon={<RobotOutlined />} className="bg-blue-500" />
                    <div className="bg-white border p-3 rounded-lg">
                      <div className="flex space-x-1">
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            <div className="flex space-x-2">
              <TextArea
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={aiConnected ? "请输入您的问题..." : "AI服务未连接，请检查配置"}
                autoSize={{ minRows: 1, maxRows: 4 }}
                disabled={!aiConnected || loading}
                onPressEnter={(e) => {
                  if (!e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage(inputValue);
                  }
                }}
              />
              <Button 
                type="primary" 
                icon={<SendOutlined />}
                loading={loading}
                disabled={!aiConnected || !inputValue.trim()}
                onClick={() => handleSendMessage(inputValue)}
              >
                发送
              </Button>
            </div>
            
            {!aiConnected && (
              <div className="mt-2 text-xs text-gray-500">
                提示：需要配置通义千问API密钥才能使用AI分析功能
              </div>
            )}
          </Card>
        </div>

        {/* 侧边栏 */}
        <div className="lg:col-span-1">
          <Card title="快速问题" className="shadow-sm mb-4">
            <Space direction="vertical" className="w-full">
              {quickSuggestions.map((suggestion, index) => (
                <Button 
                  key={index}
                  type="text"
                  className="text-left h-auto p-2 whitespace-normal"
                  disabled={!aiConnected || loading}
                  onClick={() => handleSuggestionClick(suggestion)}
                >
                  <BulbOutlined className="mr-2" />
                  {suggestion}
                </Button>
              ))}
            </Space>
          </Card>

          {/* 交易数据状态 */}
          <Card title="数据状态" className="shadow-sm mb-4">
            <div className="space-y-2">
              <div className="flex justify-between">
                <Text type="secondary">交易记录：</Text>
                <Text>{trades.length} 笔</Text>
              </div>
              {analysisData && (
                <>
                  <div className="flex justify-between">
                    <Text type="secondary">总盈亏：</Text>
                    <Text className={analysisData.totalPnL >= 0 ? 'text-green-600' : 'text-red-600'}>
                      ${analysisData.totalPnL.toFixed(2)}
                    </Text>
                  </div>
                  <div className="flex justify-between">
                    <Text type="secondary">胜率：</Text>
                    <Text>{analysisData.winRate.toFixed(1)}%</Text>
                  </div>
                </>
              )}
              {trades.length === 0 && (
                <Text type="secondary" className="text-xs">
                  请先导入交易数据以获得更准确的AI分析
                </Text>
              )}
            </div>
          </Card>

          {/* 上下文设置 */}
          <Card title="AI 上下文设置" className="shadow-sm mb-4">
            <Space direction="vertical" className="w-full">
              <div>
                <Text type="secondary" className="mr-2">内容</Text>
                <Radio.Group
                  value={contextMode}
                  onChange={(e) => setContextMode(e.target.value)}
                >
                  <Radio.Button value="summary">仅摘要</Radio.Button>
                  <Radio.Button value="summary+samples">摘要 + 样本</Radio.Button>
                </Radio.Group>
              </div>
              <div className="flex items-center">
                <Text type="secondary" className="mr-2">样本条数</Text>
                <InputNumber
                  min={1}
                  max={10}
                  value={sampleCount}
                  onChange={(v) => setSampleCount(Number(v) || 1)}
                  disabled={contextMode === 'summary'}
                />
                <Text type="secondary" className="ml-2">（Top/Bottom/Recent 各N条，默认3）</Text>
              </div>
            </Space>
          </Card>

          <Card title="分析功能" className="shadow-sm">
            <Space direction="vertical" className="w-full">
              <div className="p-3 bg-blue-50 rounded">
                <Text strong>交易行为分析</Text>
                <br />
                <Text type="secondary" className="text-xs">
                  分析您的交易习惯和决策模式
                </Text>
              </div>
              <div className="p-3 bg-green-50 rounded">
                <Text strong>风险评估</Text>
                <br />
                <Text type="secondary" className="text-xs">
                  评估您的风险承受能力和控制水平
                </Text>
              </div>
              <div className="p-3 bg-orange-50 rounded">
                <Text strong>策略优化</Text>
                <br />
                <Text type="secondary" className="text-xs">
                  基于历史数据提供策略改进建议
                </Text>
              </div>
            </Space>
          </Card>
        </div>
      </div>
    </div>
  );
}