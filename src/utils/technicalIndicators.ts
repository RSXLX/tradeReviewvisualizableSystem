// 技术指标计算工具类
export interface KlineData {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface KDJResult {
  k: number;
  d: number;
  j: number;
  signal: 'golden_cross' | 'death_cross' | 'neutral';
  strength: number; // 信号强度 0-100
}

export interface BOLLResult {
  upper: number;
  middle: number;
  lower: number;
  signal: 'breakout_upper' | 'breakout_lower' | 'squeeze' | 'neutral';
  bandwidth: number; // 带宽百分比
  position: number; // 价格在布林带中的位置 0-100
}

export interface MACDResult {
  macd: number;
  signal: number;
  histogram: number;
  signal_type: 'golden_cross' | 'death_cross' | 'divergence_bullish' | 'divergence_bearish' | 'neutral';
  strength: number; // 信号强度
}

export interface SignalAnalysis {
  timestamp: number;
  price: number;
  kdj: KDJResult;
  boll: BOLLResult;
  macd: MACDResult;
  overallSignal: 'strong_buy' | 'buy' | 'neutral' | 'sell' | 'strong_sell';
  confidence: number; // 信号置信度 0-100
}

/**
 * 计算KDJ指标
 * @param data K线数据数组
 * @param period KDJ周期，默认9
 * @param smoothK K值平滑周期，默认3
 * @param smoothD D值平滑周期，默认3
 */
export function calculateKDJ(
  data: KlineData[], 
  period: number = 9, 
  smoothK: number = 3, 
  smoothD: number = 3
): KDJResult[] {
  if (data.length < period) return [];
  
  const results: KDJResult[] = [];
  const rsvValues: number[] = [];
  const kValues: number[] = [];
  const dValues: number[] = [];
  
  for (let i = period - 1; i < data.length; i++) {
    // 计算RSV
    const slice = data.slice(i - period + 1, i + 1);
    const highest = Math.max(...slice.map(d => d.high));
    const lowest = Math.min(...slice.map(d => d.low));
    const current = data[i].close;
    
    const rsv = lowest === highest ? 50 : ((current - lowest) / (highest - lowest)) * 100;
    rsvValues.push(rsv);
    
    // 计算K值 (RSV的smoothK周期移动平均)
    if (kValues.length === 0) {
      kValues.push(rsv); // 第一个K值等于RSV
    } else {
      const prevK = kValues[kValues.length - 1];
      const k = (prevK * (smoothK - 1) + rsv) / smoothK;
      kValues.push(k);
    }
    
    // 计算D值 (K值的smoothD周期移动平均)
    if (dValues.length === 0) {
      dValues.push(kValues[kValues.length - 1]); // 第一个D值等于K值
    } else {
      const prevD = dValues[dValues.length - 1];
      const currentK = kValues[kValues.length - 1];
      const d = (prevD * (smoothD - 1) + currentK) / smoothD;
      dValues.push(d);
    }
    
    const k = kValues[kValues.length - 1];
    const d = dValues[dValues.length - 1];
    const j = 3 * k - 2 * d;
    
    // 判断金叉死叉信号
    let signal: 'golden_cross' | 'death_cross' | 'neutral' = 'neutral';
    let strength = 0;
    
    if (results.length > 0) {
      const prevK = results[results.length - 1].k;
      const prevD = results[results.length - 1].d;
      
      // 金叉：K线从下方穿越D线
      if (prevK <= prevD && k > d && k < 80 && d < 80) {
        signal = 'golden_cross';
        strength = Math.min(100, (80 - Math.max(k, d)) * 2); // 越在低位强度越高
      }
      // 死叉：K线从上方穿越D线
      else if (prevK >= prevD && k < d && k > 20 && d > 20) {
        signal = 'death_cross';
        strength = Math.min(100, (Math.min(k, d) - 20) * 2); // 越在高位强度越高
      }
    }
    
    results.push({ k, d, j, signal, strength });
  }
  
  return results;
}

/**
 * 计算布林带指标
 * @param data K线数据数组
 * @param period 周期，默认20
 * @param multiplier 标准差倍数，默认2
 */
export function calculateBOLL(
  data: KlineData[], 
  period: number = 20, 
  multiplier: number = 2
): BOLLResult[] {
  if (data.length < period) return [];
  
  const results: BOLLResult[] = [];
  
  for (let i = period - 1; i < data.length; i++) {
    const slice = data.slice(i - period + 1, i + 1);
    const closes = slice.map(d => d.close);
    
    // 计算中轨（移动平均线）
    const middle = closes.reduce((sum, close) => sum + close, 0) / period;
    
    // 计算标准差
    const variance = closes.reduce((sum, close) => sum + Math.pow(close - middle, 2), 0) / period;
    const stdDev = Math.sqrt(variance);
    
    // 计算上轨和下轨
    const upper = middle + multiplier * stdDev;
    const lower = middle - multiplier * stdDev;
    
    const current = data[i].close;
    const prevClose = i > 0 ? data[i - 1].close : current;
    
    // 计算带宽百分比
    const bandwidth = ((upper - lower) / middle) * 100;
    
    // 计算价格在布林带中的位置
    const position = ((current - lower) / (upper - lower)) * 100;
    
    // 判断信号
    let signal: 'breakout_upper' | 'breakout_lower' | 'squeeze' | 'neutral' = 'neutral';
    
    // 上轨突破
    if (current > upper && prevClose <= upper) {
      signal = 'breakout_upper';
    }
    // 下轨突破
    else if (current < lower && prevClose >= lower) {
      signal = 'breakout_lower';
    }
    // 布林带收缩（带宽小于历史平均值的70%）
    else if (bandwidth < 4) { // 经验值，可根据具体品种调整
      signal = 'squeeze';
    }
    
    results.push({ upper, middle, lower, signal, bandwidth, position });
  }
  
  return results;
}

/**
 * 计算MACD指标
 * @param data K线数据数组
 * @param fastPeriod 快线周期，默认12
 * @param slowPeriod 慢线周期，默认26
 * @param signalPeriod 信号线周期，默认9
 */
export function calculateMACD(
  data: KlineData[], 
  fastPeriod: number = 12, 
  slowPeriod: number = 26, 
  signalPeriod: number = 9
): MACDResult[] {
  if (data.length < slowPeriod) return [];
  
  const closes = data.map(d => d.close);
  
  // 计算EMA
  const calculateEMA = (prices: number[], period: number): number[] => {
    const ema: number[] = [];
    const multiplier = 2 / (period + 1);
    
    // 第一个EMA值使用SMA
    let sum = 0;
    for (let i = 0; i < period && i < prices.length; i++) {
      sum += prices[i];
    }
    ema[period - 1] = sum / period;
    
    // 后续EMA值
    for (let i = period; i < prices.length; i++) {
      ema[i] = (prices[i] - ema[i - 1]) * multiplier + ema[i - 1];
    }
    
    return ema;
  };
  
  const fastEMA = calculateEMA(closes, fastPeriod);
  const slowEMA = calculateEMA(closes, slowPeriod);
  
  // 计算MACD线
  const macdLine: number[] = [];
  for (let i = slowPeriod - 1; i < closes.length; i++) {
    macdLine.push(fastEMA[i] - slowEMA[i]);
  }
  
  // 计算信号线（MACD的EMA）
  const signalLine = calculateEMA(macdLine, signalPeriod);
  
  const results: MACDResult[] = [];
  
  for (let i = signalPeriod - 1; i < macdLine.length; i++) {
    const macd = macdLine[i];
    const signal = signalLine[i];
    const histogram = macd - signal;
    
    let signal_type: 'golden_cross' | 'death_cross' | 'divergence_bullish' | 'divergence_bearish' | 'neutral' = 'neutral';
    let strength = 0;
    
    if (i > 0) {
      const prevMACD = macdLine[i - 1];
      const prevSignal = signalLine[i - 1];
      const prevHistogram = prevMACD - prevSignal;
      
      // 金叉：MACD从下方穿越信号线
      if (prevMACD <= prevSignal && macd > signal) {
        signal_type = 'golden_cross';
        strength = Math.min(100, Math.abs(histogram) * 10); // 柱状图绝对值越大强度越高
      }
      // 死叉：MACD从上方穿越信号线
      else if (prevMACD >= prevSignal && macd < signal) {
        signal_type = 'death_cross';
        strength = Math.min(100, Math.abs(histogram) * 10);
      }
      // 底背离：价格创新低，MACD不创新低
      else if (histogram > 0 && prevHistogram < 0 && macd < 0) {
        signal_type = 'divergence_bullish';
        strength = 60;
      }
      // 顶背离：价格创新高，MACD不创新高
      else if (histogram < 0 && prevHistogram > 0 && macd > 0) {
        signal_type = 'divergence_bearish';
        strength = 60;
      }
    }
    
    results.push({ macd, signal, histogram, signal_type, strength });
  }
  
  return results;
}

/**
 * 综合分析多个技术指标，生成交易信号
 * @param data K线数据
 * @param kdjPeriod KDJ周期
 * @param bollPeriod 布林带周期
 * @param macdFast MACD快线周期
 * @param macdSlow MACD慢线周期
 * @param macdSignal MACD信号线周期
 */
export function analyzeSignals(
  data: KlineData[],
  kdjPeriod: number = 9,
  bollPeriod: number = 20,
  macdFast: number = 12,
  macdSlow: number = 26,
  macdSignal: number = 9
): SignalAnalysis[] {
  const kdjResults = calculateKDJ(data, kdjPeriod);
  const bollResults = calculateBOLL(data, bollPeriod);
  const macdResults = calculateMACD(data, macdFast, macdSlow, macdSignal);
  
  const results: SignalAnalysis[] = [];
  
  // 找到所有指标都有数据的起始点
  const startIndex = Math.max(
    data.length - kdjResults.length,
    data.length - bollResults.length,
    data.length - macdResults.length
  );
  
  for (let i = startIndex; i < data.length; i++) {
    const kdjIndex = i - (data.length - kdjResults.length);
    const bollIndex = i - (data.length - bollResults.length);
    const macdIndex = i - (data.length - macdResults.length);
    
    if (kdjIndex >= 0 && bollIndex >= 0 && macdIndex >= 0) {
      const kdj = kdjResults[kdjIndex];
      const boll = bollResults[bollIndex];
      const macd = macdResults[macdIndex];
      
      // 计算综合信号
      let buySignals = 0;
      let sellSignals = 0;
      let totalStrength = 0;
      
      // KDJ信号权重
      if (kdj.signal === 'golden_cross') {
        buySignals++;
        totalStrength += kdj.strength * 0.3;
      } else if (kdj.signal === 'death_cross') {
        sellSignals++;
        totalStrength += kdj.strength * 0.3;
      }
      
      // 布林带信号权重
      if (boll.signal === 'breakout_lower') {
        buySignals++;
        totalStrength += 40 * 0.25; // 布林带下轨突破买入信号
      } else if (boll.signal === 'breakout_upper') {
        sellSignals++;
        totalStrength += 40 * 0.25; // 布林带上轨突破卖出信号
      }
      
      // MACD信号权重
      if (macd.signal_type === 'golden_cross' || macd.signal_type === 'divergence_bullish') {
        buySignals++;
        totalStrength += macd.strength * 0.35;
      } else if (macd.signal_type === 'death_cross' || macd.signal_type === 'divergence_bearish') {
        sellSignals++;
        totalStrength += macd.strength * 0.35;
      }
      
      // 确定综合信号
      let overallSignal: 'strong_buy' | 'buy' | 'neutral' | 'sell' | 'strong_sell' = 'neutral';
      let confidence = 0;
      
      if (buySignals >= 2) {
        overallSignal = buySignals === 3 ? 'strong_buy' : 'buy';
        confidence = Math.min(100, totalStrength);
      } else if (sellSignals >= 2) {
        overallSignal = sellSignals === 3 ? 'strong_sell' : 'sell';
        confidence = Math.min(100, totalStrength);
      } else if (buySignals === 1 && sellSignals === 0) {
        overallSignal = 'buy';
        confidence = Math.min(60, totalStrength);
      } else if (sellSignals === 1 && buySignals === 0) {
        overallSignal = 'sell';
        confidence = Math.min(60, totalStrength);
      }
      
      results.push({
        timestamp: data[i].timestamp,
        price: data[i].close,
        kdj,
        boll,
        macd,
        overallSignal,
        confidence
      });
    }
  }
  
  return results;
}

/**
 * 检查交易是否符合策略
 * @param tradeType 交易类型 'buy' | 'sell'
 * @param tradeTime 交易时间戳
 * @param signals 信号分析结果
 * @param tolerance 时间容忍度（毫秒），默认5分钟
 */
export function checkTradeCompliance(
  tradeType: 'buy' | 'sell',
  tradeTime: number,
  signals: SignalAnalysis[],
  tolerance: number = 5 * 60 * 1000
): {
  compliant: boolean;
  confidence: number;
  reasons: string[];
  nearestSignal?: SignalAnalysis;
} {
  // 找到最接近交易时间的信号
  let nearestSignal: SignalAnalysis | undefined;
  let minTimeDiff = Infinity;
  
  for (const signal of signals) {
    const timeDiff = Math.abs(signal.timestamp - tradeTime);
    if (timeDiff < minTimeDiff) {
      minTimeDiff = timeDiff;
      nearestSignal = signal;
    }
  }
  
  if (!nearestSignal || minTimeDiff > tolerance) {
    return {
      compliant: false,
      confidence: 0,
      reasons: ['交易时间点附近没有找到相应的技术信号'],
    };
  }
  
  const reasons: string[] = [];
  let compliant = false;
  let confidence = nearestSignal.confidence;
  
  // 检查交易方向是否与信号一致
  if (tradeType === 'buy') {
    if (nearestSignal.overallSignal === 'buy' || nearestSignal.overallSignal === 'strong_buy') {
      compliant = true;
      reasons.push('交易方向与技术信号一致');
    } else {
      reasons.push('买入交易但技术信号不支持');
      confidence = 0;
    }
  } else {
    if (nearestSignal.overallSignal === 'sell' || nearestSignal.overallSignal === 'strong_sell') {
      compliant = true;
      reasons.push('交易方向与技术信号一致');
    } else {
      reasons.push('卖出交易但技术信号不支持');
      confidence = 0;
    }
  }
  
  // 详细分析各个指标
  const { kdj, boll, macd } = nearestSignal;
  
  if (tradeType === 'buy') {
    if (kdj.signal === 'golden_cross') reasons.push('KDJ金叉支持买入');
    if (boll.signal === 'breakout_lower') reasons.push('布林带下轨突破支持买入');
    if (macd.signal_type === 'golden_cross') reasons.push('MACD金叉支持买入');
  } else {
    if (kdj.signal === 'death_cross') reasons.push('KDJ死叉支持卖出');
    if (boll.signal === 'breakout_upper') reasons.push('布林带上轨突破支持卖出');
    if (macd.signal_type === 'death_cross') reasons.push('MACD死叉支持卖出');
  }
  
  return {
    compliant,
    confidence,
    reasons,
    nearestSignal
  };
}