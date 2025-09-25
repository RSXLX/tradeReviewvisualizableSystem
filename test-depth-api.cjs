require('dotenv').config();
const axios = require('axios');
const { HttpsProxyAgent } = require('https-proxy-agent');

// 从环境变量获取代理配置
const proxyUrl = process.env.VITE_PROXY_URL || 'http://127.0.0.1:7890';

// 创建带代理的axios实例
const binanceClient = axios.create({
  baseURL: 'https://api.binance.com/api/v3',
  timeout: 10000,
  httpsAgent: new HttpsProxyAgent(proxyUrl),
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  }
});

async function testDepthAPI() {
  console.log('🔍 测试币安深度数据接口 (GET /api/v3/depth)');
  console.log('==================================================');
  console.log(`🌐 使用代理: ${proxyUrl}`);
  console.log('📊 参数: symbol=BTCUSDT, limit=10');
  console.log('');

  try {
    const startTime = Date.now();
    
    // 测试depth接口
    const response = await binanceClient.get('/depth', {
      params: {
        symbol: 'BTCUSDT',
        limit: 10
      }
    });
    
    const endTime = Date.now();
    const responseTime = endTime - startTime;
    
    console.log('✅ 深度数据获取成功!');
    console.log(`⏱️  响应时间: ${responseTime}ms`);
    console.log(`📊 状态码: ${response.status}`);
    console.log('');
    
    const data = response.data;
    console.log('📈 深度数据结构:');
    console.log(`   📍 最后更新ID: ${data.lastUpdateId}`);
    console.log(`   📊 买单数量: ${data.bids.length}`);
    console.log(`   📊 卖单数量: ${data.asks.length}`);
    console.log('');
    
    console.log('💰 前5档买单 (Bids):');
    data.bids.slice(0, 5).forEach((bid, index) => {
      console.log(`   ${index + 1}. 价格: $${parseFloat(bid[0]).toLocaleString()} | 数量: ${parseFloat(bid[1]).toFixed(6)} BTC`);
    });
    console.log('');
    
    console.log('💸 前5档卖单 (Asks):');
    data.asks.slice(0, 5).forEach((ask, index) => {
      console.log(`   ${index + 1}. 价格: $${parseFloat(ask[0]).toLocaleString()} | 数量: ${parseFloat(ask[1]).toFixed(6)} BTC`);
    });
    console.log('');
    
    // 计算买卖价差
    const bestBid = parseFloat(data.bids[0][0]);
    const bestAsk = parseFloat(data.asks[0][0]);
    const spread = bestAsk - bestBid;
    const spreadPercent = (spread / bestBid * 100).toFixed(4);
    
    console.log('📊 市场数据分析:');
    console.log(`   🟢 最佳买价: $${bestBid.toLocaleString()}`);
    console.log(`   🔴 最佳卖价: $${bestAsk.toLocaleString()}`);
    console.log(`   📏 买卖价差: $${spread.toFixed(2)} (${spreadPercent}%)`);
    console.log('');
    
    // 测试不同limit参数
    console.log('🔄 测试不同limit参数:');
    const limits = [5, 20, 100, 500];
    
    for (const limit of limits) {
      try {
        const limitStartTime = Date.now();
        const limitResponse = await binanceClient.get('/depth', {
          params: {
            symbol: 'BTCUSDT',
            limit: limit
          }
        });
        const limitEndTime = Date.now();
        const limitResponseTime = limitEndTime - limitStartTime;
        
        console.log(`   ✅ limit=${limit}: ${limitResponse.data.bids.length}买单 + ${limitResponse.data.asks.length}卖单 (${limitResponseTime}ms)`);
      } catch (error) {
        console.log(`   ❌ limit=${limit}: ${error.message}`);
      }
    }
    
  } catch (error) {
    console.log('❌ 深度数据获取失败!');
    console.log(`📄 错误信息: ${error.message}`);
    
    if (error.response) {
      console.log(`📊 状态码: ${error.response.status}`);
      console.log(`📋 响应头: ${Object.keys(error.response.headers).join(', ')}`);
      console.log(`📄 响应数据:`, error.response.data);
    } else if (error.request) {
      console.log('📡 网络请求失败，可能原因:');
      console.log('   - 代理服务器未启动');
      console.log('   - 币安API被墙');
      console.log('   - 网络连接问题');
    }
    
    console.log('');
    console.log('💡 解决方案:');
    console.log('   1. 确保代理服务器 (Clash/V2Ray) 正在运行');
    console.log('   2. 检查代理地址配置是否正确');
    console.log('   3. 尝试使用其他代理节点');
    console.log('   4. 检查防火墙设置');
  }
  
  console.log('');
  console.log('==================================================');
  console.log('🏁 深度数据接口测试完成');
}

// 运行测试
testDepthAPI().catch(console.error);