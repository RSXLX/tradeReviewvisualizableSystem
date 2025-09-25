const XLSX = require('xlsx');
const path = require('path');

// 读取Excel文件
const filePath = path.join(__dirname, 'src', 'resource', 'tradeData.xlsx');

try {
  // 读取工作簿
  const workbook = XLSX.readFile(filePath);
  
  // 获取所有工作表名称
  const sheetNames = workbook.SheetNames;
  console.log('工作表名称:', sheetNames);
  
  // 分析每个工作表
  sheetNames.forEach((sheetName, index) => {
    console.log(`\n=== 工作表 ${index + 1}: ${sheetName} ===`);
    
    const worksheet = workbook.Sheets[sheetName];
    
    // 获取工作表范围
    const range = XLSX.utils.decode_range(worksheet['!ref']);
    console.log('数据范围:', worksheet['!ref']);
    console.log('行数:', range.e.r + 1);
    console.log('列数:', range.e.c + 1);
    
    // 转换为JSON格式
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    
    // 显示前几行数据
    console.log('\n前5行数据:');
    jsonData.slice(0, 5).forEach((row, rowIndex) => {
      console.log(`第${rowIndex + 1}行:`, row);
    });
    
    // 如果有表头，分析字段结构
    if (jsonData.length > 0) {
      const headers = jsonData[0];
      console.log('\n字段分析:');
      headers.forEach((header, colIndex) => {
        if (header) {
          // 分析该列的数据类型
          const sampleValues = jsonData.slice(1, 6).map(row => row[colIndex]).filter(val => val !== undefined && val !== null && val !== '');
          console.log(`- ${header} (列${colIndex + 1}):`, sampleValues.slice(0, 3));
        }
      });
    }
    
    // 转换为对象数组格式
    const objectData = XLSX.utils.sheet_to_json(worksheet);
    console.log('\n对象格式示例 (前3条):');
    objectData.slice(0, 3).forEach((obj, index) => {
      console.log(`记录${index + 1}:`, obj);
    });
  });
  
} catch (error) {
  console.error('读取Excel文件时出错:', error.message);
  console.error('请确保文件路径正确:', filePath);
}