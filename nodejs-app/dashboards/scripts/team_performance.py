#!/usr/bin/env python3
"""
Takım Performansı Dashboard
Takım üyelerinin performans analizi
"""

import plotly.graph_objects as go
from plotly.subplots import make_subplots
import plotly.express as px
import pandas as pd
import numpy as np
from datetime import datetime
import json
import os

np.random.seed(42)

# Takım üyeleri
team_members = ['Ahmet', 'Ayşe', 'Mehmet', 'Fatma', 'Ali']
tasks_completed = [45, 52, 38, 61, 42]
hours_worked = [160, 172, 145, 180, 155]
efficiency = [round(tc/hw*100, 1) for tc, hw in zip(tasks_completed, hours_worked)]

# Haftalık performans
weeks = ['H1', 'H2', 'H3', 'H4']
weekly_data = {
    'Ahmet': [10, 12, 11, 12],
    'Ayşe': [13, 14, 12, 13],
    'Mehmet': [9, 10, 9, 10],
    'Fatma': [15, 16, 14, 16],
    'Ali': [10, 11, 10, 11]
}

# Dashboard
fig = make_subplots(
    rows=2, cols=2,
    subplot_titles=('Tamamlanan Görevler', 'Verimlilik Skoru', 
                    'Haftalık Performans', 'Çalışma Saatleri'),
    specs=[[{"type": "bar"}, {"type": "bar"}],
           [{"type": "scatter"}, {"type": "bar"}]]
)

# Tamamlanan görevler
colors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6']
fig.add_trace(
    go.Bar(x=team_members, y=tasks_completed, marker_color=colors, name='Görevler'),
    row=1, col=1
)

# Verimlilik
fig.add_trace(
    go.Bar(x=team_members, y=efficiency, marker_color=colors, name='Verimlilik %'),
    row=1, col=2
)

# Haftalık trend
for i, (member, data) in enumerate(weekly_data.items()):
    fig.add_trace(
        go.Scatter(x=weeks, y=data, mode='lines+markers', name=member,
                   line=dict(color=colors[i], width=2)),
        row=2, col=1
    )

# Çalışma saatleri
fig.add_trace(
    go.Bar(x=team_members, y=hours_worked, marker_color=colors, name='Saat'),
    row=2, col=2
)

fig.update_layout(
    title_text='Takım Performansı Dashboard',
    title_x=0.5,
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
output_path = os.path.join(output_dir, 'team_performance.html')

fig.write_html(output_path, include_plotlyjs='cdn', full_html=False)

print(json.dumps({
    'success': True,
    'output': 'team_performance.html',
    'generated_at': datetime.now().isoformat(),
    'metrics': {
        'top_performer': team_members[tasks_completed.index(max(tasks_completed))],
        'avg_efficiency': round(np.mean(efficiency), 1),
        'total_tasks': sum(tasks_completed)
    }
}))
