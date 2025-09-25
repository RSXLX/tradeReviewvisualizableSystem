import React, { useState, useEffect, useRef } from 'react';
import { createChart, IChartApi, ISeriesApi, ColorType, LineStyle, SeriesType, CandlestickSeries, HistogramSeries, LineSeries } from 'lightweight-charts';
import { Card, Button, Select, Space, Alert } from 'antd';
// import { Badge } from '@/components/ui/badge';
import { Loader2, RefreshCw, TrendingUp, TrendingDown, BarChart3, Maximize2, Minimize2 } from 'lucide-react';
import { marketDataService } from '@/services';
import { KlineData } from '@/services/binanceService';
import NetworkStatus, { NetworkIndicator } from '@/components/NetworkStatus';

// 交易对配置 - 类似Python中的币种选择
const TRADING_PAIRS = [
  { symbol: 'BTCUSDT', name: 'BTC/USDT', basePrice: 43000, category: '主流币' },
  { symbol: 'ETHUSDT', name: 'ETH/USDT', basePrice: 2500, category: '主流币' },
  { symbol: 'BNBUSDT', name: 'BNB/USDT', basePrice: 300, category: '平台币' },
  { symbol: 'ADAUSDT', name: 'ADA/USDT', basePrice: 0.5, category: '公链币' },
  { symbol: 'SOLUSDT', name: 'SOL/USDT', basePrice: 100, category: '公链币' },
  { symbol: 'DOGEUSDT', name: 'DOGE/USDT', basePrice: 0.08, category: 'Meme币' },
  { symbol: 'XRPUSDT', name: 'XRP/USDT', basePrice: 0.6, category: '支付币' },
  { symbol: 'DOTUSDT', name: 'DOT/USDT', basePrice: 7, category: '公链币' },
  { symbol: 'LINKUSDT', name: 'LINK/USDT', basePrice: 15, category: 'DeFi币' },
  { symbol: 'LTCUSDT', name: 'LTC/USDT', basePrice: 70, category: '主流币' },
  { symbol: 'AVAXUSDT', name: 'AVAX/USDT', basePrice: 35, category: '公链币' },
  { symbol: 'MATICUSDT', name: 'MATIC/USDT', basePrice: 0.8, category: '扩容币' },
];

// 按类别分组交易对
const TRADING_PAIRS_BY_CATEGORY = TRADING_PAIRS.reduce((acc, pair) => {
  if (!acc[pair.category]) {
    acc[pair.category] = [];
  }
  acc[pair.category].push(pair);
  return acc;
}, {} as Record<string, typeof TRADING_PAIRS>);

// 时间周期配置 - 类似Python中的完整周期支持
const TIME_INTERVALS = [
  // 短期周期
  { value: '1m', label: '1分钟', category: '短期' },
  { value: '3m', label: '3分钟', category: '短期' },
  { value: '5m', label: '5分钟', category: '短期' },
  { value: '15m', label: '15分钟', category: '短期' },
  { value: '30m', label: '30分钟', category: '短期' },
  // 中期周期
  { value: '1h', label: '1小时', category: '中期' },
  { value: '2h', label: '2小时', category: '中期' },
  { value: '4h', label: '4小时', category: '中期' },
  { value: '6h', label: '6小时', category: '中期' },
  { value: '8h', label: '8小时', category: '中期' },
  { value: '12h', label: '12小时', category: '中期' },
  // 长期周期
  { value: '1d', label: '1天', category: '长期' },
  { value: '3d', label: '3天', category: '长期' },
  { value: '1w', label: '1周', category: '长期' },
  { value: '1M', label: '1月', category: '长期' },
];

// 按类别分组时间周期
const TIME_INTERVALS_BY_CATEGORY = TIME_INTERVALS.reduce((acc, interval) => {
  if (!acc[interval.category]) {
    acc[interval.category] = [];
  }
  acc[interval.category].push(interval);
  return acc;
}, {} as Record<string, typeof TIME_INTERVALS>);

// 技术指标配置
interface TechnicalIndicator {
  id: string;
  name: string;
  enabled: boolean;
  color: string;
}

const TECHNICAL_INDICATORS: TechnicalIndicator[] = [
  { id: 'ma5', name: 'MA5', enabled: true, color: '#FF6B6B' },
  { id: 'ma10', name: 'MA10', enabled: true, color: '#4ECDC4' },
  { id: 'ma20', name: 'MA20', enabled: true, color: '#45B7D1' },
  { id: 'ma50', name: 'MA50', enabled: false, color: '#96CEB4' },
  { id: 'ma100', name: 'MA100', enabled: false, color: '#FFA726' },
  { id: 'ma200', name: 'MA200', enabled: false, color: '#AB47BC' },
];

// 图表显示选项
interface ChartDisplayOptions {
  showVolume: boolean;
  showGrid: boolean;
  chartTheme: 'light' | 'dark';
  priceLineVisible: boolean;
  timeVisible: boolean;
}

interface KlineChartProps {}

const KlineChart: React.FC<KlineChartProps> = () => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candlestickSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const maSeriesRefs = useRef<{ [key: string]: ISeriesApi<SeriesType> }>({});

  const [selectedPair, setSelectedPair] = useState('BTCUSDT');
  const [selectedInterval, setSelectedInterval] = useState('1h');
  const [klineData, setKlineData] = useState<KlineData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<'binance' | 'weex' | 'mock'>('binance');
  const [indicators, setIndicators] = useState<TechnicalIndicator[]>(TECHNICAL_INDICATORS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  
  // 图表显示选项
  const [displayOptions, setDisplayOptions] = useState<ChartDisplayOptions>({
    showVolume: true,
    showGrid: true,
    chartTheme: 'light',
    priceLineVisible: true,
    timeVisible: true,
  });
  
  // 数据获取配置
  const [dataConfig, setDataConfig] = useState({
    limit: 200,
    autoRefresh: 30, // 秒
  });

  // 初始化图表
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#ffffff' },
        textColor: '#333333',
      },
      grid: {
        vertLines: { color: '#f0f0f0' },
        horzLines: { color: '#f0f0f0' },
      },
      crosshair: {
        mode: 1,
      },
      rightPriceScale: {
        borderColor: '#cccccc',
      },
      timeScale: {
        borderColor: '#cccccc',
        timeVisible: true,
        secondsVisible: false,
      },
      // watermark: {
      //   visible: true,
      //   fontSize: 24,
      //   horzAlign: 'center',
      //   vertAlign: 'center',
      //   color: 'rgba(171, 71, 188, 0.3)',
      //   text: 'TradeE K线图',
      // },
    });

    chartRef.current = chart;

    // 创建K线图表
    try {
      const candlestickSeriesInstance = chartRef.current!.addSeries(CandlestickSeries, {
        upColor: '#26a69a',
        downColor: '#ef5350',
        borderVisible: false,
        wickUpColor: '#26a69a',
        wickDownColor: '#ef5350',
      });
      candlestickSeriesRef.current = candlestickSeriesInstance;
    } catch (error) {
      console.error('创建K线图表失败:', error);
      return;
    }

    // 创建成交量图表
    try {
      const volumeSeriesInstance = chartRef.current!.addSeries(HistogramSeries, {
        color: '#26a69a',
        priceFormat: {
          type: 'volume',
        },
        priceScaleId: 'volume',
      });
      volumeSeriesRef.current = volumeSeriesInstance;
    } catch (error) {
      console.error('创建成交量图表失败:', error);
      return;
    }

    // 设置成交量价格刻度
    chart.priceScale('volume').applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });

    // 响应式处理
    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, []);

  // 计算移动平均线
  const calculateMA = (data: KlineData[], period: number): Array<{ time: any; value: number }> => {
    const result: Array<{ time: any; value: number }> = [];
    
    for (let i = period - 1; i < data.length; i++) {
      const sum = data.slice(i - period + 1, i + 1).reduce((acc, item) => acc + item.close, 0);
      const avg = sum / period;
      // 将ISO字符串时间转换为时间戳（秒）
      const timestamp = Math.floor(new Date(data[i].time).getTime() / 1000);
      result.push({
        time: timestamp as any,
        value: avg,
      });
    }
    
    return result;
  };

  // 更新技术指标
  const updateTechnicalIndicators = (data: KlineData[]) => {
    if (!chartRef.current || data.length === 0) return;

    // 清除现有的移动平均线
    Object.values(maSeriesRefs.current).forEach(series => {
      chartRef.current?.removeSeries(series);
    });
    maSeriesRefs.current = {};

    // 添加启用的移动平均线
    indicators.forEach(indicator => {
      if (indicator.enabled && indicator.id.startsWith('ma')) {
        const period = parseInt(indicator.id.replace('ma', ''));
        const maData = calculateMA(data, period);
        
        if (maData.length > 0) {
          try {
            const maSeries = chartRef.current!.addSeries(LineSeries, {
              color: indicator.color,
              lineWidth: 2,
              lineStyle: 0, // LineStyle.Solid
            });
            
            maSeries.setData(maData);
            maSeriesRefs.current[indicator.id] = maSeries;
          } catch (error) {
            console.error(`创建${indicator.name}移动平均线失败:`, error);
          }
        }
      }
    });
  };

  // 更新图表数据
  const updateChartData = (data: KlineData[]) => {
    if (!candlestickSeriesRef.current || !volumeSeriesRef.current || data.length === 0) return;

    // 转换K线数据格式 - 修复时间格式问题
    const candlestickData = data.map(item => {
      // 将ISO字符串时间转换为时间戳（秒）
      const timestamp = Math.floor(new Date(item.time).getTime() / 1000);
      return {
        time: timestamp as any,
        open: item.open,
        high: item.high,
        low: item.low,
        close: item.close,
      };
    });

    // 转换成交量数据格式
    const volumeData = data.map(item => {
      const timestamp = Math.floor(new Date(item.time).getTime() / 1000);
      return {
        time: timestamp as any,
        value: item.volume,
        color: item.close >= item.open ? '#26a69a' : '#ef5350',
      };
    });

    // 设置数据
    candlestickSeriesRef.current.setData(candlestickData);
    volumeSeriesRef.current.setData(volumeData);

    // 更新技术指标
    updateTechnicalIndicators(data);

    // 自动缩放到合适的视图
    chartRef.current?.timeScale().fitContent();
  };

  // 获取K线数据
  const fetchKlineData = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await marketDataService.getKlineData(selectedPair, selectedInterval, 200);
      
      if (response.success && response.data) {
        setKlineData(response.data);
        updateChartData(response.data);
        setLastUpdate(new Date());
        
        // 设置数据来源 - 优化数据源检测逻辑
        if ((response as any).source) {
          setDataSource((response as any).source);
        } else {
          // 通过数据特征判断数据来源
          const firstItem = response.data[0];
          if (firstItem && firstItem.time.includes('T') && firstItem.time.includes('Z')) {
            setDataSource('binance');
          } else if (firstItem && typeof firstItem.time === 'string' && firstItem.time.length > 10) {
            setDataSource('weex');
          } else {
            setDataSource('mock');
          }
        }
        
        // 如果使用模拟数据，显示友好提示而不是错误
        if (dataSource === 'mock') {
          console.info('当前使用模拟数据，用于演示和测试目的');
        }
      } else {
        // API失败时不显示错误，因为已经有降级方案
        console.warn('API调用失败，但可能已使用降级数据:', response.error);
        
        // 如果没有数据但API调用失败，尝试直接使用模拟数据
        if (!response.data || response.data.length === 0) {
          const mockData = await import('../services/mockDataService').then(module => {
            const { MockDataService, MOCK_BASE_PRICES } = module;
            const basePrice = MOCK_BASE_PRICES[selectedPair] || 100;
            return MockDataService.generateMockKlineData(selectedPair, 200, basePrice);
          });
          
          setKlineData(mockData);
          updateChartData(mockData);
          setDataSource('mock');
          setLastUpdate(new Date());
        }
      }
    } catch (err) {
      // 只有在完全无法获取数据时才显示错误
      console.error('获取K线数据失败:', err);
      
      // 尝试使用模拟数据作为最后的降级方案
      try {
        const mockData = await import('../services/mockDataService').then(module => {
          const { MockDataService, MOCK_BASE_PRICES } = module;
          const basePrice = MOCK_BASE_PRICES[selectedPair] || 100;
          return MockDataService.generateMockKlineData(selectedPair, 200, basePrice);
        });
        
        setKlineData(mockData);
        updateChartData(mockData);
        setDataSource('mock');
        setLastUpdate(new Date());
        
        // 显示友好的模拟数据提示
        setError('网络连接问题，当前显示模拟数据用于演示');
      } catch (mockErr) {
        // 连模拟数据都失败了，显示错误
        const errorMessage = err instanceof Error ? err.message : '获取数据失败';
        setError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  // 切换技术指标
  const toggleIndicator = (indicatorId: string) => {
    setIndicators(prev => 
      prev.map(indicator => 
        indicator.id === indicatorId 
          ? { ...indicator, enabled: !indicator.enabled }
          : indicator
      )
    );
  };

  // 切换全屏模式
  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  // 初始加载和参数变化时重新获取数据
  useEffect(() => {
    fetchKlineData();
  }, [selectedPair, selectedInterval]);

  // 技术指标变化时更新图表
  useEffect(() => {
    if (klineData.length > 0) {
      updateTechnicalIndicators(klineData);
    }
  }, [indicators]);

  // 自动刷新数据
  useEffect(() => {
    if (dataConfig.autoRefresh === 0) return;
    
    const interval = setInterval(() => {
      if (!loading) {
        fetchKlineData();
      }
    }, dataConfig.autoRefresh * 1000);

    return () => clearInterval(interval);
  }, [selectedPair, selectedInterval, loading, dataConfig.autoRefresh]);

  // 更新图表主题
  const updateChartTheme = (theme: 'light' | 'dark') => {
    if (!chartRef.current) return;
    
    const backgroundColor = theme === 'dark' ? '#1a1a1a' : '#ffffff';
    const textColor = theme === 'dark' ? '#ffffff' : '#000000';
    const gridColor = theme === 'dark' ? '#333333' : '#f0f0f0';
    
    chartRef.current.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: backgroundColor },
        textColor: textColor,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
    });
  };

  // 更新图表显示选项
  const updateDisplayOptions = (newOptions: Partial<ChartDisplayOptions>) => {
    setDisplayOptions(prev => {
      const updated = { ...prev, ...newOptions };
      
      // 应用主题变化
      if (newOptions.chartTheme && newOptions.chartTheme !== prev.chartTheme) {
        updateChartTheme(newOptions.chartTheme);
      }
      
      // 应用网格显示变化
      if (newOptions.showGrid !== undefined && chartRef.current) {
        chartRef.current.applyOptions({
          grid: {
            vertLines: { visible: newOptions.showGrid },
            horzLines: { visible: newOptions.showGrid },
          },
        });
      }
      
      // 应用成交量显示变化
      if (newOptions.showVolume !== undefined && volumeSeriesRef.current) {
        volumeSeriesRef.current.applyOptions({
          visible: newOptions.showVolume,
        });
      }
      
      return updated;
    });
  };

  const currentPair = TRADING_PAIRS.find(pair => pair.symbol === selectedPair);
  const latestData = klineData[klineData.length - 1];
  const previousData = klineData[klineData.length - 2];
  const priceChange = latestData && previousData ? latestData.close - previousData.close : 0;
  const priceChangePercent = latestData && previousData ? (priceChange / previousData.close) * 100 : 0;

  return (
    <div className={`min-h-screen bg-gray-50 ${isFullscreen ? 'fixed inset-0 z-50 bg-white' : 'p-6'}`}>
      {/* 网络状态提示 */}
      <NetworkStatus onRetry={fetchKlineData} />
      
      <div className="max-w-7xl mx-auto space-y-6">
        {/* 页面标题和控制面板 */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">K线图分析</h1>
            <div className="flex items-center gap-4 mt-1">
              <p className="text-gray-600">专业的加密货币技术分析工具</p>
              {dataSource && (
                <div className="flex items-center gap-1">
                  <div className={`w-2 h-2 rounded-full ${
                    dataSource === 'binance' ? 'bg-green-500' :
                    dataSource === 'weex' ? 'bg-blue-500' : 'bg-orange-500'
                  }`} />
                  <span className="text-xs text-gray-500">
                    数据源: {dataSource === 'binance' ? '币安' : dataSource === 'weex' ? 'WEEX' : '模拟数据'}
                  </span>
                </div>
              )}
              <NetworkIndicator />
            </div>
          </div>
          
          <Space wrap>
            {/* 交易对选择 - 类似Python中的币种选择器 */}
            <Select 
              value={selectedPair} 
              onChange={setSelectedPair}
              style={{ width: 200 }}
              placeholder="选择交易对"
              showSearch
              filterOption={(input, option) =>
                (option?.label?.toString() || '').toLowerCase().includes(input.toLowerCase())
              }
            >
              {Object.entries(TRADING_PAIRS_BY_CATEGORY).map(([category, pairs]) => (
                <Select.OptGroup key={category} label={category}>
                  {pairs.map(pair => (
                    <Select.Option key={pair.symbol} value={pair.symbol}>
                      {pair.name}
                    </Select.Option>
                  ))}
                </Select.OptGroup>
              ))}
            </Select>

            {/* 时间周期选择 - 类似Python中的周期选择器 */}
            <Select 
              value={selectedInterval} 
              onChange={setSelectedInterval}
              style={{ width: 120 }}
              placeholder="时间周期"
            >
              {Object.entries(TIME_INTERVALS_BY_CATEGORY).map(([category, intervals]) => (
                <Select.OptGroup key={category} label={category}>
                  {intervals.map(interval => (
                    <Select.Option key={interval.value} value={interval.value}>
                      {interval.label}
                    </Select.Option>
                  ))}
                </Select.OptGroup>
              ))}
            </Select>

            {/* 刷新按钮 */}
            <Button
              onClick={fetchKlineData}
              loading={loading}
              icon={<RefreshCw className="h-4 w-4" />}
            >
              刷新数据
            </Button>
          </Space>
        </div>

        {/* 增强的工具栏 */}
        <Card className="shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* 左侧：快速时间周期切换 */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-700">快速切换:</span>
              <Button.Group size="small">
                {['1m', '5m', '15m', '30m', '1h', '4h', '1d'].map(interval => (
                  <Button
                    key={interval}
                    type={selectedInterval === interval ? 'primary' : 'default'}
                    onClick={() => setSelectedInterval(interval)}
                  >
                    {interval}
                  </Button>
                ))}
              </Button.Group>
            </div>

            {/* 中间：技术指标开关 */}
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-gray-700">技术指标:</span>
              <div className="flex gap-2">
                {indicators.map(indicator => (
                  <Button
                    key={indicator.id}
                    size="small"
                    type={indicator.enabled ? 'primary' : 'default'}
                    onClick={() => toggleIndicator(indicator.id)}
                    style={{
                      backgroundColor: indicator.enabled ? indicator.color : undefined,
                      borderColor: indicator.color,
                      color: indicator.enabled ? '#fff' : indicator.color
                    }}
                  >
                    {indicator.name}
                  </Button>
                ))}
              </div>
            </div>

            {/* 右侧：图表控制 */}
            <div className="flex items-center gap-2">
              <Button
                size="small"
                icon={<BarChart3 className="h-4 w-4" />}
                onClick={() => {
                  if (chartRef.current) {
                    chartRef.current.timeScale().fitContent();
                  }
                }}
              >
                适应窗口
              </Button>
              <Button
                size="small"
                icon={<Maximize2 className="h-4 w-4" />}
                onClick={toggleFullscreen}
              >
                {isFullscreen ? '退出全屏' : '全屏'}
              </Button>
            </div>
          </div>
        </Card>

        {/* 价格信息卡片 */}
        {latestData && (
          <Card>
            <div className="p-4">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <div className="text-sm text-gray-600">{currentPair?.name}</div>
                  <div className="text-2xl font-bold">
                    ${latestData.close.toLocaleString()}
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  {priceChange >= 0 ? (
                    <TrendingUp className="h-4 w-4 text-green-500" />
                  ) : (
                    <TrendingDown className="h-4 w-4 text-red-500" />
                  )}
                  <span className={`font-medium ${
                    priceChange >= 0 ? 'text-green-500' : 'text-red-500'
                  }`}>
                    {priceChange >= 0 ? '+' : ''}{priceChange.toFixed(2)} 
                    ({priceChangePercent >= 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%)
                  </span>
                </div>

                <div className="text-sm text-gray-600">
                  <div>最高: ${latestData.high.toLocaleString()}</div>
                  <div>最低: ${latestData.low.toLocaleString()}</div>
                </div>

                <div className="text-sm text-gray-600">
                  <div className="flex items-center gap-1">
                    <BarChart3 className="h-3 w-3" />
                    成交量: {latestData.volume.toLocaleString()}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`px-2 py-1 rounded text-xs ${
                    dataSource === 'binance' ? 'bg-green-100 text-green-800' :
                    dataSource === 'weex' ? 'bg-blue-100 text-blue-800' : 'bg-orange-100 text-orange-800'
                  }`}>
                    数据源: {dataSource === 'binance' ? '币安' : dataSource === 'weex' ? 'WEEX' : '模拟数据'}
                  </span>
                  
                  {lastUpdate && (
                    <span className="text-xs text-gray-500">
                      更新: {lastUpdate.toLocaleTimeString()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* 交互式控制面板 - 类似Python中的交互式控制面板 */}
        <Card title="分析控制面板">
          <div className="p-4 space-y-4">
            {/* 技术指标控制 */}
            <div>
              <div className="text-sm font-medium text-gray-700 mb-2">技术指标</div>
              <Space wrap>
                {indicators.map(indicator => (
                  <Button
                    key={indicator.id}
                    type={indicator.enabled ? 'primary' : 'default'}
                    size="small"
                    onClick={() => toggleIndicator(indicator.id)}
                    style={{
                      backgroundColor: indicator.enabled ? indicator.color : undefined,
                      borderColor: indicator.color,
                      color: indicator.enabled ? '#fff' : indicator.color,
                    }}
                  >
                    {indicator.name}
                  </Button>
                ))}
              </Space>
            </div>
            
            {/* 数据获取配置 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">数据量</div>
                <Select 
                  value={dataConfig.limit}
                  style={{ width: '100%' }}
                  onChange={(value) => {
                    setDataConfig(prev => ({ ...prev, limit: value }));
                  }}
                >
                  <Select.Option value={100}>100条</Select.Option>
                  <Select.Option value={200}>200条</Select.Option>
                  <Select.Option value={500}>500条</Select.Option>
                  <Select.Option value={1000}>1000条</Select.Option>
                </Select>
              </div>
              
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">自动刷新</div>
                <Select 
                  value={dataConfig.autoRefresh}
                  style={{ width: '100%' }}
                  onChange={(value) => {
                    setDataConfig(prev => ({ ...prev, autoRefresh: value }));
                  }}
                >
                  <Select.Option value={10}>10秒</Select.Option>
                  <Select.Option value={30}>30秒</Select.Option>
                  <Select.Option value={60}>1分钟</Select.Option>
                  <Select.Option value={300}>5分钟</Select.Option>
                  <Select.Option value={0}>关闭</Select.Option>
                </Select>
              </div>
              
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">图表主题</div>
                <Select 
                  value={displayOptions.chartTheme}
                  style={{ width: '100%' }}
                  onChange={(value) => {
                    updateDisplayOptions({ chartTheme: value });
                  }}
                >
                  <Select.Option value="light">浅色主题</Select.Option>
                  <Select.Option value="dark">深色主题</Select.Option>
                </Select>
              </div>
            </div>
            
            {/* 图表显示设置 */}
            <div>
              <div className="text-sm font-medium text-gray-700 mb-2">显示设置</div>
              <Space wrap>
                <Button
                  size="small"
                  type={displayOptions.showVolume ? 'primary' : 'default'}
                  onClick={() => updateDisplayOptions({ showVolume: !displayOptions.showVolume })}
                  icon={<BarChart3 className="h-4 w-4" />}
                >
                  成交量
                </Button>
                <Button
                  size="small"
                  type={displayOptions.showGrid ? 'primary' : 'default'}
                  onClick={() => updateDisplayOptions({ showGrid: !displayOptions.showGrid })}
                >
                  网格线
                </Button>
                <Button
                  size="small"
                  onClick={() => {
                    if (chartRef.current) {
                      chartRef.current.timeScale().resetTimeScale();
                    }
                  }}
                >
                  重置缩放
                </Button>
                <Button
                  size="small"
                  onClick={() => {
                    if (chartRef.current) {
                      chartRef.current.timeScale().fitContent();
                    }
                  }}
                >
                  适应内容
                </Button>
              </Space>
            </div>
            
            {/* 快捷操作 */}
            <div>
              <div className="text-sm font-medium text-gray-700 mb-2">快捷操作</div>
              <Space wrap>
                <Button size="small" onClick={() => setSelectedInterval('1m')}>1分钟</Button>
                <Button size="small" onClick={() => setSelectedInterval('1h')}>1小时</Button>
                <Button size="small" onClick={() => setSelectedInterval('1d')}>1天</Button>
                <Button size="small" onClick={() => setSelectedPair('BTCUSDT')}>BTC</Button>
                <Button size="small" onClick={() => setSelectedPair('ETHUSDT')}>ETH</Button>
                <Button size="small" onClick={fetchKlineData} loading={loading}>刷新数据</Button>
              </Space>
            </div>
          </div>
        </Card>

        {/* K线图表 */}
        <Card 
          title={
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span>K线图表</span>
                {currentPair && (
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-gray-500">{currentPair.name}</span>
                    <span className="text-gray-400">|</span>
                    <span className="text-gray-500">{selectedInterval}</span>
                    {latestData && (
                      <>
                        <span className="text-gray-400">|</span>
                        <span className={priceChange >= 0 ? 'text-green-600' : 'text-red-600'}>
                          ${latestData.close.toFixed(2)}
                        </span>
                        <span className={`text-xs ${priceChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {priceChange >= 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="small"
                  type="text"
                  icon={<RefreshCw className="h-4 w-4" />}
                  onClick={fetchKlineData}
                  loading={loading}
                />
                <Button
                  size="small"
                  type="text"
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  icon={<Maximize2 className="h-4 w-4" />}
                />
              </div>
            </div>
          }
          className={isFullscreen ? 'h-screen' : 'h-[600px]'}
          styles={{ body: { padding: 0, height: '100%' } }}
        >
            {error ? (
              <div className="flex items-center justify-center h-full">
                <div className="text-center">
                  <div className={`mb-2 ${
                    dataSource === 'mock' ? 'text-orange-500' : 'text-red-500'
                  }`}>
                    {dataSource === 'mock' ? '⚠️ 使用模拟数据' : '⚠️ 数据获取失败'}
                  </div>
                  <div className="text-gray-600 mb-4">
                    {error}
                    {dataSource === 'mock' && (
                      <div className="mt-2 text-sm text-orange-600">
                        当前使用模拟数据，实际交易请参考真实市场数据
                      </div>
                    )}
                  </div>
                  <Button onClick={fetchKlineData} disabled={loading}>
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <RefreshCw className="h-4 w-4 mr-2" />
                    )}
                    重试
                  </Button>
                </div>
              </div>
            ) : (
              <div 
                ref={chartContainerRef} 
                className="w-full h-full"
                style={{ minHeight: isFullscreen ? '100vh' : '600px' }}
              />
            )}
        </Card>

        {/* 数据统计 */}
        {klineData.length > 0 && (
          <Card title="数据统计">
            <div className="p-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <div className="text-gray-600">数据点数</div>
                  <div className="font-medium">{klineData.length}</div>
                </div>
                <div>
                  <div className="text-gray-600">时间范围</div>
                  <div className="font-medium">
                    {new Date(klineData[0].time).toLocaleDateString()} - 
                    {new Date(klineData[klineData.length - 1].time).toLocaleDateString()}
                  </div>
                </div>
                <div>
                  <div className="text-gray-600">数据来源</div>
                  <div className="font-medium">
                    {dataSource === 'binance' ? '币安API' : 
                     dataSource === 'weex' ? 'WEEX API' : '模拟数据'}
                  </div>
                </div>
                <div>
                  <div className="text-gray-600">更新频率</div>
                  <div className="font-medium">30秒</div>
                </div>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};

export default KlineChart;