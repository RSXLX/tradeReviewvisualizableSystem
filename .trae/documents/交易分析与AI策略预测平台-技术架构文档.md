# 交易分析与AI策略预测平台 - 技术架构文档

## 1. 架构设计

```mermaid
graph TD
    A[用户浏览器] --> B[React前端应用]
    B --> C[FastAPI后端服务]
    C --> D[PostgreSQL数据库]
    C --> E[OpenAI API服务]
    C --> F[交易所API]
    C --> G[Redis缓存]
    
    subgraph "前端层"
        B
    end
    
    subgraph "后端层"
        C
        G
    end
    
    subgraph "数据层"
        D
    end
    
    subgraph "外部服务"
        E
        F
    end
```

## 2. 技术描述

* 前端：React\@18 + TypeScript + Ant Design + ECharts + Tailwind CSS + Vite

* 后端：Python FastAPI + Pydantic + SQLAlchemy + Alembic

* 数据库：PostgreSQL\@15 + Redis\@7

* AI服务：OpenAI GPT-4 API + 本地时间序列模型

* 部署：Docker + Nginx + PM2

## 3. 路由定义

| 路由                   | 用途                |
| -------------------- | ----------------- |
| /                    | 首页，展示平台介绍和功能导航    |
| /login               | 登录页面，用户身份验证       |
| /register            | 注册页面，新用户注册        |
| /dashboard           | 分析仪表板，数据可视化主页     |
| /data-management     | 数据管理页，文件上传和数据源配置  |
| /ai-analysis         | AI分析页，自然语言对话和报告生成 |
| /strategy-prediction | 策略预测页，市场预测和AI策略   |
| /profile             | 用户中心，账户设置和订阅管理    |
| /reports             | 报告中心，历史分析报告查看     |

## 4. API定义

### 4.1 核心API

**用户认证相关**

```
POST /api/auth/login
```

请求参数：

| 参数名      | 参数类型   | 是否必需 | 描述   |
| -------- | ------ | ---- | ---- |
| email    | string | true | 用户邮箱 |
| password | string | true | 用户密码 |

响应参数：

| 参数名           | 参数类型   | 描述      |
| ------------- | ------ | ------- |
| access\_token | string | JWT访问令牌 |
| token\_type   | string | 令牌类型    |
| user\_info    | object | 用户基本信息  |

示例：

```json
{
  "email": "trader@example.com",
  "password": "securepassword123"
}
```

**数据导入相关**

```
POST /api/data/upload
```

请求参数：

| 参数名          | 参数类型   | 是否必需  | 描述                       |
| ------------ | ------ | ----- | ------------------------ |
| file         | file   | true  | 交易数据文件                   |
| data\_source | string | true  | 数据来源（binance/okx/manual） |
| description  | string | false | 数据描述                     |

响应参数：

| 参数名            | 参数类型    | 描述     |
| -------------- | ------- | ------ |
| upload\_id     | string  | 上传任务ID |
| status         | string  | 处理状态   |
| records\_count | integer | 记录数量   |

**AI分析相关**

```
POST /api/ai/chat
```

请求参数：

| 参数名           | 参数类型   | 是否必需  | 描述    |
| ------------- | ------ | ----- | ----- |
| message       | string | true  | 用户问题  |
| context\_type | string | false | 上下文类型 |
| user\_id      | string | true  | 用户ID  |

响应参数：

| 参数名          | 参数类型   | 描述   |
| ------------ | ------ | ---- |
| response     | string | AI回答 |
| suggestions  | array  | 相关建议 |
| charts\_data | object | 图表数据 |

**策略预测相关**

```
POST /api/strategy/predict
```

请求参数：

| 参数名              | 参数类型    | 是否必需  | 描述   |
| ---------------- | ------- | ----- | ---- |
| symbol           | string  | true  | 交易对  |
| timeframe        | string  | true  | 时间周期 |
| prediction\_days | integer | false | 预测天数 |

响应参数：

| 参数名              | 参数类型   | 描述   |
| ---------------- | ------ | ---- |
| prediction       | object | 预测结果 |
| confidence       | float  | 置信度  |
| strategy\_advice | string | 策略建议 |

## 5. 服务器架构图

```mermaid
graph TD
    A[客户端请求] --> B[Nginx负载均衡]
    B --> C[FastAPI应用层]
    C --> D[业务逻辑层]
    D --> E[数据访问层]
    E --> F[(PostgreSQL数据库)]
    
    C --> G[AI服务层]
    G --> H[OpenAI API]
    G --> I[本地模型服务]
    
    C --> J[缓存层]
    J --> K[(Redis缓存)]
    
    C --> L[外部API层]
    L --> M[交易所API]
    
    subgraph "应用服务器"
        C
        D
        E
        G
        J
        L
    end
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    USER ||--o{ TRADING_DATA : owns
    USER ||--o{ AI_CONVERSATION : has
    USER ||--o{ STRATEGY_PREDICTION : requests
    TRADING_DATA ||--o{ ANALYSIS_REPORT : generates
    
    USER {
        uuid id PK
        string email
        string password_hash
        string name
        string user_type
        timestamp created_at
        timestamp updated_at
    }
    
    TRADING_DATA {
        uuid id PK
        uuid user_id FK
        timestamp trade_time
        string symbol
        string direction
        decimal open_price
        decimal close_price
        decimal quantity
        decimal fee
        decimal pnl
        decimal balance
        string data_source
        timestamp created_at
    }
    
    AI_CONVERSATION {
        uuid id PK
        uuid user_id FK
        text user_message
        text ai_response
        string context_type
        json metadata
        timestamp created_at
    }
    
    STRATEGY_PREDICTION {
        uuid id PK
        uuid user_id FK
        string symbol
        string timeframe
        json prediction_data
        float confidence
        text strategy_advice
        timestamp created_at
        timestamp expires_at
    }
    
    ANALYSIS_REPORT {
        uuid id PK
        uuid user_id FK
        string report_type
        json report_data
        string status
        timestamp created_at
        timestamp updated_at
    }
```

### 6.2 数据定义语言

**用户表 (users)**

```sql
-- 创建用户表
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    user_type VARCHAR(20) DEFAULT 'individual' CHECK (user_type IN ('individual', 'team', 'developer')),
    subscription_plan VARCHAR(20) DEFAULT 'free' CHECK (subscription_plan IN ('free', 'pro', 'enterprise')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_user_type ON users(user_type);
```

**交易数据表 (trading\_data)**

```sql
-- 创建交易数据表
CREATE TABLE trading_data (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    trade_time TIMESTAMP WITH TIME ZONE NOT NULL,
    symbol VARCHAR(20) NOT NULL,
    direction VARCHAR(10) NOT NULL CHECK (direction IN ('long', 'short')),
    open_price DECIMAL(20, 8) NOT NULL,
    close_price DECIMAL(20, 8),
    quantity DECIMAL(20, 8) NOT NULL,
    fee DECIMAL(20, 8) DEFAULT 0,
    pnl DECIMAL(20, 8),
    balance DECIMAL(20, 8),
    data_source VARCHAR(20) DEFAULT 'manual',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_trading_data_user_id ON trading_data(user_id);
CREATE INDEX idx_trading_data_trade_time ON trading_data(trade_time DESC);
CREATE INDEX idx_trading_data_symbol ON trading_data(symbol);
CREATE INDEX idx_trading_data_pnl ON trading_data(pnl DESC);
```

**AI对话表 (ai\_conversations)**

```sql
-- 创建AI对话表
CREATE TABLE ai_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_message TEXT NOT NULL,
    ai_response TEXT NOT NULL,
    context_type VARCHAR(50) DEFAULT 'general',
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_ai_conversations_user_id ON ai_conversations(user_id);
CREATE INDEX idx_ai_conversations_created_at ON ai_conversations(created_at DESC);
CREATE INDEX idx_ai_conversations_context_type ON ai_conversations(context_type);
```

**策略预测表 (strategy\_predictions)**

```sql
-- 创建策略预测表
CREATE TABLE strategy_predictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symbol VARCHAR(20) NOT NULL,
    timeframe VARCHAR(10) NOT NULL,
    prediction_data JSONB NOT NULL,
    confidence FLOAT CHECK (confidence >= 0 AND confidence <= 1),
    strategy_advice TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- 创建索引
CREATE INDEX idx_strategy_predictions_user_id ON strategy_predictions(user_id);
CREATE INDEX idx_strategy_predictions_symbol ON strategy_predictions(symbol);
CREATE INDEX idx_strategy_predictions_created_at ON strategy_predictions(created_at DESC);
CREATE INDEX idx_strategy_predictions_expires_at ON strategy_predictions(expires_at);
```

**分析报告表 (analysis\_reports)**

```sql
-- 创建分析报告表
CREATE TABLE analysis_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    report_type VARCHAR(50) NOT NULL,
    report_data JSONB NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_analysis_reports_user_id ON analysis_reports(user_id);
CREATE INDEX idx_analysis_reports_report_type ON analysis_reports(report_type);
CREATE INDEX idx_analysis_reports_status ON analysis_reports(status);
CREATE INDEX idx_analysis_reports_created_at ON analysis_reports(created_at DESC);
```

**初始化数据**

```sql
-- 插入示例用户
INSERT INTO users (email, password_hash, name, user_type) VALUES
('demo@trader.com', '$2b$12$example_hash', '演示用户', 'individual'),
('team@trader.com', '$2b$12$example_hash', '团队用户', 'team');

-- 插入示例交易数据
INSERT INTO trading_data (user_id, trade_time, symbol, direction, open_price, close_price, quantity, pnl, data_source)
SELECT 
    (SELECT id FROM users WHERE email = 'demo@trader.com'),
    NOW() - INTERVAL '1 day' * generate_series(1, 30),
    'BTCUSDT',
    CASE WHEN random() > 0.5 THEN 'long' ELSE 'short' END,
    45000 + random() * 10000,
    45000 + random() * 10000,
    0.1 + random() * 0.9,
    (random() - 0.5) * 1000,
    'demo';
```

