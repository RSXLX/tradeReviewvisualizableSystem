import { useMemo, useCallback, useRef, useEffect, useState } from 'react';

// 简单的防抖和节流函数实现
const debounce = <T extends (...args: any[]) => any>(func: T, wait: number): T => {
  let timeout: NodeJS.Timeout;
  return ((...args: any[]) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(null, args), wait);
  }) as T;
};

const throttle = <T extends (...args: any[]) => any>(func: T, limit: number): T => {
  let inThrottle: boolean;
  return ((...args: any[]) => {
    if (!inThrottle) {
      func.apply(null, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  }) as T;
};

// 虚拟滚动配置接口
export interface VirtualScrollConfig {
  itemHeight: number;
  containerHeight: number;
  overscan?: number; // 预渲染的额外项目数量
  threshold?: number; // 触发加载更多的阈值
}

// 分页配置接口
export interface PaginationConfig {
  pageSize: number;
  current: number;
  total: number;
  showSizeChanger?: boolean;
  showQuickJumper?: boolean;
  pageSizeOptions?: string[];
}

// 图表性能优化配置
export interface ChartOptimizationConfig {
  maxDataPoints?: number; // 最大数据点数量
  samplingThreshold?: number; // 采样阈值
  enableAnimation?: boolean; // 是否启用动画
  lazyUpdate?: boolean; // 延迟更新
  updateInterval?: number; // 更新间隔(ms)
}

// 虚拟滚动Hook
export const useVirtualScroll = <T>(
  data: T[],
  config: VirtualScrollConfig
) => {
  const { itemHeight, containerHeight, overscan = 5 } = config;
  const scrollElementRef = useRef<HTMLDivElement>(null);
  
  const visibleRange = useMemo(() => {
    const visibleCount = Math.ceil(containerHeight / itemHeight);
    const startIndex = 0; // 这里可以根据滚动位置计算
    const endIndex = Math.min(startIndex + visibleCount + overscan * 2, data.length);
    
    return {
      startIndex,
      endIndex,
      visibleData: data.slice(startIndex, endIndex),
      totalHeight: data.length * itemHeight,
      offsetY: startIndex * itemHeight
    };
  }, [data, itemHeight, containerHeight, overscan]);

  return {
    visibleRange,
    scrollElementRef
  };
};

// 智能分页Hook
export const useSmartPagination = <T>(
  data: T[],
  initialPageSize: number = 50
) => {
  const [pagination, setPagination] = useState<PaginationConfig>({
    pageSize: initialPageSize,
    current: 1,
    total: data.length,
    showSizeChanger: true,
    showQuickJumper: true,
    pageSizeOptions: ['20', '50', '100', '200', '500']
  });

  // 根据数据量自动调整页面大小
  const optimizedPageSize = useMemo(() => {
    if (data.length <= 100) return 20;
    if (data.length <= 500) return 50;
    if (data.length <= 2000) return 100;
    return 200;
  }, [data.length]);

  // 获取当前页数据
  const currentPageData = useMemo(() => {
    const start = (pagination.current - 1) * pagination.pageSize;
    const end = start + pagination.pageSize;
    return data.slice(start, end);
  }, [data, pagination.current, pagination.pageSize]);

  const handlePageChange = useCallback((page: number, pageSize?: number) => {
    setPagination(prev => ({
      ...prev,
      current: page,
      pageSize: pageSize || prev.pageSize
    }));
  }, []);

  useEffect(() => {
    setPagination(prev => ({
      ...prev,
      total: data.length,
      pageSize: optimizedPageSize
    }));
  }, [data.length, optimizedPageSize]);

  return {
    pagination,
    currentPageData,
    handlePageChange,
    setPagination
  };
};

// 图表数据采样优化
export const useChartDataOptimization = <T extends { timestamp?: number; time?: number }>(
  data: T[],
  config: ChartOptimizationConfig = {}
) => {
  const {
    maxDataPoints = 1000,
    samplingThreshold = 2000,
    enableAnimation = true,
    lazyUpdate = true,
    updateInterval = 100
  } = config;

  // 数据采样算法
  const sampleData = useCallback((rawData: T[]): T[] => {
    if (rawData.length <= maxDataPoints) {
      return rawData;
    }

    // 使用LTTB算法进行数据采样
    const sampledData: T[] = [];
    const bucketSize = rawData.length / maxDataPoints;
    
    // 保留第一个和最后一个点
    sampledData.push(rawData[0]);
    
    for (let i = 1; i < maxDataPoints - 1; i++) {
      const bucketStart = Math.floor(i * bucketSize);
      const bucketEnd = Math.floor((i + 1) * bucketSize);
      
      // 在每个桶中选择最具代表性的点
      let maxPoint = rawData[bucketStart];
      let maxDistance = 0;
      
      for (let j = bucketStart; j < bucketEnd && j < rawData.length; j++) {
        const point = rawData[j];
        const prevPoint = sampledData[sampledData.length - 1];
        const nextBucketStart = Math.floor(((i + 1) * bucketSize));
        const nextPoint = rawData[Math.min(nextBucketStart, rawData.length - 1)];
        
        // 计算点到线段的距离
        const distance = calculatePointToLineDistance(point, prevPoint, nextPoint);
        
        if (distance > maxDistance) {
          maxDistance = distance;
          maxPoint = point;
        }
      }
      
      sampledData.push(maxPoint);
    }
    
    sampledData.push(rawData[rawData.length - 1]);
    return sampledData;
  }, [maxDataPoints]);

  // 优化后的数据
  const optimizedData = useMemo(() => {
    if (data.length <= samplingThreshold) {
      return data;
    }
    return sampleData(data);
  }, [data, samplingThreshold, sampleData]);

  // 延迟更新
  const [debouncedData, setDebouncedData] = useState(optimizedData);
  
  const updateDebouncedData = useMemo(() => {
    if (!lazyUpdate) return null;
    return debounce((data: T[]) => setDebouncedData(data), updateInterval || 300);
  }, [lazyUpdate, updateInterval]);

  useEffect(() => {
    if (lazyUpdate && updateDebouncedData) {
      updateDebouncedData(optimizedData);
    } else if (!lazyUpdate) {
      setDebouncedData(optimizedData);
    }
  }, [optimizedData, lazyUpdate, updateDebouncedData]);

  return {
    optimizedData: lazyUpdate ? debouncedData : optimizedData,
    isDataSampled: data.length > samplingThreshold,
    originalDataLength: data.length,
    optimizedDataLength: optimizedData.length,
    compressionRatio: data.length > 0 ? (optimizedData.length / data.length) : 1
  };
};

// 计算点到线段的距离（用于LTTB算法）
const calculatePointToLineDistance = <T extends { timestamp?: number; time?: number }>(
  point: T,
  lineStart: T,
  lineEnd: T
): number => {
  const getX = (p: T) => p.timestamp || p.time || 0;
  const getY = (p: T) => (p as any).value || (p as any).close || (p as any).price || 0;
  
  const x0 = getX(point);
  const y0 = getY(point);
  const x1 = getX(lineStart);
  const y1 = getY(lineStart);
  const x2 = getX(lineEnd);
  const y2 = getY(lineEnd);
  
  const A = x2 - x1;
  const B = y2 - y1;
  const C = x1 * y2 - x2 * y1;
  
  return Math.abs(A * y0 - B * x0 + C) / Math.sqrt(A * A + B * B);
};

// 表格性能优化Hook
export const useTableOptimization = <T>(
  data: T[],
  columns: any[],
  options: {
    enableVirtualScroll?: boolean;
    rowHeight?: number;
    maxVisibleRows?: number;
  } = {}
) => {
  const {
    enableVirtualScroll = false,
    rowHeight = 54,
    maxVisibleRows = 100
  } = options;

  // 列宽度优化
  const optimizedColumns = useMemo(() => {
    return columns.map(col => ({
      ...col,
      // 为长文本列启用省略号
      ellipsis: col.ellipsis !== false,
      // 固定关键列
      fixed: col.key === 'id' || col.key === 'tradeId' ? 'left' : col.fixed,
      // 优化渲染函数
      render: col.render ? throttle(col.render, 16) : undefined
    }));
  }, [columns]);

  // 数据分页
  const { pagination, currentPageData, handlePageChange } = useSmartPagination(
    data,
    enableVirtualScroll ? maxVisibleRows : 50
  );

  // 行选择优化
  const rowSelection = useMemo(() => ({
    type: 'checkbox' as const,
    // 使用Set提高查找性能
    selectedRowKeys: new Set(),
    onSelect: throttle((record: T, selected: boolean) => {
      // 优化选择逻辑
    }, 100),
    onSelectAll: throttle((selected: boolean, selectedRows: T[]) => {
      // 优化全选逻辑
    }, 100)
  }), []);

  return {
    optimizedColumns,
    currentPageData: enableVirtualScroll ? data.slice(0, maxVisibleRows) : currentPageData,
    pagination: enableVirtualScroll ? false : pagination,
    rowSelection,
    handlePageChange,
    scroll: {
      x: 'max-content',
      y: enableVirtualScroll ? maxVisibleRows * rowHeight : undefined
    }
  };
};

// 内存使用监控Hook
export const useMemoryMonitor = () => {
  const [memoryInfo, setMemoryInfo] = useState<{
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
    usagePercentage: number;
  } | null>(null);

  useEffect(() => {
    const updateMemoryInfo = () => {
      if ('memory' in performance) {
        const memory = (performance as any).memory;
        const usagePercentage = (memory.usedJSHeapSize / memory.jsHeapSizeLimit) * 100;
        
        setMemoryInfo({
          usedJSHeapSize: memory.usedJSHeapSize,
          totalJSHeapSize: memory.totalJSHeapSize,
          jsHeapSizeLimit: memory.jsHeapSizeLimit,
          usagePercentage
        });
      }
    };

    const interval = setInterval(updateMemoryInfo, 5000);
    updateMemoryInfo();

    return () => clearInterval(interval);
  }, []);

  return memoryInfo;
};

// 性能监控Hook
export const usePerformanceMonitor = () => {
  const [performanceMetrics, setPerformanceMetrics] = useState<{
    renderTime: number;
    updateCount: number;
    averageRenderTime: number;
  }>({
    renderTime: 0,
    updateCount: 0,
    averageRenderTime: 0
  });

  const startTime = useRef<number>(0);

  const startMeasure = useCallback(() => {
    startTime.current = performance.now();
  }, []);

  const endMeasure = useCallback(() => {
    const renderTime = performance.now() - startTime.current;
    
    setPerformanceMetrics(prev => {
      const newUpdateCount = prev.updateCount + 1;
      const newAverageRenderTime = (prev.averageRenderTime * prev.updateCount + renderTime) / newUpdateCount;
      
      return {
        renderTime,
        updateCount: newUpdateCount,
        averageRenderTime: newAverageRenderTime
      };
    });
  }, []);

  return {
    performanceMetrics,
    startMeasure,
    endMeasure
  };
};

// 导出所有优化工具
export const PerformanceOptimizer = {
  useVirtualScroll,
  useSmartPagination,
  useChartDataOptimization,
  useTableOptimization,
  useMemoryMonitor,
  usePerformanceMonitor
};

export default PerformanceOptimizer;