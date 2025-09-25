import React, { useEffect, useRef, useState } from 'react';
import { createChart, IChartApi, ISeriesApi, CandlestickData, LineData, HistogramData, CandlestickSeries, HistogramSeries, LineSeries } from 'lightweight-charts';
import { Card, Select, Space, Button, Spin } from 'antd';
import { FullscreenOutlined, SettingOutlined } from '@ant-design/icons';
import * as TI from 'technicalindicators';

const { Option } = Select;

interface KlineData {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// 交易数据接口 - 类似Python中的交易点数据
interface TradeData {
  time: string;
  price: number;
  side: 'BUY' | 'SELL';
  pnl: number;
  quantity?: number;
  direction?: string;
}

// 统计面板数据接口
interface TradingStats {
  totalTrades: number;
  totalPnl: number;
  winRate: number;
  maxDrawdown: number;
  sharpeRatio: number;
}

interface TradingChartProps {
  symbol: string;
  data: KlineData[];
  trades?: TradeData[];  // 交易点数据 - 类似Python中的trades_on_chart_df
  loading?: boolean;
  height?: number;
  showStats?: boolean;  // 是否显示统计面板
  showVolume?: boolean; // 是否显示成交量子图
  containerless?: boolean; // 嵌入模式：仅渲染图表容器，不渲染Card和标题
}

interface TechnicalIndicator {
  name: string;
  key: string;
  enabled: boolean;
  color: string;
  data?: LineData[] | HistogramData[];
}

export default function TradingChart({ 
  symbol, 
  data, 
  trades = [], 
  loading = false, 
  height = 500, 
  showStats = true, 
  showVolume = true,
  containerless = false,
}: TradingChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candlestickSeriesRef = useRef<any>(null);
  const volumeSeriesRef = useRef<any>(null);
  const indicatorSeriesRef = useRef<{ [key: string]: any }>({});
  const tradeMarkersRef = useRef<any>(null);
  
  const [tradingStats, setTradingStats] = useState<TradingStats>({
    totalTrades: 0,
    totalPnl: 0,
    winRate: 0,
    maxDrawdown: 0,
    sharpeRatio: 0
  });
  
  const [timeframe, setTimeframe] = useState('1h');
  const [indicators, setIndicators] = useState<TechnicalIndicator[]>([
    { name: 'MA5', key: 'ma5', enabled: true, color: '#FF6B6B' },
    { name: 'MA10', key: 'ma10', enabled: true, color: '#4ECDC4' },
    { name: 'MA20', key: 'ma20', enabled: true, color: '#45B7D1' },
    { name: 'MACD', key: 'macd', enabled: false, color: '#96CEB4' },
    { name: 'RSI', key: 'rsi', enabled: false, color: '#FFEAA7' },
    { name: 'KDJ', key: 'kdj', enabled: false, color: '#DDA0DD' },
  ]);

  // 计算交易统计数据 - 类似Python中的统计面板
  const calculateTradingStats = (tradeData: TradeData[]): TradingStats => {
    if (tradeData.length === 0) {
      return {
        totalTrades: 0,
        totalPnl: 0,
        winRate: 0,
        maxDrawdown: 0,
        sharpeRatio: 0
      };
    }

    const totalTrades = tradeData.length;
    const totalPnl = tradeData.reduce((sum, trade) => sum + trade.pnl, 0);
    const winningTrades = tradeData.filter(trade => trade.pnl > 0).length;
    const winRate = (winningTrades / totalTrades) * 100;

    // 计算最大回撤
    let maxDrawdown = 0;
    let peak = 0;
    let runningPnl = 0;
    
    tradeData.forEach(trade => {
      runningPnl += trade.pnl;
      if (runningPnl > peak) {
        peak = runningPnl;
      }
      const drawdown = peak - runningPnl;
      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
      }
    });

    // 简化的夏普比率计算
    const returns = tradeData.map(trade => trade.pnl);
    const avgReturn = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
    const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - avgReturn, 2), 0) / returns.length;
    const stdDev = Math.sqrt(variance);
    const sharpeRatio = stdDev > 0 ? avgReturn / stdDev : 0;

    return {
      totalTrades,
      totalPnl: Math.round(totalPnl * 100) / 100,
      winRate: Math.round(winRate * 100) / 100,
      maxDrawdown: Math.round(maxDrawdown * 100) / 100,
      sharpeRatio: Math.round(sharpeRatio * 100) / 100
    };
  };

  // 生成交易点标记 - 类似Python中的交易点标记逻辑
  const generateTradeMarkers = (tradeData: TradeData[]) => {
    return tradeData.map(trade => {
      // 标记逻辑 - 类似Python中的 B/S + ✅/❌ 标识
      const base = trade.side === 'BUY' ? 'B' : 'S';
      const suffix = trade.pnl > 0 ? '✅' : '❌';
      const text = `${base}${suffix}`;
      
      // 分色交易点 - 类似Python中的绿色/红色三角形
      let color = '#26a69a'; // 默认绿色
      let position: 'aboveBar' | 'belowBar' = 'aboveBar';
      
      if (trade.side === 'BUY') {
        color = trade.pnl > 0 ? '#26a69a' : '#ef5350'; // 绿色盈利，红色亏损
        position = 'belowBar';
      } else {
        color = trade.pnl > 0 ? '#26a69a' : '#ef5350';
        position = 'aboveBar';
      }

      // 将字符串时间转换为时间戳
      const timestamp = Math.floor(new Date(trade.time).getTime() / 1000);
      
      return {
        time: timestamp as any,
        position,
        color,
        shape: trade.side === 'BUY' ? 'arrowUp' : 'arrowDown',
        text,
        size: 1.5,
        // 悬停信息 - 类似Python中的hover信息
        id: `trade_${trade.time}_${trade.side}`,
        tooltip: `时间: ${new Date(trade.time).toLocaleString()}\n` +
                `平仓价格: ${trade.price.toFixed(4)}\n` +
                `方向: ${trade.side === 'BUY' ? '做多' : '做空'}\n` +
                `盈亏: ${trade.pnl.toFixed(2)}`
      };
    });
  };

  // 计算技术指标
  const calculateIndicators = (klineData: KlineData[]) => {
    if (klineData.length < 20) return {};

    const closes = klineData.map(d => d.close);
    const highs = klineData.map(d => d.high);
    const lows = klineData.map(d => d.low);
    const volumes = klineData.map(d => d.volume);

    const results: { [key: string]: LineData[] } = {};

    // 移动平均线
    const ma5 = TI.SMA.calculate({ period: 5, values: closes });
    const ma10 = TI.SMA.calculate({ period: 10, values: closes });
    const ma20 = TI.SMA.calculate({ period: 20, values: closes });

    results.ma5 = ma5.map((value, index) => {
      const timeStr = klineData[index + 4]?.time || klineData[klineData.length - 1].time;
      const timestamp = Math.floor(new Date(timeStr).getTime() / 1000);
      return {
        time: timestamp as any,
        value
      };
    }).filter(item => item.time);

    results.ma10 = ma10.map((value, index) => {
      const timeStr = klineData[index + 9]?.time || klineData[klineData.length - 1].time;
      const timestamp = Math.floor(new Date(timeStr).getTime() / 1000);
      return {
        time: timestamp as any,
        value
      };
    }).filter(item => item.time);

    results.ma20 = ma20.map((value, index) => {
      const timeStr = klineData[index + 19]?.time || klineData[klineData.length - 1].time;
      const timestamp = Math.floor(new Date(timeStr).getTime() / 1000);
      return {
        time: timestamp as any,
        value
      };
    }).filter(item => item.time);

    // RSI
    if (closes.length >= 14) {
      const rsi = TI.RSI.calculate({ period: 14, values: closes });
      results.rsi = rsi.map((value, index) => {
        const timeStr = klineData[index + 13]?.time || klineData[klineData.length - 1].time;
        const timestamp = Math.floor(new Date(timeStr).getTime() / 1000);
        return {
          time: timestamp as any,
          value
        };
      }).filter(item => item.time);
    }

    // MACD
    if (closes.length >= 26) {
      const macd = TI.MACD.calculate({
        fastPeriod: 12,
        slowPeriod: 26,
        signalPeriod: 9,
        values: closes,
        SimpleMAOscillator: true,
        SimpleMASignal: true
      });
      results.macd = macd.map((item, index) => {
        const timeStr = klineData[index + 25]?.time || klineData[klineData.length - 1].time;
        const timestamp = Math.floor(new Date(timeStr).getTime() / 1000);
        return {
          time: timestamp as any,
          value: item.MACD || 0
        };
      }).filter(item => item.time);
    }

    // KDJ (Stochastic)
    if (highs.length >= 14) {
      const stoch = TI.Stochastic.calculate({
        period: 14,
        signalPeriod: 3,
        high: highs,
        low: lows,
        close: closes
      });
      results.kdj = stoch.map((item, index) => {
        const timeStr = klineData[index + 13]?.time || klineData[klineData.length - 1].time;
        const timestamp = Math.floor(new Date(timeStr).getTime() / 1000);
        return {
          time: timestamp as any,
          value: item.k || 0
        };
      }).filter(item => item.time);
    }

    return results;
  };

  // 初始化图表
  useEffect(() => {
    if (!chartContainerRef.current) return;

    let chart: IChartApi | null = null;

    try {
      // 双子图布局配置 - 类似Python中的双子图布局
      const chartHeight = showVolume ? height * 0.7 : height; // K线图占70%，成交量图占30%
      
      chart = createChart(chartContainerRef.current, {
        width: chartContainerRef.current.clientWidth,
        height: height,
        layout: {
          background: { color: '#ffffff' },
          textColor: '#333',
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
        // 启用多个价格刻度以支持双子图
        leftPriceScale: {
          visible: false,
        },
      });

      chartRef.current = chart;
    } catch (error) {
      console.error('图表初始化失败:', error);
      return;
    }

    if (!chart) {
      console.error('图表创建失败');
      return;
    }

    // 创建K线系列
    try {
      const candlestickSeriesInstance = chart.addSeries(CandlestickSeries, {
        upColor: '#26a69a',
        downColor: '#ef5350',
        borderVisible: false,
        wickUpColor: '#26a69a',
        wickDownColor: '#ef5350',
      });
      candlestickSeriesRef.current = candlestickSeriesInstance;
    } catch (error) {
      console.error('创建K线系列失败:', error);
      return;
    }

    // 创建成交量系列 - 双子图布局
    if (showVolume) {
      try {
        const volumeSeriesInstance = chart.addSeries(HistogramSeries, {
          color: '#26a69a',
          priceFormat: {
            type: 'volume',
          },
          priceScaleId: 'volume',
        });
        volumeSeriesRef.current = volumeSeriesInstance;
        
        // 设置成交量价格刻度 - 类似Python中的成交量子图配置
        if (chart && typeof chart.priceScale === 'function') {
          chart.priceScale('volume').applyOptions({
            scaleMargins: {
              top: 0.7, // 为K线图留出70%空间
              bottom: 0,
            },
          });
        }
      } catch (error) {
        console.error('创建成交量系列失败:', error);
      }
    }

    // 响应式处理
    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
        });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (chartRef.current) {
        chartRef.current.remove();
      }
    };
  }, [height]);

  // 更新图表数据
  useEffect(() => {
    if (!chartRef.current || !candlestickSeriesRef.current || data.length === 0) {
      return;
    }
    
    // 检查成交量系列是否存在（当showVolume为false时可能不存在）
    if (showVolume && !volumeSeriesRef.current) {
      return;
    }

    // 工具函数：将时间解析为UTC秒时间戳，兼容ISO字符串/数字字符串/数字（自动判断ms/秒）
    const toEpochSec = (t: any): number => {
      if (typeof t === 'number') {
        // 判断是否为毫秒级时间戳
        return t > 1e12 ? Math.floor(t / 1000) : Math.floor(t);
      }
      if (typeof t === 'string') {
        const trimmed = t.trim();
        if (trimmed !== '') {
          const maybeNum = Number(trimmed);
          if (!Number.isNaN(maybeNum)) {
            return maybeNum > 1e12 ? Math.floor(maybeNum / 1000) : Math.floor(maybeNum);
          }
          const ms = Date.parse(trimmed);
          if (!Number.isNaN(ms)) {
            return Math.floor(ms / 1000);
          }
        }
      }
      return NaN;
    };

    // 转换K线数据格式 - 修复时间格式问题
    const rawCandles: CandlestickData[] = data.map(item => {
      const ts = toEpochSec(item.time);
      return {
        time: ts as any,
        open: item.open,
        high: item.high,
        low: item.low,
        close: item.close,
      };
    });

    // 清洗：过滤无效时间、按时间升序排序、去重（严格递增）
    const cleanedCandles: CandlestickData[] = rawCandles
      .filter(c => typeof c.time === 'number' && Number.isFinite(c.time as number))
      .sort((a, b) => (a.time as number) - (b.time as number))
      .filter((c, i, arr) => i === 0 || ((c.time as number) > (arr[i - 1].time as number)));
    
    // 根据数据粒度自动配置时间轴（<=60秒显示秒）
    if (chartRef.current && cleanedCandles.length >= 2) {
      const dt = (cleanedCandles[1].time as number) - (cleanedCandles[0].time as number);
      try {
        chartRef.current.applyOptions({
          timeScale: {
            timeVisible: true,
            secondsVisible: dt <= 60,
          }
        });
      } catch (e) {
        console.warn('根据数据粒度设置时间轴失败:', e);
      }
    }

    // 转换成交量数据格式（先映射，再与K线对齐）
    const rawVolumes: HistogramData[] = data.map(item => {
      const ts = toEpochSec(item.time);
      return {
        time: ts as any,
        value: item.volume,
        color: item.close >= item.open ? '#26a69a80' : '#ef535080',
      };
    });

    // 与K线对齐且升序严格递增
    const volumeMap = new Map<number, HistogramData>(rawVolumes
      .filter(v => typeof v.time === 'number' && Number.isFinite(v.time as number))
      .map(v => [v.time as number, v])
    );
    const cleanedVolumes: HistogramData[] = cleanedCandles.map(c => {
      const match = volumeMap.get(c.time as number);
      return match ?? { time: c.time, value: 0, color: '#99999940' };
    });

    // 如果输入数据不是升序，输出一次告警，帮助定位上游排序问题
    if (rawCandles.length >= 2 && (rawCandles[0].time as number) > (rawCandles[1].time as number)) {
      console.warn('检测到K线原始数据为降序，已在前端进行升序纠正。');
    }

    // 设置K线数据
    try {
      candlestickSeriesRef.current.setData(cleanedCandles);
    } catch (error) {
      console.error('设置K线数据失败:', error);
      return;
    }
    
    // 设置成交量数据（如果启用）
    if (showVolume && volumeSeriesRef.current) {
      try {
        volumeSeriesRef.current.setData(cleanedVolumes);
      } catch (error) {
        console.error('设置成交量数据失败:', error);
      }
    }
    
    // 添加交易点标记 - 类似Python中的交易点标记
    if (trades.length > 0) {
      try {
        const markers = generateTradeMarkers(trades);
        candlestickSeriesRef.current.setMarkers(markers);
        console.log(`添加了${markers.length}个交易点标记`);
      } catch (error) {
        console.error('设置交易点标记失败:', error);
      }
    }
    
    // 统计数据更新已移至单独的useEffect中

    // 计算并添加技术指标（使用按时间升序的原始K线数据）
    const sortedOriginalData = [...data].sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
    const indicatorData = calculateIndicators(sortedOriginalData);
    
    // 清除旧的指标线 - 添加安全检查
    Object.values(indicatorSeriesRef.current).forEach(series => {
      if (series && chartRef.current) {
        try {
          chartRef.current.removeSeries(series);
        } catch (error) {
          console.warn('移除指标线失败:', error);
        }
      }
    });
    indicatorSeriesRef.current = {};

    // 添加启用的指标
    indicators.forEach(indicator => {
      if (indicator.enabled && indicatorData[indicator.key]) {
        try {
          const series = chartRef.current!.addSeries(LineSeries, {
            color: indicator.color,
            lineWidth: 2,
            title: indicator.name,
          });
          series.setData(indicatorData[indicator.key] as LineData[]);
          indicatorSeriesRef.current[indicator.key] = series;
        } catch (error) {
          console.error(`创建${indicator.name}指标失败:`, error);
        }
      }
    });

    // 自动缩放到合适的视图
    chartRef.current.timeScale().fitContent();
  }, [data, indicators, trades, showVolume]);

  // 单独处理统计数据更新，避免无限循环
  useEffect(() => {
    if (showStats && trades.length > 0) {
      const stats = calculateTradingStats(trades);
      setTradingStats(stats);
    }
  }, [trades, showStats]);

  useEffect(() => {
    if (chartRef.current) {
      try {
        chartRef.current.applyOptions({
          timeScale: {
            timeVisible: true,
            secondsVisible: timeframe === '1m',
          }
        });
      } catch (e) {
        console.warn('更新时间轴显示失败:', e);
      }
    }
  }, [timeframe]);

  // 切换指标显示
  const toggleIndicator = (key: string) => {
    setIndicators(prev => 
      prev.map(indicator => 
        indicator.key === key 
          ? { ...indicator, enabled: !indicator.enabled }
          : indicator
      )
    );
  };

  if (containerless) {
    return (
      <div className="relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white bg-opacity-75 z-10">
            <Spin size="large" tip="加载图表数据..." />
          </div>
        )}
        <div
          ref={chartContainerRef}
          style={{ height: `${height}px` }}
          className="w-full"
        />
      </div>
    );
  }

  return (
    <Card 
      title={
        <div className="flex justify-between items-center">
          <span>{symbol} K线图</span>
          <Space>
            <Select
              value={timeframe}
              onChange={setTimeframe}
              style={{ width: 80 }}
              size="small"
            >
              <Option value="1m">1分</Option>
              <Option value="5m">5分</Option>
              <Option value="15m">15分</Option>
              <Option value="30m">30分</Option>
              <Option value="1h">1小时</Option>
              <Option value="4h">4小时</Option>
              <Option value="1d">1天</Option>
            </Select>
            <Button size="small" icon={<SettingOutlined />} />
            <Button size="small" icon={<FullscreenOutlined />} />
          </Space>
        </div>
      }
      className="shadow-sm"
    >
      {/* 统计面板 - 类似Python中的统计面板 */}
      {showStats && trades.length > 0 && (
        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
            <div className="text-center">
              <div className="text-gray-500">总交易次数</div>
              <div className="font-semibold text-lg">{tradingStats.totalTrades}</div>
            </div>
            <div className="text-center">
              <div className="text-gray-500">总盈亏</div>
              <div className={`font-semibold text-lg ${
                tradingStats.totalPnl >= 0 ? 'text-green-600' : 'text-red-600'
              }`}>
                {tradingStats.totalPnl >= 0 ? '+' : ''}{tradingStats.totalPnl}
              </div>
            </div>
            <div className="text-center">
              <div className="text-gray-500">胜率</div>
              <div className={`font-semibold text-lg ${
                tradingStats.winRate >= 50 ? 'text-green-600' : 'text-red-600'
              }`}>
                {tradingStats.winRate}%
              </div>
            </div>
            <div className="text-center">
              <div className="text-gray-500">最大回撤</div>
              <div className="font-semibold text-lg text-red-600">
                -{tradingStats.maxDrawdown}
              </div>
            </div>
            <div className="text-center">
              <div className="text-gray-500">夏普比率</div>
              <div className={`font-semibold text-lg ${
                tradingStats.sharpeRatio >= 1 ? 'text-green-600' : 'text-orange-600'
              }`}>
                {tradingStats.sharpeRatio}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 技术指标控制面板 */}
      <div className="mb-4 flex flex-wrap gap-2">
        {indicators.map(indicator => (
          <Button
            key={indicator.key}
            size="small"
            type={indicator.enabled ? 'primary' : 'default'}
            onClick={() => toggleIndicator(indicator.key)}
            style={{
              backgroundColor: indicator.enabled ? indicator.color : undefined,
              borderColor: indicator.color,
              color: indicator.enabled ? '#fff' : indicator.color,
            }}
          >
            {indicator.name}
          </Button>
        ))}
        
        {/* 显示控制按钮 */}
        <Button
          size="small"
          type={showVolume ? 'primary' : 'default'}
          onClick={() => window.location.reload()} // 临时实现，实际应该通过props控制
        >
          成交量
        </Button>
      </div>

      {/* 图表容器 */}
      <div className="relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white bg-opacity-75 z-10">
            <Spin size="large" tip="加载图表数据..." />
          </div>
        )}
        <div 
          ref={chartContainerRef} 
          style={{ height: `${height}px` }}
          className="w-full"
        />
      </div>
    </Card>
  );
}