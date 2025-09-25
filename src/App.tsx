import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import Layout from "@/components/Layout";
import Home from "@/pages/Home";
import DataImport from "@/pages/DataImport";
import Dashboard from "@/pages/Dashboard";
import AIAnalysis from "@/pages/AIAnalysis";
import Prediction from './pages/Prediction';
import TradeReview from './components/TradeReview';
import KlineChart from "@/pages/KlineChart";

export default function App() {
  return (
    <ConfigProvider locale={zhCN}>
      <Router>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/data-import" element={<DataImport />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/ai-analysis" element={<AIAnalysis />} />
            <Route path="/prediction" element={<Prediction />} />
            <Route path="/trade-review" element={<TradeReview />} />
            <Route path="/kline-chart" element={<KlineChart />} />
          </Routes>
        </Layout>
      </Router>
    </ConfigProvider>
  );
}
