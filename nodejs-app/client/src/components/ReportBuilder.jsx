import { useState, useEffect } from 'react';
import api from '../services/api';

export default function ReportBuilder({ onGenerate, onSave }) {
  const [name, setName] = useState('');
  const [metrics, setMetrics] = useState(['taskStats', 'completion']);
  const [dateRange, setDateRange] = useState({ type: 'last30days' });
  const [chartType, setChartType] = useState('bar');
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(false);

  const availableMetrics = [
    { id: 'taskStats', label: 'Görev İstatistikleri', description: 'Durum, öncelik ve kategori dağılımı' },
    { id: 'completion', label: 'Tamamlanma Metrikleri', description: 'Tamamlanan, oluşturulan ve geciken görevler' },
    { id: 'timeTracking', label: 'Zaman Takibi', description: 'Harcanan süre analizi' },
    { id: 'productivity', label: 'Verimlilik', description: 'Kişisel verimlilik raporu' }
  ];

  const dateRangeOptions = [
    { value: 'last7days', label: 'Son 7 Gün' },
    { value: 'last30days', label: 'Son 30 Gün' },
    { value: 'thisMonth', label: 'Bu Ay' },
    { value: 'lastMonth', label: 'Geçen Ay' },
    { value: 'custom', label: 'Özel Tarih' }
  ];

  const chartTypes = [
    { value: 'bar', label: 'Çubuk Grafik' },
    { value: 'pie', label: 'Pasta Grafik' },
    { value: 'line', label: 'Çizgi Grafik' },
    { value: 'table', label: 'Tablo' }
  ];

  const toggleMetric = (metricId) => {
    setMetrics(prev =>
      prev.includes(metricId)
        ? prev.filter(m => m !== metricId)
        : [...prev, metricId]
    );
  };

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const response = await api.post('/reports/generate', {
        metrics,
        filters,
        dateRange
      });
      onGenerate?.(response.data);
    } catch (error) {
      console.error('Rapor oluşturulurken hata:', error);
      alert('Rapor oluşturulamadı');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      alert('Lütfen şablon adı girin');
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/reports/templates', {
        name: name.trim(),
        metrics,
        filters,
        dateRange,
        chartType
      });
      onSave?.(response.data);
      alert('Şablon kaydedildi');
    } catch (error) {
      console.error('Şablon kaydedilirken hata:', error);
      alert('Şablon kaydedilemedi');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
        Rapor Oluşturucu
      </h2>

      {/* Template Name */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Şablon Adı (kaydetmek için)
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Örn: Haftalık Verimlilik Raporu"
          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                     bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />
      </div>

      {/* Metrics Selection */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Metrikler
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {availableMetrics.map(metric => (
            <label
              key={metric.id}
              className={`flex items-start gap-3 p-3 border rounded-lg cursor-pointer
                         transition-colors ${metrics.includes(metric.id)
                           ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                           : 'border-gray-200 dark:border-gray-600 hover:border-gray-300'}`}
            >
              <input
                type="checkbox"
                checked={metrics.includes(metric.id)}
                onChange={() => toggleMetric(metric.id)}
                className="mt-1"
              />
              <div>
                <div className="font-medium text-gray-900 dark:text-white">{metric.label}</div>
                <div className="text-sm text-gray-500">{metric.description}</div>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Date Range */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Tarih Aralığı
        </label>
        <select
          value={dateRange.type}
          onChange={(e) => setDateRange({ type: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                     bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        >
          {dateRangeOptions.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        {dateRange.type === 'custom' && (
          <div className="grid grid-cols-2 gap-4 mt-3">
            <input
              type="date"
              value={dateRange.startDate || ''}
              onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
              className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                         bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
            <input
              type="date"
              value={dateRange.endDate || ''}
              onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
              className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                         bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>
        )}
      </div>

      {/* Chart Type */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Grafik Tipi
        </label>
        <div className="flex gap-3">
          {chartTypes.map(type => (
            <button
              key={type.value}
              onClick={() => setChartType(type.value)}
              className={`px-4 py-2 rounded-lg border transition-colors
                         ${chartType === type.value
                           ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
                           : 'border-gray-200 dark:border-gray-600 hover:border-gray-300'}`}
            >
              {type.label}
            </button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button
          onClick={handleGenerate}
          disabled={loading || metrics.length === 0}
          className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700
                     disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Oluşturuluyor...' : 'Rapor Oluştur'}
        </button>
        <button
          onClick={handleSave}
          disabled={loading || !name.trim()}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                     hover:bg-gray-50 dark:hover:bg-gray-700
                     disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Şablon Kaydet
        </button>
      </div>
    </div>
  );
}
