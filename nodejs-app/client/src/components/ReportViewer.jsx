import { useMemo } from 'react';

export default function ReportViewer({ report, chartType = 'bar' }) {
  if (!report || !report.data) {
    return (
      <div className="text-center py-12 text-gray-500">
        Görüntülenecek rapor yok. Lütfen bir rapor oluşturun.
      </div>
    );
  }

  const { data, dateRange, generatedAt } = report;

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
      {/* Header */}
      <div className="p-6 border-b border-gray-200 dark:border-gray-700">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
              Rapor Sonuçları
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              {formatDate(dateRange?.startDate)} - {formatDate(dateRange?.endDate)}
            </p>
          </div>
          <div className="text-sm text-gray-400">
            Oluşturulma: {formatDate(generatedAt)}
          </div>
        </div>
      </div>

      <div className="p-6 space-y-8">
        {/* Task Stats */}
        {data.taskStats && (
          <div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Görev İstatistikleri
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Toplam Görev" value={data.taskStats.total} />
              {Object.entries(data.taskStats.byStatus || {}).map(([status, count]) => (
                <StatCard key={status} label={statusLabel(status)} value={count} color={statusColor(status)} />
              ))}
            </div>

            {/* Status Chart */}
            <div className="mt-6">
              <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                Durum Dağılımı
              </h4>
              <BarChart data={data.taskStats.byStatus} />
            </div>

            {/* Priority Chart */}
            {data.taskStats.byPriority && Object.keys(data.taskStats.byPriority).length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                  Öncelik Dağılımı
                </h4>
                <BarChart data={data.taskStats.byPriority} colorMap={priorityColors} />
              </div>
            )}
          </div>
        )}

        {/* Completion Metrics */}
        {data.completion && (
          <div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Tamamlanma Metrikleri
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <StatCard label="Tamamlanan" value={data.completion.completed} color="green" />
              <StatCard label="Oluşturulan" value={data.completion.created} color="blue" />
              <StatCard label="Geciken" value={data.completion.overdue} color="red" />
            </div>
          </div>
        )}

        {/* Time Tracking */}
        {data.timeTracking && (
          <div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Zaman Takibi
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <StatCard label="Toplam Saat" value={data.timeTracking.totalHours} suffix="saat" />
              <StatCard label="Kayıt Sayısı" value={data.timeTracking.entryCount} />
            </div>

            {data.timeTracking.byCategory && Object.keys(data.timeTracking.byCategory).length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                  Kategoriye Göre Süre (dakika)
                </h4>
                <BarChart data={data.timeTracking.byCategory} />
              </div>
            )}
          </div>
        )}

        {/* Productivity */}
        {data.productivity && (
          <div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Verimlilik Raporu
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Oluşturulan Görev" value={data.productivity.tasksCreated} />
              <StatCard label="Tamamlanan Görev" value={data.productivity.tasksCompleted} />
              <StatCard label="Çalışma Süresi" value={data.productivity.totalTimeHours} suffix="saat" />
              <StatCard label="Görev Başı Süre" value={data.productivity.averageTimePerTask} suffix="dk" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Helper Components
function StatCard({ label, value, color = 'gray', suffix = '' }) {
  const colorClasses = {
    gray: 'bg-gray-50 dark:bg-gray-700',
    blue: 'bg-blue-50 dark:bg-blue-900/20',
    green: 'bg-green-50 dark:bg-green-900/20',
    red: 'bg-red-50 dark:bg-red-900/20',
    yellow: 'bg-yellow-50 dark:bg-yellow-900/20'
  };

  return (
    <div className={`p-4 rounded-lg ${colorClasses[color] || colorClasses.gray}`}>
      <div className="text-sm text-gray-600 dark:text-gray-400">{label}</div>
      <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
        {value} {suffix && <span className="text-sm font-normal">{suffix}</span>}
      </div>
    </div>
  );
}

function BarChart({ data, colorMap = {} }) {
  if (!data || Object.keys(data).length === 0) {
    return <div className="text-gray-500 text-sm">Veri yok</div>;
  }

  const maxValue = Math.max(...Object.values(data));

  return (
    <div className="space-y-2">
      {Object.entries(data).map(([key, value]) => (
        <div key={key} className="flex items-center gap-3">
          <div className="w-24 text-sm text-gray-600 dark:text-gray-400 truncate">
            {key}
          </div>
          <div className="flex-1 h-6 bg-gray-100 dark:bg-gray-700 rounded overflow-hidden">
            <div
              className={`h-full ${colorMap[key] || 'bg-blue-500'} transition-all duration-500`}
              style={{ width: `${maxValue > 0 ? (value / maxValue) * 100 : 0}%` }}
            />
          </div>
          <div className="w-12 text-sm text-gray-900 dark:text-white text-right font-medium">
            {value}
          </div>
        </div>
      ))}
    </div>
  );
}

// Helper functions
function statusLabel(status) {
  const labels = {
    pending: 'Bekleyen',
    'in-progress': 'Devam Eden',
    completed: 'Tamamlanan',
    cancelled: 'İptal'
  };
  return labels[status] || status;
}

function statusColor(status) {
  const colors = {
    pending: 'yellow',
    'in-progress': 'blue',
    completed: 'green',
    cancelled: 'gray'
  };
  return colors[status] || 'gray';
}

const priorityColors = {
  low: 'bg-gray-400',
  medium: 'bg-yellow-500',
  high: 'bg-orange-500',
  urgent: 'bg-red-500'
};
