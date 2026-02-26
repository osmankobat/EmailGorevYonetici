#!/usr/bin/env python3
"""
Görev Metrikleri Dashboard
Görev tamamlanma oranları ve performans metrikleri
"""

import plotly.graph_objects as go
from plotly.subplots import make_subplots
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import json
import os
import sys

# Komut satırından veri al (opsiyonel)
db_data = None
if len(sys.argv) > 1:
    try:
        db_data = json.loads(sys.argv[1])
    except:
        pass

# Örnek veri (gerçek veriler db_data'dan gelebilir)
np.random.seed(42)

# Haftalık görev verileri
weeks = ['Hafta 1', 'Hafta 2', 'Hafta 3', 'Hafta 4']
completed = [45, 52, 48, 61]
pending = [12, 8, 15, 9]
in_progress = [18, 22, 19, 25]

# Kategori bazlı görevler
categories = ['Geliştirme', 'Test', 'Toplantı', 'Fatura', 'Acil']
category_counts = [35, 22, 18, 12, 8]

# Öncelik dağılımı
priorities = ['Yüksek', 'Orta', 'Düşük']
priority_counts = [25, 45, 30]

# Günlük tamamlanma trendi
days = pd.date_range(start='2025-01-01', periods=14, freq='D')
daily_completed = np.random.randint(3, 12, 14)

# Dashboard oluştur
fig = make_subplots(
    rows=2, cols=2,
    subplot_titles=('Haftalık Görev Durumu', 'Kategori Dağılımı', 
                    'Öncelik Analizi', 'Günlük Tamamlanma'),
    specs=[[{"type": "bar"}, {"type": "pie"}],
           [{"type": "bar"}, {"type": "scatter"}]]
)

# Haftalık stacked bar
fig.add_trace(go.Bar(name='Tamamlandı', x=weeks, y=completed, marker_color='#10B981'), row=1, col=1)
fig.add_trace(go.Bar(name='Devam Eden', x=weeks, y=in_progress, marker_color='#3B82F6'), row=1, col=1)
fig.add_trace(go.Bar(name='Bekleyen', x=weeks, y=pending, marker_color='#F59E0B'), row=1, col=1)

# Kategori pie
fig.add_trace(
    go.Pie(labels=categories, values=category_counts, hole=0.3,
           marker_colors=['#3B82F6', '#10B981', '#8B5CF6', '#F59E0B', '#EF4444']),
    row=1, col=2
)

# Öncelik horizontal bar
fig.add_trace(
    go.Bar(y=priorities, x=priority_counts, orientation='h',
           marker_color=['#EF4444', '#F59E0B', '#10B981']),
    row=2, col=1
)

# Günlük trend
fig.add_trace(
    go.Scatter(x=days, y=daily_completed, mode='lines+markers',
               line=dict(color='#3B82F6', width=2),
               fill='tozeroy', fillcolor='rgba(59, 130, 246, 0.1)'),
    row=2, col=2
)

fig.update_layout(
    title_text='Görev Metrikleri Dashboard',
    title_x=0.5,
    barmode='stack',
    height=700,
    template='plotly_white',
    font=dict(family='Inter, sans-serif'),
    showlegend=True,
    legend=dict(orientation='h', yanchor='bottom', y=1.02, xanchor='right', x=1),
    paper_bgcolor='rgba(0,0,0,0)',
    plot_bgcolor='rgba(0,0,0,0)'
)

# Kaydet
output_dir = os.path.join(os.path.dirname(__file__), '..', 'output')
os.makedirs(output_dir, exist_ok=True)
output_path = os.path.join(output_dir, 'task_metrics.html')

fig.write_html(output_path, include_plotlyjs='cdn', full_html=False)

print(json.dumps({
    'success': True,
    'output': 'task_metrics.html',
    'generated_at': datetime.now().isoformat(),
    'metrics': {
        'total_completed': sum(completed),
        'completion_rate': round(sum(completed) / (sum(completed) + sum(pending) + sum(in_progress)) * 100, 1),
        'avg_daily': round(np.mean(daily_completed), 1)
    }
}))
