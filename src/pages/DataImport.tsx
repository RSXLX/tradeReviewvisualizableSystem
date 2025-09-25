import React, { useState, useEffect } from 'react';
import { Card, Upload, Button, Table, message, Divider, Typography, Space, Tag, Statistic, Row, Col, Modal, Progress } from 'antd';
import { UploadOutlined, InboxOutlined, DeleteOutlined, DatabaseOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import type { UploadProps } from 'antd';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { useTradeStore } from '../store/useTradeStore';
import databaseService, { type TradeRecord, type DatabaseStats } from '../services/databaseService';

const { Dragger } = Upload;
const { Title, Text } = Typography;

interface TradeData {
  key: string;
  timestamp: string;
  symbol: string;
  direction: string;
  quantity: number;
  price: number;
  pnl?: number;
  fee?: number;
  tradeType?: 'OPEN' | 'CLOSE';
  positionSide?: 'LONG' | 'SHORT';
}

export default function DataImport() {
  const [data, setData] = useState<TradeData[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dbStats, setDbStats] = useState<DatabaseStats | null>(null);
  const [clearModalVisible, setClearModalVisible] = useState(false);
  const { setTrades, trades } = useTradeStore();

  // 初始化数据库并加载统计信息
  useEffect(() => {
    const initDatabase = async () => {
      try {
        await databaseService.init();
        await loadDatabaseStats();
      } catch (error) {
        console.error('数据库初始化失败:', error);
        message.error('数据库初始化失败');
      }
    };
    initDatabase();
  }, []);

  // 加载数据库统计信息
  const loadDatabaseStats = async () => {
    try {
      const stats = await databaseService.getDataStats();
      setDbStats(stats);
    } catch (error) {
      console.error('获取数据库统计失败:', error);
    }
  };

  const columns = [
    {
      title: '时间',
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 180,
    },
    {
      title: '交易对',
      dataIndex: 'symbol',
      key: 'symbol',
      width: 120,
    },
    {
      title: '操作',
      dataIndex: 'direction',
      key: 'direction',
      width: 120,
      render: (direction: string) => {
        const getDirectionInfo = (dir: string) => {
          switch (dir) {
            case 'OPEN_LONG':
              return { text: '开多', color: 'green' };
            case 'CLOSE_LONG':
              return { text: '平多', color: 'blue' };
            case 'OPEN_SHORT':
              return { text: '开空', color: 'red' };
            case 'CLOSE_SHORT':
              return { text: '平空', color: 'orange' };
            default:
              return { text: dir, color: 'default' };
          }
        };
        const { text, color } = getDirectionInfo(direction);
        return <Tag color={color}>{text}</Tag>;
      },
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity',
      width: 120,
      render: (quantity: number) => quantity?.toFixed(4),
    },
    {
      title: '成交价格',
      dataIndex: 'price',
      key: 'price',
      width: 120,
      render: (price: number) => price?.toFixed(4),
    },
    {
      title: '已实现盈亏',
      dataIndex: 'pnl',
      key: 'pnl',
      width: 120,
      render: (pnl: number) => (
        <span className={pnl > 0 ? 'text-green-600' : pnl < 0 ? 'text-red-600' : ''}>
          {pnl?.toFixed(4) || '0.0000'}
        </span>
      ),
    },
    {
      title: '手续费',
      dataIndex: 'fee',
      key: 'fee',
      width: 100,
      render: (fee: number) => (
        <span className="text-red-600">
          {fee?.toFixed(4) || '0.0000'}
        </span>
      ),
    },
  ];

  // 解析数量字段，提取数字部分
  const parseQuantity = (quantityStr: string): number => {
    if (typeof quantityStr === 'number') return quantityStr;
    if (typeof quantityStr === 'string') {
      // 提取数字部分，例如 "1.5 HYPE" -> 1.5
      const match = quantityStr.match(/([0-9.]+)/);
      return match ? parseFloat(match[1]) : 0;
    }
    return 0;
  };

  // 解析方向字段，转换为标准格式
  const parseDirection = (direction: string): string => {
    const dir = direction.toUpperCase();
    // 直接返回原始格式，因为用户数据已经是标准格式
    return dir;
  };

  // 处理Excel文件
  const handleExcelFile = (file: File): Promise<TradeData[]> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet);

          const parsedData: TradeData[] = jsonData.map((row: any, index: number) => ({
            key: `${index}`,
            timestamp: row['Filled time(UTC)'] || row.timestamp || row.time,
            symbol: row['Futures'] || row.symbol || row.pair,
            direction: parseDirection(row['Direction'] || row.direction || ''),
            quantity: parseQuantity(row['Filled Quantity'] || row.quantity || row.amount || '0'),
            price: parseFloat(row['Filled Price'] || row.price || '0'),
            pnl: parseFloat(row['Realized PNL'] || row.pnl || '0'),
            fee: parseFloat(row['fees'] || row.fee || '0'),
          })).filter(item => item.timestamp && item.symbol);

          resolve(parsedData);
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.readAsArrayBuffer(file);
    });
  };

  // 处理CSV文件
  const handleCSVFile = (file: File): Promise<TradeData[]> => {
    return new Promise((resolve, reject) => {
      Papa.parse(file, {
        header: true,
        complete: (results) => {
          try {
            const parsedData: TradeData[] = results.data.map((row: any, index: number) => ({
              key: `${index}`,
              timestamp: row['Filled time(UTC)'] || row.timestamp || row.time || row.date,
              symbol: row['Futures'] || row.symbol || row.pair,
              direction: parseDirection(row['Direction'] || row.direction || row.side || ''),
              quantity: parseQuantity(row['Filled Quantity'] || row.quantity || row.amount || row.size || '0'),
              price: parseFloat(row['Filled Price'] || row.price || '0'),
              pnl: parseFloat(row['Realized PNL'] || row.pnl || '0'),
              fee: parseFloat(row['fees'] || row.fee || '0'),
            })).filter(item => item.timestamp && item.symbol);

            resolve(parsedData);
          } catch (error) {
            reject(error);
          }
        },
        error: (error) => reject(error)
      });
    });
  };

  const handleFileUpload = async (file: File) => {
    setLoading(true);
    
    try {
      let parsedData: TradeData[];
      
      // 根据文件类型选择解析方法
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        parsedData = await handleExcelFile(file);
      } else if (file.name.endsWith('.csv')) {
        parsedData = await handleCSVFile(file);
      } else {
        throw new Error('不支持的文件格式，请上传 .xlsx、.xls 或 .csv 文件');
      }

      setData(parsedData);
      message.success(`成功解析 ${parsedData.length} 条交易记录，请确认后导入到数据库`);
    } catch (error: any) {
      message.error(`数据解析失败: ${error.message}`);
    } finally {
      setLoading(false);
    }
    
    return false; // 阻止默认上传行为
  };

  // 确认导入数据到数据库
  const handleConfirmImport = async () => {
    if (data.length === 0) {
      message.warning('没有可导入的数据');
      return;
    }

    setImporting(true);
    try {
      // 转换数据格式为数据库格式
      const tradeRecords: Omit<TradeRecord, 'id'>[] = data.map(item => ({
        timestamp: item.timestamp,
        symbol: item.symbol,
        direction: item.direction.includes('LONG') ? 'long' : 'short',
        openPrice: item.price,
        closePrice: item.direction.includes('CLOSE') ? item.price : undefined,
        quantity: item.quantity,
        pnl: item.pnl,
        fee: item.fee,
        balance: 0, // 默认值
        dataSource: 'imported',
        importTime: Date.now()
      }));

      // 批量插入到数据库
      await databaseService.insertBatchTradeData(tradeRecords);
      
      // 更新状态管理
      const tradesData = data.map((item, index) => ({
        ...item,
        id: `${Date.now()}_${index}`,
        balance: 0,
        dataSource: 'imported'
      }));
      setTrades([...trades, ...tradesData]);
      
      // 刷新统计信息
      await loadDatabaseStats();
      
      message.success(`成功导入 ${data.length} 条交易记录到数据库`);
      setData([]);
    } catch (error: any) {
      console.error('导入数据失败:', error);
      message.error(`导入数据失败: ${error.message}`);
    } finally {
      setImporting(false);
    }
  };

  // 清空所有数据
  const handleClearAllData = async () => {
    try {
      await databaseService.clearAllData();
      
      // 清空状态管理中的数据
      setTrades([]);
      
      // 刷新统计信息
      await loadDatabaseStats();
      
      message.success('已成功清空所有数据');
      setClearModalVisible(false);
    } catch (error: any) {
      console.error('清空数据失败:', error);
      message.error(`清空数据失败: ${error.message}`);
    }
  };

  const uploadProps: UploadProps = {
    name: 'file',
    multiple: false,
    accept: '.csv,.xlsx,.xls',
    beforeUpload: handleFileUpload,
    showUploadList: false,
  };

  return (
    <div className="space-y-6">
      <div>
        <Title level={2}>数据导入</Title>
        <Text type="secondary">
          支持CSV、Excel格式的交易数据导入，请确保数据包含时间、交易对、方向、价格等必要字段
        </Text>
      </div>

      <Card title="文件上传" className="shadow-sm">
        <Dragger {...uploadProps} className="mb-4">
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
          <p className="ant-upload-hint">
            支持 CSV、Excel 格式文件。建议文件大小不超过 10MB
          </p>
        </Dragger>
        
        <Space>
          <Button icon={<UploadOutlined />} loading={loading}>
            选择文件
          </Button>
          <Text type="secondary">或</Text>
          <Button type="link">下载示例模板</Button>
        </Space>
      </Card>

      {data.length > 0 && (
        <Card title={`数据预览 (${data.length} 条记录)`} className="shadow-sm">
          <Table
            columns={columns}
            dataSource={data}
            scroll={{ x: 800 }}
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showQuickJumper: true,
              showTotal: (total) => `共 ${total} 条记录`,
            }}
          />
          
          <Divider />
          
          <Space>
            <Button 
              type="primary" 
              size="large"
              loading={importing}
              onClick={handleConfirmImport}
            >
              确认导入到数据库
            </Button>
            <Button onClick={() => setData([])}>
              取消导入
            </Button>
          </Space>
        </Card>
      )}

      {/* 数据库统计信息 */}
      <Card title="数据库统计" className="shadow-sm">
        <Row gutter={16}>
          <Col span={6}>
            <Statistic
              title="总记录数"
              value={dbStats?.totalRecords || 0}
              prefix={<DatabaseOutlined />}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title="交易对数量"
              value={dbStats?.symbols?.length || 0}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title="总盈亏"
              value={dbStats?.totalPnL || 0}
              precision={2}
              valueStyle={{ color: (dbStats?.totalPnL || 0) >= 0 ? '#3f8600' : '#cf1322' }}
              suffix="USDT"
            />
          </Col>
          <Col span={6}>
            <Statistic
              title="最后导入"
              value={dbStats?.lastImportTime ? new Date(dbStats.lastImportTime).toLocaleDateString() : '无'}
            />
          </Col>
        </Row>
        
        <Divider />
        
        <Space>
          <Button 
            type="default"
            onClick={loadDatabaseStats}
          >
            刷新统计
          </Button>
          <Button 
            danger
            icon={<DeleteOutlined />}
            onClick={() => setClearModalVisible(true)}
            disabled={!dbStats?.totalRecords}
          >
            清空所有数据
          </Button>
        </Space>
      </Card>

      {/* 清空数据确认对话框 */}
      <Modal
        title="确认清空数据"
        open={clearModalVisible}
        onOk={handleClearAllData}
        onCancel={() => setClearModalVisible(false)}
        okText="确认清空"
        cancelText="取消"
        okButtonProps={{ danger: true }}
      >
        <div className="flex items-center space-x-2 mb-4">
          <ExclamationCircleOutlined className="text-red-500 text-xl" />
          <span className="text-lg font-medium">警告：此操作不可撤销！</span>
        </div>
        <p>您即将清空数据库中的所有交易记录：</p>
        <ul className="list-disc list-inside mt-2 space-y-1">
          <li>总记录数：{dbStats?.totalRecords || 0} 条</li>
          <li>涉及交易对：{dbStats?.symbols?.join(', ') || '无'}</li>
          <li>数据时间范围：{dbStats?.dateRange ? `${dbStats.dateRange.start} 至 ${dbStats.dateRange.end}` : '无'}</li>
        </ul>
        <p className="mt-4 text-red-600 font-medium">清空后，所有历史交易数据将永久丢失，请确认是否继续？</p>
      </Modal>
    </div>
  );
}