import React, { useEffect, useRef, useState } from 'react';
import { createChart, IChartApi, ISeriesApi, LineData, LineSeries } from 'lightweight-charts';
import { Card, Select, Space, Button, Tag, Spin } from 'antd';
import { ArrowUpOutlined, ArrowDownOutlined, MinusOutlined } from '@ant-design/icons';
import { KlineData } from '../services';

const { Option } = Select;

interface PredictionData {
  date: string;
  price: number;
  upper: number;
  lower: number;
}

interface PredictionChartProps {
  symbol: string;
  data: PredictionData[];
  loading?: boolean;
  height?: number;
  currentPrice?: number;
  trend?: 'bullish' | 'bearish' | 'neutral';
  confidence?: number;
  actualKlines?: KlineData[];
  interval?: string;
}

export default function PredictionChart({ 
  symbol, 
  data, 
  loading = false, 
  height = 400,
  currentPrice,
  trend = 'neutral',
  confidence = 0,
  actualKlines = [],
  interval = '1h',
}: PredictionChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const actualSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const predictedSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const upperBoundSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const lowerBoundSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  
  const [timeframe, setTimeframe] = useState('7d');
  const [showConfidenceInterval, setShowConfidenceInterval] = useState(true);

  const getTrendInfo = (trend: string) => {
    switch (trend) {
      case 'bullish':
        return {
          icon: <ArrowUpOutlined />,
          color: '#52c41a',
          text: '看涨',
          bgColor: '#f6ffed',
        };
      case 'bearish':
        return {
          icon: <ArrowDownOutlined />,
          color: '#ff4d4f',
          text: '看跌',
          bgColor: '#fff2f0',
        };
      default:
        return {
          icon: <MinusOutlined />,
          color: '#faad14',
          text: '中性',
          bgColor: '#fffbe6',
        };
    }
  };

  const trendInfo = getTrendInfo(trend);

  // 初始化图表
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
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
        secondsVisible: interval === '1s' || interval === '1m',
      },
    });

    chartRef.current = chart;

    // 创建实际价格线
    try {
      const actualSeries = chart.addSeries(LineSeries, {
        color: '#2196F3',
        lineWidth: 2,
        title: '实际价格',
      });
      actualSeriesRef.current = actualSeries;
    } catch (error) {
      console.error('创建实际价格线失败:', error);
      return;
    }

    // 创建预测价格线
    try {
      const predictedSeries = chart.addSeries(LineSeries, {
        color: '#FF9800',
        lineWidth: 2,
        lineStyle: 2, // LineStyle.Dashed
        title: '预测价格',
      });
      predictedSeriesRef.current = predictedSeries;
    } catch (error) {
      console.error('创建预测价格线失败:', error);
      return;
    }

    // 创建置信区间上界
    try {
      const upperBoundSeries = chart.addSeries(LineSeries, {
        color: 'rgba(76, 175, 80, 0.3)',
        lineWidth: 1,
        title: '置信区间上界',
      });
      upperBoundSeriesRef.current = upperBoundSeries;
    } catch (error) {
      console.error('创建置信区间上界失败:', error);
      return;
    }

    // 创建置信区间下界
    try {
      const lowerBoundSeries = chart.addSeries(LineSeries, {
        color: 'rgba(76, 175, 80, 0.3)',
        lineWidth: 1,
        title: '置信区间下界',
      });
      lowerBoundSeriesRef.current = lowerBoundSeries;
    } catch (error) {
      console.error('创建置信区间下界失败:', error);
      return;
    }

    return () => {
      if (chartRef.current) {
        chartRef.current.remove();
      }
    };
  }, [height, interval]);

  // 响应式处理：窗口resize时更新图表宽度（独立的顶层useEffect）
  useEffect(() => {
    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        const width = chartContainerRef.current.clientWidth;
        chartRef.current.applyOptions({ width });
      }
    };
    
    window.addEventListener('resize', handleResize);
    // 初始化时也执行一次，确保宽度与容器同步
    handleResize();
    
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [height, interval]);

  // interval变化时更新是否显示秒
  useEffect(() => {
    if (!chartRef.current) return;
    try {
      chartRef.current.applyOptions({
        timeScale: {
          timeVisible: true,
          secondsVisible: interval === '1s' || interval === '1m',
        }
      });
    } catch (e) {
      console.warn('更新时间轴显示失败:', e);
    }
  }, [interval]);

  // 更新图表数据
  useEffect(() => {
    if (!chartRef.current || 
        !actualSeriesRef.current || 
        !predictedSeriesRef.current || 
        !upperBoundSeriesRef.current || 
        !lowerBoundSeriesRef.current || 
        data.length === 0) {
      return;
    }

    // 统一的时间解析函数（与TradingChart保持一致）
    const toEpochSec = (t: any): number => {
      if (typeof t === 'number') {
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

    // 预测数据：将日期统一转换为UTC秒时间戳，并确保严格递增且去重
    const normalized = data
      .map(item => ({
        ...item,
        ts: toEpochSec(item.date),
      }))
      .filter(item => Number.isFinite(item.ts))
      .sort((a, b) => a.ts - b.ts)
      .filter((item, idx, arr) => idx === 0 || item.ts > arr[idx - 1].ts);

    const actualData: LineData[] = [];
    const predictedData: LineData[] = [];
    const upperBoundData: LineData[] = [];
    const lowerBoundData: LineData[] = [];

    // 实际价格线：使用传入K线的收盘价
    if (Array.isArray(actualKlines) && actualKlines.length > 0) {
      const normalizedAct = actualKlines
        .map(k => ({ ts: toEpochSec(k.time), value: k.close }))
        .filter(k => Number.isFinite(k.ts) && Number.isFinite(k.value))
        .sort((a, b) => a.ts - b.ts)
        .filter((item, idx, arr) => idx === 0 || item.ts > arr[idx - 1].ts);
      for (const k of normalizedAct) {
        actualData.push({ time: k.ts as any, value: k.value });
      }
    }

    normalized.forEach(item => {
      predictedData.push({ time: item.ts as any, value: item.price });
      if (showConfidenceInterval) {
        upperBoundData.push({ time: item.ts as any, value: item.upper });
        lowerBoundData.push({ time: item.ts as any, value: item.lower });
      }
    });

    try {
      actualSeriesRef.current.setData(actualData);
      predictedSeriesRef.current.setData(predictedData);
      if (showConfidenceInterval) {
        upperBoundSeriesRef.current.setData(upperBoundData);
        lowerBoundSeriesRef.current.setData(lowerBoundData);
      } else {
        upperBoundSeriesRef.current.setData([]);
        lowerBoundSeriesRef.current.setData([]);
      }

      // 根据数据粒度自动配置时间轴（<=60秒显示秒），避免显示错位
      const sampleTimes: number[] = [];
      if (actualData.length >= 2) {
        sampleTimes.push((actualData[1].time as any) as number - (actualData[0].time as any) as number);
      }
      if (predictedData.length >= 2) {
        sampleTimes.push((predictedData[1].time as any) as number - (predictedData[0].time as any) as number);
      }
      const dt = sampleTimes.filter(Number.isFinite).length > 0 ? Math.min(...sampleTimes.filter(Number.isFinite)) : NaN;
      if (Number.isFinite(dt) && chartRef.current) {
        chartRef.current.applyOptions({
          timeScale: { timeVisible: true, secondsVisible: dt <= 60 }
        });
      }

      chartRef.current.timeScale().fitContent();
    } catch (error) {
      console.error('更新预测图表数据失败:', error);
    }
  }, [data, showConfidenceInterval, actualKlines]);

  return (
    <Card 
      title={
        <div className="flex justify-between items-center">
          <span>{symbol} 价格预测</span>
          <Space>
            <Select
              value={timeframe}
              onChange={setTimeframe}
              style={{ width: 80 }}
              size="small"
            >
              <Option value="1d">1天</Option>
              <Option value="3d">3天</Option>
              <Option value="7d">7天</Option>
              <Option value="30d">30天</Option>
            </Select>
          </Space>
        </div>
      }
      className="shadow-sm"
    >
      {/* 预测信息面板 */}
      <div className="mb-4 p-4 rounded-lg" style={{ backgroundColor: trendInfo.bgColor }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <span style={{ color: trendInfo.color }}>{trendInfo.icon}</span>
              <Tag color={trendInfo.color}>{trendInfo.text}</Tag>
            </div>
            {currentPrice && (
              <div className="text-lg font-semibold">
                当前价格: ${currentPrice.toFixed(4)}
              </div>
            )}
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-right">
              <div className="text-sm text-gray-500">预测置信度</div>
              <div className="text-lg font-semibold" style={{ color: trendInfo.color }}>
                {(confidence * 100).toFixed(1)}%
              </div>
            </div>
            <Button
              size="small"
              type={showConfidenceInterval ? 'primary' : 'default'}
              onClick={() => setShowConfidenceInterval(!showConfidenceInterval)}
            >
              置信区间
            </Button>
          </div>
        </div>
      </div>

      {/* 图表容器 */}
      <div className="relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white bg-opacity-75 z-10">
            <Spin size="large" tip="生成预测数据..." />
          </div>
        )}
        <div 
          ref={chartContainerRef} 
          style={{ height: `${height}px` }}
          className="w-full"
        />
      </div>

      {/* 图例 */}
      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        <div className="flex items-center space-x-2">
          <div className="w-4 h-0.5 bg-blue-500"></div>
          <span>实际价格</span>
        </div>
        <div className="flex items-center space-x-2">
          <div className="w-4 h-0.5 bg-green-500 border-dashed border-t-2 border-green-500"></div>
          <span>预测价格</span>
        </div>
        {showConfidenceInterval && (
          <div className="flex items-center space-x-2">
            <div className="w-4 h-0.5 bg-green-300"></div>
            <span>置信区间</span>
          </div>
        )}
      </div>
    </Card>
  );
}