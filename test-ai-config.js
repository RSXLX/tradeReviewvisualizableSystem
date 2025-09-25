// 测试通义千问API配置
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 读取.env文件
function loadEnv() {
  try {
    const envPath = join(__dirname, '.env');
    const envContent = readFileSync(envPath, 'utf8');
    const envVars = {};
    
    envContent.split('\n').forEach(line => {
      const [key, value] = line.split('=');
      if (key && value) {
        envVars[key.trim()] = value.trim();
      }
    });
    
    return envVars;
  } catch (error) {
    console.log('无法读取.env文件:', error.message);
    return {};
  }
}

const env = loadEnv();
const TONGYI_API_KEY = env.VITE_TONGYI_API_KEY || '';

console.log('=== 通义千问API配置测试 ===');
console.log('API密钥:', TONGYI_API_KEY ? '已配置 ✓' : '未配置 ✗');
console.log('密钥长度:', TONGYI_API_KEY?.length || 0);
console.log('密钥前缀:', TONGYI_API_KEY ? TONGYI_API_KEY.substring(0, 10) + '...' : 'N/A');

// 测试API连接
if (TONGYI_API_KEY) {
  console.log('\n正在测试通义千问API连接...');
  
  const testApiConnection = async () => {
    try {
      const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${TONGYI_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'qwen-turbo',
          input: {
            messages: [{
              role: 'user',
              content: '你好，请简单介绍一下你的功能'
            }]
          },
          parameters: {
            max_tokens: 100
          }
        })
      });
      
      const data = await response.json();
      
      if (response.ok && data.output) {
        console.log('API连接测试: 成功 ✓');
        console.log('API响应状态:', response.status);
        console.log('AI回复:', data.output.text?.substring(0, 100) + '...');
        console.log('请求ID:', data.request_id);
      } else {
        console.log('API连接测试: 失败 ✗');
        console.log('响应状态:', response.status);
        console.log('错误信息:', data.message || data.error || '未知错误');
        console.log('错误代码:', data.code || 'N/A');
      }
    } catch (error) {
      console.log('API连接测试: 异常 ✗');
      console.log('异常信息:', error.message);
    }
  };
  
  await testApiConnection();
} else {
  console.log('\n⚠️  未配置API密钥，跳过连接测试');
  console.log('请在.env文件中设置 VITE_TONGYI_API_KEY');
}

console.log('\n=== 测试完成 ===');