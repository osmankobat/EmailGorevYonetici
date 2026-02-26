import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Clock, CheckCircle, Edit, Plus } from 'lucide-react';
import api from '../services/api';

const ACTIVITY_ICONS = {
  created: Plus,
  change: Edit,
  time: Clock,
  completed: CheckCircle
};

const ACTIVITY_COLORS = {
  created: 'bg-green-100 text-green-600 dark:bg-green-900/30',
  change: 'bg-blue-100 text-blue-600 dark:bg-blue-900/30',
  time: 'bg-purple-100 text-purple-600 dark:bg-purple-900/30',
  completed: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30'
};

export default function ActivityFeed({ limit = 10 }) {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchActivities();
  }, []);

  const fetchActivities = async () => {
    try {
      const { data } = await api.get(`/activity?limit=${limit}`);
      setActivities(data);
    } catch (error) {
      console.error('Activity fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (date) => {
    const d = new Date(date);
    const now = new Date();
    const diff = now - d;

    if (diff < 60000) return 'Az önce';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} dk önce`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} saat önce`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)} gün önce`;
    return d.toLocaleDateString('tr-TR');
  };

  if (loading) {
    return <div className="text-center py-4 text-gray-500 dark:text-gray-400">Yükleniyor...</div>;
  }

  return (
    <div className="task-card">
      <h3 className="font-semibold flex items-center gap-2 mb-4">
        <Activity className="w-5 h-5" />
        Son Aktiviteler
      </h3>

      <div className="space-y-3 max-h-96 overflow-y-auto">
        {activities.length === 0 ? (
          <p className="text-center text-gray-500 dark:text-gray-400 py-4">Henüz aktivite yok</p>
        ) : (
          activities.map((activity, i) => {
            const Icon = ACTIVITY_ICONS[activity.type] || Activity;
            const colorClass = ACTIVITY_COLORS[activity.type] || 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300';

            return (
              <div key={i} className="flex items-start gap-3">
                <div className={`p-2 rounded-full ${colorClass}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <Link 
                    to={`/tasks/${activity.taskId}`}
                    className="font-medium text-sm hover:text-blue-600 block truncate"
                  >
                    {activity.taskTitle}
                  </Link>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{activity.description}</p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-gray-400">
                    <span>{formatTime(activity.timestamp)}</span>
                    {activity.user && <span>• {activity.user}</span>}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
