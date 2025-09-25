# 交易因子系统改进计划

## 🎯 目标
构建更加有效、稳健的多因子预测系统，提高预测准确性和实用性。

## 📊 当前问题总结

### 1. 技术指标问题
- RSI: 线性归一化过于简化，缺乏动态阈值
- MACD: 滞后性强，归一化方法有问题
- 布林带: 仅考虑位置，忽略带宽变化
- 移动平均: 固定周期，缺乏自适应性

### 2. 系统性问题
- 等权重组合过于简化
- 缺乏因子相关性分析
- 无动态权重调整机制
- 缺失关键因子类别

## 🔧 改进方案

### Phase 1: 优化现有因子 (高优先级)

#### 1.1 RSI 改进
```typescript
// 当前问题代码
const rsiSignal = Math.max(-1, Math.min(1, (rsi - 50) / 50));

// 改进方案
const calculateAdvancedRSI = (closes: number[], period: number = 14) => {
  const rsiArr = TI.RSI.calculate({ period, values: closes });
  const rsi = rsiArr[rsiArr.length - 1] || 50;
  
  // 动态阈值：基于历史RSI分布
  const recentRSI = rsiArr.slice(-50); // 最近50个RSI值
  const rsiMean = recentRSI.reduce((a, b) => a + b, 0) / recentRSI.length;
  const rsiStd = Math.sqrt(recentRSI.reduce((sum, val) => sum + Math.pow(val - rsiMean, 2), 0) / recentRSI.length);
  
  // 标准化信号
  const normalizedRSI = (rsi - rsiMean) / (rsiStd * 2);
  return Math.max(-1, Math.min(1, normalizedRSI));
};
```

#### 1.2 MACD 改进
```typescript
// 改进的MACD信号
const calculateAdvancedMACD = (closes: number[], fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) => {
  const macdArr = TI.MACD.calculate({ fastPeriod, slowPeriod, signalPeriod, values: closes });
  const last = macdArr[macdArr.length - 1];
  
  if (!last) return 0;
  
  // 1. 直方图信号
  const histogramSignal = last.histogram || 0;
  
  // 2. MACD线与信号线交叉
  const crossSignal = (last.MACD || 0) - (last.signal || 0);
  
  // 3. 动态归一化
  const recentHistograms = macdArr.slice(-20).map(x => x.histogram || 0);
  const histStd = Math.sqrt(recentHistograms.reduce((sum, val) => sum + Math.pow(val, 2), 0) / recentHistograms.length);
  
  const normalizedHist = histogramSignal / (histStd * 2);
  const normalizedCross = crossSignal / (histStd * 2);
  
  return Math.max(-1, Math.min(1, (normalizedHist + normalizedCross) / 2));
};
```

#### 1.3 布林带改进
```typescript
// 改进的布林带信号
const calculateAdvancedBollinger = (closes: number[], period = 20, stdDev = 2) => {
  const bbArr = TI.BollingerBands.calculate({ period, values: closes, stdDev });
  const last = bbArr[bbArr.length - 1];
  
  if (!last) return 0;
  
  const currentPrice = closes[closes.length - 1];
  const bandWidth = last.upper - last.lower;
  const middle = last.middle;
  
  // 1. 价格位置信号
  const positionSignal = (currentPrice - middle) / (bandWidth / 2);
  
  // 2. 带宽变化信号（波动率）
  const recentBands = bbArr.slice(-10);
  const avgBandWidth = recentBands.reduce((sum, bb) => sum + (bb.upper - bb.lower), 0) / recentBands.length;
  const bandWidthRatio = bandWidth / avgBandWidth;
  
  // 3. 综合信号
  const volatilityAdjustment = bandWidthRatio > 1.2 ? 0.8 : bandWidthRatio < 0.8 ? 1.2 : 1.0;
  
  return Math.max(-1, Math.min(1, positionSignal * volatilityAdjustment));
};
```

### Phase 2: 新增关键因子 (高优先级)

#### 2.1 成交量指标
```typescript
// OBV (能量潮)
const calculateOBV = (closes: number[], volumes: number[]) => {
  const obvArr = TI.OBV.calculate({ close: closes, volume: volumes });
  const recentOBV = obvArr.slice(-20);
  const obvTrend = (obvArr[obvArr.length - 1] - obvArr[obvArr.length - 10]) / obvArr[obvArr.length - 10];
  return Math.max(-1, Math.min(1, obvTrend * 10));
};

// 成交量比率
const calculateVolumeRatio = (volumes: number[], period = 20) => {
  const currentVolume = volumes[volumes.length - 1];
  const avgVolume = volumes.slice(-period).reduce((a, b) => a + b, 0) / period;
  const volumeRatio = currentVolume / avgVolume;
  
  // 异常成交量信号
  if (volumeRatio > 2) return 1;      // 放量上涨
  if (volumeRatio < 0.5) return -0.5; // 缩量
  return (volumeRatio - 1) * 2;       // 正常范围内的变化
};
```

#### 2.2 波动率指标
```typescript
// ATR (真实波动幅度)
const calculateATRSignal = (highs: number[], lows: number[], closes: number[], period = 14) => {
  const atrArr = TI.ATR.calculate({ period, high: highs, low: lows, close: closes });
  const currentATR = atrArr[atrArr.length - 1];
  const avgATR = atrArr.slice(-20).reduce((a, b) => a + b, 0) / 20;
  
  const atrRatio = currentATR / avgATR;
  
  // 波动率信号：高波动率 = 趋势可能反转，低波动率 = 可能突破
  if (atrRatio > 1.5) return -0.3;    // 高波动率，谨慎
  if (atrRatio < 0.7) return 0.2;     // 低波动率，可能突破
  return 0;
};

// 历史波动率
const calculateHistoricalVolatility = (closes: number[], period = 20) => {
  const returns = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push(Math.log(closes[i] / closes[i - 1]));
  }
  
  const recentReturns = returns.slice(-period);
  const mean = recentReturns.reduce((a, b) => a + b, 0) / recentReturns.length;
  const variance = recentReturns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / recentReturns.length;
  const volatility = Math.sqrt(variance * 252); // 年化波动率
  
  // 波动率信号
  if (volatility > 0.6) return -0.4;  // 高波动率
  if (volatility < 0.2) return 0.3;   // 低波动率
  return 0;
};
```

#### 2.3 动量指标
```typescript
// 威廉指标
const calculateWilliamsR = (highs: number[], lows: number[], closes: number[], period = 14) => {
  const wrArr = TI.WilliamsR.calculate({ period, high: highs, low: lows, close: closes });
  const wr = wrArr[wrArr.length - 1];
  
  // 威廉指标信号转换
  return Math.max(-1, Math.min(1, (wr + 50) / 50));
};

// CCI (商品通道指数)
const calculateCCI = (highs: number[], lows: number[], closes: number[], period = 20) => {
  const cciArr = TI.CCI.calculate({ period, high: highs, low: lows, close: closes });
  const cci = cciArr[cciArr.length - 1];
  
  // CCI信号归一化
  return Math.max(-1, Math.min(1, cci / 200));
};
```

### Phase 3: 智能权重系统 (中优先级)

#### 3.1 动态权重计算
```typescript
interface FactorPerformance {
  accuracy: number;      // 历史准确率
  stability: number;     // 信号稳定性
  correlation: number;   // 与其他因子的相关性
  marketRegime: string;  // 适用的市场环境
}

const calculateDynamicWeights = (
  factorPerformances: Record<string, FactorPerformance>,
  currentMarketRegime: string
) => {
  const weights: Record<string, number> = {};
  
  Object.entries(factorPerformances).forEach(([factor, perf]) => {
    let weight = perf.accuracy * 0.4 + perf.stability * 0.3;
    
    // 市场环境适应性调整
    if (perf.marketRegime === currentMarketRegime) {
      weight *= 1.3;
    }
    
    // 相关性惩罚
    weight *= (1 - perf.correlation * 0.2);
    
    weights[factor] = Math.max(0.1, Math.min(2.0, weight));
  });
  
  return weights;
};
```

#### 3.2 市场环境识别
```typescript
const identifyMarketRegime = (closes: number[], volumes: number[]) => {
  const returns = closes.slice(1).map((price, i) => (price - closes[i]) / closes[i]);
  const recentReturns = returns.slice(-20);
  
  const volatility = Math.sqrt(recentReturns.reduce((sum, ret) => sum + ret * ret, 0) / recentReturns.length);
  const trend = recentReturns.reduce((sum, ret) => sum + ret, 0) / recentReturns.length;
  const avgVolume = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const currentVolume = volumes[volumes.length - 1];
  
  if (Math.abs(trend) < 0.001 && volatility < 0.02) return 'sideways';
  if (trend > 0.002 && currentVolume > avgVolume * 1.2) return 'bullish_trending';
  if (trend < -0.002 && currentVolume > avgVolume * 1.2) return 'bearish_trending';
  if (volatility > 0.05) return 'high_volatility';
  
  return 'neutral';
};
```

## 🚀 实施计划

### 第一阶段 (1-2周)
1. 优化现有RSI、MACD、布林带算法
2. 添加成交量指标 (OBV、成交量比率)
3. 实现基础的动态权重系统

### 第二阶段 (2-3周)
1. 添加波动率指标 (ATR、历史波动率)
2. 添加动量指标 (威廉指标、CCI)
3. 实现市场环境识别

### 第三阶段 (3-4周)
1. 完善智能权重系统
2. 添加因子有效性回测
3. 实现自适应参数优化

## 📈 预期效果

### 量化指标
- 预测准确率提升: 60% → 75%+
- 信号稳定性提升: 40%+
- 假信号减少: 50%+

### 功能改进
- 多市场环境适应性
- 实时权重调整
- 因子有效性监控
- 参数自动优化

## 🔍 验证方法

1. **历史回测**: 使用过去1年数据验证改进效果
2. **A/B测试**: 新旧系统并行运行对比
3. **实时监控**: 跟踪预测准确率和收益指标
4. **用户反馈**: 收集实际使用体验

---

*注：此计划需要根据实际开发进度和测试结果进行调整*