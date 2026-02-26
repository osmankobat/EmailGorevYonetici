import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { createReportTemplateSchema, generateReportSchema } from '../middleware/zodSchemas.js';
import ReportService from '../services/ReportService.js';

const router = Router();

// Get report templates
router.get('/templates', authenticate, async (req, res) => {
  try {
    const templates = await ReportService.getTemplates(req.user.id);
    res.json(templates);
  } catch (error) {
    console.error('Get templates error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create report template
router.post('/templates', authenticate, zodValidate(createReportTemplateSchema), async (req, res) => {
  try {
    const { name, metrics, filters, groupBy, dateRange, chartType } = req.body;

    if (!name || !metrics || !Array.isArray(metrics)) {
      return res.status(400).json({ error: 'Name and metrics are required' });
    }

    const template = await ReportService.saveTemplate(req.user.id, name, {
      metrics,
      filters: filters || {},
      groupBy,
      dateRange: dateRange || { type: 'last30days' },
      chartType: chartType || 'bar'
    });

    res.status(201).json(template);
  } catch (error) {
    console.error('Create template error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete report template
router.delete('/templates/:id', authenticate, async (req, res) => {
  try {
    await ReportService.deleteTemplate(parseInt(req.params.id), req.user.id);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete template error:', error);
    if (error.message === 'Template not found') {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
});

// Generate report
router.post('/generate', authenticate, zodValidate(generateReportSchema), async (req, res) => {
  try {
    const { templateId, metrics, filters, dateRange } = req.body;

    let template;
    if (templateId) {
      const templates = await ReportService.getTemplates(req.user.id);
      template = templates.find(t => t.id === templateId);
      if (!template) {
        return res.status(404).json({ error: 'Template not found' });
      }
    } else {
      template = {
        metrics: metrics || ['taskStats', 'completion'],
        filters: filters || {},
        dateRange: dateRange || { type: 'last30days' }
      };
    }

    const report = await ReportService.generateReport(template);
    res.json(report);
  } catch (error) {
    console.error('Generate report error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get task statistics
router.get('/stats', authenticate, async (req, res) => {
  try {
    const stats = await ReportService.getTaskStats(req.query);
    res.json(stats);
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get time tracking summary
router.get('/time-tracking', authenticate, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    const summary = await ReportService.getTimeTrackingSummary(start, end, req.user.id);
    res.json(summary);
  } catch (error) {
    console.error('Get time tracking error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get productivity report
router.get('/productivity', authenticate, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    const report = await ReportService.getProductivityReport(req.user.id, start, end);
    res.json(report);
  } catch (error) {
    console.error('Get productivity error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Export report to PDF
router.get('/:id/export/pdf', authenticate, async (req, res) => {
  try {
    const templates = await ReportService.getTemplates(req.user.id);
    const template = templates.find(t => t.id === parseInt(req.params.id));

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const report = await ReportService.generateReport(template);

    // Create PDF document
    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="rapor-${template.name}.pdf"`);

    doc.pipe(res);

    // Title
    doc.fontSize(24).font('Helvetica-Bold').text(template.name, { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).font('Helvetica').text(`Oluşturulma: ${new Date().toLocaleString('tr-TR')}`, { align: 'center' });
    doc.moveDown(2);

    // Task Statistics
    if (report.data.taskStats) {
      doc.fontSize(16).font('Helvetica-Bold').text('Görev İstatistikleri');
      doc.moveDown(0.5);
      doc.fontSize(12).font('Helvetica');
      doc.text(`Toplam Görev: ${report.data.taskStats.total}`);

      if (report.data.taskStats.byStatus) {
        doc.moveDown(0.5);
        doc.text('Duruma Göre:');
        Object.entries(report.data.taskStats.byStatus).forEach(([status, count]) => {
          const statusLabel = status === 'pending' ? 'Bekliyor' : status === 'in_progress' ? 'Devam Ediyor' : 'Tamamlandı';
          doc.text(`  • ${statusLabel}: ${count}`);
        });
      }

      if (report.data.taskStats.byPriority) {
        doc.moveDown(0.5);
        doc.text('Önceliğe Göre:');
        Object.entries(report.data.taskStats.byPriority).forEach(([priority, count]) => {
          const priorityLabel = priority === 'high' ? 'Yüksek' : priority === 'medium' ? 'Orta' : 'Düşük';
          doc.text(`  • ${priorityLabel}: ${count}`);
        });
      }
      doc.moveDown();
    }

    // Completion Stats
    if (report.data.completion) {
      doc.fontSize(16).font('Helvetica-Bold').text('Tamamlanma İstatistikleri');
      doc.moveDown(0.5);
      doc.fontSize(12).font('Helvetica');
      doc.text(`Tamamlanan: ${report.data.completion.completed}`);
      doc.text(`Oluşturulan: ${report.data.completion.created}`);
      doc.text(`Geciken: ${report.data.completion.overdue}`);
      if (report.data.completion.completionRate) {
        doc.text(`Tamamlanma Oranı: %${report.data.completion.completionRate.toFixed(1)}`);
      }
      doc.moveDown();
    }

    // Time Tracking
    if (report.data.timeTracking) {
      doc.fontSize(16).font('Helvetica-Bold').text('Zaman Takibi');
      doc.moveDown(0.5);
      doc.fontSize(12).font('Helvetica');
      doc.text(`Toplam Süre: ${Math.round(report.data.timeTracking.totalMinutes / 60)} saat`);
      doc.text(`Kayıt Sayısı: ${report.data.timeTracking.entryCount}`);
      doc.moveDown();
    }

    // Footer
    doc.moveDown(2);
    doc.fontSize(8).fillColor('gray').text('Bu rapor otomatik olarak oluşturulmuştur.', { align: 'center' });

    doc.end();
  } catch (error) {
    console.error('Export PDF error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Export report to Excel
router.get('/:id/export/excel', authenticate, async (req, res) => {
  try {
    const templates = await ReportService.getTemplates(req.user.id);
    const template = templates.find(t => t.id === parseInt(req.params.id));

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const report = await ReportService.generateReport(template);

    // Generate CSV (for full Excel, ExcelJS would be used)
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="report-${template.name}.csv"`);

    let csv = 'Metric,Value\n';
    if (report.data.taskStats) {
      csv += `Total Tasks,${report.data.taskStats.total}\n`;
      Object.entries(report.data.taskStats.byStatus || {}).forEach(([k, v]) => {
        csv += `Status: ${k},${v}\n`;
      });
    }
    if (report.data.completion) {
      csv += `Completed,${report.data.completion.completed}\n`;
      csv += `Created,${report.data.completion.created}\n`;
      csv += `Overdue,${report.data.completion.overdue}\n`;
    }

    res.send(csv);
  } catch (error) {
    console.error('Export Excel error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
