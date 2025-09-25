import React, { useState, useCallback, useRef, useEffect } from 'react';
import { 
  Card, 
  Button, 
  Space, 
  Tooltip, 
  Slider, 
  Select, 
  Switch, 
  Popover, 
  ColorPicker, 
  InputNumber,
  Divider,
  Badge,
  message
} from 'antd';
import { 
  ZoomInOutlined, 
  ZoomOutOutlined, 
  ExpandOutlined, 
  CompressOutlined,
  DragOutlined,
  AimOutlined,
  LineOutlined,
  BorderOutlined,
  HighlightOutlined,
  UndoOutlined,
  RedoOutlined,
  SaveOutlined,
  DownloadOutlined,
  SettingOutlined,
  EyeOutlined,
  EyeInvisibleOutlined
} from '@ant-design/icons';

const { Option } = Select;

export interface ChartAnnotation {
  id: string;
  type: 'line' | 'rectangle' | 'circle' | 'text' | 'arrow';
  coordinates: number[];
  style: {
    color: string;
    width: number;
    opacity: number;
  };
  text?: string;
  timestamp: number;
}

export interface ChartInteractionConfig {
  // 缩放配置
  zoomLevel: number;
  minZoom: number;
  maxZoom: number;
  
  // 平移配置
  panEnabled: boolean;
  
  // 标记配置
  annotationsEnabled: boolean;
  currentTool: string;
  
  // 显示配置
  showGrid: boolean;
  showCrosshair: boolean;
  showTooltip: boolean;
  
  // 动画配置
  animationEnabled: boolean;
  animationDuration: number;
}

interface ChartInteractionProps {
  onConfigChange: (config: ChartInteractionConfig) => void;
  onAnnotationAdd: (annotation: ChartAnnotation) => void;
  onAnnotationRemove: (id: string) => void;
  annotations: ChartAnnotation[];
  chartRef?: React.RefObject<any>;
  className?: string;
}

const ChartInteraction: React.FC<ChartInteractionProps> = ({
  onConfigChange,
  onAnnotationAdd,
  onAnnotationRemove,
  annotations = [],
  chartRef,
  className
}) => {
  const [config, setConfig] = useState<ChartInteractionConfig>({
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

  const [isDrawing, setIsDrawing] = useState(false);
  const [currentAnnotation, setCurrentAnnotation] = useState<Partial<ChartAnnotation> | null>(null);
  const [history, setHistory] = useState<ChartAnnotation[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [selectedColor, setSelectedColor] = useState('#1890ff');
  const [lineWidth, setLineWidth] = useState(2);
  const [opacity, setOpacity] = useState(0.8);

  // 更新配置
  const updateConfig = useCallback((updates: Partial<ChartInteractionConfig>) => {
    const newConfig = { ...config, ...updates };
    setConfig(newConfig);
    onConfigChange(newConfig);
  }, [config, onConfigChange]);

  // 缩放控制
  const handleZoom = useCallback((delta: number) => {
    const newZoom = Math.max(
      config.minZoom,
      Math.min(config.maxZoom, config.zoomLevel + delta)
    );
    updateConfig({ zoomLevel: newZoom });
  }, [config, updateConfig]);

  // 重置缩放
  const resetZoom = useCallback(() => {
    updateConfig({ zoomLevel: 100 });
  }, [updateConfig]);

  // 适应内容
  const fitToContent = useCallback(() => {
    // 这里应该根据图表数据计算最佳缩放级别
    updateConfig({ zoomLevel: 100 });
    message.success('已适应内容');
  }, [updateConfig]);

  // 工具切换
  const handleToolChange = useCallback((tool: string) => {
    updateConfig({ currentTool: tool });
    setIsDrawing(false);
    setCurrentAnnotation(null);
  }, [updateConfig]);

  // 添加标记
  const addAnnotation = useCallback((type: ChartAnnotation['type']) => {
    const newAnnotation: ChartAnnotation = {
      id: `annotation_${Date.now()}`,
      type,
      coordinates: [100, 100], // 默认位置
      style: {
        color: selectedColor,
        width: lineWidth,
        opacity: opacity,
      },
      timestamp: Date.now(),
    };

    // 保存到历史记录
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push([...annotations, newAnnotation]);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);

    onAnnotationAdd(newAnnotation);
    message.success(`已添加${type}标记`);
  }, [selectedColor, lineWidth, opacity, annotations, history, historyIndex, onAnnotationAdd]);

  // 撤销/重做
  const undo = useCallback(() => {
    if (historyIndex > 0) {
      setHistoryIndex(historyIndex - 1);
      // 这里应该恢复到历史状态
      message.success('已撤销');
    }
  }, [historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(historyIndex + 1);
      // 这里应该恢复到历史状态
      message.success('已重做');
    }
  }, [historyIndex, history]);

  // 清除所有标记
  const clearAnnotations = useCallback(() => {
    annotations.forEach(annotation => onAnnotationRemove(annotation.id));
    message.success('已清除所有标记');
  }, [annotations, onAnnotationRemove]);

  // 保存标记配置
  const saveAnnotations = useCallback(() => {
    const data = JSON.stringify(annotations, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chart_annotations_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('标记已保存');
  }, [annotations]);

  // 导出图表
  const exportChart = useCallback(() => {
    if (chartRef?.current) {
      // 这里应该实现图表导出逻辑
      message.success('图表导出功能开发中');
    }
  }, [chartRef]);

  return (
    <Card 
      className={`chart-interaction ${className || ''}`}
      title="图表交互工具"
      size="small"
      extra={
        <Space>
          <Badge count={annotations.length} size="small">
            <Button 
              type="text" 
              size="small"
              icon={<EyeOutlined />}
              onClick={() => updateConfig({ annotationsEnabled: !config.annotationsEnabled })}
            >
              {config.annotationsEnabled ? '隐藏标记' : '显示标记'}
            </Button>
          </Badge>
        </Space>
      }
    >
      <div className="space-y-4">
        {/* 缩放控制 */}
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">缩放控制:</span>
          <Space>
            <Button 
              size="small"
              icon={<ZoomOutOutlined />}
              onClick={() => handleZoom(-25)}
              disabled={config.zoomLevel <= config.minZoom}
            />
            <Slider
              style={{ width: 100 }}
              min={config.minZoom}
              max={config.maxZoom}
              step={25}
              value={config.zoomLevel}
              onChange={(value) => updateConfig({ zoomLevel: value })}
              tooltip={{ formatter: (value) => `${value}%` }}
            />
            <Button 
              size="small"
              icon={<ZoomInOutlined />}
              onClick={() => handleZoom(25)}
              disabled={config.zoomLevel >= config.maxZoom}
            />
            <span className="text-xs text-gray-500 min-w-[40px]">
              {config.zoomLevel}%
            </span>
          </Space>
        </div>

        {/* 视图控制 */}
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">视图控制:</span>
          <Space>
            <Button size="small" onClick={resetZoom}>
              重置
            </Button>
            <Button size="small" onClick={fitToContent}>
              适应内容
            </Button>
            <Switch
              size="small"
              checked={config.panEnabled}
              onChange={(checked) => updateConfig({ panEnabled: checked })}
              checkedChildren="平移"
              unCheckedChildren="锁定"
            />
          </Space>
        </div>

        <Divider style={{ margin: '12px 0' }} />

        {/* 绘图工具 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">绘图工具:</span>
            <Select
              size="small"
              value={config.currentTool}
              onChange={handleToolChange}
              style={{ width: 100 }}
            >
              <Option value="pan">平移</Option>
              <Option value="line">直线</Option>
              <Option value="rectangle">矩形</Option>
              <Option value="circle">圆形</Option>
              <Option value="text">文本</Option>
            </Select>
          </div>

          {/* 绘图样式 */}
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col items-center">
              <span className="text-xs text-gray-500 mb-1">颜色</span>
              <ColorPicker
                size="small"
                value={selectedColor}
                onChange={(color) => setSelectedColor(color.toHexString())}
              />
            </div>
            <div className="flex flex-col items-center">
              <span className="text-xs text-gray-500 mb-1">粗细</span>
              <InputNumber
                size="small"
                min={1}
                max={10}
                value={lineWidth}
                onChange={(value) => setLineWidth(value || 2)}
                style={{ width: 60 }}
              />
            </div>
            <div className="flex flex-col items-center">
              <span className="text-xs text-gray-500 mb-1">透明度</span>
              <InputNumber
                size="small"
                min={0.1}
                max={1}
                step={0.1}
                value={opacity}
                onChange={(value) => setOpacity(value || 0.8)}
                style={{ width: 60 }}
              />
            </div>
          </div>

          {/* 快速绘图按钮 */}
          <div className="flex justify-center">
            <Space>
              <Tooltip title="添加直线">
                <Button 
                  size="small"
                  icon={<LineOutlined />}
                  onClick={() => addAnnotation('line')}
                />
              </Tooltip>
              <Tooltip title="添加矩形">
                <Button 
                  size="small"
                  icon={<BorderOutlined />}
                  onClick={() => addAnnotation('rectangle')}
                />
              </Tooltip>
              <Tooltip title="添加圆形">
                <Button 
                  size="small"
                  icon={<AimOutlined />}
                  onClick={() => addAnnotation('circle')}
                />
              </Tooltip>
              <Tooltip title="添加文本">
                <Button 
                  size="small"
                  icon={<HighlightOutlined />}
                  onClick={() => addAnnotation('text')}
                />
              </Tooltip>
            </Space>
          </div>
        </div>

        <Divider style={{ margin: '12px 0' }} />

        {/* 显示选项 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">显示选项:</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs">网格</span>
              <Switch
                size="small"
                checked={config.showGrid}
                onChange={(checked) => updateConfig({ showGrid: checked })}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs">十字线</span>
              <Switch
                size="small"
                checked={config.showCrosshair}
                onChange={(checked) => updateConfig({ showCrosshair: checked })}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs">提示框</span>
              <Switch
                size="small"
                checked={config.showTooltip}
                onChange={(checked) => updateConfig({ showTooltip: checked })}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs">动画</span>
              <Switch
                size="small"
                checked={config.animationEnabled}
                onChange={(checked) => updateConfig({ animationEnabled: checked })}
              />
            </div>
          </div>
        </div>

        <Divider style={{ margin: '12px 0' }} />

        {/* 操作按钮 */}
        <div className="flex items-center justify-between">
          <Space>
            <Tooltip title="撤销">
              <Button 
                size="small"
                icon={<UndoOutlined />}
                onClick={undo}
                disabled={historyIndex <= 0}
              />
            </Tooltip>
            <Tooltip title="重做">
              <Button 
                size="small"
                icon={<RedoOutlined />}
                onClick={redo}
                disabled={historyIndex >= history.length - 1}
              />
            </Tooltip>
            <Button 
              size="small"
              onClick={clearAnnotations}
              disabled={annotations.length === 0}
            >
              清除
            </Button>
          </Space>
          
          <Space>
            <Tooltip title="保存标记">
              <Button 
                size="small"
                icon={<SaveOutlined />}
                onClick={saveAnnotations}
                disabled={annotations.length === 0}
              />
            </Tooltip>
            <Tooltip title="导出图表">
              <Button 
                size="small"
                icon={<DownloadOutlined />}
                onClick={exportChart}
              />
            </Tooltip>
          </Space>
        </div>

        {/* 标记列表 */}
        {annotations.length > 0 && (
          <div className="mt-4">
            <div className="text-sm font-medium mb-2">标记列表 ({annotations.length})</div>
            <div className="max-h-32 overflow-y-auto space-y-1">
              {annotations.map((annotation) => (
                <div 
                  key={annotation.id}
                  className="flex items-center justify-between p-2 bg-gray-50 rounded text-xs"
                >
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded"
                      style={{ backgroundColor: annotation.style.color }}
                    />
                    <span>{annotation.type}</span>
                    <span className="text-gray-500">
                      {new Date(annotation.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <Button 
                    type="text" 
                    size="small"
                    onClick={() => onAnnotationRemove(annotation.id)}
                    className="text-red-500 hover:text-red-700"
                  >
                    删除
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};

export default ChartInteraction;