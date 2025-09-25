import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { traeBadgePlugin } from 'vite-plugin-trae-solo-badge'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // 加载环境变量
  const env = loadEnv(mode, process.cwd(), '');
  
  // 在配置函数中读取环境变量
  const proxyUrl = env.VITE_PROXY_URL;
  const binanceApiKey = env.VITE_BINANCE_API_KEY;
  const tongyiApiKey = env.VITE_TONGYI_API_KEY;
  
  // 调试信息
  console.log('🔍 环境变量调试:');
  console.log('VITE_PROXY_URL:', proxyUrl);
  console.log('VITE_BINANCE_API_KEY:', binanceApiKey ? '已设置' : '未设置');
  console.log('VITE_TONGYI_API_KEY:', tongyiApiKey ? '已设置' : '未设置');
  
  return {
    build: {
      sourcemap: 'hidden',
    },
    server: {
      proxy: {
        '/api/ai': {
          target: 'https://dashscope.aliyuncs.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/ai/, '/api/v1/services/aigc/text-generation/generation'),
          configure: (proxy, options) => {
            proxy.on('proxyReq', (proxyReq, req, res) => {
              // 添加必要的请求头
              proxyReq.setHeader('Content-Type', 'application/json');
              // 添加Authorization头
              if (tongyiApiKey) {
                proxyReq.setHeader('Authorization', `Bearer ${tongyiApiKey}`);
              }
            });
          }
        },
        '/api/binance': {
          target: 'https://api.binance.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/binance/, ''),
          configure: async (proxy, options) => {
            // 配置代理服务器 (如果有的话)
            if (proxyUrl) {
              const { HttpsProxyAgent } = await import('https-proxy-agent');
              options.agent = new HttpsProxyAgent(proxyUrl);
              console.log(`🌐 币安API代理已配置: ${proxyUrl}`);
            }
            
            // 设置默认请求头
            options.headers = {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              ...(binanceApiKey && { 'X-MBX-APIKEY': binanceApiKey })
            };
            
            proxy.on('proxyReq', (proxyReq, req, res) => {
              console.log(`🔄 代理请求: ${req.method} ${req.url} -> ${proxyReq.path}`);
              if (proxyUrl) {
                console.log(`🌐 使用代理: ${proxyUrl}`);
              } else {
                console.log('⚠️  未配置代理，直连可能失败');
              }
            });
            
            proxy.on('proxyRes', (proxyRes, req, res) => {
              console.log(`✅ 代理响应: ${proxyRes.statusCode} ${req.url}`);
            });
            
            proxy.on('error', (err, req, res) => {
              console.error('❌ 币安API代理错误:', err.message);
              console.error('📍 请求URL:', req.url);
              if ((err as any).code === 'ECONNRESET' || (err as any).code === 'ETIMEDOUT') {
                console.error('💡 建议: 检查代理配置或使用模拟数据');
              }
              // 返回降级响应
              if (!res.headersSent) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ 
                  error: proxyUrl ? 'Proxy connection failed' : 'Direct connection failed', 
                  message: err.message 
                }));
              }
            });
          }
        }
      }
    },
    plugins: [
      react(),
      traeBadgePlugin({
        variant: 'dark',
        position: 'bottom-right',
        prodOnly: true,
        clickable: true,
        clickUrl: 'https://www.trae.ai/solo?showJoin=1',
        autoTheme: true,
        autoThemeTarget: '#root'
      }), 
      tsconfigPaths()
    ],
  };
})
