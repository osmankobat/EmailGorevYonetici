#!/usr/bin/env python3
"""
Satış Analitiği Dashboard
Plotly kullanarak interaktif satış grafikleri oluşturur
"""

import plotly.graph_objects as go
from plotly.subplots import make_subplots
import plotly.express as px
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import json
import os

# Örnek veri oluştur
np.random.seed(42)
dates = pd.date_range(start='2025-01-01', end='2025-01-15', freq='D')
sales_data = {
    'date': dates,
    'revenue': np.random.randint(5000, 15000, len(dates)),
    'orders': np.random.randint(50, 200, len(dates)),
    'customers': np.random.randint(30, 100, len(dates))
}
df = pd.DataFrame(sales_data)

# Kategori bazlı satışlar
categories = ['Elektronik', 'Giyim', 'Gıda', 'Ev & Yaşam', 'Spor']
category_sales = np.random.randint(10000, 50000, len(categories))

# Subplot oluştur
fig = make_subplots(
    rows=2, cols=2,
    subplot_titles=('Günlük Gelir', 'Kategori Dağılımı', 'Sipariş Trendi', 'Müşteri Analizi'),
    specs=[[{"type": "scatter"}, {"type": "pie"}],
           [{"type": "bar"}, {"type": "scatter"}]]
)

# Günlük gelir grafiği
fig.add_trace(
    go.Scatter(x=df['date'], y=df['revenue'], mode='lines+markers', 
               name='Gelir', line=dict(color='#3B82F6', width=2),
               fill='tozeroy', fillcolor='rgba(59, 130, 246, 0.1)'),
    row=1, col=1
)

# Kategori pasta grafiği
fig.add_trace(
    go.Pie(labels=categories, values=category_sales, hole=0.4,
           marker_colors=['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6']),
    row=1, col=2
)

# Sipariş bar grafiği
fig.add_trace(
    go.Bar(x=df['date'], y=df['orders'], name='Siparişler',
           marker_color='#10B981'),
    row=2, col=1
)

# Müşteri scatter
fig.add_trace(
    go.Scatter(x=df['orders'], y=df['customers'], mode='markers',
               name='Müşteriler', marker=dict(size=10, color='#8B5CF6')),
    row=2, col=2
)

# Layout güncelle
fig.update_layout(
    title_text='Satış Analitiği Dashboard',
    title_x=0.5,
    showlegend=False,
    height=700,
    template='plotly_white',
    font=dict(family='Inter, sans-serif'),
    paper_bgcolor='rgba(0,0,0,0)',
    plot_bgcolor='rgba(0,0,0,0)'
)

# HTML olarak kaydet
output_dir = os.path.join(os.path.dirname(__file__), '..', 'output')
os.makedirs(output_dir, exist_ok=True)
output_path = os.path.join(output_dir, 'sales_dashboard.html')

fig.write_html(output_path, include_plotlyjs='cdn', full_html=False)

print(json.dumps({
    'success': True,
    'output': 'sales_dashboard.html',
    'generated_at': datetime.now().isoformat(),
    'metrics': {
        'total_revenue': int(df['revenue'].sum()),
        'total_orders': int(df['orders'].sum()),
        'avg_daily_revenue': int(df['revenue'].mean())
    }
}))
