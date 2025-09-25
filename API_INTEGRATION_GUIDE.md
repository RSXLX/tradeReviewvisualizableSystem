# API集成指南

本文档介绍如何配置和使用项目中集成的各种API服务。

## 📊 市场数据API

### WEEX API (主要数据源)

**基础URL**: `https://api-contract.weex.com`

#### 支持的接口:

1. **获取服务器时间**
   ```
   GET /capi/v2/market/time
   ```

2. **获取合约信息**
   ```
   GET /capi/v2/market/contract_info
   参数: symbol (可选)
   ```

3. **获取K线数据**
   ```
   GET /capi/v2/market/candles
   参数: 
   - symbol: 交易对 (如: cmt_btcusdt)
   - granularity: 时间粒度 [1m,5m,15m,30m,1h,4h,12h,1d,1w]
   - startTime: 开始时间 (可选)
   - endTime: 结束时间 (可选)
   - limit: 数据条数 (默认100，最大1000)
   ```

4. **获取持仓量**
   ```
   GET /capi/v2/market/open_interest
   参数: symbol (必填)
   ```

#### 支持的交易对:
- `cmt_btcusdt` - BTC/USDT
- `cmt_ethusdt` - ETH/USDT
- `cmt_adausdt` - ADA/USDT
- `cmt_solusdt` - SOL/USDT

### 币安API (备用数据源)

**基础URL**: `https://api.binance.com/api/v3`

当WEEX API不可用时，系统会自动切换到币安API作为备用数据源。

## 📰 新闻API

### BlockBeats API (主要新闻源)

**基础URL**: `https://api.blockbeats.cn/v2`

#### 支持的接口:

1. **获取快讯**
   ```
   GET /newsflash/newestList
   参数:
   - start_time: 开始时间戳
   - ios: -2 (固定参数)
   - detective: -2 (固定参数)
   - page: 页码 (默认1)
   - size: 每页数量 (默认10)
   ```

2. **获取文章** (待更新)
   ```
   GET /open-api/open-information
   参数:
   - page: 页码 (默认1)
   - size: 每页数量 (默认10)
   - type: 新闻类型 (push=重要新闻)
   - lang: 语言 (cn=中文, en=英文, cht=繁体中文)
   ```

#### 必需的请求头:
```
Lang: cn
Origin: https://www.theblockbeats.info
Referer: https://www.theblockbeats.info/
User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36
Accept: application/json, text/plain, */*
Accept-Language: zh-CN,zh;q=0.9
```

#### 响应格式 (v2):
```json
{
  "code": 0,
  "msg": "成功",
  "data": {
    "list": [
      {
        "id": 157930,
        "title": "新闻标题",
        "content": "新闻内容",
        "img_url": "图片URL",
        "url": "详情链接",
        "add_time": 1758164083,
        "lang": "cn"
      }
    ]
  }
}
```

### NewsAPI (备用新闻源)

**基础URL**: `https://newsapi.org/v2`

需要API密钥，当BlockBeats API不可用时作为备用。

## 🤖 AI服务

### 阿里通义千问API

**基础URL**: `https://dashscope.aliyuncs.com/api/v1`

#### 配置要求:
- 需要有效的API密钥
- 在环境变量中设置 `VITE_TONGYI_API_KEY`

#### 功能:
- 交易数据分析
- 策略建议生成
- 市场趋势预测
- 风险评估

## ⚙️ 环境配置

### 环境变量设置

创建 `.env` 文件并添加以下配置:

```env
# AI服务配置
VITE_TONGYI_API_KEY=your_tongyi_api_key_here

# 新闻API配置 (可选)
VITE_NEWS_API_KEY=your_newsapi_key_here
```

### API密钥获取

1. **阿里通义千问API**:
   - 访问 [阿里云控制台](https://dashscope.console.aliyun.com/)
   - 创建应用并获取API密钥

2. **NewsAPI** (可选):
   - 访问 [NewsAPI官网](https://newsapi.org/)
   - 注册账户并获取免费API密钥

## 🔧 使用方法

### 在代码中使用服务

```typescript
import { marketDataService, newsService, aiService } from '../services';

// 获取市场数据
const priceData = await marketDataService.getCryptoPrice('cmt_btcusdt');

// 获取新闻
const news = await newsService.getCryptoFlash(1, 10);

// AI分析
const analysis = await aiService.sendChatMessage('分析BTC走势', 'conversation_id');
```

### 错误处理

所有API调用都返回统一的响应格式:

```typescript
interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: number;
}
```

示例:
```typescript
const response = await marketDataService.getCryptoPrice('cmt_btcusdt');
if (response.success && response.data) {
  console.log('价格:', response.data.price);
} else {
  console.error('获取价格失败:', response.error);
}
```

## 🚀 缓存机制

系统内置了智能缓存机制:

- **市场数据**: 30秒缓存
- **新闻数据**: 5分钟缓存
- **AI响应**: 10分钟缓存

缓存可以减少API调用频率，提高响应速度。

## 🔍 故障排除

### 常见问题

1. **API调用失败**
   - 检查网络连接
   - 验证API密钥是否正确
   - 查看浏览器控制台错误信息

2. **数据不更新**
   - 清除浏览器缓存
   - 检查缓存过期时间
   - 手动刷新数据

3. **AI服务不可用**
   - 确认API密钥已正确配置
   - 检查阿里云账户余额
   - 验证API调用限制

### 调试模式

在浏览器控制台中查看详细的API调用日志:

```javascript
// 启用调试模式
localStorage.setItem('debug', 'true');

// 查看缓存状态
console.log(cacheManager.getStats());
```

## 📈 性能优化

### 建议

1. **合理设置刷新频率**
   - 市场数据: 30秒-1分钟
   - 新闻数据: 5-10分钟
   - AI分析: 按需调用

2. **使用缓存**
   - 避免频繁的重复API调用
   - 合理设置缓存过期时间

3. **错误重试**
   - 系统自动重试失败的API调用
   - 使用备用数据源确保服务可用性

## 📞 技术支持

如果遇到问题，请:

1. 查看浏览器控制台错误信息
2. 检查网络连接和API密钥配置
3. 参考本文档的故障排除部分
4. 联系技术支持团队

---

**更新时间**: 2024年1月
**版本**: v1.0.0