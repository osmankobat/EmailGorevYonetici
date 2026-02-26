import { useState, useEffect } from 'react';
import { Trophy, Flame, Target, Star, Crown, Medal, TrendingUp } from 'lucide-react';
import api from '../services/api';

export default function Achievements() {
  const [stats, setStats] = useState(null);
  const [badges, setBadges] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('stats');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [statsRes, badgesRes, leaderboardRes] = await Promise.all([
        api.get('/gamification/stats'),
        api.get('/gamification/badges'),
        api.get('/gamification/leaderboard')
      ]);
      setStats(statsRes.data);
      setBadges(badgesRes.data);
      setLeaderboard(leaderboardRes.data);
    } catch (error) {
      console.error('Fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const getXpForLevel = (level) => Math.floor(100 * Math.pow(1.5, level - 1));
  const getXpProgress = () => {
    if (!stats?.stats) return 0;
    const currentLevelXp = getXpForLevel(stats.stats.level);
    const nextLevelXp = getXpForLevel(stats.stats.level + 1);
    const progress = ((stats.stats.xp - currentLevelXp) / (nextLevelXp - currentLevelXp)) * 100;
    return Math.min(100, Math.max(0, progress));
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64">Yükleniyor...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
          <Trophy className="w-7 h-7 text-yellow-500" />
          Başarılar
        </h1>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="task-card text-center">
          <div className="w-12 h-12 mx-auto mb-2 rounded-full bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
            <Star className="w-6 h-6 text-purple-600" />
          </div>
          <p className="text-2xl font-bold text-gray-800 dark:text-white">{stats?.stats?.level || 1}</p>
          <p className="text-sm text-gray-500 dark:text-gray-400">Seviye</p>
        </div>

        <div className="task-card text-center">
          <div className="w-12 h-12 mx-auto mb-2 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
            <TrendingUp className="w-6 h-6 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-gray-800 dark:text-white">{stats?.stats?.xp || 0}</p>
          <p className="text-sm text-gray-500 dark:text-gray-400">XP</p>
        </div>

        <div className="task-card text-center">
          <div className="w-12 h-12 mx-auto mb-2 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
            <Flame className="w-6 h-6 text-orange-600" />
          </div>
          <p className="text-2xl font-bold text-gray-800 dark:text-white">{stats?.stats?.currentStreak || 0}</p>
          <p className="text-sm text-gray-500 dark:text-gray-400">Günlük Seri</p>
        </div>

        <div className="task-card text-center">
          <div className="w-12 h-12 mx-auto mb-2 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
            <Target className="w-6 h-6 text-green-600" />
          </div>
          <p className="text-2xl font-bold text-gray-800 dark:text-white">{stats?.stats?.tasksCompleted || 0}</p>
          <p className="text-sm text-gray-500 dark:text-gray-400">Tamamlanan</p>
        </div>
      </div>

      {/* XP Progress */}
      <div className="task-card">
        <div className="flex justify-between mb-2">
          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
            Seviye {stats?.stats?.level || 1}
          </span>
          <span className="text-sm text-gray-500 dark:text-gray-400">
            {stats?.stats?.xp || 0} / {getXpForLevel((stats?.stats?.level || 1) + 1)} XP
          </span>
        </div>
        <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-purple-500 to-blue-500 rounded-full transition-all"
            style={{ width: `${getXpProgress()}%` }}
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b dark:border-gray-700">
        <button
          onClick={() => setActiveTab('stats')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'stats'
              ? 'border-blue-500 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400'
          }`}
        >
          Rozetler
        </button>
        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'leaderboard'
              ? 'border-blue-500 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400'
          }`}
        >
          Liderlik Tablosu
        </button>
      </div>

      {/* Badges Tab */}
      {activeTab === 'stats' && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {badges.map(badge => (
            <div
              key={badge.id}
              className={`task-card text-center transition-all ${
                badge.earned
                  ? 'ring-2 ring-yellow-400 dark:ring-yellow-500'
                  : 'opacity-50 grayscale'
              }`}
            >
              <div className="text-4xl mb-2">{badge.icon}</div>
              <h3 className="font-semibold text-gray-800 dark:text-white">{badge.name}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{badge.description}</p>
              {badge.xp > 0 && (
                <p className="text-xs text-blue-600 dark:text-blue-400 mt-2">+{badge.xp} XP</p>
              )}
              {badge.earned && (
                <div className="mt-2">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                    ✓ Kazanıldı
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Leaderboard Tab */}
      {activeTab === 'leaderboard' && (
        <div className="task-card">
          <div className="space-y-3">
            {leaderboard.map((entry, index) => (
              <div
                key={entry.user?.id || index}
                className={`flex items-center gap-4 p-3 rounded-lg ${
                  index < 3 ? 'bg-gradient-to-r from-yellow-50 to-transparent dark:from-yellow-900/20' : ''
                }`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold ${
                  index === 0 ? 'bg-yellow-400 text-yellow-900' :
                  index === 1 ? 'bg-gray-300 text-gray-700' :
                  index === 2 ? 'bg-orange-400 text-orange-900' :
                  'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                }`}>
                  {index < 3 ? (
                    index === 0 ? <Crown className="w-4 h-4" /> :
                    <Medal className="w-4 h-4" />
                  ) : entry.rank}
                </div>

                <div className="flex-1">
                  <p className="font-medium text-gray-800 dark:text-white">
                    {entry.user?.fullName || entry.user?.username || 'Anonim'}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Seviye {entry.level} • {entry.tasksCompleted} görev
                  </p>
                </div>

                <div className="text-right">
                  <p className="font-bold text-blue-600 dark:text-blue-400">{entry.xp} XP</p>
                  {entry.currentStreak > 0 && (
                    <p className="text-xs text-orange-500 flex items-center justify-end gap-1">
                      <Flame className="w-3 h-3" /> {entry.currentStreak}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {leaderboard.length === 0 && (
              <p className="text-center text-gray-500 dark:text-gray-400 py-8">
                Henüz liderlik tablosu verisi yok
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
