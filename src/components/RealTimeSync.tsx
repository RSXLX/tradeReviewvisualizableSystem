import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Card, 
  Switch, 
  Button, 
  Space, 
  Badge, 
  Tooltip, 
  Select, 
  InputNumber,
  Progress,
  Alert,
  Divider,
  message,
  notification
} from 'antd';
import { 
  WifiOutlined, 
  DisconnectOutlined, 
  SyncOutlined, 
  PauseOutlined, 
  PlayCircleOutlined,
  SettingOutlined,
  ReloadOutlined,
  ClockCircleOutlined,
  SignalFilled
} from '@ant-design/icons';

const { Option } = Select;

export interface RealTimeSyncConfig {
  enabled: boolean;
  autoReconnect: boolean;
  reconnectInterval: number;
  maxReconnectAttempts: number;
  heartbeatInterval: number;
  dataBufferSize: number;
  syncInterval: number;
  compressionEnabled: boolean;
}

export interface ConnectionStatus {
  connected: boolean;
  connecting: boolean;
  lastConnected?: Date;
  reconnectAttempts: number;
  latency: number;
  dataReceived: number;
  dataSent: number;
}

export interface SyncData {
  timestamp: number;
  type: string;
  data: any;
  source: string;
}

interface RealTimeSyncProps {
  config: RealTimeSyncConfig;
  onConfigChange: (config: RealTimeSyncConfig) => void;
  onDataReceived: (data: SyncData) => void;
  onConnectionStatusChange: (status: ConnectionStatus) => void;
  wsUrl?: string;
  className?: string;
}

const RealTimeSync: React.FC<RealTimeSyncProps> = ({
  config,
  onConfigChange,
  onDataReceived,
  onConnectionStatusChange,
  wsUrl = 'ws://localhost:8000/ws',
  className
}) => {
  const [status, setStatus] = useState<ConnectionStatus>({
    connected: false,
    connecting: false,
    reconnectAttempts: 0,
    latency: 0,
    dataReceived: 0,
    dataSent: 0,
  });

  const [dataBuffer, setDataBuffer] = useState<SyncData[]>([]);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [networkQuality, setNetworkQuality] = useState<'excellent' | 'good' | 'poor' | 'offline'>('offline');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const syncIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const latencyTestRef = useRef<{ start: number; id: string } | null>(null);

  // 更新配置
  const updateConfig = useCallback((updates: Partial<RealTimeSyncConfig>) => {
    const newConfig = { ...config, ...updates };
    onConfigChange(newConfig);
  }, [config, onConfigChange]);

  // 更新连接状态
  const updateStatus = useCallback((updates: Partial<ConnectionStatus> | ((prev: ConnectionStatus) => Partial<ConnectionStatus>)) => {
    setStatus(prev => {
      const actualUpdates = typeof updates === 'function' ? updates(prev) : updates;
      const newStatus = { ...prev, ...actualUpdates };
      onConnectionStatusChange(newStatus);
      return newStatus;
    });
  }, [onConnectionStatusChange]);

  // 网络质量评估
  const assessNetworkQuality = useCallback((latency: number) => {
    if (latency < 50) return 'excellent';
    if (latency < 150) return 'good';
    if (latency < 500) return 'poor';
    return 'offline';
  }, []);

  // 发送心跳
  const sendHeartbeat = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      const heartbeatId = `heartbeat_${Date.now()}`;
      latencyTestRef.current = { start: Date.now(), id: heartbeatId };
      
      wsRef.current.send(JSON.stringify({
        type: 'heartbeat',
        id: heartbeatId,
        timestamp: Date.now(),
      }));
    }
  }, []);

  // 启动心跳
  const startHeartbeat = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
    }
    
    heartbeatIntervalRef.current = setInterval(sendHeartbeat, config.heartbeatInterval);
  }, [sendHeartbeat, config.heartbeatInterval]);

  // 停止心跳
  const stopHeartbeat = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
  }, []);

  // 连接WebSocket
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    updateStatus({ connecting: true });

    try {
      wsRef.current = new WebSocket(wsUrl);

      wsRef.current.onopen = () => {
        updateStatus({
          connected: true,
          connecting: false,
          lastConnected: new Date(),
          reconnectAttempts: 0,
        });
        
        startHeartbeat();
        setLastSyncTime(new Date());
        
        message.success('实时同步已连接');
        
        // 发送初始配置
        wsRef.current?.send(JSON.stringify({
          type: 'config',
          data: config,
          timestamp: Date.now(),
        }));
      };

      wsRef.current.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          
          // 处理心跳响应
          if (message.type === 'heartbeat_response' && latencyTestRef.current?.id === message.id) {
            const latency = Date.now() - latencyTestRef.current.start;
            const quality = assessNetworkQuality(latency);
            
            updateStatus({ latency });
            setNetworkQuality(quality);
            latencyTestRef.current = null;
          }
          
          // 处理数据同步
          else if (message.type === 'data_sync') {
            const syncData: SyncData = {
              timestamp: message.timestamp || Date.now(),
              type: message.dataType || 'unknown',
              data: message.data,
              source: message.source || 'server',
            };

            // 添加到缓冲区
            setDataBuffer(prev => {
              const newBuffer = [...prev, syncData];
              return newBuffer.slice(-config.dataBufferSize);
            });

            updateStatus(prev => ({ 
              ...prev, 
              dataReceived: prev.dataReceived + 1 
            }));

            onDataReceived(syncData);
            setLastSyncTime(new Date());
          }
          
          // 处理其他消息类型
          else {
            console.log('Received message:', message);
          }
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };

      wsRef.current.onclose = (event) => {
        updateStatus({ connected: false, connecting: false });
        stopHeartbeat();
        setNetworkQuality('offline');

        if (config.enabled && config.autoReconnect && status.reconnectAttempts < config.maxReconnectAttempts) {
          const attempts = status.reconnectAttempts + 1;
          updateStatus({ reconnectAttempts: attempts });
          
          message.warning(`连接断开，${config.reconnectInterval / 1000}秒后重连 (${attempts}/${config.maxReconnectAttempts})`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, config.reconnectInterval);
        } else {
          message.error('实时同步连接断开');
        }
      };

      wsRef.current.onerror = (error) => {
        console.error('WebSocket error:', error);
        updateStatus({ connected: false, connecting: false });
        
        notification.error({
          message: '连接错误',
          description: '实时同步连接出现错误，请检查网络连接',
          duration: 3,
        });
      };

    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
      updateStatus({ connected: false, connecting: false });
      message.error('无法建立连接');
    }
  }, [wsUrl, config, status.reconnectAttempts, updateStatus, startHeartbeat, stopHeartbeat, assessNetworkQuality, onDataReceived]);

  // 断开连接
  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    stopHeartbeat();

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    updateStatus({
      connected: false,
      connecting: false,
      reconnectAttempts: 0,
    });

    setNetworkQuality('offline');
    message.info('已断开实时同步');
  }, [stopHeartbeat, updateStatus]);

  // 手动同步
  const manualSync = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'sync_request',
        timestamp: Date.now(),
      }));
      
      updateStatus(prev => ({ 
        ...prev, 
        dataSent: prev.dataSent + 1 
      }));
      
      message.success('已发送同步请求');
    } else {
      message.warning('连接未建立，无法同步');
    }
  }, [updateStatus]);

  // 清空缓冲区
  const clearBuffer = useCallback(() => {
    setDataBuffer([]);
    message.success('已清空数据缓冲区');
  }, []);

  // 自动启动连接
  useEffect(() => {
    if (config.enabled) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [config.enabled]);

  // 网络质量指示器颜色
  const getQualityColor = (quality: typeof networkQuality) => {
    switch (quality) {
      case 'excellent': return '#52c41a';
      case 'good': return '#1890ff';
      case 'poor': return '#faad14';
      case 'offline': return '#ff4d4f';
      default: return '#d9d9d9';
    }
  };

  // 网络质量文本
  const getQualityText = (quality: typeof networkQuality) => {
    switch (quality) {
      case 'excellent': return '优秀';
      case 'good': return '良好';
      case 'poor': return '较差';
      case 'offline': return '离线';
      default: return '未知';
    }
  };

  return (
    <Card 
      className={`real-time-sync ${className || ''}`}
      title={
        <div className="flex items-center gap-2">
          <span>实时数据同步</span>
          <Badge 
            status={status.connected ? 'processing' : 'default'} 
            text={status.connected ? '已连接' : '未连接'}
          />
        </div>
      }
      size="small"
      extra={
        <Space>
          <Tooltip title={`网络质量: ${getQualityText(networkQuality)} (${status.latency}ms)`}>
            <SignalFilled style={{ color: getQualityColor(networkQuality) }} />
          </Tooltip>
          <Switch
            size="small"
            checked={config.enabled}
            onChange={(checked) => updateConfig({ enabled: checked })}
            checkedChildren="启用"
            unCheckedChildren="禁用"
          />
        </Space>
      }
    >
      <div className="space-y-4">
        {/* 连接状态 */}
        <div className="grid grid-cols-2 gap-4">
          <div className="text-center">
            <div className="text-2xl mb-1">
              {status.connected ? (
                <WifiOutlined className="text-green-500" />
              ) : status.connecting ? (
                <SyncOutlined spin className="text-blue-500" />
              ) : (
                <DisconnectOutlined className="text-red-500" />
              )}
            </div>
            <div className="text-xs text-gray-500">
              {status.connecting ? '连接中...' : status.connected ? '已连接' : '未连接'}
            </div>
            {status.lastConnected && (
              <div className="text-xs text-gray-400 mt-1">
                上次连接: {status.lastConnected.toLocaleTimeString()}
              </div>
            )}
          </div>
          
          <div className="text-center">
            <div className="text-lg font-medium mb-1">
              {status.latency}ms
            </div>
            <div className="text-xs text-gray-500">延迟</div>
            <div className="text-xs mt-1" style={{ color: getQualityColor(networkQuality) }}>
              {getQualityText(networkQuality)}
            </div>
          </div>
        </div>

        {/* 数据统计 */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-sm font-medium">{status.dataReceived}</div>
            <div className="text-xs text-gray-500">已接收</div>
          </div>
          <div>
            <div className="text-sm font-medium">{status.dataSent}</div>
            <div className="text-xs text-gray-500">已发送</div>
          </div>
          <div>
            <div className="text-sm font-medium">{dataBuffer.length}</div>
            <div className="text-xs text-gray-500">缓冲区</div>
          </div>
        </div>

        {/* 重连进度 */}
        {status.reconnectAttempts > 0 && (
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>重连进度</span>
              <span>{status.reconnectAttempts}/{config.maxReconnectAttempts}</span>
            </div>
            <Progress 
              percent={(status.reconnectAttempts / config.maxReconnectAttempts) * 100}
              size="small"
              status={status.reconnectAttempts >= config.maxReconnectAttempts ? 'exception' : 'active'}
            />
          </div>
        )}

        <Divider style={{ margin: '12px 0' }} />

        {/* 同步配置 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm">自动重连:</span>
            <Switch
              size="small"
              checked={config.autoReconnect}
              onChange={(checked) => updateConfig({ autoReconnect: checked })}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">重连间隔:</span>
            <Select
              size="small"
              value={config.reconnectInterval}
              onChange={(value) => updateConfig({ reconnectInterval: value })}
              style={{ width: 80 }}
            >
              <Option value={1000}>1秒</Option>
              <Option value={3000}>3秒</Option>
              <Option value={5000}>5秒</Option>
              <Option value={10000}>10秒</Option>
            </Select>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">最大重连次数:</span>
            <InputNumber
              size="small"
              min={1}
              max={10}
              value={config.maxReconnectAttempts}
              onChange={(value) => updateConfig({ maxReconnectAttempts: value || 3 })}
              style={{ width: 80 }}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">心跳间隔:</span>
            <Select
              size="small"
              value={config.heartbeatInterval}
              onChange={(value) => updateConfig({ heartbeatInterval: value })}
              style={{ width: 80 }}
            >
              <Option value={5000}>5秒</Option>
              <Option value={10000}>10秒</Option>
              <Option value={30000}>30秒</Option>
              <Option value={60000}>1分钟</Option>
            </Select>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">数据压缩:</span>
            <Switch
              size="small"
              checked={config.compressionEnabled}
              onChange={(checked) => updateConfig({ compressionEnabled: checked })}
            />
          </div>
        </div>

        <Divider style={{ margin: '12px 0' }} />

        {/* 操作按钮 */}
        <div className="flex justify-between">
          <Space>
            {status.connected ? (
              <Button 
                size="small"
                icon={<PauseOutlined />}
                onClick={disconnect}
              >
                断开
              </Button>
            ) : (
              <Button 
                size="small"
                icon={<PlayCircleOutlined />}
                onClick={connect}
                loading={status.connecting}
              >
                连接
              </Button>
            )}
            
            <Button 
              size="small"
              icon={<SyncOutlined />}
              onClick={manualSync}
              disabled={!status.connected}
            >
              同步
            </Button>
          </Space>

          <Space>
            <Button 
              size="small"
              onClick={clearBuffer}
              disabled={dataBuffer.length === 0}
            >
              清空缓冲
            </Button>
            
            <Tooltip title="重置连接统计">
              <Button 
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => updateStatus({ 
                  dataReceived: 0, 
                  dataSent: 0, 
                  reconnectAttempts: 0 
                })}
              />
            </Tooltip>
          </Space>
        </div>

        {/* 最后同步时间 */}
        {lastSyncTime && (
          <div className="text-center text-xs text-gray-500 flex items-center justify-center gap-1">
            <ClockCircleOutlined />
            最后同步: {lastSyncTime.toLocaleString()}
          </div>
        )}

        {/* 连接警告 */}
        {!status.connected && config.enabled && (
          <Alert
            message="连接断开"
            description="实时数据同步已断开，某些功能可能无法正常使用"
            type="warning"
            showIcon
          />
        )}
      </div>
    </Card>
  );
};

export default RealTimeSync;