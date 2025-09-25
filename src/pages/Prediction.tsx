import React, { useState, useEffect } from 'react';
import { Card, Row, Col, Select, Button, Typography, Space, Tag, Alert, Divider, Spin, message, Slider, InputNumber, Switch } from 'antd';
import { RiseOutlined, FallOutlined, BarChartOutlined, ReloadOutlined } from '@ant-design/icons';
import TradingChart from '../components/TradingChart';
import PredictionChart from '../components/PredictionChart';
import { marketDataService, KlineData } from '../services/marketDataService';
import { newsService } from '../services/newsService';
import dayjs from 'dayjs';
import * as TI from 'technicalindicators';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

interface SymbolInfo {
  value: string;
  label: string;
  price: number;
  change24h: number;
  changePercent24h: number;
}

interface PredictionData {
  date: string;
  price: number;
  upper: number;
  lower: number;
}

interface NewsItem {
  title: string;
  description: string;
  sentiment: 'positive' | 'negative' | 'neutral';
  impact: 'high' | 'medium' | 'low';
  publishedAt: string;
  url?: string;
}

interface HistoricalData {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface AIStrategy {
  id: string;
  title: string;
  confidence: number;
  timeframe: string;
  direction: 'bullish' | 'bearish' | 'neutral';
  description: string;
  entry: string;
  target: string;
  stopLoss: string;
  riskLevel: 'low' | 'medium' | 'high';
  reasoning: string;
  marketContext: string;
}

// 多因子设置类型
interface FactorSettings {
  interval: string;
  historyLimit: number; // 指标计算使用的历史K线数量
  threshold: number; // 方向阈值
  rsi: { enabled: boolean; period: number; weight: number };
  macd: { enabled: boolean; fastPeriod: number; slowPeriod: number; signalPeriod: number; weight: number };
  bbands: { enabled: boolean; period: number; stdDev: number; weight: number };
  // 成交量指标
  obv: { enabled: boolean; period: number; weight: number };
  volumeRatio: { enabled: boolean; period: number; weight: number };
  vwap: { enabled: boolean; period: number; weight: number };
  // 波动率指标
  atr: { enabled: boolean; period: number; weight: number };
  volatility: { enabled: boolean; period: number; weight: number };
  // 动量指标
  momentum: { enabled: boolean; period: number; weight: number };
  roc: { enabled: boolean; period: number; weight: number };
}

export default function Prediction() {
  const [selectedSymbol, setSelectedSymbol] = useState('cmt_btcusdt');
  const [predictionDays, setPredictionDays] = useState(7);
  const [loading, setLoading] = useState(false);
  const [klineLoading, setKlineLoading] = useState(false);
  const [predictionLoading, setPredictionLoading] = useState(false);
  
  const [symbols, setSymbols] = useState<SymbolInfo[]>([]);
  const [klineData, setKlineData] = useState<KlineData[]>([]);
  const [predictionData, setPredictionData] = useState<PredictionData[]>([]);
  const [newsData, setNewsData] = useState<NewsItem[]>([]);
  const [currentPrice, setCurrentPrice] = useState<number>(0);
  const [trend, setTrend] = useState<'bullish' | 'bearish' | 'neutral'>('neutral');
  const [confidence, setConfidence] = useState<number>(0.75);

  // 多因子设置（默认等权）
  const [factorSettings, setFactorSettings] = useState<FactorSettings>({
    interval: '1h',
    historyLimit: 300,
    threshold: 0.1,
    rsi: { enabled: true, period: 14, weight: 1 },
    macd: { enabled: true, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9, weight: 1 },
    bbands: { enabled: true, period: 20, stdDev: 2, weight: 1 },
    // 成交量指标
    obv: { enabled: true, period: 20, weight: 1 },
    volumeRatio: { enabled: true, period: 20, weight: 1 },
    vwap: { enabled: true, period: 20, weight: 1 },
    // 波动率指标
    atr: { enabled: true, period: 14, weight: 1 },
    volatility: { enabled: true, period: 20, weight: 1 },
    // 动量指标
    momentum: { enabled: true, period: 10, weight: 1 },
    roc: { enabled: true, period: 10, weight: 1 },
  });
  const [supportedIntervals, setSupportedIntervals] = useState<string[]>(['1m','5m','15m','1h','4h','1d']);

  const currentSymbol = symbols.find(s => s.value === selectedSymbol);
  
  // 加载热门交易对
  useEffect(() => {
    const loadSymbols = async () => {
      try {
        const response = await marketDataService.getPopularTradingPairs();
        if (response.success && response.data) {
          const symbolsWithPrices = await Promise.all(
            response.data.slice(0, 8).map(async (symbol) => {
              try {
                const priceResponse = await marketDataService.getCryptoPrice(symbol);
                if (priceResponse.success && priceResponse.data) {
                  return {
                    value: symbol,
                    label: symbol.replace('cmt_', '').toUpperCase(),
                    price: priceResponse.data.price,
                    change24h: priceResponse.data.change24h,
                    changePercent24h: priceResponse.data.changePercent24h,
                  };
                }
              } catch (error) {
                console.warn(`Failed to load price for ${symbol}:`, error);
              }
              return null;
            })
          );
          
          const validSymbols = symbolsWithPrices.filter(Boolean) as SymbolInfo[];
          if (validSymbols.length > 0) {
            setSymbols(validSymbols);
          } else {
            // 使用默认交易对
            setSymbols([
              { value: 'cmt_btcusdt', label: 'BTC/USDT', price: 43250, change24h: 1250, changePercent24h: 2.98 },
              { value: 'cmt_ethusdt', label: 'ETH/USDT', price: 2650, change24h: -85, changePercent24h: -3.11 },
              { value: 'cmt_adausdt', label: 'ADA/USDT', price: 0.48, change24h: 0.02, changePercent24h: 4.35 },
              { value: 'cmt_solusdt', label: 'SOL/USDT', price: 98.5, change24h: 5.2, changePercent24h: 5.58 },
            ]);
          }
        }
      } catch (error) {
        console.error('Failed to load symbols:', error);
        // 使用默认交易对
        setSymbols([
          { value: 'cmt_btcusdt', label: 'BTC/USDT', price: 43250, change24h: 1250, changePercent24h: 2.98 },
          { value: 'cmt_ethusdt', label: 'ETH/USDT', price: 2650, change24h: -85, changePercent24h: -3.11 },
          { value: 'cmt_adausdt', label: 'ADA/USDT', price: 0.48, change24h: 0.02, changePercent24h: 4.35 },
          { value: 'cmt_solusdt', label: 'SOL/USDT', price: 98.5, change24h: 5.2, changePercent24h: 5.58 },
        ]);
      }
    };
    
    const baseIntervals = marketDataService.getSupportedIntervals?.() || ['1m','5m','15m','1h','4h','1d'];
    // UI支持1s，但数据抓取将回退到1m
    const merged = Array.from(new Set([...baseIntervals, '1s', '4h']));
    setSupportedIntervals(merged);
    loadSymbols();
  }, []);
  
  // 加载K线数据（使用因子面板的周期和历史长度）
  const loadKlineData = async (symbol: string) => {
    setKlineLoading(true);
    try {
      const reqInterval = factorSettings.interval === '1s' ? '1m' : factorSettings.interval;
      const response = await marketDataService.getFormattedKlineData(symbol, reqInterval, factorSettings.historyLimit);
      if (response.success && response.data) {
        setKlineData(response.data);
        
        // 设置当前价格
        if (response.data.length > 0) {
          const latestPrice = response.data[response.data.length - 1].close;
          setCurrentPrice(latestPrice);
        }
      } else {
        message.error('获取K线数据失败: ' + response.error);
      }
    } catch (error) {
      console.error('Failed to load kline data:', error);
      message.error('获取K线数据失败');
    } finally {
      setKlineLoading(false);
    }
  };

  // 改进的RSI计算（动态阈值 + 标准化）
  const calculateAdvancedRSI = (closes: number[], period: number = 14) => {
    const rsiArr = TI.RSI.calculate({ period, values: closes });
    if (rsiArr.length === 0) return 0;
    
    const rsi = rsiArr[rsiArr.length - 1];
    
    // 动态阈值：基于历史RSI分布
    const recentRSI = rsiArr.slice(-Math.min(50, rsiArr.length));
    const rsiMean = recentRSI.reduce((a, b) => a + b, 0) / recentRSI.length;
    const rsiStd = Math.sqrt(recentRSI.reduce((sum, val) => sum + Math.pow(val - rsiMean, 2), 0) / recentRSI.length);
    
    // 标准化信号（考虑历史分布）
    const normalizedRSI = rsiStd > 0 ? (rsi - rsiMean) / (rsiStd * 2) : (rsi - 50) / 50;
    return Math.max(-1, Math.min(1, normalizedRSI));
  };

  // 改进的MACD计算（结合交叉信号 + 改进归一化）
  const calculateAdvancedMACD = (closes: number[], fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) => {
    const macdArr = TI.MACD.calculate({ fastPeriod, slowPeriod, signalPeriod, values: closes, SimpleMAOscillator: false, SimpleMASignal: false });
    if (macdArr.length === 0) return 0;
    
    const last = macdArr[macdArr.length - 1];
    if (!last) return 0;
    
    // 1. 直方图信号
    const histogramSignal = last.histogram || 0;
    
    // 2. MACD线与信号线交叉信号
    const crossSignal = (last.MACD || 0) - (last.signal || 0);
    
    // 3. 动态归一化（基于最近数据的标准差）
    const recentData = macdArr.slice(-Math.min(20, macdArr.length));
    const histograms = recentData.map(x => x.histogram || 0);
    const crosses = recentData.map(x => (x.MACD || 0) - (x.signal || 0));
    
    const histStd = Math.sqrt(histograms.reduce((sum, val) => sum + Math.pow(val, 2), 0) / histograms.length);
    const crossStd = Math.sqrt(crosses.reduce((sum, val) => sum + Math.pow(val, 2), 0) / crosses.length);
    
    const normalizedHist = histStd > 0 ? histogramSignal / (histStd * 2) : 0;
    const normalizedCross = crossStd > 0 ? crossSignal / (crossStd * 2) : 0;
    
    // 综合信号（直方图权重0.6，交叉信号权重0.4）
    const combinedSignal = normalizedHist * 0.6 + normalizedCross * 0.4;
    return Math.max(-1, Math.min(1, combinedSignal));
  };

  // 改进的布林带计算（考虑带宽变化 + 波动率）
  const calculateAdvancedBollinger = (closes: number[], period = 20, stdDev = 2) => {
    const bbArr = TI.BollingerBands.calculate({ period, values: closes, stdDev });
    if (bbArr.length === 0) return 0;
    
    const last = bbArr[bbArr.length - 1];
    if (!last || !last.upper || !last.lower || !last.middle) return 0;
    
    const currentPrice = closes[closes.length - 1];
    const bandWidth = last.upper - last.lower;
    const middle = last.middle;
    
    // 1. 价格位置信号
    const positionSignal = (currentPrice - middle) / (bandWidth / 2);
    
    // 2. 带宽变化信号（波动率指标）
    const recentBands = bbArr.slice(-Math.min(10, bbArr.length));
    const avgBandWidth = recentBands.reduce((sum, bb) => sum + (bb.upper - bb.lower), 0) / recentBands.length;
    const bandWidthRatio = avgBandWidth > 0 ? bandWidth / avgBandWidth : 1;
    
    // 3. 波动率调整
    let volatilityAdjustment = 1.0;
    if (bandWidthRatio > 1.2) {
      volatilityAdjustment = 0.8; // 高波动率时降低信号强度
    } else if (bandWidthRatio < 0.8) {
      volatilityAdjustment = 1.2; // 低波动率时增强信号强度
    }
    
    const adjustedSignal = positionSignal * volatilityAdjustment;
    return Math.max(-1, Math.min(1, adjustedSignal));
  };

  // OBV (On-Balance Volume) 计算
  const calculateOBV = (closes: number[], volumes: number[]) => {
    if (closes.length < 2 || volumes.length < 2) return 0;
    
    let obv = 0;
    const obvValues = [0];
    
    for (let i = 1; i < closes.length; i++) {
      if (closes[i] > closes[i - 1]) {
        obv += volumes[i];
      } else if (closes[i] < closes[i - 1]) {
        obv -= volumes[i];
      }
      obvValues.push(obv);
    }
    
    // 计算OBV趋势信号（最近10期的线性回归斜率）
    const recentOBV = obvValues.slice(-Math.min(10, obvValues.length));
    if (recentOBV.length < 3) return 0;
    
    const n = recentOBV.length;
    const sumX = (n * (n - 1)) / 2;
    const sumY = recentOBV.reduce((a, b) => a + b, 0);
    const sumXY = recentOBV.reduce((sum, y, i) => sum + i * y, 0);
    const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6;
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const avgVolume = volumes.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, volumes.length);
    
    // 标准化斜率
    const normalizedSlope = avgVolume > 0 ? slope / avgVolume : 0;
    return Math.max(-1, Math.min(1, normalizedSlope * 1000)); // 放大系数调整
  };

  // 成交量比率计算
  const calculateVolumeRatio = (volumes: number[], period = 20) => {
    if (volumes.length < period + 1) return 0;
    
    const currentVolume = volumes[volumes.length - 1];
    const avgVolume = volumes.slice(-period - 1, -1).reduce((a, b) => a + b, 0) / period;
    
    if (avgVolume === 0) return 0;
    
    const ratio = currentVolume / avgVolume;
    // 转换为信号：>1.5为强买入，<0.5为强卖出
    if (ratio > 1.5) return Math.min(1, (ratio - 1) / 2);
    if (ratio < 0.5) return Math.max(-1, (ratio - 1) / 0.5);
    return (ratio - 1) / 0.5; // 线性映射到[-1, 1]
  };

  // VWAP (Volume Weighted Average Price) 计算
  const calculateVWAP = (closes: number[], volumes: number[], period = 20) => {
    if (closes.length < period || volumes.length < period) return 0;
    
    const recentCloses = closes.slice(-period);
    const recentVolumes = volumes.slice(-period);
    
    let totalVolumePrice = 0;
    let totalVolume = 0;
    
    for (let i = 0; i < period; i++) {
      totalVolumePrice += recentCloses[i] * recentVolumes[i];
      totalVolume += recentVolumes[i];
    }
    
    if (totalVolume === 0) return 0;
    
    const vwap = totalVolumePrice / totalVolume;
    const currentPrice = closes[closes.length - 1];
    
    // 价格相对于VWAP的偏离度
    const deviation = (currentPrice - vwap) / vwap;
    return Math.max(-1, Math.min(1, deviation * 10)); // 放大系数调整
  };

  // ATR (Average True Range) 计算
  const calculateATR = (highs: number[], lows: number[], closes: number[], period = 14) => {
    if (highs.length < period + 1) return 0;
    
    const trueRanges = [];
    for (let i = 1; i < highs.length; i++) {
      const tr1 = highs[i] - lows[i];
      const tr2 = Math.abs(highs[i] - closes[i - 1]);
      const tr3 = Math.abs(lows[i] - closes[i - 1]);
      trueRanges.push(Math.max(tr1, tr2, tr3));
    }
    
    const atr = trueRanges.slice(-period).reduce((a, b) => a + b, 0) / period;
    const currentPrice = closes[closes.length - 1];
    
    // ATR相对于价格的比率作为波动率信号
    const atrRatio = currentPrice > 0 ? atr / currentPrice : 0;
    
    // 历史ATR比较：高于平均为高波动（负信号），低于平均为低波动（正信号）
    const historicalATR = trueRanges.slice(-period * 2, -period);
    if (historicalATR.length === 0) return 0;
    
    const avgHistoricalATR = historicalATR.reduce((a, b) => a + b, 0) / historicalATR.length;
    const avgHistoricalPrice = closes.slice(-period * 2, -period).reduce((a, b) => a + b, 0) / period;
    const historicalATRRatio = avgHistoricalPrice > 0 ? avgHistoricalATR / avgHistoricalPrice : 0;
    
    if (historicalATRRatio === 0) return 0;
    
    const volatilitySignal = (historicalATRRatio - atrRatio) / historicalATRRatio;
    return Math.max(-1, Math.min(1, volatilitySignal * 2));
  };

  // 历史波动率计算
  const calculateHistoricalVolatility = (closes: number[], period = 20) => {
    if (closes.length < period + 1) return 0;
    
    // 计算对数收益率
    const returns = [];
    for (let i = 1; i < closes.length; i++) {
      if (closes[i - 1] > 0) {
        returns.push(Math.log(closes[i] / closes[i - 1]));
      }
    }
    
    if (returns.length < period) return 0;
    
    const recentReturns = returns.slice(-period);
    const mean = recentReturns.reduce((a, b) => a + b, 0) / period;
    const variance = recentReturns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / period;
    const volatility = Math.sqrt(variance);
    
    // 与历史波动率比较
    const historicalReturns = returns.slice(-period * 2, -period);
    if (historicalReturns.length === 0) return 0;
    
    const historicalMean = historicalReturns.reduce((a, b) => a + b, 0) / historicalReturns.length;
    const historicalVariance = historicalReturns.reduce((sum, ret) => sum + Math.pow(ret - historicalMean, 2), 0) / historicalReturns.length;
    const historicalVolatility = Math.sqrt(historicalVariance);
    
    if (historicalVolatility === 0) return 0;
    
    // 当前波动率相对于历史波动率的信号
    const volatilityRatio = volatility / historicalVolatility;
    // 低波动率为正信号，高波动率为负信号
    const signal = (1 - volatilityRatio) / 0.5;
    return Math.max(-1, Math.min(1, signal));
  };

  // 动量指标计算
  const calculateMomentum = (closes: number[], period = 10) => {
    if (closes.length < period + 1) return 0;
    
    const currentPrice = closes[closes.length - 1];
    const pastPrice = closes[closes.length - 1 - period];
    
    if (pastPrice === 0) return 0;
    
    const momentum = (currentPrice - pastPrice) / pastPrice;
    return Math.max(-1, Math.min(1, momentum * 5)); // 放大系数调整
  };

  // ROC (Rate of Change) 计算
  const calculateROC = (closes: number[], period = 10) => {
    if (closes.length < period + 1) return 0;
    
    const currentPrice = closes[closes.length - 1];
    const pastPrice = closes[closes.length - 1 - period];
    
    if (pastPrice === 0) return 0;
    
    const roc = ((currentPrice - pastPrice) / pastPrice) * 100;
    return Math.max(-1, Math.min(1, roc / 10)); // 标准化到[-1, 1]
  };

  // 市场环境识别
  const identifyMarketEnvironment = (data: KlineData[]) => {
    if (data.length < 50) return { trend: 'neutral', volatility: 'medium', volume: 'normal' };
    
    const closes = data.map(d => d.close);
    const volumes = data.map(d => d.volume || 0);
    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    
    // 1. 趋势识别（基于多周期移动平均线）
    const ma5 = closes.slice(-5).reduce((a, b) => a + b, 0) / 5;
    const ma20 = closes.slice(-20).reduce((a, b) => a + b, 0) / 20;
    const ma50 = closes.slice(-50).reduce((a, b) => a + b, 0) / 50;
    
    let trend: 'bullish' | 'bearish' | 'neutral' = 'neutral';
    if (ma5 > ma20 && ma20 > ma50) {
      trend = 'bullish';
    } else if (ma5 < ma20 && ma20 < ma50) {
      trend = 'bearish';
    }
    
    // 2. 波动率识别（基于ATR和价格变化）
    const atrValues = [];
    for (let i = 1; i < Math.min(21, data.length); i++) {
      const idx = data.length - i;
      const tr1 = highs[idx] - lows[idx];
      const tr2 = Math.abs(highs[idx] - closes[idx - 1]);
      const tr3 = Math.abs(lows[idx] - closes[idx - 1]);
      atrValues.push(Math.max(tr1, tr2, tr3));
    }
    
    const avgATR = atrValues.reduce((a, b) => a + b, 0) / atrValues.length;
    const currentPrice = closes[closes.length - 1];
    const atrPercent = currentPrice > 0 ? (avgATR / currentPrice) * 100 : 0;
    
    let volatility: 'low' | 'medium' | 'high' = 'medium';
    if (atrPercent < 1) volatility = 'low';
    else if (atrPercent > 3) volatility = 'high';
    
    // 3. 成交量环境识别
    const recentVolumes = volumes.slice(-20);
    const avgVolume = recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length;
    const currentVolume = volumes[volumes.length - 1];
    const volumeRatio = avgVolume > 0 ? currentVolume / avgVolume : 1;
    
    let volume: 'low' | 'normal' | 'high' = 'normal';
    if (volumeRatio < 0.7) volume = 'low';
    else if (volumeRatio > 1.5) volume = 'high';
    
    return { trend, volatility, volume };
  };

  // 动态权重计算
  const calculateDynamicWeights = (settings: FactorSettings, marketEnv: { trend: string, volatility: string, volume: string }) => {
    const weights = { ...settings };
    
    // 基础权重调整策略
    switch (marketEnv.trend) {
      case 'bullish':
        // 牛市：增强动量指标权重，降低反转指标权重
        weights.momentum.weight *= 1.3;
        weights.roc.weight *= 1.2;
        weights.rsi.weight *= 0.8;
        weights.bbands.weight *= 0.9;
        break;
      case 'bearish':
        // 熊市：增强反转指标权重，降低动量指标权重
        weights.rsi.weight *= 1.2;
        weights.bbands.weight *= 1.1;
        weights.momentum.weight *= 0.7;
        weights.roc.weight *= 0.8;
        break;
      default:
        // 震荡市：平衡各指标权重
        weights.macd.weight *= 1.1;
        weights.bbands.weight *= 1.1;
        break;
    }
    
    switch (marketEnv.volatility) {
      case 'high':
        // 高波动：降低噪音敏感指标，增强波动率指标
        weights.rsi.weight *= 0.7;
        weights.macd.weight *= 0.8;
        weights.atr.weight *= 1.4;
        weights.volatility.weight *= 1.3;
        weights.bbands.weight *= 1.2;
        break;
      case 'low':
        // 低波动：增强趋势跟踪指标
        weights.momentum.weight *= 1.2;
        weights.roc.weight *= 1.1;
        weights.macd.weight *= 1.1;
        weights.atr.weight *= 0.8;
        break;
    }
    
    switch (marketEnv.volume) {
      case 'high':
        // 高成交量：增强成交量指标权重
        weights.obv.weight *= 1.3;
        weights.volumeRatio.weight *= 1.4;
        weights.vwap.weight *= 1.2;
        break;
      case 'low':
        // 低成交量：降低成交量指标权重，增强价格指标
        weights.obv.weight *= 0.6;
        weights.volumeRatio.weight *= 0.5;
        weights.vwap.weight *= 0.7;
        weights.rsi.weight *= 1.1;
        weights.macd.weight *= 1.1;
        break;
    }
    
    return weights;
  };

  // 因子相关性分析和权重优化
  const optimizeFactorWeights = (data: KlineData[], settings: FactorSettings) => {
    if (data.length < 100) return settings;
    
    // 计算各因子的历史信号
    const closes = data.map(d => d.close);
    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const volumes = data.map(d => d.volume || 0);
    
    const signals = {
      rsi: [] as number[],
      macd: [] as number[],
      bbands: [] as number[],
      obv: [] as number[],
      volumeRatio: [] as number[],
      vwap: [] as number[],
      atr: [] as number[],
      volatility: [] as number[],
      momentum: [] as number[],
      roc: [] as number[]
    };
    
    // 计算滑动窗口内的因子信号（最近30期）
    for (let i = 50; i < Math.min(data.length, data.length - 30); i++) {
      const windowData = data.slice(0, i + 1);
      const windowCloses = windowData.map(d => d.close);
      const windowHighs = windowData.map(d => d.high);
      const windowLows = windowData.map(d => d.low);
      const windowVolumes = windowData.map(d => d.volume || 0);
      
      signals.rsi.push(calculateAdvancedRSI(windowCloses, settings.rsi.period));
      signals.macd.push(calculateAdvancedMACD(windowCloses, settings.macd.fastPeriod, settings.macd.slowPeriod, settings.macd.signalPeriod));
      signals.bbands.push(calculateAdvancedBollinger(windowCloses, settings.bbands.period, settings.bbands.stdDev));
      signals.obv.push(calculateOBV(windowCloses, windowVolumes));
      signals.volumeRatio.push(calculateVolumeRatio(windowVolumes, settings.volumeRatio.period));
      signals.vwap.push(calculateVWAP(windowCloses, windowVolumes, settings.vwap.period));
      signals.atr.push(calculateATR(windowHighs, windowLows, windowCloses, settings.atr.period));
      signals.volatility.push(calculateHistoricalVolatility(windowCloses, settings.volatility.period));
      signals.momentum.push(calculateMomentum(windowCloses, settings.momentum.period));
      signals.roc.push(calculateROC(windowCloses, settings.roc.period));
    }
    
    // 计算未来收益率（用于评估因子有效性）
    const futureReturns = [];
    for (let i = 0; i < signals.rsi.length - 5; i++) {
      const currentPrice = closes[i + 50];
      const futurePrice = closes[i + 55]; // 5期后的价格
      if (currentPrice > 0) {
        futureReturns.push((futurePrice - currentPrice) / currentPrice);
      }
    }
    
    // 计算各因子与未来收益的相关性
    const correlations: { [key: string]: number } = {};
    Object.keys(signals).forEach(factor => {
      const factorSignals = signals[factor as keyof typeof signals].slice(0, futureReturns.length);
      if (factorSignals.length > 0 && futureReturns.length > 0) {
        correlations[factor] = calculateCorrelation(factorSignals, futureReturns);
      }
    });
    
    // 基于相关性调整权重
    const optimizedSettings = { ...settings };
    Object.keys(correlations).forEach(factor => {
      const correlation = Math.abs(correlations[factor]);
      const factorKey = factor as keyof FactorSettings;
      
      if (typeof optimizedSettings[factorKey] === 'object' && optimizedSettings[factorKey] !== null && 'weight' in optimizedSettings[factorKey]) {
        const factorSetting = optimizedSettings[factorKey] as { weight: number };
        const currentWeight = factorSetting.weight;
        // 相关性越高，权重调整越大
        const adjustment = 0.5 + correlation; // 0.5-1.5的调整范围
        factorSetting.weight = currentWeight * adjustment;
      }
    });
    
    return optimizedSettings;
  };

  // 计算相关系数
  const calculateCorrelation = (x: number[], y: number[]) => {
    if (x.length !== y.length || x.length === 0) return 0;
    
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);
    
    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
    
    return denominator === 0 ? 0 : numerator / denominator;
  };
  // 计算多因子组合信号（-1~+1）- 智能权重版
  const computeCompositeSignal = (data: KlineData[], settings: FactorSettings) => {
    if (!data || data.length < 50) return { score: 0, detail: { rsi: 0, macd: 0, bbands: 0, obv: 0, volumeRatio: 0, vwap: 0, atr: 0, volatility: 0, momentum: 0, roc: 0 } };
    
    // 1. 识别市场环境
    const marketEnv = identifyMarketEnvironment(data);
    
    // 2. 计算动态权重
    const dynamicSettings = calculateDynamicWeights(settings, marketEnv);
    
    // 3. 优化因子权重（基于历史有效性）
    const optimizedSettings = optimizeFactorWeights(data, dynamicSettings);
    
    const closes = data.map(d => d.close);
    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const volumes = data.map(d => d.volume || 0);

    let totalWeight = 0;
    let scoreSum = 0;
    const detail: any = { rsi: 0, macd: 0, bbands: 0, obv: 0, volumeRatio: 0, vwap: 0, atr: 0, volatility: 0, momentum: 0, roc: 0, marketEnv };

    // 改进的RSI
    if (optimizedSettings.rsi.enabled) {
      const rsiSignal = calculateAdvancedRSI(closes, optimizedSettings.rsi.period);
      scoreSum += rsiSignal * optimizedSettings.rsi.weight;
      totalWeight += optimizedSettings.rsi.weight;
      detail.rsi = rsiSignal;
    }

    // 改进的MACD
    if (optimizedSettings.macd.enabled) {
      const macdSignal = calculateAdvancedMACD(closes, optimizedSettings.macd.fastPeriod, optimizedSettings.macd.slowPeriod, optimizedSettings.macd.signalPeriod);
      scoreSum += macdSignal * optimizedSettings.macd.weight;
      totalWeight += optimizedSettings.macd.weight;
      detail.macd = macdSignal;
    }

    // 改进的布林带
    if (optimizedSettings.bbands.enabled) {
      const bbSignal = calculateAdvancedBollinger(closes, optimizedSettings.bbands.period, optimizedSettings.bbands.stdDev);
      scoreSum += bbSignal * optimizedSettings.bbands.weight;
      totalWeight += optimizedSettings.bbands.weight;
      detail.bbands = bbSignal;
    }

    // 成交量指标
    if (optimizedSettings.obv.enabled) {
      const obvSignal = calculateOBV(closes, volumes);
      scoreSum += obvSignal * optimizedSettings.obv.weight;
      totalWeight += optimizedSettings.obv.weight;
      detail.obv = obvSignal;
    }

    if (optimizedSettings.volumeRatio.enabled) {
      const volumeRatioSignal = calculateVolumeRatio(volumes, optimizedSettings.volumeRatio.period);
      scoreSum += volumeRatioSignal * optimizedSettings.volumeRatio.weight;
      totalWeight += optimizedSettings.volumeRatio.weight;
      detail.volumeRatio = volumeRatioSignal;
    }

    if (optimizedSettings.vwap.enabled) {
      const vwapSignal = calculateVWAP(closes, volumes, optimizedSettings.vwap.period);
      scoreSum += vwapSignal * optimizedSettings.vwap.weight;
      totalWeight += optimizedSettings.vwap.weight;
      detail.vwap = vwapSignal;
    }

    // 波动率指标
    if (optimizedSettings.atr.enabled) {
      const atrSignal = calculateATR(highs, lows, closes, optimizedSettings.atr.period);
      scoreSum += atrSignal * optimizedSettings.atr.weight;
      totalWeight += optimizedSettings.atr.weight;
      detail.atr = atrSignal;
    }

    if (optimizedSettings.volatility.enabled) {
      const volatilitySignal = calculateHistoricalVolatility(closes, optimizedSettings.volatility.period);
      scoreSum += volatilitySignal * optimizedSettings.volatility.weight;
      totalWeight += optimizedSettings.volatility.weight;
      detail.volatility = volatilitySignal;
    }

    // 动量指标
    if (optimizedSettings.momentum.enabled) {
      const momentumSignal = calculateMomentum(closes, optimizedSettings.momentum.period);
      scoreSum += momentumSignal * optimizedSettings.momentum.weight;
      totalWeight += optimizedSettings.momentum.weight;
      detail.momentum = momentumSignal;
    }

    if (optimizedSettings.roc.enabled) {
      const rocSignal = calculateROC(closes, optimizedSettings.roc.period);
      scoreSum += rocSignal * optimizedSettings.roc.weight;
      totalWeight += optimizedSettings.roc.weight;
      detail.roc = rocSignal;
    }

    const score = totalWeight > 0 ? scoreSum / totalWeight : 0;
    return { score, detail };
  };
  
  // 生成预测数据（基于多因子信号与历史波动）
  const generatePredictionData = async (symbol: string, days: number) => {
    setPredictionLoading(true);
    try {
      if (!klineData || klineData.length === 0) {
        setPredictionData([]);
        return;
      }

      const basePrice = currentPrice || klineData[klineData.length - 1].close;
      const predictions: PredictionData[] = [];

      // 历史数据点（展示用）——使用K线的ISO时间，避免使用不存在的timestamp字段
      const lastIndex = klineData.length - 1;
      const histCount = Math.min(7, klineData.length);
      for (let i = histCount - 1; i >= 0; i--) {
        const idx = lastIndex - i;
        const iso = klineData[idx].time; // 已标准化为ISO字符串
        const actualPrice = klineData[idx].close ?? basePrice;
        predictions.push({ date: iso, price: actualPrice, upper: actualPrice * 1.03, lower: actualPrice * 0.97 });
      }

      // 计算组合信号与方向
      const { score } = computeCompositeSignal(klineData, factorSettings);
      let direction: 'bullish' | 'bearish' | 'neutral' = 'neutral';
      if (score > factorSettings.threshold) direction = 'bullish';
      else if (score < -factorSettings.threshold) direction = 'bearish';
      else direction = 'neutral';

      // 估计波动率：近N期对数收益标准差
      const closes = klineData.map(d => d.close);
      const rets: number[] = [];
      for (let i = 1; i < closes.length; i++) {
        rets.push(Math.log(closes[i] / closes[i - 1]));
      }
      const lookback = Math.min(60, rets.length);
      const recentRets = rets.slice(-lookback);
      const mean = recentRets.reduce((a, b) => a + b, 0) / Math.max(1, recentRets.length);
      const variance = recentRets.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(1, (recentRets.length - 1));
      const vol = Math.sqrt(Math.max(variance, 1e-8)); // 每周期

      // 漂移与置信度
      const driftScale = 0.5; // 将信号映射到漂移的比例系数
      const drift = score * driftScale * vol; // 趋势强度与波动挂钩
      const conf = Math.max(0.5, Math.min(0.95, 0.6 + Math.abs(score) * 0.35));

      // 未来预测——按选择的周期向后推，自动将天数映射为相应步数
      let lastPrice = basePrice;
      const lastKlineTime = dayjs(klineData[lastIndex].time);

      const selInterval = factorSettings.interval || '1h';
      const stepMap = {
        '1s': { unit: 'second', size: 1, seconds: 1 },
        '1m': { unit: 'minute', size: 1, seconds: 60 },
        '15m': { unit: 'minute', size: 15, seconds: 900 },
        '1h': { unit: 'hour', size: 1, seconds: 3600 },
        '4h': { unit: 'hour', size: 4, seconds: 14400 },
        '1d': { unit: 'day', size: 1, seconds: 86400 },
      } as const;
      const stepConf = (stepMap as any)[selInterval] || stepMap['1h'];
      const stepsPerDay = Math.max(1, Math.floor(86400 / stepConf.seconds));
      const computedSteps = days * stepsPerDay;
      const MAX_STEPS = 2000; // 防止秒级产生过多点造成卡顿
      const totalSteps = Math.min(computedSteps, MAX_STEPS);

      for (let i = 0; i < totalSteps; i++) {
        const futureIso = lastKlineTime.add((i + 1) * stepConf.size, stepConf.unit as any).toISOString();
        const shock = (Math.random() - 0.5) * vol * 2; // 噪声
        const ret = drift + shock;
        lastPrice = lastPrice * Math.exp(ret);
        const band = Math.max(0.001, vol * Math.sqrt(i + 1));
        predictions.push({
          date: futureIso,
          price: lastPrice,
          upper: lastPrice * Math.exp(band * 2),
          lower: lastPrice * Math.exp(-band * 2),
        });
      }

      setPredictionData(predictions);
      setTrend(direction);
      setConfidence(conf);
    } catch (error) {
      console.error('Failed to generate prediction data:', error);
      message.error('生成预测数据失败');
    } finally {
      setPredictionLoading(false);
    }
  };
  
  // 加载相关新闻
  const loadRelatedNews = async (symbol: string) => {
    try {
      const response = await newsService.getCryptoNews();
      if (response.success && response.data) {
        // 模拟新闻情感分析
        const newsWithSentiment: NewsItem[] = response.data.slice(0, 5).map(news => ({
          title: news.title,
          description: news.description || news.content || '',
          sentiment: Math.random() > 0.6 ? 'positive' : Math.random() > 0.3 ? 'neutral' : 'negative' as const,
          impact: Math.random() > 0.7 ? 'high' : Math.random() > 0.4 ? 'medium' : 'low' as const,
          publishedAt: news.publishedAt,
          url: news.url,
        }));
        setNewsData(newsWithSentiment);
      }
    } catch (error) {
      console.error('Failed to load news:', error);
    }
  };
  
  // 当选择的交易对或因子周期改变时，重新加载数据
  useEffect(() => {
    if (selectedSymbol && symbols.length > 0) {
      loadKlineData(selectedSymbol);
      loadRelatedNews(selectedSymbol);
    }
  }, [selectedSymbol, symbols, factorSettings.interval, factorSettings.historyLimit]);
  
  // 当K线数据或设置变化后，生成预测数据
  useEffect(() => {
    if (klineData.length > 0 && currentPrice > 0) {
      generatePredictionData(selectedSymbol, predictionDays);
    }
  }, [klineData, currentPrice, predictionDays, factorSettings]);
  
  // 刷新所有数据
  const handleRefresh = () => {
    if (selectedSymbol) {
      loadKlineData(selectedSymbol);
      loadRelatedNews(selectedSymbol);
    }
  };

  // 获取策略建议数据（沿用原有逻辑，使用最新trend与currentPrice）
  const getStrategies = () => {
    const basePrice = currentPrice || 43250;
    const changePercent = currentSymbol?.changePercent24h || 0;
    
    return [
      {
        id: 1,
        title: '短期震荡策略',
        confidence: Math.max(60, 85 - Math.abs(changePercent)),
        timeframe: '1-3天',
        direction: changePercent > 0 ? 'bullish' : changePercent < -2 ? 'bearish' : 'neutral',
        description: `当前价格${changePercent > 0 ? '上涨' : changePercent < 0 ? '下跌' : '平稳'}，建议${Math.abs(changePercent) > 3 ? '谨慎' : '适度'}操作。`,
        entry: `$${(basePrice * 0.98).toFixed(2)}-$${(basePrice * 1.02).toFixed(2)}`,
        target: `$${(basePrice * 1.05).toFixed(2)}-$${(basePrice * 1.08).toFixed(2)}`,
        stopLoss: `$${(basePrice * 0.95).toFixed(2)}`,
        riskLevel: Math.abs(changePercent) > 5 ? 'high' : Math.abs(changePercent) > 2 ? 'medium' : 'low'
      },
      {
        id: 2,
        title: '中期趋势策略',
        confidence: Math.max(50, 72 - Math.abs(changePercent) * 2),
        timeframe: '1-2周',
        direction: trend,
        description: `技术指标显示${trend === 'bullish' ? '多头' : trend === 'bearish' ? '空头' : '震荡'}趋势，建议分批建仓。`,
        entry: `$${(basePrice * 0.97).toFixed(2)}-$${(basePrice * 1.03).toFixed(2)}`,
        target: `$${(basePrice * 1.1).toFixed(2)}-$${(basePrice * 1.15).toFixed(2)}`,
        stopLoss: `$${(basePrice * 0.92).toFixed(2)}`,
        riskLevel: 'medium'
      }
    ];
  };

  const handleApplyFactors = () => {
    // 重新加载K线（周期/长度可能变化），随后会触发预测
    if (selectedSymbol) {
      loadKlineData(selectedSymbol);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* 顶部选择与操作行 */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <Title level={3}>市场预测与策略</Title>
            <Paragraph className="text-gray-500 mb-0">基于多因子信号组合的趋势判断与价格区间预测</Paragraph>
          </div>
          <Space wrap>
            <Select value={selectedSymbol} style={{ width: 160 }} onChange={setSelectedSymbol}>
              {symbols.map(s => (
                <Option key={s.value} value={s.value}>{s.label}</Option>
              ))}
            </Select>
            <Select value={predictionDays} style={{ width: 120 }} onChange={(v) => setPredictionDays(v)}>
              {[3,5,7,10,14].map(d => <Option key={d} value={d}>{d} 天</Option>)}
            </Select>
            <Button icon={<ReloadOutlined />} onClick={handleRefresh}>刷新</Button>
          </Space>
        </div>

        {currentSymbol && (
          <Card className="border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm text-gray-500">当前交易对</div>
                <div className="text-xl font-semibold">{currentSymbol.label}</div>
              </div>
              <div className="text-center">
                <div className="text-sm text-gray-500">现价</div>
                <div className="text-3xl font-bold">${currentPrice > 0 ? currentPrice.toFixed(2) : currentSymbol.price.toFixed(2)}</div>
              </div>
              <div className="text-right">
                <div className={`text-lg font-semibold ${
                  currentSymbol.changePercent24h >= 0 ? 'text-green-600' : 'text-red-600'
                }`}>
                  {currentSymbol.changePercent24h >= 0 ? '+' : ''}{currentSymbol.changePercent24h.toFixed(2)}%
                </div>
                <div className="text-sm text-gray-500">
                  24h: ${currentSymbol.change24h.toFixed(2)}
                </div>
              </div>
            </div>
          </Card>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* 左侧：图表区 */}
          <div className="xl:col-span-2">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">实时K线图表</h3>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-600">技术指标分析</span>
                </div>
              </div>
              {klineLoading ? (
                <div className="flex items-center justify-center h-96">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : (
                <div className="h-96">
                  <TradingChart 
                    data={klineData}
                    symbol={currentSymbol?.label || selectedSymbol}
                    containerless={true}
                    height={384}
                  />
                </div>
              )}
            </div>

            {/* 价格预测图表 */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">AI价格预测</h3>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                  <span className="text-sm text-gray-600">预测趋势</span>
                  <div className="w-3 h-3 bg-green-500 rounded-full ml-4"></div>
                  <span className="text-sm text-gray-600">置信区间</span>
                </div>
              </div>
              {predictionLoading ? (
                <div className="flex items-center justify-center h-80">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : (
                <div className="h-80">
                  <PredictionChart 
                    data={predictionData}
                    symbol={currentSymbol?.label || selectedSymbol}
                    trend={trend}
                    actualKlines={klineData}
                    interval={factorSettings.interval}
                  />
                </div>
              )}
            </div>
          </div>

          {/* 右侧：控制与策略 */}
          <div className="space-y-6">
            {/* 因子设置面板 */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">因子设置</h3>
                <Tag color={trend === 'bullish' ? 'green' : trend === 'bearish' ? 'red' : 'default'}>
                  {trend === 'bullish' ? '看多' : trend === 'bearish' ? '看空' : '中性'} | 置信度 {(confidence*100).toFixed(0)}%
                </Tag>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-sm text-gray-600 mb-1">周期</div>
                  <Select value={factorSettings.interval} style={{ width: '100%' }} onChange={(v) => setFactorSettings(s => ({ ...s, interval: v }))}>
                    {supportedIntervals.map(it => <Option key={it} value={it}>{it}</Option>)}
                  </Select>
                </div>
                <div>
                  <div className="text-sm text-gray-600 mb-1">历史长度</div>
                  <InputNumber min={100} max={2000} value={factorSettings.historyLimit} onChange={(v) => setFactorSettings(s => ({ ...s, historyLimit: Number(v || 300) }))} style={{ width: '100%' }} />
                </div>
                <div className="col-span-2">
                  <div className="text-sm text-gray-600 mb-1">方向阈值（绝对值越大越严格） {factorSettings.threshold.toFixed(2)}</div>
                  <Slider min={0.0} max={0.5} step={0.01} value={factorSettings.threshold} onChange={(v) => setFactorSettings(s => ({ ...s, threshold: Number(v) }))} />
                </div>
              </div>

              <Divider className="my-4" />

              {/* RSI 设置 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-medium">RSI</div>
                  <Switch checked={factorSettings.rsi.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, rsi: { ...s.rsi, enabled: checked } }))} />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="text-xs text-gray-500">周期</div>
                    <InputNumber min={5} max={50} value={factorSettings.rsi.period} onChange={(v) => setFactorSettings(s => ({ ...s, rsi: { ...s.rsi, period: Number(v || 14) } }))} style={{ width: '100%' }} />
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-gray-500">权重 {factorSettings.rsi.weight}</div>
                    <Slider min={0} max={3} step={0.1} value={factorSettings.rsi.weight} onChange={(v) => setFactorSettings(s => ({ ...s, rsi: { ...s.rsi, weight: Number(v) } }))} />
                  </div>
                </div>
              </div>

              <Divider className="my-4" />

              {/* MACD 设置 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-medium">MACD</div>
                  <Switch checked={factorSettings.macd.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, macd: { ...s.macd, enabled: checked } }))} />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="text-xs text-gray-500">Fast</div>
                    <InputNumber min={5} max={20} value={factorSettings.macd.fastPeriod} onChange={(v) => setFactorSettings(s => ({ ...s, macd: { ...s.macd, fastPeriod: Number(v || 12) } }))} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <div className="text-xs text-gray-500">Slow</div>
                    <InputNumber min={10} max={40} value={factorSettings.macd.slowPeriod} onChange={(v) => setFactorSettings(s => ({ ...s, macd: { ...s.macd, slowPeriod: Number(v || 26) } }))} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <div className="text-xs text-gray-500">Signal</div>
                    <InputNumber min={5} max={20} value={factorSettings.macd.signalPeriod} onChange={(v) => setFactorSettings(s => ({ ...s, macd: { ...s.macd, signalPeriod: Number(v || 9) } }))} style={{ width: '100%' }} />
                  </div>
                  <div className="col-span-3">
                    <div className="text-xs text-gray-500">权重 {factorSettings.macd.weight}</div>
                    <Slider min={0} max={3} step={0.1} value={factorSettings.macd.weight} onChange={(v) => setFactorSettings(s => ({ ...s, macd: { ...s.macd, weight: Number(v) } }))} />
                  </div>
                </div>
              </div>

              <Divider className="my-4" />

              {/* 布林带 设置 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-medium">Bollinger Bands</div>
                  <Switch checked={factorSettings.bbands.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, bbands: { ...s.bbands, enabled: checked } }))} />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="text-xs text-gray-500">周期</div>
                    <InputNumber min={10} max={60} value={factorSettings.bbands.period} onChange={(v) => setFactorSettings(s => ({ ...s, bbands: { ...s.bbands, period: Number(v || 20) } }))} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <div className="text-xs text-gray-500">StdDev</div>
                    <InputNumber min={1} max={3} step={0.1} value={factorSettings.bbands.stdDev} onChange={(v) => setFactorSettings(s => ({ ...s, bbands: { ...s.bbands, stdDev: Number(v || 2) } }))} style={{ width: '100%' }} />
                  </div>
                  <div className="col-span-1">
                    <div className="text-xs text-gray-500">权重</div>
                    <Slider min={0} max={3} step={0.1} value={factorSettings.bbands.weight} onChange={(v) => setFactorSettings(s => ({ ...s, bbands: { ...s.bbands, weight: Number(v) } }))} />
                  </div>
                </div>
              </div>

              <Divider className="my-4" />

              {/* 成交量指标 */}
              <div className="space-y-3">
                <div className="font-medium text-blue-600">成交量指标</div>
                
                {/* OBV */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">OBV (On-Balance Volume)</div>
                    <Switch checked={factorSettings.obv.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, obv: { ...s.obv, enabled: checked } }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-500">周期</div>
                      <InputNumber min={5} max={50} value={factorSettings.obv.period} onChange={(v) => setFactorSettings(s => ({ ...s, obv: { ...s.obv, period: Number(v || 20) } }))} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">权重 {factorSettings.obv.weight}</div>
                      <Slider min={0} max={3} step={0.1} value={factorSettings.obv.weight} onChange={(v) => setFactorSettings(s => ({ ...s, obv: { ...s.obv, weight: Number(v) } }))} />
                    </div>
                  </div>
                </div>

                {/* 成交量比率 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">Volume Ratio</div>
                    <Switch checked={factorSettings.volumeRatio.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, volumeRatio: { ...s.volumeRatio, enabled: checked } }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-500">周期</div>
                      <InputNumber min={5} max={50} value={factorSettings.volumeRatio.period} onChange={(v) => setFactorSettings(s => ({ ...s, volumeRatio: { ...s.volumeRatio, period: Number(v || 20) } }))} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">权重 {factorSettings.volumeRatio.weight}</div>
                      <Slider min={0} max={3} step={0.1} value={factorSettings.volumeRatio.weight} onChange={(v) => setFactorSettings(s => ({ ...s, volumeRatio: { ...s.volumeRatio, weight: Number(v) } }))} />
                    </div>
                  </div>
                </div>

                {/* VWAP */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">VWAP</div>
                    <Switch checked={factorSettings.vwap.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, vwap: { ...s.vwap, enabled: checked } }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-500">周期</div>
                      <InputNumber min={5} max={50} value={factorSettings.vwap.period} onChange={(v) => setFactorSettings(s => ({ ...s, vwap: { ...s.vwap, period: Number(v || 20) } }))} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">权重 {factorSettings.vwap.weight}</div>
                      <Slider min={0} max={3} step={0.1} value={factorSettings.vwap.weight} onChange={(v) => setFactorSettings(s => ({ ...s, vwap: { ...s.vwap, weight: Number(v) } }))} />
                    </div>
                  </div>
                </div>
              </div>

              <Divider className="my-4" />

              {/* 波动率指标 */}
              <div className="space-y-3">
                <div className="font-medium text-purple-600">波动率指标</div>
                
                {/* ATR */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">ATR (Average True Range)</div>
                    <Switch checked={factorSettings.atr.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, atr: { ...s.atr, enabled: checked } }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-500">周期</div>
                      <InputNumber min={5} max={50} value={factorSettings.atr.period} onChange={(v) => setFactorSettings(s => ({ ...s, atr: { ...s.atr, period: Number(v || 14) } }))} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">权重 {factorSettings.atr.weight}</div>
                      <Slider min={0} max={3} step={0.1} value={factorSettings.atr.weight} onChange={(v) => setFactorSettings(s => ({ ...s, atr: { ...s.atr, weight: Number(v) } }))} />
                    </div>
                  </div>
                </div>

                {/* 历史波动率 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">Historical Volatility</div>
                    <Switch checked={factorSettings.volatility.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, volatility: { ...s.volatility, enabled: checked } }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-500">周期</div>
                      <InputNumber min={5} max={50} value={factorSettings.volatility.period} onChange={(v) => setFactorSettings(s => ({ ...s, volatility: { ...s.volatility, period: Number(v || 20) } }))} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">权重 {factorSettings.volatility.weight}</div>
                      <Slider min={0} max={3} step={0.1} value={factorSettings.volatility.weight} onChange={(v) => setFactorSettings(s => ({ ...s, volatility: { ...s.volatility, weight: Number(v) } }))} />
                    </div>
                  </div>
                </div>
              </div>

              <Divider className="my-4" />

              {/* 动量指标 */}
              <div className="space-y-3">
                <div className="font-medium text-orange-600">动量指标</div>
                
                {/* Momentum */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">Momentum</div>
                    <Switch checked={factorSettings.momentum.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, momentum: { ...s.momentum, enabled: checked } }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-500">周期</div>
                      <InputNumber min={5} max={50} value={factorSettings.momentum.period} onChange={(v) => setFactorSettings(s => ({ ...s, momentum: { ...s.momentum, period: Number(v || 10) } }))} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">权重 {factorSettings.momentum.weight}</div>
                      <Slider min={0} max={3} step={0.1} value={factorSettings.momentum.weight} onChange={(v) => setFactorSettings(s => ({ ...s, momentum: { ...s.momentum, weight: Number(v) } }))} />
                    </div>
                  </div>
                </div>

                {/* ROC */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">ROC (Rate of Change)</div>
                    <Switch checked={factorSettings.roc.enabled} onChange={(checked) => setFactorSettings(s => ({ ...s, roc: { ...s.roc, enabled: checked } }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-500">周期</div>
                      <InputNumber min={5} max={50} value={factorSettings.roc.period} onChange={(v) => setFactorSettings(s => ({ ...s, roc: { ...s.roc, period: Number(v || 12) } }))} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">权重 {factorSettings.roc.weight}</div>
                      <Slider min={0} max={3} step={0.1} value={factorSettings.roc.weight} onChange={(v) => setFactorSettings(s => ({ ...s, roc: { ...s.roc, weight: Number(v) } }))} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex justify-end">
                <Button type="primary" onClick={handleApplyFactors}>应用设置</Button>
              </div>
            </div>

            {/* AI策略建议 */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">AI策略建议</h3>
                <div className="flex items-center gap-2">
                  <Tag color={trend === 'bullish' ? 'green' : trend === 'bearish' ? 'red' : 'default'}>
                    {trend === 'bullish' ? '看多' : trend === 'bearish' ? '看空' : '中性'}
                  </Tag>
                </div>
              </div>
              <div className="space-y-4">
                {getStrategies().map((strategy) => (
                  <div key={strategy.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-medium text-gray-900">{strategy.title}</h4>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        strategy.confidence >= 80 ? 'bg-green-100 text-green-800' :
                        strategy.confidence >= 60 ? 'bg-yellow-100 text-yellow-800' :
                        'bg-red-100 text-red-800'
                      }`}>
                        {strategy.confidence}% 置信度
                      </span>
                    </div>
                    
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600">时间框架:</span>
                        <span className="font-medium">{strategy.timeframe}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">方向:</span>
                        <span className={`font-medium ${
                          strategy.direction === 'bullish' ? 'text-green-600' :
                          strategy.direction === 'bearish' ? 'text-red-600' :
                          'text-gray-600'
                        }`}>
                          {strategy.direction === 'bullish' ? '看涨' :
                           strategy.direction === 'bearish' ? '看跌' : '震荡'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">入场:</span>
                        <span className="font-medium">{strategy.entry}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">目标:</span>
                        <span className="font-medium text-green-600">{strategy.target}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">止损:</span>
                        <span className="font-medium text-red-600">{strategy.stopLoss}</span>
                      </div>
                    </div>
                    
                    <p className="text-sm text-gray-600 mt-3 p-3 bg-gray-50 rounded">
                      {strategy.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}