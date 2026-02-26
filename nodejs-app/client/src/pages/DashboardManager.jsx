import { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, Code, Eye, EyeOff, GripVertical, Save, X, Play } from 'lucide-react';
import api from '../services/api';

export default function DashboardManager() {
  const [config, setConfig] = useState(null);
  const [scripts, setScripts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingDashboard, setEditingDashboard] = useState(null);
  const [editingScript, setEditingScript] = useState(null);
  const [scriptContent, setScriptContent] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newDashboard, setNewDashboard] = useState({ name: '', description: '', script: '', category: 'custom', icon: 'BarChart2' });
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [configRes, scriptsRes] = await Promise.all([
        api.get('/dashboards/admin'),
        api.get('/dashboards/scripts')
      ]);
      setConfig(configRes.data);
      setScripts(scriptsRes.data);
    } catch (error) {
      console.error('Fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleDashboard = async (dashboard) => {
    try {
      await api.put(`/dashboards/${dashboard.id}`, { enabled: !dashboard.enabled });
      fetchData();
    } catch (error) {
      alert('Hata: ' + error.message);
    }
  };

  const deleteDashboard = async (id) => {
    if (!confirm('Bu dashboard\'ı silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/dashboards/${id}`);
      fetchData();
    } catch (error) {
      alert('Hata: ' + error.message);
    }
  };

  const saveDashboard = async () => {
    try {
      await api.put(`/dashboards/${editingDashboard.id}`, editingDashboard);
      setEditingDashboard(null);
      fetchData();
    } catch (error) {
      alert('Hata: ' + error.message);
    }
  };

  const createDashboard = async () => {
    try {
      await api.post('/dashboards', newDashboard);
      setShowNewForm(false);
      setNewDashboard({ name: '', description: '', script: '', category: 'custom', icon: 'BarChart2' });
      fetchData();
    } catch (error) {
      alert('Hata: ' + error.message);
    }
  };

  const loadScript = async (filename) => {
    try {
      const { data } = await api.get(`/dashboards/script/${filename}`);
      setScriptContent(data.content);
      setEditingScript(filename);
    } catch (error) {
      alert('Script yüklenemedi');
    }
  };

  const saveScript = async () => {
    try {
      await api.put(`/dashboards/script/${editingScript}`, { content: scriptContent });
      alert('Script kaydedildi');
    } catch (error) {
      alert('Hata: ' + error.message);
    }
  };

  const testScript = async () => {
    const dashboard = config.dashboards.find(d => d.script === editingScript);
    if (!dashboard) return;
    
    setTestResult({ loading: true });
    try {
      const { data } = await api.post(`/dashboards/${dashboard.id}/regenerate`);
      setTestResult({ success: true, data });
    } catch (error) {
      setTestResult({ success: false, error: error.message });
    }
  };

  const createNewScript = async () => {
    const filename = prompt('Script dosya adı (örn: my_dashboard.py):');
    if (!filename) return;
    
    const template = `#!/usr/bin/env python3
"""
${filename.replace('.py', '')} Dashboard
"""

import plotly.graph_objects as go
import json
import os
from datetime import datetime

# Dashboard oluştur
fig = go.Figure()

# Örnek veri ekle
fig.add_trace(go.Bar(x=['A', 'B', 'C'], y=[1, 2, 3]))

fig.update_layout(
    title_text='Yeni Dashboard',
    template='plotly_white',
    height=500
)

# Kaydet
output_dir = os.path.join(os.path.dirname(__file__), '..', 'output')
os.makedirs(output_dir, exist_ok=True)
output_path = os.path.join(output_dir, '${filename.replace('.py', '.html')}')

fig.write_html(output_path, include_plotlyjs='cdn', full_html=False)

print(json.dumps({
    'success': True,
    'output': '${filename.replace('.py', '.html')}',
    'generated_at': datetime.now().isoformat()
}))
`;

    try {
      await api.post('/dashboards/upload-script', { filename, content: template });
      fetchData();
      loadScript(filename);
    } catch (error) {
      alert('Hata: ' + error.message);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64">Yükleniyor...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Dashboard Yönetimi</h1>
        <button onClick={() => setShowNewForm(true)} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Yeni Dashboard
        </button>
      </div>

      {/* New Dashboard Form */}
      {showNewForm && (
        <div className="task-card">
          <h3 className="font-semibold mb-4">Yeni Dashboard Oluştur</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">İsim</label>
              <input
                className="input"
                value={newDashboard.name}
                onChange={(e) => setNewDashboard({ ...newDashboard, name: e.target.value })}
                placeholder="Dashboard adı"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Python Script</label>
              <select
                className="input"
                value={newDashboard.script}
                onChange={(e) => setNewDashboard({ ...newDashboard, script: e.target.value })}
              >
                <option value="">Script seçin</option>
                {scripts.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Kategori</label>
              <select
                className="input"
                value={newDashboard.category}
                onChange={(e) => setNewDashboard({ ...newDashboard, category: e.target.value })}
              >
                {config.categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Açıklama</label>
              <input
                className="input"
                value={newDashboard.description}
                onChange={(e) => setNewDashboard({ ...newDashboard, description: e.target.value })}
                placeholder="Kısa açıklama"
              />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={createDashboard} className="btn-primary">Oluştur</button>
            <button onClick={() => setShowNewForm(false)} className="btn-secondary">İptal</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dashboard List */}
        <div className="task-card">
          <h3 className="font-semibold mb-4">Dashboard'lar</h3>
          <div className="space-y-2">
            {config.dashboards.map(dashboard => (
              <div
                key={dashboard.id}
                className={`flex items-center gap-3 p-3 rounded-lg border ${
                  dashboard.enabled 
                    ? 'border-gray-200 dark:border-gray-700' 
                    : 'border-gray-200 dark:border-gray-700 opacity-50'
                }`}
              >
                <GripVertical className="w-4 h-4 text-gray-400 cursor-grab" />
                
                {editingDashboard?.id === dashboard.id ? (
                  <div className="flex-1 space-y-2">
                    <input
                      className="input text-sm"
                      value={editingDashboard.name}
                      onChange={(e) => setEditingDashboard({ ...editingDashboard, name: e.target.value })}
                    />
                    <input
                      className="input text-sm"
                      value={editingDashboard.description}
                      onChange={(e) => setEditingDashboard({ ...editingDashboard, description: e.target.value })}
                    />
                    <div className="flex gap-2">
                      <button onClick={saveDashboard} className="text-green-600"><Save className="w-4 h-4" /></button>
                      <button onClick={() => setEditingDashboard(null)} className="text-gray-400"><X className="w-4 h-4" /></button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex-1">
                      <div className="font-medium text-sm">{dashboard.name}</div>
                      <div className="text-xs text-gray-500">{dashboard.script}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => toggleDashboard(dashboard)}
                        className={dashboard.enabled ? 'text-green-600' : 'text-gray-400'}
                        title={dashboard.enabled ? 'Devre dışı bırak' : 'Etkinleştir'}
                      >
                        {dashboard.enabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => loadScript(dashboard.script)}
                        className="text-blue-600"
                        title="Scripti düzenle"
                      >
                        <Code className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditingDashboard(dashboard)}
                        className="text-gray-400 hover:text-blue-600"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteDashboard(dashboard.id)}
                        className="text-gray-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Script Editor */}
        <div className="task-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold">Python Script Editörü</h3>
            <button onClick={createNewScript} className="text-sm text-blue-600 hover:underline flex items-center gap-1">
              <Plus className="w-4 h-4" /> Yeni Script
            </button>
          </div>
          
          {editingScript ? (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-mono bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded">
                  {editingScript}
                </span>
                <div className="flex gap-2">
                  <button onClick={testScript} className="btn-secondary text-sm flex items-center gap-1">
                    <Play className="w-4 h-4" /> Test Et
                  </button>
                  <button onClick={saveScript} className="btn-primary text-sm flex items-center gap-1">
                    <Save className="w-4 h-4" /> Kaydet
                  </button>
                </div>
              </div>
              
              <textarea
                className="w-full h-96 font-mono text-sm p-3 border rounded-lg dark:bg-gray-900 dark:border-gray-700"
                value={scriptContent}
                onChange={(e) => setScriptContent(e.target.value)}
                spellCheck={false}
              />

              {testResult && (
                <div className={`mt-3 p-3 rounded-lg text-sm ${
                  testResult.loading ? 'bg-blue-50 text-blue-700' :
                  testResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
                }`}>
                  {testResult.loading ? 'Çalıştırılıyor...' :
                   testResult.success ? `✓ Başarılı! ${JSON.stringify(testResult.data.metrics || {})}` :
                   `✗ Hata: ${testResult.error}`}
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 text-gray-500">
              <Code className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>Düzenlemek için bir script seçin</p>
              <p className="text-sm mt-2">veya yeni bir script oluşturun</p>
            </div>
          )}
        </div>
      </div>

      {/* Categories */}
      <div className="task-card">
        <h3 className="font-semibold mb-4">Kategoriler</h3>
        <div className="flex flex-wrap gap-3">
          {config.categories.map(cat => (
            <div
              key={cat.id}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border"
              style={{ borderColor: cat.color }}
            >
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color }} />
              <span className="text-sm font-medium">{cat.name}</span>
              <span className="text-xs text-gray-500">
                ({config.dashboards.filter(d => d.category === cat.id).length})
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
