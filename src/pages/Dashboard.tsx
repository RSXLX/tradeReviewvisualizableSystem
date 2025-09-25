import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, Row, Col, Statistic, Typography, Select, DatePicker, Space, Spin, Alert } from 'antd';
import { ArrowUpOutlined, ArrowDownOutlined, ReloadOutlined } from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import dayjs from 'dayjs';
import { useTradeStore } from '../store/useTradeStore';
import { marketDataService, CryptoPriceData } from '../services';
import TradingChart from '../components/TradingChart';
import DashboardKlineChart from '../components/DashboardKlineChart';
import ErrorBoundary from '../components/ErrorBoundary';
import { KlineData } from '../services/marketDataService';

const { Title } = Typography;
const { RangePicker } = DatePicker;

interface MarketOverview {
  totalMarketCap: number;
  totalVolume24h: number;
  btcDominance: number;
  marketCapChange24h: number;
}

export default function Dashboard() {
  const { trades, analysisData, getFilteredTrades, selectedSymbol, setSelectedSymbol, loadTradesFromDB, loading: storeLoading } = useTradeStore();
  const [marketData, setMarketData] = useState<CryptoPriceData[]>([]);
  const [marketOverview, setMarketOverview] = useState<MarketOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [selectedKlineSymbol, setSelectedKlineSymbol] = useState('cmt_btcusdt');

  // K线图交易对变化处理
  const handleKlineSymbolChange = useCallback((symbol: string) => {
    setSelectedKlineSymbol(symbol);
  }, []);

  // —— 实时K线：状态 ——
  const [klineData, setKlineData] = useState<KlineData[]>([]);
  const [klineLoading, setKlineLoading] = useState(false);
  const [klineError, setKlineError] = useState<string | null>(null);
  const [klineLastUpdate, setKlineLastUpdate] = useState<Date>(new Date());
  const klineTimerRef = useRef<number | null>(null);
  const klineWsRef = useRef<WebSocket | null>(null);

  // 统一转换为 Binance 交易对格式
  const normalizeToBinanceSymbol = useCallback((s: string) => {
    if (!s) return 'BTCUSDT';
    const lower = s.toLowerCase();
    const core = lower.startsWith('cmt_') ? lower.slice(4) : lower;
    return core.toUpperCase();
  }, []);

  // 手动刷新（兜底）：拉取最近120根 1m K线
  const handleKlineRefresh = useCallback(async () => {
    const symbol = normalizeToBinanceSymbol(selectedKlineSymbol);
    try {
      setKlineLoading(true);
      setKlineError(null);
      const resp = await marketDataService.getKlineData(symbol, '1m', 120);
      if (resp.success && resp.data) {
        setKlineData(resp.data);
        setKlineLastUpdate(new Date());
      } else {
        setKlineError(resp.error || '获取K线数据失败');
      }
    } catch (err: any) {
      setKlineError(err?.message || '获取K线数据异常');
    } finally {
      setKlineLoading(false);
    }
  }, [selectedKlineSymbol, normalizeToBinanceSymbol]);

  // 轮询兜底：每10秒刷新一次
  useEffect(() => {
    // 立即刷新一次
    handleKlineRefresh();
    // 重置定时器
    if (klineTimerRef.current) {
      clearInterval(klineTimerRef.current);
      klineTimerRef.current = null;
    }
    klineTimerRef.current = window.setInterval(() => {
      handleKlineRefresh();
    }, 10000);

    return () => {
      if (klineTimerRef.current) {
        clearInterval(klineTimerRef.current);
        klineTimerRef.current = null;
      }
    };
  }, [selectedKlineSymbol, handleKlineRefresh]);

  // WebSocket 实时：订阅 1m k线
  useEffect(() => {
    const symbol = normalizeToBinanceSymbol(selectedKlineSymbol).toLowerCase();
    const wsUrl = `wss://stream.binance.com:9443/ws/${symbol}@kline_1m`;

    // 关闭旧连接
    try { klineWsRef.current?.close(); } catch (e) {}

    const ws = new WebSocket(wsUrl);
    klineWsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string);
        const k = msg?.k || msg?.data?.k;
        if (!k) return;
        const start = Number(k.t);
        const o = Number(k.o);
        const h = Number(k.h);
        const l = Number(k.l);
        const c = Number(k.c);
        const v = Number(k.v);
        const timeISO = new Date(start).toISOString();

        setKlineData(prev => {
          const arr = Array.isArray(prev) ? [...prev] : [];
          const idx = arr.findIndex(d => d.time === timeISO);
          const candle = { time: timeISO, open: o, high: h, low: l, close: c, volume: v };
          if (idx >= 0) arr[idx] = candle; else arr.push(candle);
          if (arr.length > 500) arr.splice(0, arr.length - 500);
          return arr;
        });
        setKlineLastUpdate(new Date());
      } catch {}
    };

    return () => {
      try { ws.close(); } catch {}
    };
  }, [selectedKlineSymbol, normalizeToBinanceSymbol]);

  // 获取市场数据
  const fetchMarketData = useCallback(async () => {
    setLoading(true);
    setError(null);
    console.log('开始获取热门代币数据...');

    try {
      const response = await marketDataService.getTrendingCoins();

      if (response.success && response.data) {
        console.log('成功获取热门代币数据:', response.data);
        setMarketData(response.data);
      } else {
        const errorMessage = response.error || '获取热门代币数据失败';
        console.error('获取热门代币数据失败: full response:', response);
        console.error('获取热门代币数据失败:', errorMessage);
        setError(errorMessage);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '未知网络错误';
      console.error('获取热门代币数据时发生错误:', errorMessage);
      setError(errorMessage);
    } finally {
      setLoading(false);
      setLastUpdate(new Date());
      console.log('热门代币数据获取流程结束。');
    }
  }, []);

  useEffect(() => {
    // 从数据库加载交易数据
    loadTradesFromDB();
    
    // 默认时间范围：近30天
    useTradeStore.getState().setDateRange([
      dayjs().subtract(30, 'day').startOf('day').toISOString(),
      dayjs().endOf('day').toISOString(),
    ]);
    
    fetchMarketData();
  }, [loadTradesFromDB, fetchMarketData]);

  // 设置定时刷新市场数据（独立的effect）
  useEffect(() => {
    const interval = setInterval(() => {
      fetchMarketData();
    }, 30000); // 30秒刷新市场数据
    return () => clearInterval(interval);
  }, [fetchMarketData]);

  // 获取过滤后的交易数据
  const filteredTrades = getFilteredTrades();
  
  // 生成收益曲线数据
  const generatePnLData = () => {
    if (filteredTrades.length === 0) return [];
    
    let cumulative = 0;
    return filteredTrades
      .filter(trade => trade.pnl !== undefined)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .map(trade => {
        cumulative += trade.pnl || 0;
        return {
          date: dayjs(trade.timestamp).format('MM-DD'),
          pnl: trade.pnl || 0,
          cumulative: Math.round(cumulative * 100) / 100
        };
      });
  };

  // 生成交易分布数据
  const generateTradeDistribution = () => {
    const distribution: { [key: string]: { count: number; pnl: number } } = {};
    
    filteredTrades.forEach(trade => {
      if (!distribution[trade.symbol]) {
        distribution[trade.symbol] = { count: 0, pnl: 0 };
      }
      distribution[trade.symbol].count++;
      distribution[trade.symbol].pnl += trade.pnl || 0;
    });
    
    return Object.entries(distribution).map(([symbol, data]) => ({
      symbol,
      count: data.count,
      pnl: Math.round(data.pnl * 100) / 100
    }));
  };

  const pnlData = generatePnLData();
  const tradeDistribution = generateTradeDistribution();

  // 收益曲线图配置
  const pnlChartOption = {
    title: {
      text: '收益曲线',
      left: 'center',
    },
    tooltip: {
      trigger: 'axis',
      formatter: (params: any) => {
        const data = params[0];
        return `${data.axisValue}<br/>累计收益: $${data.value}`;
      },
    },
    xAxis: {
      type: 'category',
      data: pnlData.map(item => item.date),
    },
    yAxis: {
      type: 'value',
      name: '收益 ($)',
    },
    series: [
      {
        name: '累计收益',
        type: 'line',
        data: pnlData.map(item => item.cumulative),
        smooth: true,
        lineStyle: {
          color: '#1890ff',
          width: 3,
        },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(24, 144, 255, 0.3)' },
              { offset: 1, color: 'rgba(24, 144, 255, 0.1)' },
            ],
          },
        },
      },
    ],
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      containLabel: true,
    },
    noData: pnlData.length === 0,
  };

  // 交易分布饼图配置
  const distributionChartOption = {
    title: {
      text: '交易对分布',
      left: 'center',
    },
    tooltip: {
      trigger: 'item',
      formatter: '{a} <br/>{b}: {c} ({d}%)',
    },
    series: [
      {
        name: '交易次数',
        type: 'pie',
        radius: '60%',
        data: tradeDistribution.map(item => ({
          value: item.count,
          name: item.symbol,
        })),
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowOffsetX: 0,
            shadowColor: 'rgba(0, 0, 0, 0.5)',
          },
        },
      },
    ],
    noData: tradeDistribution.length === 0,
  };

  // 盈亏分布柱状图配置
  const pnlDistributionOption = {
    title: {
      text: '各交易对盈亏',
      left: 'center',
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'shadow',
      },
    },
    xAxis: {
      type: 'category',
      data: tradeDistribution.map(item => item.symbol),
    },
    yAxis: {
      type: 'value',
      name: '盈亏 ($)',
    },
    series: [
      {
        name: '盈亏',
        type: 'bar',
        data: tradeDistribution.map(item => ({
          value: item.pnl,
          itemStyle: {
            color: item.pnl >= 0 ? '#52c41a' : '#ff4d4f',
          },
        })),
      },
    ],
    noData: tradeDistribution.length === 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <Title level={2}>分析仪表板</Title>
        <Space>
          <Select
            value={selectedSymbol}
            onChange={(val) => {
              setSelectedSymbol(val);
            }}
            style={{ width: 120 }}
            options={[
              { value: 'all', label: '全部交易对' },
              ...Array.from(new Set(trades.map(t => t.symbol))).map(symbol => ({
                value: symbol,
                label: symbol
              }))
            ]}
          />
          <RangePicker
            defaultValue={[dayjs().subtract(30, 'day'), dayjs()]}
            onChange={(dates) => {
              if (!dates || dates.length < 2) {
                useTradeStore.getState().setDateRange(null);
              } else {
                const [start, end] = dates;
                useTradeStore.getState().setDateRange([
                  start.startOf('day').toISOString(),
                  end.endOf('day').toISOString(),
                ]);
              }
            }}
          />
          <ReloadOutlined 
            onClick={fetchMarketData} 
            spin={loading}
            className="cursor-pointer text-blue-500"
            title="刷新数据"
          />
        </Space>
      </div>

      {error && (
        <Alert
          message="数据加载错误"
          description={error}
          type="error"
          showIcon
          closable
          onClose={() => setError(null)}
        />
      )}

      <div className="text-sm text-gray-500">
        最后更新: {lastUpdate.toLocaleString()}
      </div>

      {/* 关键指标卡片 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={loading || storeLoading}>
            <Statistic
              title="总收益"
              value={analysisData?.totalPnL || 0}
              precision={2}
              valueStyle={{ 
                color: (analysisData?.totalPnL || 0) >= 0 ? '#3f8600' : '#cf1322' 
              }}
              prefix={
                (analysisData?.totalPnL || 0) >= 0 ? 
                <ArrowUpOutlined /> : <ArrowDownOutlined />
              }
              suffix="$"
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={loading || storeLoading}>
            <Statistic
              title="胜率"
              value={analysisData?.winRate || 0}
              precision={1}
              valueStyle={{ color: '#1890ff' }}
              suffix="%"
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={loading || storeLoading}>
            <Statistic
              title="最大回撤"
              value={analysisData?.maxDrawdown || 0}
              precision={1}
              valueStyle={{ color: '#cf1322' }}
              prefix={<ArrowDownOutlined />}
              suffix="%"
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={loading || storeLoading}>
            <Statistic
              title="交易次数"
              value={analysisData?.totalTrades || 0}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 市场概览卡片 */}
      {marketOverview && (
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <Card loading={loading}>
              <Statistic
                title="总市值"
                value={marketOverview.totalMarketCap / 1e12}
                precision={2}
                valueStyle={{ color: '#1890ff' }}
                suffix="T $"
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card loading={loading}>
              <Statistic
                title="24h成交量"
                value={marketOverview.totalVolume24h / 1e9}
                precision={1}
                valueStyle={{ color: '#52c41a' }}
                suffix="B $"
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card loading={loading}>
              <Statistic
                title="BTC占比"
                value={marketOverview.btcDominance}
                precision={1}
                valueStyle={{ color: '#fa8c16' }}
                suffix="%"
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card loading={loading}>
              <Statistic
                title="市值变化"
                value={marketOverview.marketCapChange24h}
                precision={2}
                valueStyle={{ 
                  color: marketOverview.marketCapChange24h >= 0 ? '#3f8600' : '#cf1322' 
                }}
                prefix={
                  marketOverview.marketCapChange24h >= 0 ? 
                  <ArrowUpOutlined /> : <ArrowDownOutlined />
                }
                suffix="%"
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* 实时价格卡片 */}
      {marketData.length > 0 && (
        <Row gutter={[16, 16]}>
          {marketData.slice(0, 4).map((crypto) => (
            <Col xs={24} sm={12} lg={6} key={crypto.symbol}>
              <Card loading={loading}>
                <div className="flex justify-between items-center">
                  <div>
                    <div className="text-lg font-semibold">{crypto.symbol}</div>
                    <div className="text-2xl font-bold">${crypto.price.toFixed(2)}</div>
                  </div>
                  <div className="text-right">
                    <div className={`text-sm ${
                      crypto.changePercent24h >= 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {crypto.changePercent24h >= 0 ? '+' : ''}{crypto.changePercent24h.toFixed(2)}%
                    </div>
                    <div className="text-xs text-gray-500">
                      ${crypto.change24h.toFixed(2)}
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      {/* K线图表 */}
      <Row gutter={[16, 16]}>
        <Col xs={24}>
          <Card 
            title={
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <span>实时K线图</span>
                  <span className="text-xs text-gray-500">最后更新: {klineLastUpdate.toLocaleTimeString()}</span>
                </div>
                <Select
                  value={selectedKlineSymbol}
                  onChange={setSelectedKlineSymbol}
                  style={{ width: 150 }}
                  options={[
                    { value: 'cmt_btcusdt', label: 'BTC/USDT' },
                    { value: 'cmt_ethusdt', label: 'ETH/USDT' },
                    { value: 'cmt_adausdt', label: 'ADA/USDT' },
                    { value: 'cmt_solusdt', label: 'SOL/USDT' }
                  ]}
                />
              </div>
            }
            className="shadow-sm"
          >
            <ErrorBoundary>
              <DashboardKlineChart 
                 klineData={klineData}
                 availableSymbols={["BTCUSDT","ETHUSDT","ADAUSDT","SOLUSDT","DOTUSDT","LINKUSDT"]}
                 selectedSymbol={normalizeToBinanceSymbol(selectedKlineSymbol)}
                 onSymbolChange={handleKlineSymbolChange}
                 onRefresh={handleKlineRefresh}
                 isLoading={klineLoading}
                 error={klineError}
                 lastUpdate={klineLastUpdate}
               />
            </ErrorBoundary>
          </Card>
        </Col>
      </Row>

      {/* 图表区域 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title="收益曲线" className="shadow-sm" loading={loading || storeLoading}>
            {pnlData.length > 0 ? (
              <ReactECharts option={pnlChartOption} style={{ height: '300px' }} />
            ) : (
              <div className="flex items-center justify-center h-72 text-gray-500">
                <div className="text-center">
                  <div className="text-lg mb-2">暂无交易数据</div>
                  <div className="text-sm">请先导入交易记录</div>
                </div>
              </div>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="交易对分布" className="shadow-sm" loading={loading || storeLoading}>
            {tradeDistribution.length > 0 ? (
              <ReactECharts option={distributionChartOption} style={{ height: '300px' }} />
            ) : (
              <div className="flex items-center justify-center h-72 text-gray-500">
                <div className="text-center">
                  <div className="text-lg mb-2">暂无交易数据</div>
                  <div className="text-sm">请先导入交易记录</div>
                </div>
              </div>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24}>
          <Card title="各交易对盈亏分析" className="shadow-sm" loading={loading || storeLoading}>
            {tradeDistribution.length > 0 ? (
              <ReactECharts option={pnlDistributionOption} style={{ height: '300px' }} />
            ) : (
              <div className="flex items-center justify-center h-72 text-gray-500">
                <div className="text-center">
                  <div className="text-lg mb-2">暂无交易数据</div>
                  <div className="text-sm">请先导入交易记录</div>
                </div>
              </div>
            )}
          </Card>
        </Col>
      </Row>

      {/* 数据加载提示 */}
      {loading && (
        <div className="fixed bottom-4 right-4 bg-white p-4 rounded-lg shadow-lg border">
          <div className="flex items-center space-x-2">
            <Spin size="small" />
            <span className="text-sm">正在获取最新市场数据...</span>
          </div>
        </div>
      )}

      {/* 风险指标详情 */}
      <Card title="风险指标详情" className="shadow-sm">
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={8}>
            <div className="text-center p-4 bg-gray-50 rounded">
              <div className="text-2xl font-bold text-blue-600">120</div>
              <div className="text-gray-600">总交易次数</div>
            </div>
          </Col>
          <Col xs={24} sm={8}>
            <div className="text-center p-4 bg-gray-50 rounded">
              <div className="text-2xl font-bold text-green-600">15.2天</div>
              <div className="text-gray-600">平均持仓周期</div>
            </div>
          </Col>
          <Col xs={24} sm={8}>
            <div className="text-center p-4 bg-gray-50 rounded">
              <div className="text-2xl font-bold text-purple-600">2.3</div>
              <div className="text-gray-600">盈亏比</div>
            </div>
          </Col>
        </Row>
      </Card>
    </div>
  );
}