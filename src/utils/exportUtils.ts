import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import dayjs from 'dayjs';

// 导出数据类型定义
export interface ExportData {
  title: string;
  data: any[];
  columns?: string[];
  summary?: Record<string, any>;
  charts?: HTMLElement[];
}

// PDF导出配置
export interface PDFExportOptions {
  filename?: string;
  title?: string;
  orientation?: 'portrait' | 'landscape';
  format?: 'a4' | 'a3' | 'letter';
  includeCharts?: boolean;
  includeHeader?: boolean;
  includeFooter?: boolean;
}

// Excel导出配置
export interface ExcelExportOptions {
  filename?: string;
  sheetName?: string;
  includeCharts?: boolean;
  autoWidth?: boolean;
}

/**
 * 导出工具类
 */
export class ExportUtils {
  /**
   * 导出为PDF
   */
  static async exportToPDF(data: ExportData, options: PDFExportOptions = {}): Promise<void> {
    const {
      filename = `交易分析报告_${dayjs().format('YYYY-MM-DD_HH-mm-ss')}.pdf`,
      title = '交易分析报告',
      orientation = 'portrait',
      format = 'a4',
      includeCharts = true,
      includeHeader = true,
      includeFooter = true
    } = options;

    try {
      // 创建PDF文档
      const pdf = new jsPDF({
        orientation,
        unit: 'mm',
        format
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      let yPosition = 20;

      // 添加标题
      if (includeHeader) {
        pdf.setFontSize(20);
        pdf.setFont('helvetica', 'bold');
        pdf.text(title, pageWidth / 2, yPosition, { align: 'center' });
        yPosition += 15;

        // 添加生成时间
        pdf.setFontSize(10);
        pdf.setFont('helvetica', 'normal');
        pdf.text(`生成时间: ${dayjs().format('YYYY-MM-DD HH:mm:ss')}`, pageWidth / 2, yPosition, { align: 'center' });
        yPosition += 20;
      }

      // 添加摘要信息
      if (data.summary) {
        pdf.setFontSize(14);
        pdf.setFont('helvetica', 'bold');
        pdf.text('分析摘要', 20, yPosition);
        yPosition += 10;

        pdf.setFontSize(10);
        pdf.setFont('helvetica', 'normal');
        
        Object.entries(data.summary).forEach(([key, value]) => {
          if (yPosition > pageHeight - 30) {
            pdf.addPage();
            yPosition = 20;
          }
          pdf.text(`${key}: ${value}`, 20, yPosition);
          yPosition += 6;
        });
        yPosition += 10;
      }

      // 添加数据表格
      if (data.data && data.data.length > 0) {
        pdf.setFontSize(14);
        pdf.setFont('helvetica', 'bold');
        pdf.text('详细数据', 20, yPosition);
        yPosition += 10;

        // 简化表格数据显示
        const maxRows = 20; // 限制显示行数
        const displayData = data.data.slice(0, maxRows);
        
        pdf.setFontSize(8);
        pdf.setFont('helvetica', 'normal');
        
        displayData.forEach((row, index) => {
          if (yPosition > pageHeight - 20) {
            pdf.addPage();
            yPosition = 20;
          }
          
          const rowText = Object.entries(row)
            .slice(0, 5) // 限制显示列数
            .map(([key, value]) => `${key}: ${value}`)
            .join(' | ');
          
          pdf.text(`${index + 1}. ${rowText}`, 20, yPosition);
          yPosition += 5;
        });

        if (data.data.length > maxRows) {
          yPosition += 5;
          pdf.text(`... 还有 ${data.data.length - maxRows} 条记录`, 20, yPosition);
          yPosition += 10;
        }
      }

      // 添加图表
      if (includeCharts && data.charts && data.charts.length > 0) {
        for (const chartElement of data.charts) {
          if (yPosition > pageHeight - 100) {
            pdf.addPage();
            yPosition = 20;
          }

          try {
            const canvas = await html2canvas(chartElement, {
              scale: 1,
              useCORS: true,
              allowTaint: true,
              backgroundColor: '#ffffff'
            });

            const imgData = canvas.toDataURL('image/png');
            const imgWidth = pageWidth - 40;
            const imgHeight = (canvas.height * imgWidth) / canvas.width;

            if (yPosition + imgHeight > pageHeight - 20) {
              pdf.addPage();
              yPosition = 20;
            }

            pdf.addImage(imgData, 'PNG', 20, yPosition, imgWidth, imgHeight);
            yPosition += imgHeight + 10;
          } catch (error) {
            console.warn('图表导出失败:', error);
          }
        }
      }

      // 添加页脚
      if (includeFooter) {
        const totalPages = pdf.internal.pages.length - 1;
        for (let i = 1; i <= totalPages; i++) {
          pdf.setPage(i);
          pdf.setFontSize(8);
          pdf.text(`第 ${i} 页，共 ${totalPages} 页`, pageWidth / 2, pageHeight - 10, { align: 'center' });
        }
      }

      // 保存PDF
      pdf.save(filename);
    } catch (error) {
      console.error('PDF导出失败:', error);
      throw new Error('PDF导出失败，请重试');
    }
  }

  /**
   * 导出为Excel
   */
  static async exportToExcel(data: ExportData, options: ExcelExportOptions = {}): Promise<void> {
    const {
      filename = `交易数据_${dayjs().format('YYYY-MM-DD_HH-mm-ss')}.xlsx`,
      sheetName = '交易数据',
      autoWidth = true
    } = options;

    try {
      // 创建工作簿
      const workbook = XLSX.utils.book_new();

      // 准备数据
      let exportData = data.data;
      
      // 如果有摘要信息，添加到数据开头
      if (data.summary) {
        const summaryData = Object.entries(data.summary).map(([key, value]) => ({
          '项目': key,
          '数值': value,
          '': '',
          ' ': '',
          '  ': ''
        }));
        
        // 添加空行分隔
        summaryData.push({
          '项目': '',
          '数值': '',
          '': '',
          ' ': '',
          '  ': ''
        });
        
        exportData = [...summaryData, ...exportData];
      }

      // 创建工作表
      const worksheet = XLSX.utils.json_to_sheet(exportData);

      // 自动调整列宽
      if (autoWidth) {
        const colWidths: any[] = [];
        const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
        
        for (let col = range.s.c; col <= range.e.c; col++) {
          let maxWidth = 10;
          
          for (let row = range.s.r; row <= range.e.r; row++) {
            const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
            const cell = worksheet[cellAddress];
            
            if (cell && cell.v) {
              const cellValue = String(cell.v);
              maxWidth = Math.max(maxWidth, cellValue.length);
            }
          }
          
          colWidths.push({ wch: Math.min(maxWidth + 2, 50) });
        }
        
        worksheet['!cols'] = colWidths;
      }

      // 添加工作表到工作簿
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

      // 生成Excel文件
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      
      // 保存文件
      saveAs(blob, filename);
    } catch (error) {
      console.error('Excel导出失败:', error);
      throw new Error('Excel导出失败，请重试');
    }
  }

  /**
   * 导出图表为图片
   */
  static async exportChartAsImage(chartElement: HTMLElement, filename?: string): Promise<void> {
    const defaultFilename = `图表_${dayjs().format('YYYY-MM-DD_HH-mm-ss')}.png`;
    
    try {
      const canvas = await html2canvas(chartElement, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff'
      });

      canvas.toBlob((blob) => {
        if (blob) {
          saveAs(blob, filename || defaultFilename);
        }
      }, 'image/png');
    } catch (error) {
      console.error('图表导出失败:', error);
      throw new Error('图表导出失败，请重试');
    }
  }

  /**
   * 批量导出多个图表
   */
  static async exportMultipleCharts(charts: { element: HTMLElement; name: string }[]): Promise<void> {
    const timestamp = dayjs().format('YYYY-MM-DD_HH-mm-ss');
    
    for (const chart of charts) {
      try {
        await this.exportChartAsImage(chart.element, `${chart.name}_${timestamp}.png`);
        // 添加延迟避免浏览器阻塞
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch (error) {
        console.warn(`图表 ${chart.name} 导出失败:`, error);
      }
    }
  }

  /**
   * 获取导出数据的统计信息
   */
  static getExportStats(data: any[]): Record<string, any> {
    if (!data || data.length === 0) {
      return { 总记录数: 0 };
    }

    const stats: Record<string, any> = {
      总记录数: data.length,
      导出时间: dayjs().format('YYYY-MM-DD HH:mm:ss')
    };

    // 尝试计算数值字段的统计信息
    const numericFields = Object.keys(data[0]).filter(key => {
      const value = data[0][key];
      return typeof value === 'number' || (!isNaN(Number(value)) && value !== '');
    });

    numericFields.forEach(field => {
      const values = data.map(item => Number(item[field])).filter(val => !isNaN(val));
      if (values.length > 0) {
        stats[`${field}_总和`] = values.reduce((sum, val) => sum + val, 0).toFixed(4);
        stats[`${field}_平均值`] = (values.reduce((sum, val) => sum + val, 0) / values.length).toFixed(4);
        stats[`${field}_最大值`] = Math.max(...values).toFixed(4);
        stats[`${field}_最小值`] = Math.min(...values).toFixed(4);
      }
    });

    return stats;
  }
}

export default ExportUtils;