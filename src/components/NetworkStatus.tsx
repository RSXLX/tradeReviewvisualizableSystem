import React, { useState, useEffect } from 'react';
import { Alert, Button } from 'antd';
import { WifiOutlined, DisconnectOutlined, ReloadOutlined } from '@ant-design/icons';

interface NetworkStatusProps {
  onRetry?: () => void;
  className?: string;
}

const NetworkStatus: React.FC<NetworkStatusProps> = ({ onRetry, className }) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showOfflineAlert, setShowOfflineAlert] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setShowOfflineAlert(false);
      console.log('网络连接已恢复');
    };

    const handleOffline = () => {
      setIsOnline(false);
      setShowOfflineAlert(true);
      console.warn('网络连接已断开');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // 定期检查网络状态
    const checkNetworkStatus = async () => {
      try {
        // 尝试获取一个小的资源来检测网络
        const response = await fetch('/favicon.ico', {
          method: 'HEAD',
          cache: 'no-cache'
        });
        
        if (response.ok && !isOnline) {
          setIsOnline(true);
          setShowOfflineAlert(false);
        }
      } catch (error) {
        if (isOnline) {
          setIsOnline(false);
          setShowOfflineAlert(true);
        }
      }
    };

    const interval = setInterval(checkNetworkStatus, 30000); // 每30秒检查一次

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [isOnline]);

  const handleRetry = () => {
    if (onRetry) {
      onRetry();
    }
    // 重新检查网络状态
    setIsOnline(navigator.onLine);
    if (navigator.onLine) {
      setShowOfflineAlert(false);
    }
  };

  if (!showOfflineAlert) {
    return null;
  }

  return (
    <div className={`fixed top-4 right-4 z-50 max-w-md ${className}`}>
      <Alert
        message="网络连接问题"
        description={
          <div>
            <div className="flex items-center mb-2">
              <DisconnectOutlined className="text-red-500 mr-2" />
              <span>网络连接已断开或不稳定</span>
            </div>
            <p className="text-sm text-gray-600 mb-3">
              请检查您的网络连接，某些功能可能无法正常使用。
            </p>
            <Button 
              size="small" 
              type="primary" 
              icon={<ReloadOutlined />}
              onClick={handleRetry}
            >
              重试连接
            </Button>
          </div>
        }
        type="warning"
        showIcon
        closable
        onClose={() => setShowOfflineAlert(false)}
      />
    </div>
  );
};

// 网络状态指示器组件
export const NetworkIndicator: React.FC<{ className?: string }> = ({ className }) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [quality, setQuality] = useState<'good' | 'poor' | 'offline'>('good');

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // 检测网络质量
    const checkNetworkQuality = async () => {
      if (!navigator.onLine) {
        setQuality('offline');
        return;
      }

      try {
        const start = Date.now();
        await fetch('/favicon.ico', { 
          method: 'HEAD', 
          cache: 'no-cache',
          signal: AbortSignal.timeout(5000)
        });
        const duration = Date.now() - start;
        
        if (duration < 1000) {
          setQuality('good');
        } else {
          setQuality('poor');
        }
      } catch (error) {
        setQuality('poor');
      }
    };

    checkNetworkQuality();
    const interval = setInterval(checkNetworkQuality, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  const getStatusColor = () => {
    switch (quality) {
      case 'good': return 'text-green-500';
      case 'poor': return 'text-yellow-500';
      case 'offline': return 'text-red-500';
      default: return 'text-gray-500';
    }
  };

  const getStatusText = () => {
    switch (quality) {
      case 'good': return '网络良好';
      case 'poor': return '网络较慢';
      case 'offline': return '网络断开';
      default: return '检测中';
    }
  };

  return (
    <div className={`flex items-center space-x-1 text-xs ${className}`}>
      <WifiOutlined className={getStatusColor()} />
      <span className={getStatusColor()}>{getStatusText()}</span>
    </div>
  );
};

export default NetworkStatus;