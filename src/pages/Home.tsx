import React from 'react';
import { Card, Row, Col, Button, Typography, Space, Statistic } from 'antd';
import { useNavigate } from 'react-router-dom';
import {
  UploadOutlined,
  DashboardOutlined,
  MessageOutlined,
  LineChartOutlined,
  RiseOutlined,
  BarChartOutlined,
  PieChartOutlined,
} from '@ant-design/icons';

const { Title, Paragraph, Text } = Typography;

const features = [
  {
    icon: <UploadOutlined className="text-4xl text-blue-500" />,
    title: '数据导入',
    description: '支持CSV、Excel格式的交易数据导入，自动清洗和验证数据',
    path: '/data-import',
    color: 'bg-blue-50 border-blue-200'
  },
  {
    icon: <DashboardOutlined className="text-4xl text-green-500" />,
    title: '分析仪表板',
    description: '可视化展示收益曲线、交易分布、风险指标等关键数据',
    path: '/dashboard',
    color: 'bg-green-50 border-green-200'
  },
  {
    icon: <MessageOutlined className="text-4xl text-purple-500" />,
    title: 'AI分析',
    description: '智能分析交易行为，提供个性化的改进建议和策略优化',
    path: '/ai-analysis',
    color: 'bg-purple-50 border-purple-200'
  },
  {
    icon: <LineChartOutlined className="text-4xl text-orange-500" />,
    title: '市场预测',
    description: '基于AI模型预测市场走势，生成可执行的交易策略',
    path: '/prediction',
    color: 'bg-orange-50 border-orange-200'
  },
];

const stats = [
  { title: '数据处理能力', value: '100万+', suffix: '条记录' },
  { title: '预测准确率', value: 85, suffix: '%' },
  { title: '分析维度', value: 20, suffix: '个指标' },
  { title: '响应时间', value: '<1', suffix: '秒' },
];

export default function Home() {
  const navigate = useNavigate();

  const handleFeatureClick = (path: string) => {
    navigate(path);
  };

  return (
    <div className="space-y-8">
      {/* 欢迎区域 */}
      <div className="text-center py-12 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg text-white">
        <Title level={1} className="text-white mb-4">
          交易分析与AI策略预测平台
        </Title>
        <Paragraph className="text-xl text-blue-100 mb-6 max-w-3xl mx-auto">
          专业的个人交易分析工具，结合AI技术提供深度数据洞察和智能策略建议，
          帮助您系统化复盘交易行为，优化投资决策。
        </Paragraph>
        <Space size="large">
          <Button 
            type="primary" 
            size="large" 
            className="bg-white text-blue-600 border-white hover:bg-blue-50"
            onClick={() => navigate('/data-import')}
          >
            开始分析
          </Button>
          <Button 
            size="large" 
            className="text-white border-white hover:bg-white hover:text-blue-600"
            onClick={() => navigate('/dashboard')}
          >
            查看示例
          </Button>
        </Space>
      </div>

      {/* 核心功能 */}
      <div>
        <Title level={2} className="text-center mb-8">
          核心功能
        </Title>
        <Row gutter={[24, 24]}>
          {features.map((feature, index) => (
            <Col xs={24} md={12} lg={6} key={index}>
              <Card 
                hoverable
                className={`h-full cursor-pointer transition-all duration-300 hover:shadow-lg border-2 ${feature.color}`}
                onClick={() => handleFeatureClick(feature.path)}
              >
                <div className="text-center space-y-4">
                  <div className="flex justify-center">
                    {feature.icon}
                  </div>
                  <Title level={4} className="mb-2">
                    {feature.title}
                  </Title>
                  <Paragraph className="text-gray-600 text-sm">
                    {feature.description}
                  </Paragraph>
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      </div>

      {/* 平台优势 */}
      <Card className="shadow-sm">
        <Title level={3} className="text-center mb-6">
          平台优势
        </Title>
        <Row gutter={[24, 24]}>
          {stats.map((stat, index) => (
            <Col xs={12} md={6} key={index}>
              <div className="text-center">
                <Statistic
                  title={stat.title}
                  value={stat.value}
                  suffix={stat.suffix}
                  valueStyle={{ color: '#1890ff', fontSize: '2rem' }}
                />
              </div>
            </Col>
          ))}
        </Row>
      </Card>

      {/* 使用流程 */}
      <Card className="shadow-sm">
        <Title level={3} className="text-center mb-8">
          使用流程
        </Title>
        <Row gutter={[24, 24]} align="middle">
          <Col xs={24} md={6}>
            <div className="text-center space-y-4">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
                <UploadOutlined className="text-2xl text-blue-600" />
              </div>
              <div>
                <Title level={4}>1. 导入数据</Title>
                <Text type="secondary">上传您的交易记录文件</Text>
              </div>
            </div>
          </Col>
          <Col xs={24} md={6}>
            <div className="text-center space-y-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                <BarChartOutlined className="text-2xl text-green-600" />
              </div>
              <div>
                <Title level={4}>2. 数据分析</Title>
                <Text type="secondary">查看详细的分析报告</Text>
              </div>
            </div>
          </Col>
          <Col xs={24} md={6}>
            <div className="text-center space-y-4">
              <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto">
                <MessageOutlined className="text-2xl text-purple-600" />
              </div>
              <div>
                <Title level={4}>3. AI洞察</Title>
                <Text type="secondary">获得智能分析建议</Text>
              </div>
            </div>
          </Col>
          <Col xs={24} md={6}>
            <div className="text-center space-y-4">
              <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mx-auto">
                <RiseOutlined className="text-2xl text-orange-600" />
              </div>
              <div>
                <Title level={4}>4. 策略优化</Title>
                <Text type="secondary">制定改进策略</Text>
              </div>
            </div>
          </Col>
        </Row>
      </Card>

      {/* 快速开始 */}
      <Card className="shadow-sm bg-gray-50">
        <div className="text-center space-y-4">
          <Title level={3}>准备开始分析您的交易数据？</Title>
          <Paragraph className="text-gray-600">
            立即上传您的交易记录，开始专业的数据分析之旅
          </Paragraph>
          <Button 
            type="primary" 
            size="large" 
            icon={<UploadOutlined />}
            onClick={() => navigate('/data-import')}
          >
            立即开始
          </Button>
        </div>
      </Card>
    </div>
  );
}