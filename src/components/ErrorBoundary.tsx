import React, { Component, ReactNode } from 'react';
import { Alert, Button, Card } from 'antd';
import { ReloadOutlined, BugOutlined } from '@ant-design/icons';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: any;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      errorInfo: null
    };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    this.setState({
      error,
      errorInfo
    });
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null
    });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
          <Card className="max-w-lg w-full">
            <div className="text-center">
              <BugOutlined className="text-6xl text-red-500 mb-4" />
              <h2 className="text-2xl font-bold text-gray-800 mb-4">
                应用程序遇到错误
              </h2>
              <Alert
                message="系统错误"
                description={
                  <div>
                    <p className="mb-2">应用程序遇到了意外错误，请尝试以下解决方案：</p>
                    <ul className="text-left list-disc list-inside space-y-1">
                      <li>检查网络连接是否正常</li>
                      <li>清除浏览器缓存并刷新页面</li>
                      <li>如果问题持续存在，请联系技术支持</li>
                    </ul>
                    {process.env.NODE_ENV === 'development' && this.state.error && (
                      <details className="mt-4 text-xs">
                        <summary className="cursor-pointer text-gray-600">
                          错误详情 (开发模式)
                        </summary>
                        <pre className="mt-2 p-2 bg-gray-100 rounded text-red-600 overflow-auto">
                          {this.state.error.toString()}
                          {this.state.errorInfo?.componentStack}
                        </pre>
                      </details>
                    )}
                  </div>
                }
                type="error"
                showIcon
                className="mb-6 text-left"
              />
              <div className="space-x-4">
                <Button 
                  type="primary" 
                  icon={<ReloadOutlined />}
                  onClick={this.handleReload}
                >
                  刷新页面
                </Button>
                <Button 
                  onClick={this.handleReset}
                >
                  重试
                </Button>
              </div>
            </div>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;