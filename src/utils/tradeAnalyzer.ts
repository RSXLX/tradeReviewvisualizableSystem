import { KlineData, SignalAnalysis, analyzeSignals, checkTradeCompliance } from './technicalIndicators';

// 交易记录接口
export interface TradeRecord {
  id: string;
  timestamp: number;
  symbol: string;
  type: 'buy' | 'sell';
  price: number;
  quantity: number;
  pnl?: number;
  entryPrice?: number;
  exitPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
}

// 策略符合度分析结果
export interface StrategyComplianceResult {
  tradeId: string;
  timestamp: number;
  symbol: string;
  tradeType: 'buy' | 'sell';
  price: number;
  
  // 策略符合度
  compliance: {
    overall: number; // 总体符合度 0-100
    kdj: boolean;
    boll: boolean;
    macd: boolean;
    confidence: number; // 信号置信度
  };
  
  // 技术分析
  technicalAnalysis: {
    trendAlignment: boolean; // 趋势一致性
    volatilityLevel: 'low' | 'medium' | 'high';
    noiseLevel: number; // 噪声水平 0-100
    signalStrength: number; // 信号强度
    timeframeConsistency: boolean; // 多时间框架一致性
  };
  
  // 风险评估
  riskAssessment: {
    riskLevel: 'low' | 'medium' | 'high';
    riskFactors: string[];
    recommendations: string[];
  };
  
  // 详细信号信息
  signalDetails: SignalAnalysis;
}

// 多时间级别分析结果
export interface MultiTimeframeAnalysis {
  timeframe: string; // '1m', '5m', '15m', '1h', '4h', '1d'
  signals: SignalAnalysis[];
  trendDirection: 'bullish' | 'bearish' | 'neutral';
  strength: number; // 趋势强度 0-100
  noiseLevel: number; // 噪声水平
}

// 交易复盘报告
export interface TradeReviewReport {
  summary: {
    totalTrades: number;
    compliantTrades: number;
    complianceRate: number;
    avgPnL: number;
    winRate: number;
    avgNoiseLevel: number;
  };
  
  strategyAnalysis: {
    kdjEffectiveness: number;
    bollEffectiveness: number;
    macdEffectiveness: number;
    bestTimeframe: string;
    worstTimeframe: string;
  };
  
  recommendations: {
    strategicImprovements: string[];
    riskManagement: string[];
    technicalOptimizations: string[];
  };
  
  detailedResults: StrategyComplianceResult[];
}

export class TradeAnalyzer {
  private klineData: Map<string, KlineData[]> = new Map();
  private multiTimeframeData: Map<string, Map<string, KlineData[]>> = new Map();
  
  /**
   * 设置K线数据
   */
  setKlineData(symbol: string, data: KlineData[], timeframe: string = '1h') {
    if (!this.multiTimeframeData.has(symbol)) {
      this.multiTimeframeData.set(symbol, new Map());
    }
    this.multiTimeframeData.get(symbol)!.set(timeframe, data);
    
    // 默认使用1小时数据作为主要分析时间框架
    if (timeframe === '1h') {
      this.klineData.set(symbol, data);
    }
  }
  
  /**
   * 分析单笔交易的策略符合度
   */
  analyzeTradeCompliance(trade: TradeRecord): StrategyComplianceResult {
    const klineData = this.klineData.get(trade.symbol);
    if (!klineData) {
      throw new Error(`没有找到 ${trade.symbol} 的K线数据`);
    }
    
    // 分析技术信号
    const signals = analyzeSignals(klineData);
    
    // 检查交易符合度
    const complianceCheck = checkTradeCompliance(
      trade.type,
      trade.timestamp,
      signals,
      5 * 60 * 1000 // 5分钟容忍度
    );
    
    const nearestSignal = complianceCheck.nearestSignal;
    
    // 如果没有找到合适的信号，返回默认结果
    if (!nearestSignal) {
      return {
        tradeId: trade.id,
        timestamp: trade.timestamp,
        symbol: trade.symbol,
        tradeType: trade.type,
        price: trade.price,
        compliance: {
          overall: 0,
          kdj: false,
          boll: false,
          macd: false,
          confidence: 0
        },
        technicalAnalysis: {
          trendAlignment: false,
          volatilityLevel: 'medium' as const,
          noiseLevel: 100,
          signalStrength: 0,
          timeframeConsistency: false
        },
        riskAssessment: {
          riskLevel: 'high' as const,
          riskFactors: ['缺乏技术信号支持'],
          recommendations: ['等待明确的技术信号再进行交易']
        },
        signalDetails: undefined
      };
    }
    
    // 计算各指标符合度
    const kdjCompliant = this.checkKDJCompliance(trade.type, nearestSignal);
    const bollCompliant = this.checkBOLLCompliance(trade.type, nearestSignal);
    const macdCompliant = this.checkMACDCompliance(trade.type, nearestSignal);
    
    // 计算总体符合度
    const complianceScore = [kdjCompliant, bollCompliant, macdCompliant]
      .filter(Boolean).length / 3 * 100;
    
    // 技术分析
    const technicalAnalysis = this.analyzeTechnicalFactors(nearestSignal, klineData);
    
    // 风险评估
    const riskAssessment = this.assessRisk(trade, nearestSignal, technicalAnalysis);
    
    return {
      tradeId: trade.id,
      timestamp: trade.timestamp,
      symbol: trade.symbol,
      tradeType: trade.type,
      price: trade.price,
      compliance: {
        overall: complianceScore,
        kdj: kdjCompliant,
        boll: bollCompliant,
        macd: macdCompliant,
        confidence: complianceCheck.confidence
      },
      technicalAnalysis,
      riskAssessment,
      signalDetails: nearestSignal
    };
  }
  
  /**
   * 检查KDJ策略符合度
   */
  private checkKDJCompliance(tradeType: 'buy' | 'sell', signal: SignalAnalysis): boolean {
    const { kdj } = signal;
    
    if (tradeType === 'buy') {
      // 买入：KDJ金叉且在超卖区域（K、D < 80）
      return kdj.signal === 'golden_cross' && kdj.k < 80 && kdj.d < 80;
    } else {
      // 卖出：KDJ死叉且在超买区域（K、D > 20）
      return kdj.signal === 'death_cross' && kdj.k > 20 && kdj.d > 20;
    }
  }
  
  /**
   * 检查布林带策略符合度
   */
  private checkBOLLCompliance(tradeType: 'buy' | 'sell', signal: SignalAnalysis): boolean {
    const { boll } = signal;
    
    if (tradeType === 'buy') {
      // 买入：价格触及或跌破下轨后反弹
      return boll.signal === 'breakout_lower' || boll.position < 20;
    } else {
      // 卖出：价格触及或突破上轨
      return boll.signal === 'breakout_upper' || boll.position > 80;
    }
  }
  
  /**
   * 检查MACD策略符合度
   */
  private checkMACDCompliance(tradeType: 'buy' | 'sell', signal: SignalAnalysis): boolean {
    const { macd } = signal;
    
    if (tradeType === 'buy') {
      // 买入：MACD金叉或底背离
      return macd.signal_type === 'golden_cross' || macd.signal_type === 'divergence_bullish';
    } else {
      // 卖出：MACD死叉或顶背离
      return macd.signal_type === 'death_cross' || macd.signal_type === 'divergence_bearish';
    }
  }
  
  /**
   * 分析技术因素
   */
  private analyzeTechnicalFactors(signal: SignalAnalysis, klineData: KlineData[]) {
    const { kdj, boll, macd } = signal;
    
    // 趋势一致性：多个指标方向一致
    const bullishSignals = [
      kdj.signal === 'golden_cross',
      boll.position < 30,
      macd.signal_type === 'golden_cross' || macd.signal_type === 'divergence_bullish'
    ].filter(Boolean).length;
    
    const bearishSignals = [
      kdj.signal === 'death_cross',
      boll.position > 70,
      macd.signal_type === 'death_cross' || macd.signal_type === 'divergence_bearish'
    ].filter(Boolean).length;
    
    const trendAlignment = Math.max(bullishSignals, bearishSignals) >= 2;
    
    // 波动率水平
    const volatilityLevel: 'low' | 'medium' | 'high' = boll.bandwidth > 8 ? 'high' : 
                           boll.bandwidth > 4 ? 'medium' : 'low';
    
    // 噪声水平计算
    const noiseLevel = this.calculateNoiseLevel(kdj, boll, macd);
    
    // 信号强度
    const signalStrength = (kdj.strength + macd.strength) / 2;
    
    // 多时间框架一致性
    const timeframeConsistency = this.checkTimeframeConsistency(signal);
    
    return {
      trendAlignment,
      volatilityLevel,
      noiseLevel,
      signalStrength,
      timeframeConsistency
    };
  }
  
  /**
   * 计算噪声水平
   */
  private calculateNoiseLevel(kdj: any, boll: any, macd: any): number {
    let noiseScore = 0;
    
    // KDJ噪声：J值波动过大
    if (Math.abs(kdj.j) > 100) noiseScore += 30;
    else if (Math.abs(kdj.j - 50) > 40) noiseScore += 20;
    
    // 布林带噪声：带宽过窄或价格在中轨附近震荡
    if (boll.bandwidth < 2) noiseScore += 25; // 带宽过窄
    if (boll.position > 40 && boll.position < 60) noiseScore += 15; // 中轨震荡
    
    // MACD噪声：柱状图频繁变化
    if (Math.abs(macd.histogram) < Math.abs(macd.macd) * 0.1) noiseScore += 20;
    
    return Math.min(100, noiseScore);
  }
  
  /**
   * 检查多时间框架一致性
   */
  private checkTimeframeConsistency(signal: SignalAnalysis): boolean {
    // 这里可以实现多时间框架分析
    // 暂时返回基于单一信号强度的判断
    return signal.confidence > 60;
  }
  
  /**
   * 风险评估
   */
  private assessRisk(trade: TradeRecord, signal: SignalAnalysis, technical: any) {
    const riskFactors: string[] = [];
    let riskLevel: 'low' | 'medium' | 'high' = 'low';
    const recommendations: string[] = [];
    
    // 基于技术分析的风险因素
    if (!technical.trendAlignment) {
      riskFactors.push('多个技术指标方向不一致');
      riskLevel = 'medium';
    }
    
    if (technical.volatilityLevel === 'high') {
      riskFactors.push('市场波动率过高');
      riskLevel = 'high';
      recommendations.push('考虑减少仓位或设置更严格的止损');
    }
    
    if (technical.noiseLevel > 60) {
      riskFactors.push('市场噪声较大，信号可靠性降低');
      riskLevel = 'medium';
      recommendations.push('等待更清晰的信号或使用更长时间框架确认');
    }
    
    if (signal.confidence < 50) {
      riskFactors.push('技术信号置信度较低');
      riskLevel = 'high';
      recommendations.push('避免在低置信度信号时进行交易');
    }
    
    // 基于交易本身的风险因素
    if (!trade.stopLoss) {
      riskFactors.push('未设置止损');
      recommendations.push('建议为每笔交易设置合理的止损位');
    }
    
    if (trade.pnl && trade.pnl < 0) {
      const lossRatio = Math.abs(trade.pnl) / (trade.price * trade.quantity);
      if (lossRatio > 0.05) {
        riskFactors.push('单笔亏损超过5%');
        recommendations.push('检查风险管理策略，控制单笔亏损');
      }
    }
    
    // 生成通用建议
    if (riskLevel === 'low') {
      recommendations.push('交易符合策略要求，继续保持');
    } else if (riskLevel === 'medium') {
      recommendations.push('注意风险控制，考虑减少仓位');
    } else {
      recommendations.push('高风险交易，建议暂停或严格控制仓位');
    }
    
    return {
      riskLevel,
      riskFactors,
      recommendations
    };
  }
  
  /**
   * 多时间级别分析
   */
  analyzeMultiTimeframe(symbol: string): MultiTimeframeAnalysis[] {
    const timeframeData = this.multiTimeframeData.get(symbol);
    if (!timeframeData) {
      throw new Error(`没有找到 ${symbol} 的多时间框架数据`);
    }
    
    const results: MultiTimeframeAnalysis[] = [];
    const timeframes = ['1m', '5m', '15m', '1h', '4h', '1d'];
    
    for (const timeframe of timeframes) {
      const data = timeframeData.get(timeframe);
      if (!data) continue;
      
      const signals = analyzeSignals(data);
      if (signals.length === 0) continue;
      
      const latestSignal = signals[signals.length - 1];
      
      // 判断趋势方向
      let trendDirection: 'bullish' | 'bearish' | 'neutral' = 'neutral';
      let strength = 0;
      
      if (latestSignal.overallSignal === 'strong_buy' || latestSignal.overallSignal === 'buy') {
        trendDirection = 'bullish';
        strength = latestSignal.confidence;
      } else if (latestSignal.overallSignal === 'strong_sell' || latestSignal.overallSignal === 'sell') {
        trendDirection = 'bearish';
        strength = latestSignal.confidence;
      }
      
      // 计算噪声水平
      const noiseLevel = this.calculateNoiseLevel(
        latestSignal.kdj,
        latestSignal.boll,
        latestSignal.macd
      );
      
      results.push({
        timeframe,
        signals,
        trendDirection,
        strength,
        noiseLevel
      });
    }
    
    return results;
  }
  
  /**
   * 生成交易复盘报告
   */
  generateTradeReviewReport(trades: TradeRecord[]): TradeReviewReport {
    const results = trades.map(trade => this.analyzeTradeCompliance(trade));
    
    // 汇总统计
    const totalTrades = results.length;
    const compliantTrades = results.filter(r => r.compliance.overall >= 80).length;
    const complianceRate = (compliantTrades / totalTrades) * 100;
    
    const profitableTrades = trades.filter(t => t.pnl && t.pnl > 0).length;
    const winRate = (profitableTrades / totalTrades) * 100;
    
    const avgPnL = trades.reduce((sum, t) => sum + (t.pnl || 0), 0) / totalTrades;
    const avgNoiseLevel = results.reduce((sum, r) => sum + r.technicalAnalysis.noiseLevel, 0) / totalTrades;
    
    // 策略分析
    const kdjEffective = results.filter(r => r.compliance.kdj && (trades.find(t => t.id === r.tradeId)?.pnl || 0) > 0).length;
    const bollEffective = results.filter(r => r.compliance.boll && (trades.find(t => t.id === r.tradeId)?.pnl || 0) > 0).length;
    const macdEffective = results.filter(r => r.compliance.macd && (trades.find(t => t.id === r.tradeId)?.pnl || 0) > 0).length;
    
    const kdjTotal = results.filter(r => r.compliance.kdj).length;
    const bollTotal = results.filter(r => r.compliance.boll).length;
    const macdTotal = results.filter(r => r.compliance.macd).length;
    
    // 生成建议
    const strategicImprovements: string[] = [];
    const riskManagement: string[] = [];
    const technicalOptimizations: string[] = [];
    
    if (complianceRate < 70) {
      strategicImprovements.push('提高交易纪律性，严格按照技术信号执行交易');
    }
    
    if (avgNoiseLevel > 50) {
      technicalOptimizations.push('考虑使用更长时间框架过滤噪声');
      technicalOptimizations.push('增加成交量确认，避免假突破');
    }
    
    if (winRate < 50) {
      riskManagement.push('检查止损策略，控制单笔亏损');
      riskManagement.push('优化入场时机，等待更强的确认信号');
    }
    
    const kdjEffectiveness = kdjTotal > 0 ? (kdjEffective / kdjTotal) * 100 : 0;
    const bollEffectiveness = bollTotal > 0 ? (bollEffective / bollTotal) * 100 : 0;
    const macdEffectiveness = macdTotal > 0 ? (macdEffective / macdTotal) * 100 : 0;
    
    return {
      summary: {
        totalTrades,
        compliantTrades,
        complianceRate,
        avgPnL,
        winRate,
        avgNoiseLevel
      },
      strategyAnalysis: {
        kdjEffectiveness,
        bollEffectiveness,
        macdEffectiveness,
        bestTimeframe: '1h', // 可以基于实际分析结果确定
        worstTimeframe: '1m'
      },
      recommendations: {
        strategicImprovements,
        riskManagement,
        technicalOptimizations
      },
      detailedResults: results
    };
  }
}