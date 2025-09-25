import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import databaseService, { type TradeRecord } from '../services/databaseService';

export interface TradeData {
  id: string;
  timestamp: string;
  symbol: string;
  direction: string; // 支持 OPEN_LONG, CLOSE_LONG, OPEN_SHORT, CLOSE_SHORT
  quantity: number;
  price: number;
  pnl?: number;
  fee?: number;
  balance?: number;
  dataSource?: string;
  tradeType?: 'OPEN' | 'CLOSE';
  positionSide?: 'LONG' | 'SHORT';
}

export interface AnalysisData {
  totalPnL: number;
  winRate: number;
  totalTrades: number;
  maxDrawdown: number;
  sharpeRatio: number;
  avgHoldingPeriod: number;
  profitFactor: number;
  bestTrade: number;
  worstTrade: number;
  consecutiveWins: number;
  consecutiveLosses: number;
}

export interface PredictionData {
  symbol: string;
  currentPrice: number;
  predictedPrice: number;
  confidence: number;
  timeframe: string;
  trend: 'bullish' | 'bearish' | 'neutral';
  strategy: string;
  entryPrice: string;
  targetPrice: string;
  stopLoss: string;
  riskLevel: 'low' | 'medium' | 'high';
  createdAt: string;
}

interface TradeStore {
  // 交易数据
  trades: TradeData[];
  setTrades: (trades: TradeData[]) => void;
  addTrade: (trade: TradeData) => void;
  removeTrade: (id: string) => void;
  clearTrades: () => void;
  
  // 数据库操作
  loadTradesFromDB: () => Promise<void>;
  syncToDatabase: () => Promise<void>;
  
  // 分析数据
  analysisData: AnalysisData | null;
  setAnalysisData: (data: AnalysisData) => void;
  
  // 预测数据
  predictions: PredictionData[];
  setPredictions: (predictions: PredictionData[]) => void;
  addPrediction: (prediction: PredictionData) => void;
  
  // UI状态
  selectedSymbol: string;
  setSelectedSymbol: (symbol: string) => void;
  dateRange: [string, string] | null;
  setDateRange: (range: [string, string] | null) => void;
  
  // 加载状态
  loading: boolean;
  setLoading: (loading: boolean) => void;
  
  // 计算分析数据的方法
  calculateAnalysis: () => void;
  
  // 获取过滤后的交易数据
  getFilteredTrades: () => TradeData[];
}

export const useTradeStore = create<TradeStore>()(persist(
  (set, get) => ({
    // 初始状态
    trades: [],
    analysisData: null,
    predictions: [],
    selectedSymbol: 'all',
    dateRange: null,
    loading: false,
    
    // 交易数据操作
    setTrades: (trades) => {
      set({ trades });
      get().calculateAnalysis();
    },
    
    addTrade: (trade) => {
      set((state) => ({ 
        trades: [...state.trades, trade] 
      }));
      get().calculateAnalysis();
    },
    
    removeTrade: (id) => {
      set((state) => ({
        trades: state.trades.filter(trade => trade.id !== id)
      }));
      get().calculateAnalysis();
    },
    
    clearTrades: () => {
      set({ trades: [], analysisData: null });
    },
    
    // 数据库操作
    loadTradesFromDB: async () => {
      try {
        set({ loading: true });
        await databaseService.init();
        const dbTrades = await databaseService.getAllTradeData();
        
        // 转换数据库格式为store格式
        const trades: TradeData[] = dbTrades.map(dbTrade => ({
          id: dbTrade.id?.toString() || '',
          timestamp: dbTrade.timestamp,
          symbol: dbTrade.symbol,
          direction: dbTrade.direction === 'long' ? 'OPEN_LONG' : 'OPEN_SHORT',
          quantity: dbTrade.quantity,
          price: dbTrade.openPrice,
          pnl: dbTrade.pnl,
          fee: dbTrade.fee,
          balance: dbTrade.balance,
          dataSource: dbTrade.dataSource
        }));
        
        set({ trades });
        get().calculateAnalysis();
      } catch (error) {
        console.error('从数据库加载数据失败:', error);
      } finally {
        set({ loading: false });
      }
    },
    
    syncToDatabase: async () => {
      try {
        const { trades } = get();
        await databaseService.init();
        
        // 清空数据库并重新插入所有数据
        await databaseService.clearAllData();
        
        const tradeRecords: Omit<TradeRecord, 'id'>[] = trades.map(trade => ({
          timestamp: trade.timestamp,
          symbol: trade.symbol,
          direction: trade.direction.includes('LONG') ? 'long' : 'short',
          openPrice: trade.price,
          closePrice: trade.direction.includes('CLOSE') ? trade.price : undefined,
          quantity: trade.quantity,
          pnl: trade.pnl,
          fee: trade.fee,
          balance: trade.balance,
          dataSource: trade.dataSource || 'store',
          importTime: Date.now()
        }));
        
        if (tradeRecords.length > 0) {
          await databaseService.insertBatchTradeData(tradeRecords);
        }
      } catch (error) {
        console.error('同步数据到数据库失败:', error);
      }
    },
    
    // 分析数据操作
    setAnalysisData: (analysisData) => set({ analysisData }),
    
    // 预测数据操作
    setPredictions: (predictions) => set({ predictions }),
    
    addPrediction: (prediction) => {
      set((state) => ({
        predictions: [prediction, ...state.predictions.slice(0, 9)] // 保留最新10条
      }));
    },
    
    // UI状态操作
    setSelectedSymbol: (selectedSymbol) => {
      set({ selectedSymbol });
      get().calculateAnalysis();
    },
    setDateRange: (dateRange) => {
      set({ dateRange });
      get().calculateAnalysis();
    },
    setLoading: (loading) => set({ loading }),
    
    // 计算分析数据
    calculateAnalysis: () => {
      const { getFilteredTrades } = get();
      const filtered = getFilteredTrades();
      if (filtered.length === 0) {
        set({ analysisData: null });
        return;
      }
      
      // 仅统计已完成的交易，并按时间排序以用于回撤计算
      const completedTrades = filtered
        .filter(trade => trade.pnl !== undefined)
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      if (completedTrades.length === 0) {
        set({ analysisData: null });
        return;
      }
      
      const totalPnL = completedTrades.reduce((sum, trade) => sum + (trade.pnl || 0), 0);
      const winningTrades = completedTrades.filter(trade => (trade.pnl || 0) > 0);
      const losingTrades = completedTrades.filter(trade => (trade.pnl || 0) < 0);
      const winRate = (winningTrades.length / completedTrades.length) * 100;
      
      // 计算最大回撤（基于累计净值曲线），避免除以0
      let maxDrawdown = 0;
      let peak = 0;
      let equity = 0;
      completedTrades.forEach(trade => {
        equity += trade.pnl || 0;
        if (equity > peak) peak = equity;
        if (peak > 0) {
          const drawdown = ((peak - equity) / peak) * 100;
          if (drawdown > maxDrawdown) {
            maxDrawdown = drawdown;
          }
        }
      });
      
      // 计算夏普比率（简化版）
      const returns = completedTrades.map(trade => (trade.pnl || 0));
      const avgReturn = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
      const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - avgReturn, 2), 0) / returns.length;
      const stdDev = Math.sqrt(variance);
      const sharpeRatio = stdDev > 0 ? avgReturn / stdDev : 0;
      
      // 计算盈亏比
      const avgWin = winningTrades.length > 0 
        ? winningTrades.reduce((sum, trade) => sum + (trade.pnl || 0), 0) / winningTrades.length 
        : 0;
      const avgLoss = losingTrades.length > 0 
        ? Math.abs(losingTrades.reduce((sum, trade) => sum + (trade.pnl || 0), 0) / losingTrades.length)
        : 0;
      const profitFactor = avgLoss > 0 ? avgWin / avgLoss : 0;
      
      const analysisData: AnalysisData = {
        totalPnL,
        winRate,
        totalTrades: completedTrades.length,
        maxDrawdown,
        sharpeRatio,
        avgHoldingPeriod: 15.2, // 模拟数据
        profitFactor,
        bestTrade: Math.max(...completedTrades.map(trade => trade.pnl || 0)),
        worstTrade: Math.min(...completedTrades.map(trade => trade.pnl || 0)),
        consecutiveWins: 0, // 需要更复杂的计算
        consecutiveLosses: 0, // 需要更复杂的计算
      };
      
      set({ analysisData });
    },
    
    // 获取过滤后的交易数据
    getFilteredTrades: () => {
      const { trades, selectedSymbol, dateRange } = get();
      
      return trades.filter(trade => {
        // 按交易对过滤
        if (selectedSymbol !== 'all' && trade.symbol !== selectedSymbol) {
          return false;
        }
        
        // 按日期范围过滤
        if (dateRange) {
          const tradeDate = new Date(trade.timestamp);
          const startDate = new Date(dateRange[0]);
          const endDate = new Date(dateRange[1]);
          if (tradeDate < startDate || tradeDate > endDate) {
            return false;
          }
        }
        
        return true;
      });
    },
  }),
  {
    name: 'trade-store',
    partialize: (state) => ({
      predictions: state.predictions,
      selectedSymbol: state.selectedSymbol,
      // 不持久化trades，因为现在从数据库加载
    }),
  }
));

// 导出类型
export type { TradeStore };