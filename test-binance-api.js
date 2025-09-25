// 币安API连接诊断工具
import axios from 'axios';
import crypto from 'crypto';
import dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

// 币安API配置
const BINANCE_API_KEY = process.env.VITE_BINANCE_API_KEY;
const BINANCE_API_SECRET = process.env.VITE_BINANCE_API_SECRET;
const PROXY_URL = process.env.VITE_PROXY_URL;

// 生成币安API签名 (参考python-binance)
function generateSignature(queryString, secret) {
  return crypto.createHmac('sha256', secret).update(queryString).digest('hex');
}

// 创建带认证的axios实例
function createBinanceClient() {
  const client = axios.create({
    baseURL: 'https://api.binance.com',
    timeout: 10000,
    headers: {
      'X-MBX-APIKEY': BINANCE_API_KEY
    }
  });
  
  // 如果配置了代理，使用代理
  if (PROXY_URL) {
    const proxyConfig = new URL(PROXY_URL);
    client.defaults.proxy = {
      host: proxyConfig.hostname,
      port: parseInt(proxyConfig.port),
      protocol: proxyConfig.protocol.replace(':', '')
    };
    console.log(`🔄 使用代理: ${PROXY_URL}`);
  }
  
  return client;
}

// 网络连接诊断
async function diagnoseNetworkConnection() {
  console.log('🔍 开始币安API连接诊断...');
  console.log('=' .repeat(50));
  
  // 检查API密钥配置
  console.log('\n🔑 API密钥配置检查');
  if (!BINANCE_API_KEY || !BINANCE_API_SECRET) {
    console.log('❌ 币安API密钥未配置');
    console.log('💡 请在.env文件中配置 VITE_BINANCE_API_KEY 和 VITE_BINANCE_API_SECRET');
    return;
  }
  console.log('✅ API密钥已配置');
  console.log(`📋 API Key: ${BINANCE_API_KEY.substring(0, 8)}...${BINANCE_API_KEY.substring(-8)}`);
  console.log(`📋 Secret: ${BINANCE_API_SECRET.substring(0, 8)}...${BINANCE_API_SECRET.substring(-8)}`);
  
  // 1. 基础网络连接测试
  console.log('\n📡 1. 基础网络连接测试');
  try {
    const response = await axios.get('https://httpbin.org/get', { timeout: 5000 });
    console.log('✅ 基础网络连接正常');
  } catch (error) {
    console.log('❌ 基础网络连接失败:', error.message);
    console.log('💡 建议: 检查网络连接或防火墙设置');
  }
  
  // 2. 币安API直连测试
  console.log('\n🌐 2. 币安API直连测试');
  const binanceClient = createBinanceClient();
  
  // 公开API测试 (无需签名)
  const publicEndpoints = [
    { name: 'Ping', path: '/api/v3/ping' },
    { name: 'Server Time', path: '/api/v3/time' },
    { name: 'Exchange Info', path: '/api/v3/exchangeInfo?symbol=BTCUSDT' },
    { name: 'Ticker Price', path: '/api/v3/ticker/price?symbol=BTCUSDT' },
    { name: 'Kline Data', path: '/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=5' }
  ];
  
  for (const endpoint of publicEndpoints) {
    try {
      const response = await binanceClient.get(endpoint.path);
      console.log(`✅ ${endpoint.name}: 连接成功 (${response.status})`);
      if (endpoint.name === 'Server Time' && response.data.serverTime) {
        const serverTime = new Date(response.data.serverTime);
        console.log(`   📅 服务器时间: ${serverTime.toLocaleString()}`);
      }
    } catch (error) {
      console.log(`❌ ${endpoint.name}: ${error.message}`);
      if (error.code === 'ECONNRESET') {
        console.log('   💡 网络连接被重置，可能是网络限制或GFW阻断');
      } else if (error.code === 'ENOTFOUND') {
        console.log('   💡 DNS解析失败，检查DNS设置');
      } else if (error.code === 'ETIMEDOUT') {
        console.log('   💡 连接超时，可能需要代理');
      }
    }
  }
  
  // 3. 认证API测试 (需要签名)
  console.log('\n🔐 3. 认证API测试');
  try {
    // 获取账户信息 (需要签名)
    const timestamp = Date.now();
    const queryString = `timestamp=${timestamp}`;
    const signature = generateSignature(queryString, BINANCE_API_SECRET);
    
    const accountResponse = await binanceClient.get(`/api/v3/account?${queryString}&signature=${signature}`);
    console.log('✅ 账户信息查询成功');
    console.log(`   💰 账户类型: ${accountResponse.data.accountType}`);
    console.log(`   ⚖️  权限: ${accountResponse.data.permissions.join(', ')}`);
    console.log(`   💳 资产数量: ${accountResponse.data.balances.filter(b => parseFloat(b.free) > 0).length} 种`);
    
    // 显示主要资产
    const mainAssets = accountResponse.data.balances
      .filter(balance => parseFloat(balance.free) > 0 || parseFloat(balance.locked) > 0)
      .slice(0, 5);
    if (mainAssets.length > 0) {
      console.log('   📊 主要资产:');
      mainAssets.forEach(asset => {
        const free = parseFloat(asset.free);
        const locked = parseFloat(asset.locked);
        if (free > 0 || locked > 0) {
          console.log(`      ${asset.asset}: ${free} (可用) + ${locked} (锁定)`);
        }
      });
    }
  } catch (error) {
    console.log('❌ 账户信息查询失败:', error.message);
    if (error.response) {
      console.log(`   📊 错误状态码: ${error.response.status}`);
      console.log(`   📄 错误详情:`, error.response.data);
      if (error.response.status === 401) {
        console.log('   💡 API密钥无效或权限不足');
      } else if (error.response.status === 403) {
        console.log('   💡 API密钥被禁用或IP限制');
      }
    }
  }
  
  // 4. 本地开发服务器测试
   console.log('\n🖥️  4. 本地开发服务器测试');
  try {
    const response = await axios.get('http://localhost:5174/', { timeout: 5000 });
    console.log('✅ 本地开发服务器运行正常');
  } catch (error) {
    console.log('❌ 本地开发服务器连接失败:', error.message);
    console.log('💡 建议: 确保 npm run dev 正在运行');
    return;
  }
  
  // 5. 代理端点测试
  console.log('\n🔄 5. 代理端点详细测试');
  const proxyEndpoints = [
    { name: 'Ping代理', url: 'http://localhost:5174/api/binance/ping' },
    { name: 'Time代理', url: 'http://localhost:5174/api/binance/time' },
    { name: 'K线代理', url: 'http://localhost:5174/api/binance/klines?symbol=BTCUSDT&interval=1h&limit=5' },
    { name: '价格代理', url: 'http://localhost:5174/api/binance/ticker/price?symbol=BTCUSDT' },
    { name: '深度数据代理', url: 'http://localhost:5174/api/binance/depth?symbol=BTCUSDT&limit=10' }
  ];
  
  for (const endpoint of proxyEndpoints) {
    try {
      console.log(`\n🔍 测试: ${endpoint.name}`);
      console.log(`📍 URL: ${endpoint.url}`);
      
      const response = await axios.get(endpoint.url, { 
        timeout: 15000,
        validateStatus: () => true // 接受所有状态码
      });
      
      console.log(`📊 状态码: ${response.status}`);
      console.log(`📋 响应头:`, Object.keys(response.headers).slice(0, 5).join(', '));
      
      if (response.status === 200) {
        console.log('✅ 代理请求成功');
        if (response.data) {
          console.log('📦 数据长度:', JSON.stringify(response.data).length, '字符');
        }
      } else if (response.status === 500) {
        console.log('❌ 服务器内部错误 (500)');
        console.log('📄 错误详情:', response.data || '无详细信息');
        console.log('💡 可能原因:');
        console.log('   - 币安API被墙或限制访问');
        console.log('   - 代理配置错误');
        console.log('   - API密钥问题');
        console.log('   - 请求参数格式错误');
      } else {
        console.log(`⚠️  意外状态码: ${response.status}`);
        console.log('📄 响应内容:', response.data);
      }
    } catch (error) {
      console.log(`❌ ${endpoint.name} 请求失败:`, error.message);
      if (error.response) {
        console.log(`📊 错误状态码: ${error.response.status}`);
        console.log(`📄 错误内容:`, error.response.data);
      }
    }
  }
  
  // 6. 网络环境分析
  console.log('\n🌍 6. 网络环境分析');
  console.log('🔍 检查项目:');
  console.log('   - 是否在中国大陆网络环境');
  console.log('   - 是否配置了代理 (Clash/V2Ray等)');
  console.log('   - 防火墙是否阻止了币安域名');
  console.log('   - DNS是否被污染');
  
  console.log('\n💡 解决方案建议:');
  console.log('1. 🚀 使用代理: 配置Clash或V2Ray代理');
  console.log('2. 📊 使用模拟数据: 项目已内置模拟数据功能');
  console.log('3. 🔄 使用其他数据源: 如WEEX API (已配置)');
  console.log('4. 🌐 使用VPN: 连接海外网络');
  
  console.log('\n' + '=' .repeat(50));
  console.log('🏁 诊断完成');
}

// 运行诊断
diagnoseNetworkConnection().catch(console.error);