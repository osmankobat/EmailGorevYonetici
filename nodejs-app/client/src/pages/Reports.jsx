import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import { Calendar, Clock, TrendingUp, CheckCircle, AlertCircle } from 'lucide-react';
import api from '../services/api';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

export default function Reports() {
  const [period, setPeriod] = useState('week');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    fetchReports();
  }, [period]);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/stats/reports?period=${period}`);
      setData(data);
    } catch (error) {
      console.error('Reports fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64">Yükleniyor...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Raporlar</h1>
        <div className="flex gap-2">
          {['week', 'month', 'year'].map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                period === p 
                  ? 'bg-blue-600 text-white' 
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              {p === 'week' ? 'Hafta' : p === 'month' ? 'Ay' : 'Yıl'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          icon={CheckCircle}
          label="Tamamlanan Görev"
          value={data?.summary?.completed || 0}
          change={data?.summary?.completedChange}
          color="green"
        />
        <SummaryCard
          icon={Clock}
          label="Toplam Çalışma"
          value={formatHours(data?.summary?.totalHours || 0)}
          change={data?.summary?.hoursChange}
          color="blue"
        />
        <SummaryCard
          icon={TrendingUp}
          label="Verimlilik"
          value={`${data?.summary?.productivity || 0}%`}
          change={data?.summary?.productivityChange}
          color="purple"
        />
        <SummaryCard
          icon={AlertCircle}
          label="Geciken Görev"
          value={data?.summary?.overdue || 0}
          color="red"
          negative
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Activity */}
        <div className="task-card">
          <h3 className="text-lg font-semibold mb-4">Günlük Aktivite</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={data?.dailyActivity || []}>
              <XAxis dataKey="date" tickFormatter={(d) => new Date(d).toLocaleDateString('tr-TR', { weekday: 'short' })} />
              <YAxis />
              <Tooltip 
                labelFormatter={(d) => new Date(d).toLocaleDateString('tr-TR')}
                formatter={(value, name) => [value, name === 'completed' ? 'Tamamlanan' : 'Çalışma (dk)']}
              />
              <Bar dataKey="completed" fill="#10B981" name="completed" radius={[4, 4, 0, 0]} />
              <Bar dataKey="minutes" fill="#3B82F6" name="minutes" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Time by Category */}
        <div className="task-card">
          <h3 className="text-lg font-semibold mb-4">Kategorilere Göre Zaman</h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={data?.timeByCategory || []}
                dataKey="minutes"
                nameKey="category"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label={({ category, percent }) => `${category}: ${(percent * 100).toFixed(0)}%`}
              >
                {(data?.timeByCategory || []).map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => formatMinutes(value)} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Completion Trend */}
        <div className="task-card">
          <h3 className="text-lg font-semibold mb-4">Tamamlanma Trendi</h3>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={data?.completionTrend || []}>
              <XAxis dataKey="date" tickFormatter={(d) => new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} />
              <YAxis />
              <Tooltip labelFormatter={(d) => new Date(d).toLocaleDateString('tr-TR')} />
              <Line type="monotone" dataKey="count" stroke="#3B82F6" strokeWidth={2} dot={{ fill: '#3B82F6' }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Priority Distribution */}
        <div className="task-card">
          <h3 className="text-lg font-semibold mb-4">Öncelik Dağılımı</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={data?.priorityDistribution || []} layout="vertical">
              <XAxis type="number" />
              <YAxis dataKey="priority" type="category" width={80} />
              <Tooltip />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {(data?.priorityDistribution || []).map((entry, i) => (
                  <Cell 
                    key={i} 
                    fill={entry.priority === 'high' ? '#EF4444' : entry.priority === 'medium' ? '#F59E0B' : '#10B981'} 
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top Tasks by Time */}
      <div className="task-card">
        <h3 className="text-lg font-semibold mb-4">En Çok Zaman Harcanan Görevler</h3>
        <div className="space-y-3">
          {(data?.topTasks || []).map((task, i) => (
            <div key={task.id} className="flex items-center gap-4">
              <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 text-sm flex items-center justify-center">
                {i + 1}
              </span>
              <div className="flex-1">
                <p className="font-medium">{task.title}</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">{task.category}</p>
              </div>
              <div className="text-right">
                <p className="font-medium">{formatMinutes(task.totalMinutes)}</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">{task.entries} kayıt</p>
              </div>
            </div>
          ))}
          {(!data?.topTasks || data.topTasks.length === 0) && (
            <p className="text-center text-gray-500 dark:text-gray-400 py-4">Henüz zaman kaydı yok</p>
          )}
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, change, color, negative }) {
  const colorClasses = {
    green: 'bg-green-100 dark:bg-green-900/30 text-green-600',
    blue: 'bg-blue-100 dark:bg-blue-900/30 text-blue-600',
    purple: 'bg-purple-100 dark:bg-purple-900/30 text-purple-600',
    red: 'bg-red-100 dark:bg-red-900/30 text-red-600'
  };

  return (
    <div className="task-card">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="text-2xl font-bold mt-1">{value}</p>
          {change !== undefined && (
            <p className={`text-sm mt-1 ${change >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {change >= 0 ? '↑' : '↓'} {Math.abs(change)}% önceki döneme göre
            </p>
          )}
        </div>
        <div className={`p-3 rounded-full ${colorClasses[color]}`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
}

function formatHours(hours) {
  if (hours < 1) return `${Math.round(hours * 60)}dk`;
  return `${hours.toFixed(1)}s`;
}

function formatMinutes(minutes) {
  if (!minutes) return '0dk';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}s ${m}dk` : `${m}dk`;
}
