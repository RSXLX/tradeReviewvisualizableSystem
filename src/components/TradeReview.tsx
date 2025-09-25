import React, { useState, useEffect, useRef } from 'react';
import { Card, Table, Tag, Progress, Alert, Tabs, Row, Col, Statistic, Button, Select, DatePicker, Space, Upload, message, Modal, Spin, Tooltip, Switch, Slider, Divider, Dropdown, MenuProps } from 'antd';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, ScatterChart, Scatter, Cell, ComposedChart, Bar } from 'recharts';
import { CheckCircleOutlined, CloseCircleOutlined, WarningOutlined, RiseOutlined, FallOutlined, UploadOutlined, ExperimentOutlined, StockOutlined, LoadingOutlined, ZoomInOutlined, ZoomOutOutlined, FullscreenOutlined, SettingOutlined, LineChartOutlined, BarChartOutlined, DotChartOutlined, EyeOutlined, ExpandOutlined, CompressOutlined, DownloadOutlined, FilePdfOutlined, FileExcelOutlined, PictureOutlined, DashboardOutlined, TrophyOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { TradeAnalyzer, TradeRecord, StrategyComplianceResult, TradeReviewReport, MultiTimeframeAnalysis } from '../utils/tradeAnalyzer';
import { KlineData } from '../utils/technicalIndicators';
import { useTradeStore } from '../store/useTradeStore';
import TradingChart from './TradingChart';
import './TradeReview.css';
import { ExportUtils, ExportData } from '../utils/exportUtils';
import { useTableOptimization, useChartDataOptimization, usePerformanceMonitor } from '../utils/performanceOptimizer';
import AdvancedFilter, { AdvancedFilterConfig } from './AdvancedFilter';
import ChartInteraction, { ChartAnnotation, ChartInteractionConfig } from './ChartInteraction';
import RealTimeSync, { RealTimeSyncConfig, SyncData, ConnectionStatus } from './RealTimeSync';
import { marketDataService } from '../services';

const { RangePicker } = DatePicker;
const { Option } = Select;

// 扩展的交易记录接口，包含分析结果
interface ExtendedTradeRecord extends TradeRecord {
  overallCompliance: number;
  compliance: {
    overall: number;
    kdj: boolean;
    boll: boolean;
    macd: boolean;
    confidence: number;
  };
  technicalFactors: {
    trendAlignment: boolean;
    volatilityLevel: 'low' | 'medium' | 'high';
    noiseLevel: number;
    signalStrength: number;
    timeframeConsistency: boolean;
  };
  riskFactors: string[];
  recommendation?: string;
}

const TradeReview: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [trades, setTrades] = useState<ExtendedTradeRecord[]>([]);
  const [analysisResults, setAnalysisResults] = useState<StrategyComplianceResult[]>([]);
  const [reviewReport, setReviewReport] = useState<TradeReviewReport | null>(null);
  const [multiTimeframeAnalysis, setMultiTimeframeAnalysis] = useState<MultiTimeframeAnalysis[]>([]);
  const [selectedTimeRange, setSelectedTimeRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('all');
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [tradeAnalyzer] = useState(new TradeAnalyzer());
  const tradeData = useTradeStore((state) => state.trades);
  const [klineData, setKlineData] = useState<(KlineData & { time: string })[]>([]);

  // 性能监控
  const { performanceMetrics, startMeasure, endMeasure } = usePerformanceMonitor();

  // 图表数据优化
  const {
    optimizedData: optimizedKlineData,
    isDataSampled,
    compressionRatio 
  } = useChartDataOptimization(klineData.map(item => ({
    ...item,
    // 保留字符串 time 供 TradingChart 使用，同时提供数值型 timestamp 供优化钩子取横轴
    timestamp: item.timestamp
  })), {
    maxDataPoints: 1000,
    samplingThreshold: 2000,
    enableAnimation: klineData.length < 500,
    lazyUpdate: true,
    updateInterval: 200
  });

  // 图表相关状态
  const [chartZoom, setChartZoom] = useState(1);
  const [showVolume, setShowVolume] = useState(true);
  const [showTechnicalIndicators, setShowTechnicalIndicators] = useState({
    ma: true,
    kdj: true,
    boll: true,
    macd: true
  });
  const [chartHeight, setChartHeight] = useState(400);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showChartSettings, setShowChartSettings] = useState(false);
  
  // 导出相关状态
  const [exportLoading, setExportLoading] = useState(false);

  // 图表交互状态
  const [chartAnnotations, setChartAnnotations] = useState<ChartAnnotation[]>([]);
  const [chartInteractionConfig, setChartInteractionConfig] = useState<ChartInteractionConfig>({
    zoomLevel: 100,
    minZoom: 25,
    maxZoom: 400,
    panEnabled: true,
    annotationsEnabled: true,
    currentTool: 'pan',
    showGrid: true,
    showCrosshair: true,
    showTooltip: true,
    animationEnabled: true,
    animationDuration: 300,
  });

  // 实时同步状态
  const [realTimeSyncConfig, setRealTimeSyncConfig] = useState<RealTimeSyncConfig>({
    enabled: false,
    autoReconnect: true,
    reconnectInterval: 3000,
    maxReconnectAttempts: 5,
    heartbeatInterval: 10000,
    dataBufferSize: 100,
    syncInterval: 1000,
    compressionEnabled: true,
  });
  
  // 引用
  const chartRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  // 分页配置
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // 筛选器状态
  const [timeRange, setTimeRange] = useState<string>('30d');
  const [complianceFilter, setComplianceFilter] = useState<string>('all');
  const [pnlFilter, setPnlFilter] = useState<string>('all');
  const [advancedFilterConfig, setAdvancedFilterConfig] = useState<AdvancedFilterConfig>({});

  // 应用高级筛选
  const applyAdvancedFilter = (data: any[], config: AdvancedFilterConfig) => {
    let filteredData = [...data];

    // 时间范围筛选
    if (config.dateRange) {
      const [startDate, endDate] = config.dateRange;
      filteredData = filteredData.filter(item => {
        const itemDate = dayjs(item.timestamp);
        return itemDate.isAfter(startDate) && itemDate.isBefore(endDate);
      });
    }

    // 交易类型筛选
    if (config.tradeTypes?.length) {
      filteredData = filteredData.filter(item => 
        config.tradeTypes!.includes(item.type)
      );
    }

    // 盈亏范围筛选
    if (config.pnlRange) {
      const [minPnl, maxPnl] = config.pnlRange;
      filteredData = filteredData.filter(item => 
        item.pnl >= minPnl && item.pnl <= maxPnl
      );
    }

    // 价格范围筛选
    if (config.priceRange) {
      const [minPrice, maxPrice] = config.priceRange;
      filteredData = filteredData.filter(item => 
        item.price >= minPrice && item.price <= maxPrice
      );
    }

    // 策略符合度筛选
    if (config.complianceRange) {
      const [minCompliance, maxCompliance] = config.complianceRange;
      filteredData = filteredData.filter(item => 
        item.overallCompliance >= minCompliance && item.overallCompliance <= maxCompliance
      );
    }

    // 风险等级筛选
    if (config.riskLevels?.length) {
      filteredData = filteredData.filter(item => 
        config.riskLevels!.includes(item.riskLevel)
      );
    }

    // 技术指标筛选
    if (config.technicalIndicators) {
      const { kdj, boll, macd } = config.technicalIndicators;
      filteredData = filteredData.filter(item => {
        let matches = true;
        if (kdj !== undefined) matches = matches && (item.compliance?.kdj === kdj);
        if (boll !== undefined) matches = matches && (item.compliance?.boll === boll);
        if (macd !== undefined) matches = matches && (item.compliance?.macd === macd);
        return matches;
      });
    }

    // 噪声水平筛选
    if (config.noiseLevelRange) {
      const [minNoise, maxNoise] = config.noiseLevelRange;
      filteredData = filteredData.filter(item => 
        item.technicalFactors?.noiseLevel >= minNoise && 
        item.technicalFactors?.noiseLevel <= maxNoise
      );
    }

    return filteredData;
  };

  // 筛选后的数据
  const filteredTrades = React.useMemo(() => {
    let filtered = trades;
    
    // 应用基础筛选
    if (complianceFilter !== 'all') {
      filtered = filtered.filter(trade => {
        if (complianceFilter === 'high') return trade.overallCompliance >= 70;
        if (complianceFilter === 'medium') return trade.overallCompliance >= 50 && trade.overallCompliance < 70;
        if (complianceFilter === 'low') return trade.overallCompliance < 50;
        return true;
      });
    }

    if (pnlFilter !== 'all') {
      filtered = filtered.filter(trade => {
        if (pnlFilter === 'profit') return trade.pnl > 0;
        if (pnlFilter === 'loss') return trade.pnl < 0;
        return true;
      });
    }

    // 应用高级筛选
    filtered = applyAdvancedFilter(filtered, advancedFilterConfig);

    return filtered;
  }, [trades, complianceFilter, pnlFilter, advancedFilterConfig]); 

  // 表格列定义
  const baseColumns = [
    {
      title: '交易ID',
      dataIndex: 'tradeId',
      key: 'tradeId',
      width: 100,
      fixed: 'left',
      ellipsis: true,
    },
    {
      title: '时间',
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 150,
      ellipsis: true,
      render: (timestamp: number) => 
        new Date(timestamp).toLocaleString('zh-CN'),
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 80,
      render: (type: string) => (
        <Tag color={type === 'buy' ? 'green' : 'red'}>
          {type === 'buy' ? '买入' : '卖出'}
        </Tag>
      ),
    },
    {
      title: '价格',
      dataIndex: 'price',
      key: 'price',
      width: 100,
      ellipsis: true,
      render: (price: number) => `$${price.toFixed(2)}`,
    },
    {
      title: '盈亏',
      dataIndex: 'pnl',
      key: 'pnl',
      width: 100,
      ellipsis: true,
      render: (pnl: number) => (
        <span style={{ color: pnl >= 0 ? '#3f8600' : '#cf1322' }}>
          ${pnl.toFixed(2)}
        </span>
      ),
    },
    {
      title: '策略符合度',
      dataIndex: 'overallCompliance',
      key: 'overallCompliance',
      width: 120,
      render: (compliance: number) => (
        <div>
          <div style={{ 
            color: compliance >= 70 ? '#3f8600' : 
                   compliance >= 50 ? '#faad14' : '#cf1322' 
          }}>
            {compliance.toFixed(1)}%
          </div>
          <Progress 
            percent={compliance} 
            size="small" 
            showInfo={false}
            strokeColor={
              compliance >= 70 ? '#3f8600' : 
              compliance >= 50 ? '#faad14' : '#cf1322'
            }
          />
        </div>
      ),
    },
    {
      title: 'KDJ',
      dataIndex: ['compliance', 'kdj'],
      key: 'kdj',
      width: 80,
      render: (compliant: boolean) => (
        compliant ? 
          <CheckCircleOutlined className="text-green-500" /> : 
          <CloseCircleOutlined className="text-red-500" />
      ),
    },
    {
      title: 'BOLL',
      dataIndex: ['compliance', 'boll'],
      key: 'boll',
      width: 80,
      render: (compliant: boolean) => (
        compliant ? 
          <CheckCircleOutlined className="text-green-500" /> : 
          <CloseCircleOutlined className="text-red-500" />
      ),
    },
    {
      title: 'MACD',
      dataIndex: ['compliance', 'macd'],
      key: 'macd',
      width: 80,
      render: (compliant: boolean) => (
        compliant ? 
          <CheckCircleOutlined className="text-green-500" /> : 
          <CloseCircleOutlined className="text-red-500" />
      ),
    },
    {
      title: '噪声水平',
      dataIndex: ['technicalFactors', 'noiseLevel'],
      key: 'noiseLevel',
      width: 100,
      render: (noiseLevel: number) => (
        <Tag color={
          noiseLevel < 30 ? 'green' :
          noiseLevel < 60 ? 'orange' : 'red'
        }>
          {noiseLevel.toFixed(1)}%
        </Tag>
      ),
    },
    {
      title: '风险因素',
      dataIndex: 'riskFactors',
      key: 'riskFactors',
      width: 200,
      render: (factors: string[]) => (
        <div>
          {factors.slice(0, 2).map((factor, index) => (
            <Tag key={index} color="orange" className="mb-1">
              {factor}
            </Tag>
          ))}
          {factors.length > 2 && (
            <Tag color="default">+{factors.length - 2}</Tag>
          )}
        </div>
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      fixed: 'right',
      render: (_, record) => (
        <Button 
          type="link" 
          size="small"
          onClick={() => {
            Modal.info({
              title: `交易 ${record.id} 详细分析`,
              width: 800,
              content: (
                <div>
                  <h4>策略符合度分析</h4>
                  <p>KDJ: {record.compliance.kdj ? '符合' : '不符合'}</p>
                  <p>BOLL: {record.compliance.boll ? '符合' : '不符合'}</p>
                  <p>MACD: {record.compliance.macd ? '符合' : '不符合'}</p>
                  <h4>技术因素</h4>
                  <p>趋势对齐: {record.technicalFactors.trendAlignment ? '是' : '否'}</p>
                  <p>波动性水平: {record.technicalFactors.volatilityLevel}</p>
                  <p>噪声水平: {record.technicalFactors.noiseLevel.toFixed(1)}%</p>
                  <p>信号强度: {record.technicalFactors.signalStrength.toFixed(1)}</p>
                  <h4>风险因素</h4>
                  <ul>
                    {record.riskFactors.map((factor, index) => (
                      <li key={index}>{factor}</li>
                    ))}
                  </ul>
                  {record.recommendation && (
                    <div>
                      <h4>建议</h4>
                      <p>{record.recommendation}</p>
                    </div>
                  )}
                </div>
              ),
            });
          }}
        >
          详情
        </Button>
      ),
    },
  ];

  // 优化后的表格数据
  const optimizedTableData = React.useMemo(() => {
    if (filteredTrades.length <= 100) return filteredTrades;
    
    // 对大数据量进行分页处理
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredTrades.slice(startIndex, endIndex);
  }, [filteredTrades, currentPage, pageSize]);

  const paginationConfig = {
    current: currentPage,
    pageSize: pageSize,
    total: filteredTrades.length,
    showSizeChanger: true,
    showQuickJumper: true,
    showTotal: (total: number, range: [number, number]) => 
      `第 ${range[0]}-${range[1]} 条，共 ${total} 条`,
    pageSizeOptions: ['10', '20', '50', '100'],
    onChange: (page: number, size: number) => {
      setCurrentPage(page);
      setPageSize(size);
    },
  };





  // 加载和分析交易数据
  const loadTradeData = async () => {
    setLoading(true);
    try {
      // 确定目标交易对
      const targetSymbol = selectedSymbol !== 'all' ? selectedSymbol : (tradeData?.[0]?.symbol || 'BTCUSDT');

      // 确定时间范围（默认最近30天）
      const end = selectedTimeRange ? selectedTimeRange[1].valueOf() : Date.now();
      const start = selectedTimeRange ? selectedTimeRange[0].valueOf() : end - 30 * 24 * 60 * 60 * 1000;

      // 根据范围选择周期
      const rangeDays = (end - start) / (24 * 60 * 60 * 1000);
      const interval = rangeDays > 60 ? '4h' : '1h';

      // 获取线上K线数据
      const resp = await marketDataService.getKlineData(targetSymbol, interval, 1000, start, end);
      if (resp.success && resp.data) {
        const combined = resp.data.map((d: any) => {
          const ts = new Date(d.time).getTime();
          return {
            time: d.time as string,
            timestamp: ts,
            open: d.open,
            high: d.high,
            low: d.low,
            close: d.close,
            volume: d.volume
          } as KlineData & { time: string };
        });
        setKlineData(combined);

        const analyzerKlines: KlineData[] = combined.map(d => ({
          timestamp: d.timestamp,
          open: d.open,
          high: d.high,
          low: d.low,
          close: d.close,
          volume: d.volume
        }));
        tradeAnalyzer.setKlineData(targetSymbol, analyzerKlines, interval);
      } else {
        message.warning(`获取${targetSymbol} K线数据失败：${resp.error || '无数据'}`);
        setKlineData([]);
      }

      // 从 store 获取交易数据并映射为 TradeRecord
      const tradesToAnalyze: TradeRecord[] = (tradeData || [])
        .filter(t => (selectedSymbol === 'all' ? t.symbol === targetSymbol : t.symbol === selectedSymbol))
        .filter(t => {
          const ts = typeof (t as any).timestamp === 'number' ? (t as any).timestamp : new Date((t as any).timestamp).getTime();
          return ts >= start && ts <= end;
        })
        .map((t, idx) => {
          const ts = typeof (t as any).timestamp === 'number' ? (t as any).timestamp : new Date((t as any).timestamp).getTime();
          const qty = (t as any).quantity || 0;
          const pnl = (t as any).pnl || 0;
          const price = (t as any).price || 0;
          return {
            id: (t as any).id || `trade_${idx}`,
            timestamp: ts,
            symbol: (t as any).symbol || targetSymbol,
            type: ((t as any).direction && String((t as any).direction).includes('LONG')) ? 'buy' : 'sell',
            price,
            quantity: qty,
            pnl,
            entryPrice: price,
            exitPrice: qty ? price + pnl / qty : price,
          } as TradeRecord;
        });

      // 若无交易数据，清空分析结果但仍进行多时间框架分析
      if (tradesToAnalyze.length === 0) {
        setTrades([]);
        setAnalysisResults([]);
        setReviewReport(null);
        const multiAnalysis = tradeAnalyzer.analyzeMultiTimeframe(targetSymbol);
        setMultiTimeframeAnalysis(multiAnalysis);
        return;
      }

      // 分析每笔交易
      const results = tradesToAnalyze.map(trade => tradeAnalyzer.analyzeTradeCompliance(trade));
      setAnalysisResults(results);

      // 扩展交易记录
      const extendedTrades: ExtendedTradeRecord[] = tradesToAnalyze.map((trade, index) => {
        const result = results[index];
        return {
          ...trade,
          tradeId: trade.id,
          overallCompliance: result.compliance.overall,
          compliance: result.compliance,
          technicalFactors: result.technicalAnalysis,
          riskFactors: result.riskAssessment.riskFactors,
          recommendation: result.riskAssessment.recommendations.join('; ')
        } as ExtendedTradeRecord;
      });
      setTrades(extendedTrades);

      // 生成复盘报告
      const report = tradeAnalyzer.generateTradeReviewReport(tradesToAnalyze);
      setReviewReport(report);

      // 多时间框架分析
      const multiAnalysis = tradeAnalyzer.analyzeMultiTimeframe(targetSymbol);
      setMultiTimeframeAnalysis(multiAnalysis);

    } catch (error) {
      console.error('分析交易数据失败:', error);
      message.error('分析交易数据失败，请重试');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    loadTradeData();
  }, [selectedSymbol, selectedTimeRange, tradeData]);

  // 统计数据
  const stats = {
    totalTrades: analysisResults.length,
    compliantTrades: analysisResults.filter(a => a.compliance.overall >= 80).length,
    partialCompliant: analysisResults.filter(a => a.compliance.overall >= 60 && a.compliance.overall < 80).length,
    nonCompliant: analysisResults.filter(a => a.compliance.overall < 60).length,
    avgCompliance: analysisResults.reduce((sum, a) => sum + a.compliance.overall, 0) / analysisResults.length || 0,
    totalReturn: trades.reduce((sum, t) => sum + (t.pnl || 0), 0),
    winRate: trades.length > 0 ? (trades.filter(t => (t.pnl || 0) > 0).length / trades.length) * 100 : 0,
    maxDrawdown: Math.abs(Math.min(...trades.map(t => t.pnl || 0), 0))
  };

  return (
    <div ref={reportRef} className="trade-review-container p-6">
      <Card 
        title={
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ExperimentOutlined className="text-2xl text-blue-500" />
              <span className="text-xl font-semibold">交易复盘分析</span>
            </div>
          </div>
        }
        className="shadow-lg border-0"
        bodyStyle={{ padding: '24px' }}
      >
        {/* 筛选器区域 */}
        <div className="filter-container mb-8 p-6 bg-gray-50 rounded-lg">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-700">交易品种:</span>
              <Select
                value={selectedSymbol}
                onChange={setSelectedSymbol}
                style={{ width: 150 }}
                placeholder="选择品种"
                className="rounded-md"
              >
                <Select.Option value="all">全部品种</Select.Option>
                <Select.Option value="BTCUSDT">BTCUSDT</Select.Option>
                <Select.Option value="ETHUSDT">ETHUSDT</Select.Option>
              </Select>
            </div>
            
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-700">时间范围:</span>
              <DatePicker.RangePicker
                value={selectedTimeRange}
                onChange={setSelectedTimeRange}
                className="rounded-md"
                placeholder={['开始日期', '结束日期']}
              />
            </div>
            
            <Button 
              type="primary" 
              onClick={loadTradeData}
              loading={loading}
              icon={loading ? <LoadingOutlined /> : <ExperimentOutlined />}
              className="bg-blue-500 hover:bg-blue-600 border-blue-500 rounded-md px-6 h-10"
            >
              {loading ? '分析中...' : '开始分析'}
            </Button>
          </div>
        </div>

        {/* 高级筛选器 */}
        <div className="mb-6">
          <AdvancedFilter
            onFilterChange={setAdvancedFilterConfig}
            onReset={() => setAdvancedFilterConfig({})}
            initialConfig={advancedFilterConfig}
            data={trades}
            className="shadow-sm"
          />
        </div>

        <Spin spinning={loading} indicator={<LoadingOutlined style={{ fontSize: 24 }} spin />}>
          <Tabs 
            defaultActiveKey="overview"
            size="large"
            className="custom-tabs"
            items={[
              {
                key: 'overview',
                label: (
                  <span className="flex items-center gap-2">
                    <DashboardOutlined />
                    总览
                  </span>
                ),
                children: (
                  <div className="space-y-6">
                    {/* 核心指标卡片 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <Card className="text-center shadow-sm">
                        <Statistic
                          title="总收益率"
                          value={stats.totalReturn}
                          precision={2}
                          suffix="%"
                          prefix={<TrophyOutlined className="text-yellow-500" />}
                          valueStyle={{ 
                            color: stats.totalReturn >= 0 ? '#3f8600' : '#cf1322',
                            fontSize: '24px',
                            fontWeight: 'bold'
                          }}
                        />
                      </Card>
                      <Card className="text-center shadow-sm">
                        <Statistic
                          title="胜率"
                          value={stats.winRate}
                          precision={1}
                          suffix="%"
                          prefix={<RiseOutlined className="text-green-500" />}
                          valueStyle={{ color: '#3f8600', fontSize: '24px', fontWeight: 'bold' }}
                        />
                      </Card>
                      <Card className="text-center shadow-sm">
                        <Statistic
                          title="最大回撤"
                          value={stats.maxDrawdown}
                          precision={2}
                          suffix="%"
                          prefix={<FallOutlined className="text-red-500" />}
                          valueStyle={{ color: '#cf1322', fontSize: '24px', fontWeight: 'bold' }}
                        />
                      </Card>
                      <Card className="text-center shadow-sm">
                        <Statistic
                          title="策略偏离"
                          value={stats.nonCompliant}
                          prefix={<WarningOutlined className="text-orange-500" />}
                          valueStyle={{ color: '#fa8c16', fontSize: '24px', fontWeight: 'bold' }}
                        />
                      </Card>
                    </div>

                    {stats.avgCompliance < 70 && (
                      <Alert
                        message="策略符合度偏低"
                        description="建议重新审视交易策略的执行情况，分析偏离原因并进行优化调整。"
                        type="warning"
                        showIcon
                        className="mb-6"
                      />
                    )}

                    {/* 交互式K线图表 */}
                    <Card 
                      title={
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2">
                            <LineChartOutlined />
                            交易复盘图表
                          </span>
                        </div>
                      }
                      className="shadow-sm"
                    >
                      <div ref={chartRef} style={{ height: isFullscreen ? '80vh' : `${chartHeight}px` }}>
                        <TradingChart
                          symbol={selectedSymbol !== 'all' ? selectedSymbol : (tradeData?.[0]?.symbol || 'BTCUSDT')}
                          data={optimizedKlineData}
                          trades={tradeData.map(trade => ({
                            time: new Date(trade.timestamp).toISOString(),
                            price: trade.price,
                            side: (trade.direction?.includes('LONG') ? 'BUY' : 'SELL'),
                            pnl: trade.pnl || 0,
                            quantity: trade.quantity,
                            direction: trade.direction
                          }))}
                          loading={loading}
                          height={isFullscreen ? window.innerHeight * 0.8 : chartHeight}
                          showStats={true}
                          showVolume={showVolume}
                          containerless={true}
                        />
                      </div>
                    </Card>
                  )
                },
                {
                  key: 'details',
                  label: (
                    <span className="flex items-center gap-2">
                      <ExperimentOutlined />
                      详细分析
                    </span>
                  ),
                  children: (
                    <div className="space-y-6">
                      {/* 分析结果表格 */}
                      <Card title="交易详情分析" className="shadow-sm">
                        <Table
                          columns={baseColumns}
                          dataSource={optimizedTableData}
                          rowKey="tradeId"
                          loading={loading}
                          pagination={paginationConfig}
                          scroll={{ x: 1200, y: filteredTrades.length > 50 ? 400 : undefined }}
                          size="small"
                          className="responsive-table"
                          expandable={{
                            expandedRowRender: (record) => (
                              <div className="analysis-expand-row">
                                <h4 className="font-semibold mb-3 text-gray-800">风险因素:</h4>
                                <ul className="risk-factor-list">
                                  {record.riskFactors && record.riskFactors.map((factor, index) => (
                                    <li key={index} className="risk-factor-item">
                                      <WarningOutlined className="risk-factor-icon" />
                                      <span>{factor}</span>
                                    </li>
                                  ))}
                                </ul>
                                <h4 className="font-semibold mt-6 mb-3 text-gray-800">技术分析:</h4>
                                <div className="space-y-2">
                                  <div className="technical-indicator">
                                    <span className="indicator-label">趋势一致性:</span>
                                    <span className="indicator-value">{record.technicalFactors?.trendAlignment ? '是' : '否'}</span>
                                  </div>
                                  <div className="technical-indicator">
                                    <span className="indicator-label">波动率水平:</span>
                                    <span className="indicator-value">{record.technicalFactors?.volatilityLevel || 'N/A'}</span>
                                  </div>
                                  <div className="technical-indicator">
                                    <span className="indicator-label">时间框架一致性:</span>
                                    <span className="indicator-value">{record.technicalFactors?.timeframeConsistency ? '是' : '否'}</span>
                                  </div>
                                </div>
                              </div>
                            ),
                          }}
                        />
                      </Card>
                    </div>
                  )
                },
                {
                  key: 'optimization',
                  label: '策略优化建议',
                  children: (
                    <Card title="基于分析结果的优化建议">
                      <div className="space-y-4">
                        <Alert
                          message="KDJ策略优化"
                          description="建议在KDJ金叉时结合成交量确认，避免假突破。当J值超过100或低于0时，注意反转风险。"
                          type="info"
                          showIcon
                        />
                        
                        <Alert
                          message="布林带策略优化"
                          description="布林带突破后应观察价格是否能持续运行在带外，建议结合RSI指标避免超买超卖区域的假突破。"
                          type="info"
                          showIcon
                        />
                        
                        <Alert
                          message="MACD策略优化"
                          description="MACD金叉死叉信号存在滞后性，建议结合MACD柱状图的变化趋势，提前捕捉信号。"
                          type="info"
                          showIcon
                        />
                        
                        <Alert
                          message="多时间框架分析"
                          description="建议增加多时间框架分析，确保短期信号与长期趋势一致，减少逆势交易的风险。"
                          type="warning"
                          showIcon
                        />
                      </div>
                    </Card>
                  )
                }
              ]}
            />
          </Spin>
        </Card>
      </div>
    );
};

export default TradeReview;