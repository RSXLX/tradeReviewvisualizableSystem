import React, { memo } from 'react';
import { Spin, Alert } from 'antd';
import TradingChart from './TradingChart';
import { KlineData } from '../services';

interface DashboardKlineChartProps {
  klineData?: KlineData[]; // 允许可选，便于渐进集成
  availableSymbols?: string[];
  selectedSymbol: string;
  onSymbolChange: (symbol: string) => void; // 不再在本组件内使用，仅保留兼容
  onRefresh: () => void; // 不再在本组件内使用，仅保留兼容
  isLoading?: boolean;
  error?: string | null;
  lastUpdate?: Date;
}

const DashboardKlineChart: React.FC<DashboardKlineChartProps> = memo(({
  klineData = [],
  availableSymbols = [],
  selectedSymbol,
  onSymbolChange,
  onRefresh,
  isLoading = false,
  error = null,
  lastUpdate = new Date(),
}) => {
  return (
    <div>
      {error && (
        <Alert
          message="K线数据加载错误"
          description={error}
          type="warning"
          showIcon
          closable
          onClose={onRefresh}
          className="mb-4"
        />
      )}

      <Spin spinning={isLoading} tip="正在加载K线数据...">
        {(klineData && klineData.length > 0) ? (
          <TradingChart
            data={klineData}
            symbol={selectedSymbol}
            height={300}
            containerless
          />
        ) : (
          <div className="flex items-center justify-center h-64 text-gray-500">
            {isLoading ? '正在获取市场数据...' : '暂无K线数据'}
          </div>
        )}
      </Spin>
    </div>
  );
});

DashboardKlineChart.displayName = 'DashboardKlineChart';

export default DashboardKlineChart;