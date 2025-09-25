import React from 'react';
import { Layout as AntLayout, Menu, Typography } from 'antd';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  HomeOutlined,
  UploadOutlined,
  DashboardOutlined,
  MessageOutlined,
  LineChartOutlined,
  BarChartOutlined,
  RobotOutlined,
  ExperimentOutlined,
} from '@ant-design/icons';

const { Header, Sider, Content } = AntLayout;
const { Title } = Typography;

interface LayoutProps {
  children: React.ReactNode;
}

const menuItems = [
  {
    key: '/',
    icon: <HomeOutlined />,
    label: '首页',
  },
  {
    key: '/data-import',
    icon: <UploadOutlined />,
    label: '数据导入',
  },
  {
    key: '/dashboard',
    icon: <DashboardOutlined />,
    label: '分析仪表板',
  },
  {
    key: '/kline-chart',
    icon: <BarChartOutlined />,
    label: 'K线图',
  },
  {
    key: '/ai-analysis',
    icon: <MessageOutlined />,
    label: 'AI分析',
  },
  {
      key: '/prediction',
      icon: <RobotOutlined />,
      label: '策略预测',
    },
    {
       key: '/trade-review',
       icon: <ExperimentOutlined />,
       label: '交易复盘',
     },
];

export default function Layout({ children }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleMenuClick = ({ key }: { key: string }) => {
    navigate(key);
  };

  return (
    <AntLayout className="min-h-screen">
      <Header className="bg-blue-600 px-6 flex items-center">
        <Title level={3} className="text-white m-0">
          交易分析平台
        </Title>
      </Header>
      <AntLayout>
        <Sider width={240} className="bg-white shadow-md">
          <Menu
            mode="inline"
            selectedKeys={[location.pathname]}
            items={menuItems}
            onClick={handleMenuClick}
            className="border-r-0 h-full"
          />
        </Sider>
        <Content className="bg-gray-50 p-6">
          {children}
        </Content>
      </AntLayout>
    </AntLayout>
  );
}