import React, { useState, useCallback, useMemo } from 'react';
import { 
  Card, 
  Form, 
  Select, 
  DatePicker, 
  InputNumber, 
  Button, 
  Space, 
  Collapse, 
  Tag, 
  Slider, 
  Switch,
  Row,
  Col,
  Divider,
  Tooltip,
  Badge
} from 'antd';
import { 
  FilterOutlined, 
  ClearOutlined, 
  SaveOutlined, 
  HistoryOutlined,
  DownOutlined,
  UpOutlined
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';

const { RangePicker } = DatePicker;
const { Option } = Select;
const { Panel } = Collapse;

export interface FilterCondition {
  id: string;
  field: string;
  operator: string;
  value: any;
  label: string;
}

export interface AdvancedFilterConfig {
  // 时间筛选
  dateRange?: [Dayjs, Dayjs];
  
  // 交易类型筛选
  tradeTypes?: string[];
  
  // 盈亏筛选
  pnlRange?: [number, number];
  
  // 价格筛选
  priceRange?: [number, number];
  
  // 策略符合度筛选
  complianceRange?: [number, number];
  
  // 风险等级筛选
  riskLevels?: string[];
  
  // 技术指标筛选
  technicalIndicators?: {
    kdj?: boolean;
    boll?: boolean;
    macd?: boolean;
  };
  
  // 噪声水平筛选
  noiseLevelRange?: [number, number];
  
  // 自定义条件
  customConditions?: FilterCondition[];
}

interface AdvancedFilterProps {
  onFilterChange: (config: AdvancedFilterConfig) => void;
  onReset: () => void;
  initialConfig?: AdvancedFilterConfig;
  data?: any[];
  className?: string;
}

const AdvancedFilter: React.FC<AdvancedFilterProps> = ({
  onFilterChange,
  onReset,
  initialConfig,
  data = [],
  className
}) => {
  const [form] = Form.useForm();
  const [filterConfig, setFilterConfig] = useState<AdvancedFilterConfig>(
    initialConfig || {}
  );
  const [isExpanded, setIsExpanded] = useState(false);
  const [savedFilters, setSavedFilters] = useState<AdvancedFilterConfig[]>([]);
  const [activeFilterCount, setActiveFilterCount] = useState(0);

  // 计算数据范围，用于设置筛选器的默认范围
  const dataRanges = useMemo(() => {
    if (!data.length) return {};
    
    const pnlValues = data.map(item => item.pnl).filter(val => typeof val === 'number');
    const priceValues = data.map(item => item.price).filter(val => typeof val === 'number');
    const complianceValues = data.map(item => item.overallCompliance).filter(val => typeof val === 'number');
    const noiseLevelValues = data.map(item => item.technicalFactors?.noiseLevel).filter(val => typeof val === 'number');
    
    return {
      pnl: pnlValues.length ? [Math.min(...pnlValues), Math.max(...pnlValues)] : [-1000, 1000],
      price: priceValues.length ? [Math.min(...priceValues), Math.max(...priceValues)] : [0, 1000],
      compliance: complianceValues.length ? [Math.min(...complianceValues), Math.max(...complianceValues)] : [0, 100],
      noiseLevel: noiseLevelValues.length ? [Math.min(...noiseLevelValues), Math.max(...noiseLevelValues)] : [0, 100],
    };
  }, [data]);

  // 更新筛选配置
  const updateFilterConfig = useCallback((updates: Partial<AdvancedFilterConfig>) => {
    const newConfig = { ...filterConfig, ...updates };
    setFilterConfig(newConfig);
    
    // 计算活跃筛选器数量
    let count = 0;
    if (newConfig.dateRange) count++;
    if (newConfig.tradeTypes?.length) count++;
    if (newConfig.pnlRange) count++;
    if (newConfig.priceRange) count++;
    if (newConfig.complianceRange) count++;
    if (newConfig.riskLevels?.length) count++;
    if (newConfig.technicalIndicators && Object.values(newConfig.technicalIndicators).some(Boolean)) count++;
    if (newConfig.noiseLevelRange) count++;
    if (newConfig.customConditions?.length) count++;
    
    setActiveFilterCount(count);
    onFilterChange(newConfig);
  }, [filterConfig, onFilterChange]);

  // 重置筛选器
  const handleReset = useCallback(() => {
    const emptyConfig: AdvancedFilterConfig = {};
    setFilterConfig(emptyConfig);
    setActiveFilterCount(0);
    form.resetFields();
    onReset();
  }, [form, onReset]);

  // 保存筛选器配置
  const handleSaveFilter = useCallback(() => {
    const newSavedFilters = [...savedFilters, { ...filterConfig }];
    setSavedFilters(newSavedFilters);
    // 这里可以添加本地存储逻辑
    localStorage.setItem('savedFilters', JSON.stringify(newSavedFilters));
  }, [filterConfig, savedFilters]);

  // 应用保存的筛选器
  const handleApplySavedFilter = useCallback((savedConfig: AdvancedFilterConfig) => {
    setFilterConfig(savedConfig);
    form.setFieldsValue(savedConfig);
    onFilterChange(savedConfig);
  }, [form, onFilterChange]);

  return (
    <Card 
      className={`advanced-filter ${className || ''}`}
      title={
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FilterOutlined />
            <span>高级筛选</span>
            {activeFilterCount > 0 && (
              <Badge count={activeFilterCount} size="small" />
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button 
              type="text" 
              size="small"
              icon={isExpanded ? <UpOutlined /> : <DownOutlined />}
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? '收起' : '展开'}
            </Button>
          </div>
        </div>
      }
      size="small"
    >
      <Form form={form} layout="vertical" size="small">
        <Collapse 
          activeKey={isExpanded ? ['basic', 'advanced', 'technical'] : ['basic']}
          ghost
          onChange={(keys) => setIsExpanded(keys.length > 1)}
        >
          {/* 基础筛选 */}
          <Panel header="基础筛选" key="basic">
            <Row gutter={16}>
              <Col span={8}>
                <Form.Item label="时间范围" name="dateRange">
                  <RangePicker
                    style={{ width: '100%' }}
                    onChange={(dates) => updateFilterConfig({ 
                      dateRange: dates as [Dayjs, Dayjs] 
                    })}
                  />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item label="交易类型" name="tradeTypes">
                  <Select
                    mode="multiple"
                    placeholder="选择交易类型"
                    onChange={(values) => updateFilterConfig({ tradeTypes: values })}
                  >
                    <Option value="buy">买入</Option>
                    <Option value="sell">卖出</Option>
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item label="风险等级" name="riskLevels">
                  <Select
                    mode="multiple"
                    placeholder="选择风险等级"
                    onChange={(values) => updateFilterConfig({ riskLevels: values })}
                  >
                    <Option value="low">低风险</Option>
                    <Option value="medium">中风险</Option>
                    <Option value="high">高风险</Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>
          </Panel>

          {/* 高级筛选 */}
          <Panel header="数值范围筛选" key="advanced">
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item label={`盈亏范围 (${dataRanges.pnl?.[0]?.toFixed(2)} ~ ${dataRanges.pnl?.[1]?.toFixed(2)})`}>
                  <Slider
                    range
                    min={dataRanges.pnl?.[0] || -1000}
                    max={dataRanges.pnl?.[1] || 1000}
                    step={10}
                    onChange={(values) => updateFilterConfig({ 
                      pnlRange: values as [number, number] 
                    })}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item label={`价格范围 (${dataRanges.price?.[0]?.toFixed(2)} ~ ${dataRanges.price?.[1]?.toFixed(2)})`}>
                  <Slider
                    range
                    min={dataRanges.price?.[0] || 0}
                    max={dataRanges.price?.[1] || 1000}
                    step={1}
                    onChange={(values) => updateFilterConfig({ 
                      priceRange: values as [number, number] 
                    })}
                  />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item label="策略符合度 (%)">
                  <Slider
                    range
                    min={0}
                    max={100}
                    step={5}
                    onChange={(values) => updateFilterConfig({ 
                      complianceRange: values as [number, number] 
                    })}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item label="噪声水平 (%)">
                  <Slider
                    range
                    min={0}
                    max={100}
                    step={5}
                    onChange={(values) => updateFilterConfig({ 
                      noiseLevelRange: values as [number, number] 
                    })}
                  />
                </Form.Item>
              </Col>
            </Row>
          </Panel>

          {/* 技术指标筛选 */}
          <Panel header="技术指标筛选" key="technical">
            <Row gutter={16}>
              <Col span={8}>
                <Form.Item label="KDJ指标" name={['technicalIndicators', 'kdj']}>
                  <Switch
                    checkedChildren="符合"
                    unCheckedChildren="不限"
                    onChange={(checked) => updateFilterConfig({
                      technicalIndicators: {
                        ...filterConfig.technicalIndicators,
                        kdj: checked
                      }
                    })}
                  />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item label="布林带指标" name={['technicalIndicators', 'boll']}>
                  <Switch
                    checkedChildren="符合"
                    unCheckedChildren="不限"
                    onChange={(checked) => updateFilterConfig({
                      technicalIndicators: {
                        ...filterConfig.technicalIndicators,
                        boll: checked
                      }
                    })}
                  />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item label="MACD指标" name={['technicalIndicators', 'macd']}>
                  <Switch
                    checkedChildren="符合"
                    unCheckedChildren="不限"
                    onChange={(checked) => updateFilterConfig({
                      technicalIndicators: {
                        ...filterConfig.technicalIndicators,
                        macd: checked
                      }
                    })}
                  />
                </Form.Item>
              </Col>
            </Row>
          </Panel>
        </Collapse>

        <Divider />

        {/* 操作按钮 */}
        <div className="flex items-center justify-between">
          <Space>
            <Button 
              type="primary" 
              icon={<FilterOutlined />}
              disabled={activeFilterCount === 0}
            >
              应用筛选 ({activeFilterCount})
            </Button>
            <Button 
              icon={<ClearOutlined />}
              onClick={handleReset}
              disabled={activeFilterCount === 0}
            >
              重置
            </Button>
            <Button 
              icon={<SaveOutlined />}
              onClick={handleSaveFilter}
              disabled={activeFilterCount === 0}
            >
              保存筛选器
            </Button>
          </Space>

          {/* 已保存的筛选器 */}
          {savedFilters.length > 0 && (
            <Space>
              <span className="text-gray-500">快速应用:</span>
              {savedFilters.slice(-3).map((savedFilter, index) => (
                <Tag
                  key={index}
                  color="blue"
                  style={{ cursor: 'pointer' }}
                  onClick={() => handleApplySavedFilter(savedFilter)}
                >
                  筛选器 {index + 1}
                </Tag>
              ))}
            </Space>
          )}
        </div>

        {/* 当前筛选条件显示 */}
        {activeFilterCount > 0 && (
          <div className="mt-4 p-3 bg-gray-50 rounded">
            <div className="text-sm text-gray-600 mb-2">当前筛选条件:</div>
            <Space wrap>
              {filterConfig.dateRange && (
                <Tag closable onClose={() => updateFilterConfig({ dateRange: undefined })}>
                  时间: {filterConfig.dateRange[0].format('YYYY-MM-DD')} ~ {filterConfig.dateRange[1].format('YYYY-MM-DD')}
                </Tag>
              )}
              {filterConfig.tradeTypes?.map(type => (
                <Tag key={type} closable onClose={() => {
                  const newTypes = filterConfig.tradeTypes?.filter(t => t !== type);
                  updateFilterConfig({ tradeTypes: newTypes?.length ? newTypes : undefined });
                }}>
                  类型: {type === 'buy' ? '买入' : '卖出'}
                </Tag>
              ))}
              {filterConfig.pnlRange && (
                <Tag closable onClose={() => updateFilterConfig({ pnlRange: undefined })}>
                  盈亏: {filterConfig.pnlRange[0]} ~ {filterConfig.pnlRange[1]}
                </Tag>
              )}
              {filterConfig.complianceRange && (
                <Tag closable onClose={() => updateFilterConfig({ complianceRange: undefined })}>
                  符合度: {filterConfig.complianceRange[0]}% ~ {filterConfig.complianceRange[1]}%
                </Tag>
              )}
            </Space>
          </div>
        )}
      </Form>
    </Card>
  );
};

export default AdvancedFilter;