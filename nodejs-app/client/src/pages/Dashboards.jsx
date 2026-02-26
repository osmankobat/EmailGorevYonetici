import { useEffect, useState } from 'react';
import { BarChart2, TrendingUp, Users, RefreshCw, Settings, Plus, Grid, List } from 'lucide-react';
import api from '../services/api';

const ICONS = {
  BarChart2, TrendingUp, Users, Grid
};

export default function Dashboards() {
  const [dashboards, setDashboards] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedDashboard, setSelectedDashboard] = useState(null);
  const [dashboardHtml, setDashboardHtml] = useState('');
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [viewMode, setViewMode] = useState('grid'); // grid or list
  const [selectedCategory, setSelectedCategory] = useState('all');

  useEffect(() => {
    fetchDashboards();
  }, []);

  const fetchDashboards = async () => {
    try {
      const { data } = await api.get('/dashboards');
      setDashboards(data.dashboards);
      setCategories(data.categories);
      if (data.dashboards.length > 0 && !selectedDashboard) {
        loadDashboard(data.dashboards[0]);
      }
    } catch (error) {
      console.error('Dashboard fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadDashboard = async (dashboard) => {
    setSelectedDashboard(dashboard);
    setDashboardHtml('');
    try {
      const { data } = await api.get(`/dashboards/${dashboard.id}/html`);
      setDashboardHtml(data.html);
    } catch (error) {
      console.error('Dashboard load error:', error);
      setDashboardHtml('<div class="p-8 text-center text-gray-500">Dashboard yüklenemedi. Python scripti çalıştırılmalı.</div>');
    }
  };

  const regenerateDashboard = async () => {
    if (!selectedDashboard) return;
    setRegenerating(true);
    try {
      await api.post(`/dashboards/${selectedDashboard.id}/regenerate`);
      await loadDashboard(selectedDashboard);
    } catch (error) {
      alert('Dashboard yenilenemedi: ' + error.message);
    } finally {
      setRegenerating(false);
    }
  };

  const filteredDashboards = selectedCategory === 'all' 
    ? dashboards 
    : dashboards.filter(d => d.category === selectedCategory);

  const getIcon = (iconName) => {
    const Icon = ICONS[iconName] || BarChart2;
    return Icon;
  };

  const getCategoryColor = (categoryId) => {
    const cat = categories.find(c => c.id === categoryId);
    return cat?.color || '#6B7280';
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64">Yükleniyor...</div>;
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Dashboard'lar</h1>
        <div className="flex items-center gap-3">
          <select
            className="input w-auto text-sm"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            <option value="all">Tüm Kategoriler</option>
            {categories.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
          <div className="flex border rounded-lg overflow-hidden">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2 ${viewMode === 'grid' ? 'bg-blue-50 text-blue-600' : 'text-gray-500'}`}
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-2 ${viewMode === 'list' ? 'bg-blue-50 text-blue-600' : 'text-gray-500'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex gap-6 flex-1 min-h-0">
        {/* Dashboard List */}
        <div className={`${viewMode === 'grid' ? 'w-80' : 'w-64'} flex-shrink-0 overflow-y-auto`}>
          <div className={viewMode === 'grid' ? 'grid grid-cols-1 gap-3' : 'space-y-2'}>
            {filteredDashboards.map(dashboard => {
              const Icon = getIcon(dashboard.icon);
              const isSelected = selectedDashboard?.id === dashboard.id;
              
              return (
                <button
                  key={dashboard.id}
                  onClick={() => loadDashboard(dashboard)}
                  className={`w-full text-left p-4 rounded-lg border transition-all ${
                    isSelected 
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 bg-white dark:bg-gray-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div 
                      className="p-2 rounded-lg"
                      style={{ backgroundColor: `${getCategoryColor(dashboard.category)}20` }}
                    >
                      <Icon className="w-5 h-5" style={{ color: getCategoryColor(dashboard.category) }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-gray-800 dark:text-white truncate">
                        {dashboard.name}
                      </h3>
                      <p className="text-sm text-gray-500 truncate">{dashboard.description}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <span 
                          className="text-xs px-2 py-0.5 rounded-full"
                          style={{ 
                            backgroundColor: `${getCategoryColor(dashboard.category)}20`,
                            color: getCategoryColor(dashboard.category)
                          }}
                        >
                          {categories.find(c => c.id === dashboard.category)?.name}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dashboard Content */}
        <div className="flex-1 flex flex-col min-w-0">
          {selectedDashboard ? (
            <>
              <div className="flex items-center justify-between mb-4 pb-4 border-b dark:border-gray-700">
                <div>
                  <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
                    {selectedDashboard.name}
                  </h2>
                  <p className="text-sm text-gray-500">{selectedDashboard.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={regenerateDashboard}
                    disabled={regenerating}
                    className="btn-secondary flex items-center gap-2 text-sm"
                  >
                    <RefreshCw className={`w-4 h-4 ${regenerating ? 'animate-spin' : ''}`} />
                    {regenerating ? 'Yenileniyor...' : 'Yenile'}
                  </button>
                </div>
              </div>

              <div className="flex-1 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
                <div 
                  className="w-full h-full overflow-auto p-4"
                  dangerouslySetInnerHTML={{ __html: dashboardHtml }}
                />
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-500">
              Dashboard seçin
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
