import streamlit as st
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from datetime import datetime, timedelta, timezone
import os
import json
import time
from dotenv import load_dotenv

# Import custom modules
from models.database import DatabaseManager, Task, GoogleChatEvent
from utils.gmail_client import GmailClient
from utils.ai_analyzer import AITaskAnalyzer
from utils.copilot_integration import CopilotIntegration
from utils.pomodoro_timer import PomodoroTimer
from utils.google_chat import send_chat_message, save_webhook_config, load_webhook_config, process_incoming_chat_payload, load_blocklist_settings, save_blocklist_settings
from utils.google_chat_webhook import GoogleChatWebhook
from utils.auth import AuthManager
from utils.export_manager import ExportManager

# Load environment variables
load_dotenv()

# Reduce noisy Tornado/WebSocket closed tracebacks by raising log level
# and installing a lightweight asyncio exception handler that ignores
# common closed-stream/websocket exceptions emitted when clients disconnect.
import logging
import asyncio

for _name in ('tornado.access', 'tornado.application', 'tornado.general'):
    try:
        logging.getLogger(_name).setLevel(logging.ERROR)
    except Exception:
        pass

def _asyncio_exc_handler(loop, context):
    # context may contain an 'exception' key; ignore expected websocket/stream closed errors
    exc = context.get('exception')
    if exc is not None:
        name = exc.__class__.__name__
        if name in ('WebSocketClosedError', 'StreamClosedError'):
            return

    # Fallback: log other exceptions normally (keeps visibility for real issues)
    logging.getLogger().error('Unhandled asyncio exception: %s', context)

try:
    loop = asyncio.get_event_loop()
    loop.set_exception_handler(_asyncio_exc_handler)
except Exception:
    # If asyncio loop isn't available or setting handler fails, continue silently
    pass

# --- MUST BE FIRST: Page Config ---
st.set_page_config(
    page_title="📧 Email Task Manager",
    page_icon="📧",
    layout="wide",
    initial_sidebar_state="expanded",
)

# Initialize session state
if 'db' not in st.session_state:
    st.session_state.db = DatabaseManager()
if 'gmail_client' not in st.session_state:
    st.session_state.gmail_client = GmailClient()
if 'ai_provider' not in st.session_state:
    st.session_state.ai_provider = 'openai'  # Varsayılan provider
if 'ai_analyzer' not in st.session_state:
    # AI provider'a göre analyzer oluştur
    provider = st.session_state.get('ai_provider', 'openai')
    if provider == 'gemini':
        st.session_state.ai_analyzer = AITaskAnalyzer(
            provider='gemini',
            gemini_api_key=os.getenv('GEMINI_API_KEY')
        )
    else:
        st.session_state.ai_analyzer = AITaskAnalyzer(
            api_key=os.getenv('OPENAI_API_KEY'),
            provider='openai'
        )
if 'copilot' not in st.session_state:
    st.session_state.copilot = CopilotIntegration()
if 'authenticated' not in st.session_state:
    st.session_state.authenticated = False
if 'email_blacklist' not in st.session_state:
    st.session_state.email_blacklist = []  # Görev oluşturulmayacak gönderenler
if 'pomodoro_timer' not in st.session_state:
    st.session_state.pomodoro_timer = PomodoroTimer()

# Initialize theme in session state
if 'theme' not in st.session_state:
    st.session_state.theme = 'light'  # default theme

# Theme CSS function
def get_theme_css():
    """Dark/Light tema CSS'ini döndürür"""
    if st.session_state.theme == 'dark':
        return """
        <style>
            /* ═══════════════════════════════════════════════════════════════
               DARK THEME - SiberTransferWeb Stili
               ═══════════════════════════════════════════════════════════════ */
            :root {
                --bg-primary: #1a1a2e;
                --bg-secondary: #16213e;
                --bg-card: #0f3460;
                --text-primary: #eaeaea;
                --text-secondary: #a0a0a0;
                --accent: #e94560;
                --accent-secondary: #533483;
                --border: #2d2d44;
                --success: #00d26a;
                --warning: #ffb347;
                --danger: #ff6b6b;
            }
            
            .main-header {
                font-size: 2.5rem;
                font-weight: bold;
                color: #e94560 !important;
                text-align: center;
                margin-bottom: 2rem;
            }
            .task-card {
                padding: 1rem;
                border-radius: 0.5rem;
                border: 1px solid var(--border);
                margin-bottom: 1rem;
                background-color: var(--bg-card);
            }
            .stat-box {
                padding: 1rem;
                border-radius: 0.5rem;
                text-align: center;
                color: white;
                font-weight: bold;
            }
            
            /* Dark mode specific overrides */
            .task-list-container {
                background-color: var(--bg-secondary) !important;
            }
            .task-row-item {
                border-bottom: 1px solid var(--border) !important;
            }
            .task-row-item:hover {
                background-color: var(--bg-card) !important;
            }
            .task-id {
                color: var(--text-secondary) !important;
                background-color: var(--bg-card) !important;
            }
            .task-title {
                color: var(--text-primary) !important;
            }
            .task-meta {
                color: var(--text-secondary) !important;
            }
            
            /* Today Tasks Card - Dark */
            .today-tasks-card {
                background: linear-gradient(135deg, #0f3460 0%, #1a1a2e 100%);
                border: 1px solid #e94560;
                border-radius: 12px;
                padding: 1.5rem;
                margin-bottom: 1rem;
            }
            .today-tasks-card h3 {
                color: #e94560 !important;
            }
            
            /* Filter badges - Dark */
            .filter-badge {
                background-color: var(--bg-card);
                color: var(--text-primary);
                border: 1px solid var(--accent);
                padding: 0.3rem 0.8rem;
                border-radius: 20px;
                font-size: 0.85em;
                margin-right: 0.5rem;
            }
            .filter-badge.active {
                background-color: var(--accent);
                color: white;
            }
        </style>
        """
    else:
        return """
        <style>
            /* ═══════════════════════════════════════════════════════════════
               LIGHT THEME
               ═══════════════════════════════════════════════════════════════ */
            :root {
                --bg-primary: #ffffff;
                --bg-secondary: #f8f9fa;
                --bg-card: #ffffff;
                --text-primary: #333333;
                --text-secondary: #666666;
                --accent: #1f77b4;
                --accent-secondary: #667eea;
                --border: #e0e0e0;
                --success: #4CAF50;
                --warning: #ffaa00;
                --danger: #ff4444;
            }
            
            .main-header {
                font-size: 2.5rem;
                font-weight: bold;
                color: #1f77b4;
                text-align: center;
                margin-bottom: 2rem;
            }
            .task-card {
                padding: 1rem;
                border-radius: 0.5rem;
                border: 1px solid #ddd;
                margin-bottom: 1rem;
                background-color: #f9f9f9;
            }
            .stat-box {
                padding: 1rem;
                border-radius: 0.5rem;
                text-align: center;
                color: white;
                font-weight: bold;
            }
            
            /* Today Tasks Card - Light */
            .today-tasks-card {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                border-radius: 12px;
                padding: 1.5rem;
                margin-bottom: 1rem;
                color: white;
            }
            .today-tasks-card h3 {
                color: white !important;
            }
            
            /* Filter badges - Light */
            .filter-badge {
                background-color: #f0f0f0;
                color: #333;
                border: 1px solid #ddd;
                padding: 0.3rem 0.8rem;
                border-radius: 20px;
                font-size: 0.85em;
                margin-right: 0.5rem;
            }
            .filter-badge.active {
                background-color: var(--accent);
                color: white;
            }
        </style>
        """

# Apply theme CSS
st.markdown(get_theme_css(), unsafe_allow_html=True)

# Common CSS (works for both themes)
st.markdown("""
<style>
    .priority-high {
        border-left: 5px solid #ff4444;
    }
    .priority-medium {
        border-left: 5px solid #ffaa00;
    }
    .priority-low {
        border-left: 5px solid #4CAF50;
    }
</style>
""", unsafe_allow_html=True)

st.markdown("""
<style>
    /* Linear Style Tasks */
    .task-list-container {
        padding: 10px;
        background-color: #fcfcfc;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
    }
    .task-row-item {
        display: flex;
        align-items: center;
        padding: 8px 0;
        border-bottom: 1px solid #eee;
        transition: background-color 0.15s ease-in-out;
    }
    .task-row-item:hover {
        background-color: #f5f5f5;
    }
    .task-row-item:last-child {
        border-bottom: none;
    }
    .task-id {
        font-family: monospace;
        font-size: 0.75em;
        color: #888;
        background-color: #eee;
        padding: 2px 6px;
        border-radius: 4px;
        margin-right: 10px;
    }
    .task-title {
        font-weight: 500;
        color: #333;
        font-size: 0.9em;
        flex-grow: 1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .task-meta {
        font-size: 0.75em;
        color: #666;
        margin-left: 10px;
        white-space: nowrap;
    }
    .task-priority-high { color: #e74c3c; } /* Kırmızı */
    .task-priority-medium { color: #f39c12; } /* Turuncu */
    .task-priority-low { color: #2ecc71; } /* Yeşil */
    .task-status-pending { background-color: #ffe0b2; color: #e65100; border-radius: 4px; padding: 2px 6px; }
    .task-status-in_progress { background-color: #bbdefb; color: #1565c0; border-radius: 4px; padding: 2px 6px; }
    .task-status-completed { background-color: #c8e6c9; color: #2e7d32; border-radius: 4px; padding: 2px 6px; }
    .task-due-date { color: #999; margin-left: 10px; }
    .task-avatar {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background-color: #e0e0e0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 0.7em;
        font-weight: bold;
        color: #616161;
        margin-left: 10px;
        flex-shrink: 0;
    }
    .task-actions {
        margin-left: 15px;
        flex-shrink: 0;
    }
    /* Streamlit'in varsayılan button stillerini Linear'a yaklaştırmak */
    .stButton>button {
        border-radius: 5px;
        padding: 0.2rem 0.5rem;
        font-size: 0.8em;
        min-height: 2.2em;
    }
    .stCheckbox > label {
        margin-bottom: 0;
    }
</style>
""", unsafe_allow_html=True)

from google_auth_oauthlib.flow import InstalledAppFlow

def connect_gmail_account():
    """Kullanıcının Gmail hesabını bağla"""
    if not st.session_state.get('authenticated_user'):
        st.warning("Lütfen önce giriş yapın.")
        return

    st.subheader("🔗 Google Hesabını Bağla")
    
    user = st.session_state.authenticated_user
    is_connected = st.session_state.db.get_user_google_creds(user.username) is not None
    
    if is_connected:
        st.success(f"✅ Google hesabı bağlı! ({user.email})")
        if st.button("Bağlantıyı Kes", type="primary"):
            st.session_state.db.disconnect_user_google(user.username)
            st.success("Bağlantı kesildi!")
            st.rerun()
    else:
        st.info("Gmail ve Google Chat entegrasyonu için hesabınızı bağlamanız gerekmektedir.")
        
        # OAuth Flow başlatma butonu
        if st.button("🔑 Google ile Giriş Yap"):
            try:
                if not os.path.exists('credentials.json'):
                    st.error("❌ 'credentials.json' bulunamadı! Lütfen yönetici ile iletişime geçin.")
                    return

                SCOPES = [
                    'https://www.googleapis.com/auth/gmail.readonly', 
                    'https://www.googleapis.com/auth/gmail.send',
                    'https://www.googleapis.com/auth/chat.messages.readonly',
                    'https://www.googleapis.com/auth/chat.spaces.readonly'
                ]
                flow = InstalledAppFlow.from_client_secrets_file('credentials.json', SCOPES)
                
                # Localde çalıştığı için run_local_server çalışacaktır.
                # Cloud deploy durumunda 'urn:ietf:wg:oauth:2.0:oob' kullanılmalı.
                with st.spinner("Tarayıcı açılıyor... Lütfen izin verin."):
                    creds = flow.run_local_server(port=0)
                
                # Credential'ı JSON string olarak kaydet
                creds_json = creds.to_json()
                st.session_state.db.save_user_google_creds(user.username, creds_json)
                
                st.success("✅ Başarıyla bağlandı!")
                time.sleep(1)
                st.rerun()
                
            except Exception as e:
                st.error(f"Bağlantı hatası: {str(e)}")

def sync_emails():
    """E-postaları senkronize et ve görev çıkar - ÇOKLU KULLANICI DESTEKLİ"""
    if not st.session_state.get('authenticated_user'):
        st.warning('⚠️ Lütfen önce giriş yapın!')
        return

    user = st.session_state.authenticated_user
    # Kullanıcının Google credentials'ını al
    creds_json = st.session_state.db.get_user_google_creds(user.username)
    
    if not creds_json:
        st.warning('⚠️ Google hesabınız bağlı değil. Lütfen Profil ayarlarından bağlayın.')
        return
    
    # Kullanıcıya özel client oluştur
    user_gmail_client = GmailClient(credentials_json=creds_json)
    
    with st.spinner('📥 E-postalar analiz ediliyor... (Gelişmiş AI analizi)'):
        try:
            # Son e-postaları çek
            emails = user_gmail_client.get_recent_emails(max_results=20, days_back=7)
        except Exception as e:
            st.error(f"E-posta çekilirken hata: {e}")
            return
        
        if not emails:
            st.info('📭 Yeni e-posta bulunamadı.')
            return
        
        tasks_created = 0
        skipped_blacklist = 0
        analysis_results = {
            'total_emails': len(emails),
            'processed': 0,
            'tasks_created': 0,
            'categories': {}
        }
        
        # Progress bar
        progress_bar = st.progress(0)
        status_text = st.empty()
        
        for idx, email_data in enumerate(emails):
            # Progress güncelle
            progress = (idx + 1) / len(emails)
            progress_bar.progress(progress)
            status_text.text(f"İşleniyor: {idx + 1}/{len(emails)} - {email_data['subject'][:50]}...")
            
            # E-posta zaten işlenmiş mi kontrol et
            existing_task = st.session_state.db.session.query(Task).filter(
                Task.email_id == email_data['id']
            ).first()
            
            if existing_task:
                continue
            
            # Blacklist kontrolü - görev oluşturulmayacak gönderenler
            sender_email = email_data.get('from', '').lower()
            if any(blacklisted.lower() in sender_email for blacklisted in st.session_state.email_blacklist):
                skipped_blacklist += 1
                continue
            
            # Gelişmiş AI analizi ile görevleri çıkar
            tasks = st.session_state.ai_analyzer.analyze_email_for_tasks(email_data)
            
            analysis_results['processed'] += 1
            
            # Görevleri veritabanına ekle
            for task_data in tasks:
                # Copilot ile karmaşıklık analizi (opsiyonel)
                if st.session_state.copilot.is_available():
                    complexity = st.session_state.copilot.analyze_task_complexity(task_data)
                    task_data['estimated_hours'] = complexity.get('estimated_hours', 0)
                    task_data['complexity'] = complexity.get('complexity', 'unknown')
                
                # Oluşturan kişiyi ekle
                task_data['created_by'] = user.username
                
                st.session_state.db.add_task(task_data)
                tasks_created += 1
                analysis_results['tasks_created'] += 1
                
                # Kategori istatistiği
                category = task_data.get('category', 'general')
                analysis_results['categories'][category] = analysis_results['categories'].get(category, 0) + 1
        
        progress_bar.empty()
        status_text.empty()
        
        # Senkronizasyon bilgisini güncelle
        st.session_state.db.update_sync_info(len(emails))
        
        # Sonuçları göster
        if tasks_created > 0:
            st.success(f'✅ {tasks_created} yeni görev oluşturuldu!')
            if skipped_blacklist > 0:
                st.info(f'ℹ️ {skipped_blacklist} e-posta filtrelendi (engellenen gönderenler)')
            
            # Detaylı analiz sonuçları
            with st.expander("📊 Detaylı Analiz Sonuçları"):
                col1, col2 = st.columns(2)
                
                with col1:
                    st.metric("Toplam E-posta", analysis_results['total_emails'])
                    st.metric("İşlenen E-posta", analysis_results['processed'])
                    st.metric("Oluşturulan Görev", analysis_results['tasks_created'])
                
                with col2:
                    if analysis_results['categories']:
                        st.write("**Kategori Dağılımı:**")
                        for category, count in analysis_results['categories'].items():
                            st.write(f"- {category.upper()}: {count} görev")
        else:
            st.info('ℹ️ Yeni görev bulunamadı.')

def sync_chat_messages():
    """Google Chat mesajlarını senkronize et - ŞU ANDA DEVRE DIŞI"""
    st.warning("⚠️ Google Chat mesaj senkronizasyonu şu anda devre dışı.")
    st.info("""
    **Google Chat API Kurulumu Gerekli:**

    Google Chat mesajlarını okuyabilmek için OAuth2 yetkilendirmesi gerekir:

    1. **Google Cloud Console**'da proje oluşturun
    2. **Google Chat API**'yi etkinleştirin
    3. **OAuth2 Client ID** oluşturun
    4. **Scopes**: `https://www.googleapis.com/auth/chat.messages.readonly`
    5. Uygulamayı yetkilendirin

    Alternatif olarak sadece **webhook mesaj gönderme** özelliği kullanılabilir.
    """)

    # Eski kod devre dışı
    """
    if not st.session_state.get('authenticated_user'):
        st.warning('⚠️ Lütfen önce giriş yapın!')
        return

    user = st.session_state.authenticated_user
    creds_json = st.session_state.db.get_user_google_creds(user.username)

    if not creds_json:
        st.warning('⚠️ Google hesabınız bağlı değil. Lütfen Profil ayarlarından bağlayın.')
        return

    try:
        chat_client = GoogleChatClient(credentials_json=creds_json)
        with st.spinner('💬 Chat mesajları senkronize ediliyor...'):
            days = st.session_state.get('chat_sync_days', 3)
            messages = chat_client.get_recent_messages(days_back=days)

            if not messages:
                st.info("📭 Yeni chat mesajı bulunamadı.")
                return

            count = 0
            for msg in messages:
                # Veritabanına kaydet (tekrarları önlemek için logic eklenebilir, şimdilik basit ekleme)
                # Not: Gerçek uygulamada unique ID kontrolü yapılmalı.
                # GoogleChatEvent modelini kullanıyoruz.

                # Parse create_time properly
                create_time = None
                if msg.get('create_time'):
                    try:
                        create_time = datetime.fromisoformat(msg['create_time'].replace('Z', '+00:00'))
                    except:
                        create_time = datetime.utcnow()
                else:
                    create_time = datetime.utcnow()

                event = GoogleChatEvent(
                    event_type=msg['event_type'],
                    space_name=msg['space_name'],
                    sender_name=msg['sender_name'],
                    sender_email=msg['sender_email'],
                    message_text=msg['message_text'],
                    raw_json=msg['raw_json'],
                    processed=False,
                    event_time=create_time
                )
                st.session_state.db.session.add(event)
                count += 1

            st.session_state.db.session.commit()
            st.success(f"✅ {count} yeni mesaj senkronize edildi!")
            time.sleep(1)
            st.rerun()

    except Exception as e:
        st.error(f"Chat senkronizasyon hatası: {e}")
        st.info("Lütfen 'Profil Ayarları'ndan Google bağlantısını kesip tekrar bağlayın (yeni izinler için).")
    """


def display_dashboard():
    """📊 Gelişmiş Dashboard - İstatistikler, Grafikler ve Analizler"""
    st.markdown('<h1 class="main-header">📊 Görev Dashboard</h1>', unsafe_allow_html=True)
    
    # Copilot durumu
    if st.session_state.copilot.is_available():
        st.success("🤖 GitHub Copilot Entegrasyonu Aktif")
    
    # Get ALL statistics
    all_tasks = st.session_state.db.get_all_tasks()
    pending_tasks = st.session_state.db.get_all_tasks(status='pending')
    in_progress_tasks = st.session_state.db.get_all_tasks(status='in_progress')
    completed_tasks = st.session_state.db.get_all_tasks(status='completed')
    
    # Gelişmiş istatistikler
    stats = st.session_state.db.get_task_statistics()
    
    # =============== ÜST İSTATİSTİKLER ===============
    col1, col2, col3, col4, col5 = st.columns(5)
    
    with col1:
        st.markdown(f'''
        <div class="stat-box" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
            <h2 style="margin:0; font-size:2.5rem;">{len(all_tasks)}</h2>
            <p style="margin:5px 0 0 0;">Toplam Görevler</p>
        </div>
        ''', unsafe_allow_html=True)
    
    with col2:
        st.markdown(f'''
        <div class="stat-box" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">
            <h2 style="margin:0; font-size:2.5rem;">{len(pending_tasks)}</h2>
            <p style="margin:5px 0 0 0;">Bekleyen</p>
        </div>
        ''', unsafe_allow_html=True)
    
    with col3:
        st.markdown(f'''
        <div class="stat-box" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);">
            <h2 style="margin:0; font-size:2.5rem;">{len(in_progress_tasks)}</h2>
            <p style="margin:5px 0 0 0;">Devam Eden</p>
        </div>
        ''', unsafe_allow_html=True)
    
    with col4:
        st.markdown(f'''
        <div class="stat-box" style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);">
            <h2 style="margin:0; font-size:2.5rem;">{len(completed_tasks)}</h2>
            <p style="margin:5px 0 0 0;">Tamamlanan</p>
        </div>
        ''', unsafe_allow_html=True)
    
    with col5:
        completion_rate = int((len(completed_tasks) / len(all_tasks) * 100)) if all_tasks else 0
        st.markdown(f'''
        <div class="stat-box" style="background: linear-gradient(135deg, #fa709a 0%, #fee140 100%);">
            <h2 style="margin:0; font-size:2.5rem;">{completion_rate}%</h2>
            <p style="margin:5px 0 0 0;">Tamamlanma Oranı</p>
        </div>
        ''', unsafe_allow_html=True)
    
    st.markdown("<br>", unsafe_allow_html=True)
    
    # =============== BUGÜN & BU HAFTA ===============
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=today_start.weekday())
    
    # Convert timezone-aware datetimes to naive for database comparison
    today_start_naive = today_start.replace(tzinfo=None)
    week_start_naive = week_start.replace(tzinfo=None)
    
    today_tasks = [t for t in all_tasks if t.created_at >= today_start_naive]
    week_tasks = [t for t in all_tasks if t.created_at >= week_start_naive]
    
    today_completed = [t for t in today_tasks if t.status == 'completed']
    week_completed = [t for t in week_tasks if t.status == 'completed']
    
    col1, col2, col3, col4 = st.columns(4)
    
    with col1:
        st.metric("📅 Bugün Oluşturulan", len(today_tasks))
    with col2:
        st.metric("✅ Bugün Tamamlanan", len(today_completed))
    with col3:
        st.metric("📆 Bu Hafta Oluşturulan", len(week_tasks))
    with col4:
        st.metric("✅ Bu Hafta Tamamlanan", len(week_completed))
    
    st.divider()
    
    # =============== GRAFİKLER ===============
    if all_tasks:
        # İlk satır grafikler
        col1, col2 = st.columns(2)
        
        with col1:
            # Durum dağılımı - Pasta grafik
            status_data = {
                'Durum': ['⏳ Bekleyen', '🔄 Devam Eden', '✅ Tamamlanan'],
                'Sayı': [len(pending_tasks), len(in_progress_tasks), len(completed_tasks)]
            }
            try:
                fig = px.pie(
                    status_data, 
                    values='Sayı', 
                    names='Durum', 
                    title='📊 Görev Durumu Dağılımı',
                    color_discrete_sequence=['#ff7f0e', '#4facfe', '#43e97b'],
                    hole=0.4
                )
                fig.update_traces(textposition='inside', textinfo='percent+label')
                st.plotly_chart(fig, use_container_width=True)
            except Exception as e:
                st.error(f"Durum grafiği oluşturulamadı: {e}")
        
        with col2:
            # Öncelik dağılımı
            priority_counts = {
                'high': sum(1 for t in all_tasks if t.priority == 'high'),
                'medium': sum(1 for t in all_tasks if t.priority == 'medium'),
                'low': sum(1 for t in all_tasks if t.priority == 'low')
            }
            
            priority_data = {
                'Öncelik': ['🔴 Yüksek', '🟡 Orta', '🟢 Düşük'],
                'Sayı': [priority_counts['high'], priority_counts['medium'], priority_counts['low']]
            }
            try:
                fig = px.bar(
                    priority_data, 
                    x='Öncelik', 
                    y='Sayı',
                    title='🎯 Öncelik Dağılımı',
                    color='Öncelik',
                    color_discrete_map={'🔴 Yüksek': '#ff4444', '🟡 Orta': '#ffaa00', '🟢 Düşük': '#4CAF50'}
                )
                st.plotly_chart(fig, use_container_width=True)
            except Exception as e:
                st.error(f"Öncelik grafiği oluşturulamadı: {e}")
        
        # İkinci satır grafikler
        col1, col2 = st.columns(2)
        
        with col1:
            # Kategori dağılımı
            if stats and stats.get('by_category'):
                try:
                    cat_data = pd.DataFrame([
                        {'Kategori': k, 'Sayı': v} 
                        for k, v in sorted(stats['by_category'].items(), key=lambda x: x[1], reverse=True)[:6]
                    ])
                    fig = px.bar(
                        cat_data,
                        x='Sayı',
                        y='Kategori',
                        orientation='h',
                        title='📂 Kategori Dağılımı (Top 6)',
                        color='Sayı',
                        color_continuous_scale='Viridis'
                    )
                    st.plotly_chart(fig, use_container_width=True)
                except Exception as e:
                    st.error(f"Kategori grafiği oluşturulamadı: {e}")
            else:
                st.info("📂 Kategori verisi bulunamadı")
        
        with col2:
            # Ortalama ilerleme gauge
            try:
                avg_progress = int(stats.get('avg_progress', 0)) if stats else 0
                fig = go.Figure(go.Indicator(
                    mode="gauge+number+delta",
                    value=avg_progress,
                    domain={'x': [0, 1], 'y': [0, 1]},
                    title={'text': "📈 Ortalama İlerleme"},
                    delta={'reference': 50},
                    gauge={
                        'axis': {'range': [None, 100]},
                        'bar': {'color': "#667eea"},
                        'steps': [
                            {'range': [0, 33], 'color': "lightgray"},
                            {'range': [33, 66], 'color': "gray"},
                            {'range': [66, 100], 'color': "lightgreen"}
                        ],
                        'threshold': {
                            'line': {'color': "red", 'width': 4},
                            'thickness': 0.75,
                            'value': 90
                        }
                    }
                ))
                st.plotly_chart(fig, use_container_width=True)
            except Exception as e:
                st.error(f"İlerleme gauge grafiği oluşturulamadı: {e}")
        
        # Üçüncü satır - Zaman analizi
        col1, col2 = st.columns(2)
        
        with col1:
            # Son 7 günde oluşturulan görevler
            try:
                last_7_days = []
                for i in range(7):
                    day = now - timedelta(days=i)
                    day_start = day.replace(hour=0, minute=0, second=0, microsecond=0)
                    day_end = day_start + timedelta(days=1)
                    # Convert to naive for database comparison
                    day_start_naive = day_start.replace(tzinfo=None)
                    day_end_naive = day_end.replace(tzinfo=None)
                    count = sum(1 for t in all_tasks if day_start_naive <= t.created_at < day_end_naive)
                    last_7_days.append({
                        'Gün': day.strftime('%d.%m'),
                        'Görev': count
                    })
                
                last_7_days.reverse()
                df = pd.DataFrame(last_7_days)
                fig = px.line(
                    df,
                    x='Gün',
                    y='Görev',
                    title='📅 Son 7 Günde Oluşturulan Görevler',
                    markers=True
                )
                fig.update_traces(line_color='#667eea', line_width=3)
                st.plotly_chart(fig, use_container_width=True)
            except Exception as e:
                st.error(f"Zaman analizi grafiği oluşturulamadı: {e}")
        
        with col2:
            # Proje dağılımı (eğer varsa)
            if stats and stats.get('by_project'):
                try:
                    proj_data = pd.DataFrame([
                        {'Proje': k if k else 'Genel', 'Sayı': v} 
                        for k, v in sorted(stats['by_project'].items(), key=lambda x: x[1], reverse=True)[:5]
                    ])
                    fig = px.pie(
                        proj_data,
                        values='Sayı',
                        names='Proje',
                        title='📁 Proje Dağılımı (Top 5)',
                        color_discrete_sequence=px.colors.sequential.RdBu
                    )
                    st.plotly_chart(fig, use_container_width=True)
                except Exception as e:
                    st.error(f"Proje dağılım grafiği oluşturulamadı: {e}")
            else:
                st.info("📁 Henüz projelere atanmış görev yok")
    
    st.divider()
    
    # =============== UYARILAR & ÖNEMLİ BİLGİLER ===============
    col1, col2, col3 = st.columns(3)
    
    with col1:
        # Gecikmiş görevler
        overdue = stats.get('overdue', 0)
        if overdue > 0:
            st.error(f"⚠️ **{overdue} Gecikmiş Görev!**")
        else:
            st.success("✅ Gecikmiş görev yok")
    
    with col2:
        # Engellenmiş görevler
        blocked = stats.get('blocked', 0)
        if blocked > 0:
            st.warning(f"🚫 **{blocked} Engellenmiş Görev**")
        else:
            st.success("✅ Engellenmiş görev yok")
    
    with col3:
        # Toplam tahmini vs gerçek süre
        estimated = stats.get('total_estimated_hours', 0)
        actual = stats.get('total_actual_hours', 0)
        if estimated > 0:
            efficiency = int((actual / estimated) * 100) if estimated > 0 else 0
            st.metric(
                "⏱️ Verimlilik",
                f"{efficiency}%",
                f"{actual:.1f}s / {estimated:.1f}s tahmini"
            )
        else:
            st.info("⏱️ Süre verisi yok")
    
    st.divider()
    
    # =============== HIZLI AKSİYONLAR ===============
    st.subheader("⚡ Hızlı Aksiyonlar")
    col1, col2, col3, col4 = st.columns(4)
    
    with col1:
        if st.button("➕ Yeni Görev Ekle", use_container_width=True):
            st.info("👉 Sol menüden '➕ Yeni Görev' sayfasına gidin")
    
    with col2:
        if st.button("📧 Email Senkronize Et", use_container_width=True):
            with st.spinner("Email'ler kontrol ediliyor..."):
                try:
                    emails = st.session_state.gmail_client.get_recent_emails(max_results=5)
                    st.success(f"✅ {len(emails)} email kontrol edildi")
                except Exception as e:
                    st.error(f"❌ Hata: {str(e)}")
    
    with col3:
        if st.button("🔄 Tekrarlayan Görevler", use_container_width=True):
            created = st.session_state.db.process_recurring_tasks()
            st.success(f"✅ {created} tekrarlayan görev oluşturuldu")
    
    with col4:
        with st.expander("📊 Rapor İndir"):
            st.markdown("### Rapor Formatı Seçin")
            
            col_ex, col_pdf = st.columns(2)
            
            with col_ex:
                if st.button("Excel (.xlsx)", use_container_width=True):
                    with st.spinner("Excel raporu hazırlanıyor..."):
                        try:
                            exporter = ExportManager()
                            filepath = exporter.export_to_excel(all_tasks)
                            
                            with open(filepath, "rb") as f:
                                st.download_button(
                                    label="📥 İndir (Excel)",
                                    data=f,
                                    file_name=os.path.basename(filepath),
                                    mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                )
                            st.success("✅ Hazır!")
                        except Exception as e:
                            st.error(f"Hata: {str(e)}")
            
            with col_pdf:
                if st.button("PDF (.pdf)", use_container_width=True):
                    with st.spinner("PDF raporu hazırlanıyor..."):
                        try:
                            exporter = ExportManager()
                            filepath = exporter.export_to_pdf(all_tasks)
                            
                            with open(filepath, "rb") as f:
                                st.download_button(
                                    label="📥 İndir (PDF)",
                                    data=f,
                                    file_name=os.path.basename(filepath),
                                    mime="application/pdf"
                                )
                            st.success("✅ Hazır!")
                        except Exception as e:
                            st.error(f"Hata: {str(e)}")

def display_task_detail_inline(task):
    """Görev detayını inline olarak göster - görevin hemen altında açılır"""
    
    # DETAY BAŞLIĞI
    st.markdown("### 📋 Görev Detayları")
    
    # HIZLI DÜZENLEME BÖLÜMÜ
    with st.expander("⚡ Hızlı Düzenleme", expanded=True):
        col1, col2, col3 = st.columns(3)
        
        with col1:
            # Durum güncelle
            status_options = {
                '⏳ Bekliyor': 'pending',
                '🔄 Devam Ediyor': 'in_progress',
                '✅ Tamamlandı': 'completed'
            }
            current_status = [k for k, v in status_options.items() if v == task.status][0]
            new_status_display = st.selectbox(
                "Durum",
                list(status_options.keys()),
                index=list(status_options.keys()).index(current_status),
                key=f'inline_status_{task.id}'
            )
            new_status = status_options[new_status_display]
            
            if new_status != task.status:
                if st.button('💾 Durum Güncelle', key=f'update_status_inline_{task.id}'):
                    st.session_state.db.update_task(task.id, status=new_status, changed_by=st.session_state.authenticated_user.username)
                    st.success("✅ Durum güncellendi!")
                    st.rerun()
        
        with col2:
            # Öncelik güncelle
            priority_options = {
                '🔴 Yüksek': 'high',
                '🟡 Orta': 'medium',
                '🟢 Düşük': 'low'
            }
            current_priority = [k for k, v in priority_options.items() if v == task.priority][0]
            new_priority_display = st.selectbox(
                "Öncelik",
                list(priority_options.keys()),
                index=list(priority_options.keys()).index(current_priority),
                key=f'inline_priority_{task.id}'
            )
            new_priority = priority_options[new_priority_display]
            
            if new_priority != task.priority:
                if st.button('💾 Öncelik Güncelle', key=f'update_priority_inline_{task.id}'):
                    st.session_state.db.update_task(task.id, priority=new_priority, changed_by=st.session_state.authenticated_user.username)
                    st.success("✅ Öncelik güncellendi!")
                    st.rerun()
        
        with col3:
            # İlerleme güncelle
            new_progress = st.slider(
                "İlerleme (%)",
                0, 100,
                task.progress or 0,
                5,
                key=f'inline_progress_{task.id}'
            )
            
            if new_progress != (task.progress or 0):
                if st.button('💾 İlerleme Güncelle', key=f'update_progress_inline_{task.id}'):
                    st.session_state.db.update_progress(task.id, new_progress, changed_by=st.session_state.authenticated_user.username)
                    st.success("✅ İlerleme güncellendi!")
                    st.rerun()
    
    # TAB'LAR - Notlar, Dosyalar, Geçmiş, Bilgiler
    tab1, tab2, tab3, tab4, tab5 = st.tabs(["📝 Notlar", "📎 Dosyalar", "📊 İstatistikler", "📜 Geçmiş", "ℹ️ Detaylı Bilgi"])
    
    with tab1:
        # NOTLAR
        st.subheader("📝 Görev Notları")
        
        notes = st.session_state.db.get_notes(task.id)
        
        if notes:
            for note in notes:
                note_type_emoji = {'general': '📌', 'progress': '📈', 'blocker': '🚫', 'solution': '💡'}
                with st.container():
                    st.markdown(f"""
                    <div style="background: rgba(255,255,255,0.05); padding: 10px; border-radius: 5px; margin: 5px 0;">
                        <strong>{note_type_emoji.get(note.note_type, '📌')} {note.note_type.upper()}</strong><br>
                        <small>🕐 {note.created_at.strftime('%d.%m.%Y %H:%M')} | 👤 {note.created_by or 'Sistem'}</small>
                    </div>
                    """, unsafe_allow_html=True)
                    st.markdown(note.content)
                    st.divider()
        else:
            st.info("Henüz not eklenmemiş.")
        
        # Yeni not ekle
        with st.form(f"add_note_{task.id}"):
            note_type = st.selectbox(
                "Not Tipi",
                ['general', 'progress', 'blocker', 'solution'],
                format_func=lambda x: {'general': '📌 Genel', 'progress': '📈 İlerleme', 
                                      'blocker': '🚫 Engel', 'solution': '💡 Çözüm'}[x]
            )
            note_content = st.text_area("Not İçeriği", key=f'note_content_inline_{task.id}')
            
            if st.form_submit_button("➕ Not Ekle"):
                if note_content:
                    st.session_state.db.add_note(
                        task.id, 
                        note_content, 
                        note_type, 
                        created_by=st.session_state.authenticated_user.username
                    )
                    st.success("✅ Not eklendi!")
                    st.rerun()
    
    with tab2:
        # DOSYALAR
        st.subheader("📎 Ekli Dosyalar")
        
        attachments = st.session_state.db.get_attachments(task.id)
        
        if attachments:
            for att in attachments:
                col1, col2 = st.columns([5, 1])
                with col1:
                    st.markdown(f"""
                    📄 **{att.filename}**  
                    📝 {att.description or 'Açıklama yok'}  
                    🕐 {att.uploaded_at.strftime('%d.%m.%Y %H:%M')} | 👤 {att.uploaded_by or 'Sistem'}
                    """)
                with col2:
                    if st.button("🗑️", key=f'del_att_{att.id}', help="Dosyayı sil"):
                        st.session_state.db.delete_attachment(att.id, changed_by=st.session_state.authenticated_user.username)
                        st.success("✅ Dosya silindi!")
                        st.rerun()
                st.divider()
        else:
            st.info("Henüz dosya eklenmemiş.")
        
        # Dosya yükleme
        with st.form(f"upload_file_{task.id}"):
            uploaded_file = st.file_uploader("Dosya Seç", key=f'file_upload_inline_{task.id}')
            file_desc = st.text_input("Dosya Açıklaması", key=f'file_desc_inline_{task.id}')
            
            if st.form_submit_button("📤 Dosya Yükle"):
                if uploaded_file:
                    content = uploaded_file.read()
                    st.session_state.db.add_attachment(
                        task.id,
                        uploaded_file.name,
                        content,
                        file_desc,
                        uploaded_by=st.session_state.authenticated_user.username
                    )
                    st.success(f"✅ '{uploaded_file.name}' yüklendi!")
                    st.rerun()
    
    with tab3:
        # İSTATİSTİKLER
        st.subheader("📊 Görev İstatistikleri")
        
        col1, col2, col3 = st.columns(3)
        
        with col1:
            st.metric("⏱️ Tahmini Süre", f"{task.estimated_hours or 0} saat")
            st.metric("🕐 Harcanan Süre", f"{task.actual_hours or 0} saat")
        
        with col2:
            if task.estimated_hours and task.estimated_hours > 0:
                efficiency = ((task.actual_hours or 0) / task.estimated_hours) * 100
                st.metric("📈 Süre Kullanımı", f"%{efficiency:.0f}")
            
            st.metric("📝 Not Sayısı", len(st.session_state.db.get_notes(task.id)))
        
        with col3:
            st.metric("📎 Dosya Sayısı", len(st.session_state.db.get_attachments(task.id)))
            st.metric("📜 Güncelleme Sayısı", len(st.session_state.db.get_history(task.id)))
        
        # Zaman çizelgesi
        if task.start_date and task.due_date:
            total_days = (task.due_date - task.start_date).days
            elapsed_days = (datetime.now() - task.start_date).days
            remaining_days = (task.due_date - datetime.now()).days
            
            st.markdown("### 📅 Zaman Çizelgesi")
            col1, col2, col3 = st.columns(3)
            
            with col1:
                st.metric("📆 Toplam Gün", total_days)
            with col2:
                st.metric("✅ Geçen Gün", max(0, elapsed_days))
            with col3:
                st.metric("⏰ Kalan Gün", max(0, remaining_days))
            
            if total_days > 0:
                time_progress = min(100, (elapsed_days / total_days) * 100)
                st.progress(time_progress / 100, text=f"Zaman: %{time_progress:.0f}")
    
    with tab4:
        # GEÇMİŞ
        st.subheader("📜 Değişiklik Geçmişi")
        
        history = st.session_state.db.get_history(task.id)
        
        if history:
            for h in reversed(history[-10:]):  # Son 10 değişiklik
                change_emoji = {
                    'created': '✨', 'updated': '✏️', 'status_changed': '🔄',
                    'note_added': '📝', 'attachment_added': '📎', 'progress_updated': '📊'
                }
                
                st.markdown(f"""
                <div style="border-left: 3px solid #4CAF50; padding-left: 10px; margin: 5px 0;">
                    {change_emoji.get(h.change_type, '📌')} <strong>{h.change_type.replace('_', ' ').title()}</strong><br>
                    {h.change_description}<br>
                    <small>🕐 {h.changed_at.strftime('%d.%m.%Y %H:%M')} | 👤 {h.changed_by}</small>
                </div>
                """, unsafe_allow_html=True)
                st.divider()
        else:
            st.info("Henüz geçmiş kaydı yok.")
    
    with tab5:
        # DETAYLI BİLGİ
        st.subheader("ℹ️ Detaylı Bilgiler")
        
        col1, col2 = st.columns(2)
        
        with col1:
            st.markdown(f"""
            **📋 Temel Bilgiler:**
            - **ID:** {task.id}
            - **Başlık:** {task.title}
            - **Kategori:** {task.category}
            - **Karmaşıklık:** {task.complexity or 'Belirtilmemiş'}
            - **Güven Skoru:** {task.confidence or 0:.2f}
            - **Versiyon:** v{task.version}
            """)
            
            if task.description:
                st.markdown(f"""
                **📝 Açıklama:**  
                {task.description}
                """)
        
        with col2:
            st.markdown(f"""
            **👥 Proje ve Takım:**
            - **Proje:** {task.project_name or 'Belirtilmemiş'}
            - **Atanan:** {task.assignee or 'Atanmamış'}
            - **Milestone:** {task.milestone or 'Belirtilmemiş'}
            """)
            
            st.markdown(f"""
            **📅 Tarihler:**
            - **Oluşturulma:** {task.created_at.strftime('%d.%m.%Y %H:%M')}
            - **Başlangıç:** {task.start_date.strftime('%d.%m.%Y') if task.start_date else 'Belirtilmemiş'}
            - **Bitiş:** {task.due_date.strftime('%d.%m.%Y') if task.due_date else 'Belirtilmemiş'}
            - **Son Güncelleme:** {task.last_updated.strftime('%d.%m.%Y %H:%M') if task.last_updated else 'Belirtilmemiş'}
            """)
            
            if task.completed_at:
                st.markdown(f"- **Tamamlanma:** {task.completed_at.strftime('%d.%m.%Y %H:%M')}")
        
        # Etiketler
        tags = task.get_tags()
        if tags:
            st.markdown("**🏷️ Etiketler:**")
            st.markdown(" ".join([f"`{tag}`" for tag in tags]))
        
        # GitHub entegrasyonu
        if task.github_issue_number:
            st.markdown(f"""
            **🔗 GitHub Entegrasyonu:**
            - **Issue #:** {task.github_issue_number}
            - **URL:** [{task.github_issue_url}]({task.github_issue_url})
            """)
        
        # Email İçeriği - YENİ!
        if task.email_id or task.email_subject or task.email_from:
            st.markdown("---")
            st.markdown("### 📧 Kaynak E-posta Bilgileri")
            
            with st.expander("📨 E-posta Detaylarını Görüntüle", expanded=False):
                if task.email_subject:
                    st.markdown(f"**📌 Konu:** {task.email_subject}")
                if task.email_from:
                    st.markdown(f"**👤 Gönderen:** {task.email_from}")
                if task.email_id:
                    st.caption(f"**🆔 E-posta ID:** `{task.email_id}`")
                
                # E-posta içeriğini description'dan çekmeye çalış
                if task.description and len(task.description) > 100:
                    st.markdown("---")
                    st.markdown("**📄 E-posta İçeriği:**")
                    with st.container():
                        st.markdown(f"""
                        <div style="background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px; max-height: 400px; overflow-y: auto;">
                        {task.description}
                        </div>
                        """, unsafe_allow_html=True)
        
        # Engel durumu
        if task.blocked:
            st.error(f"""
            **🚫 Engel Durumu:**  
            {task.blocker_reason or 'Sebep belirtilmemiş'}
            """)
        
        # Aksiyon Önerileri - YENİ!
        st.markdown("---")
        st.markdown("### 💡 Akıllı Öneriler")
        
        col1, col2 = st.columns(2)
        with col1:
            if st.button("🤖 AI ile Görev Analizi", key=f'ai_analyze_{task.id}', use_container_width=True):
                st.info("🔄 AI analizi yapılıyor...")
                # Burada AI analizi yapılabilir
        
        with col2:
            if st.button("📋 Benzer Görevleri Bul", key=f'similar_{task.id}', use_container_width=True):
                # Benzer görevleri bul
                similar = [t for t in st.session_state.db.get_all_tasks() 
                          if t.id != task.id and t.category == task.category][:3]
                if similar:
                    st.success(f"✅ {len(similar)} benzer görev bulundu")
                else:
                    st.info("ℹ️ Benzer görev bulunamadı")

def display_tasks():
    """Linear Tarzı Görev Listesi ve Yönetimi"""
    st.markdown('<h1 class="main-header">📋 Görevler</h1>', unsafe_allow_html=True)
    
    # Linear listesini doğrudan çağırıyoruz, Kanban view'ı kaldırıldı
    display_task_list_paginated(len(st.session_state.db.get_all_tasks()))
    
    # Görev detayını göster (eğer seçilmişse)
    if 'show_task_detail' in st.session_state and st.session_state.show_task_detail:
        task = st.session_state.db.get_task_by_id(st.session_state.show_task_detail)
        if task:
            display_task_detail_inline(task)
        else:
            st.error("Görev bulunamadı!")
            st.session_state.show_task_detail = None

# display_kanban_board ve render_kanban_card fonksiyonları artık kullanılmadığı için kaldırılmıştır.
# Eğer Kanban görünümüne ihtiyaç duyulursa, ayrı bir sayfada tekrar eklenebilir.

def display_task_list_paginated(total_tasks):
    """Sayfalı Liste Görünümü"""
    
    # Filtreler + items per page selector
    col1, col2, col3, col4 = st.columns([2,2,3,1])
    with col1:
        status_filter = st.selectbox("Durum", ["Tümü", "pending", "in_progress", "completed"])
    with col2:
        priority_filter = st.selectbox("Öncelik", ["Tümü", "high", "medium", "low"])
    with col3:
        search = st.text_input("Ara", placeholder="Görev başlığında ara...")
    with col4:
        # Items per page options
        ipp_options = [10, 25, 50, 100]
        if 'items_per_page' not in st.session_state:
            st.session_state.items_per_page = 10
        chosen = st.selectbox("Kayıt / sayfa", ipp_options, index=ipp_options.index(st.session_state.items_per_page))
        if chosen != st.session_state.items_per_page:
            st.session_state.items_per_page = chosen
            st.session_state.current_page = 1
            st.rerun()
    
    # Veriyi çek ve filtrele
    all_tasks = st.session_state.db.get_all_tasks()
    
    filtered_tasks = all_tasks
    if status_filter != "Tümü":
        filtered_tasks = [t for t in filtered_tasks if t.status == status_filter]
    if priority_filter != "Tümü":
        filtered_tasks = [t for t in filtered_tasks if t.priority == priority_filter]
    if search:
        filtered_tasks = [t for t in filtered_tasks if search.lower() in t.title.lower()]
    
    # Sayfalama
    items_per_page = st.session_state.get('items_per_page', 10)
    total_pages = max(1, (len(filtered_tasks) + items_per_page - 1) // items_per_page)
    
    if 'current_page' not in st.session_state:
        st.session_state.current_page = 1
        
    # Sayfa kontrolü
    c1, c2, c3 = st.columns([1, 3, 1])
    with c1:
        if st.button("⬅️ Önceki") and st.session_state.current_page > 1:
            st.session_state.current_page -= 1
            st.rerun()
    with c2:
        st.markdown(f"<div style='text-align: center'>Sayfa {st.session_state.current_page} / {total_pages} (Toplam: {len(filtered_tasks)})</div>", unsafe_allow_html=True)
    with c3:
        if st.button("Sonraki ➡️") and st.session_state.current_page < total_pages:
            st.session_state.current_page += 1
            st.rerun()
    
    # Mevcut sayfa dilimi
    start_idx = (st.session_state.current_page - 1) * items_per_page
    end_idx = start_idx + items_per_page
    page_tasks = filtered_tasks[start_idx:end_idx]
    
    # Görevleri listele (inline detay gösterimi)
    for task in page_tasks:
        with st.container():
            col1, col2, col3, col4 = st.columns([3, 2, 2, 1])
            with col1:
                status_icon = {"pending": "⏳", "in_progress": "🔄", "completed": "✅"}.get(task.status, "❓")
                st.markdown(f"**{status_icon} {task.title}**")
            with col2:
                st.write(f"Öncelik: {task.priority}")
                st.write(f"Kategori: {task.category}")
            with col3:
                if task.due_date:
                    st.write(f"Bitiş: {task.due_date.strftime('%d.%m.%Y')}")
                if task.progress is not None:
                    st.progress(task.progress / 100, text=f"%{task.progress}")
            with col4:
                # Toggle detail below task
                btn_key = f"detail_{task.id}"
                is_open = st.session_state.get('show_task_detail') == task.id
                label = "🔽 Kapat" if is_open else "👁️ Detay"
                if st.button(label, key=btn_key):
                    if is_open:
                        st.session_state.show_task_detail = None
                    else:
                        st.session_state.show_task_detail = task.id
                    st.rerun()

            # Açıklama en altta (kısa özet)
            if task.description:
                st.caption(task.description[:150] + "..." if len(task.description) > 150 else task.description)

            # Inline detay: eğer bu görevin detayı açıldıysa, göster
            if st.session_state.get('show_task_detail') == task.id:
                display_task_detail_inline(task)
    
    if not page_tasks:
        st.info("Görev bulunamadı.")





def add_manual_task():
    """Add task manually with enhanced features - GELİŞTİRİLMİŞ"""
    st.header("➕ Yeni Görev Ekle")
    
    # Hızlı Mod / Detaylı Mod seçimi
    col1, col2 = st.columns([3, 1])
    with col1:
        st.markdown("### Görev Ekleme Modu")
    with col2:
        task_mode = st.radio(
            "Mod Seçimi",
            ["⚡ Hızlı Mod", "📋 Detaylı Mod"],
            index=0,  # Varsayılan Hızlı Mod
            horizontal=True,
            label_visibility="collapsed",
            help="Hızlı mod: Sadece temel bilgiler. Detaylı mod: Tüm alanlar"
        )
    
    is_quick_mode = task_mode == "⚡ Hızlı Mod"
    
    if is_quick_mode:
        st.success("⚡ **Hızlı Mod Aktif!** Sadece temel bilgilerle hızlıca görev ekleyin!")
    else:
        st.info("📋 **Detaylı Mod:** Tüm alanları doldurarak kapsamlı görev oluşturun.")
    
    # Kategoriler ve simgeleri
    categories = {
        '📧 Genel': 'general',
        '💰 Fatura/Ödeme': 'invoice',
        '🧪 Test': 'test',
        '👥 Toplantı': 'meeting',
        '💻 Geliştirme': 'development',
        '📝 İnceleme/Review': 'review',
        '🚨 Acil': 'urgent'
    }
    
    # Öncelik simgeleri
    priority_icons = {
        'low': '🟢 Düşük',
        'medium': '🟡 Orta',
        'high': '🔴 Yüksek'
    }
    
    # Mevcut projeleri çek
    all_tasks = st.session_state.db.get_all_tasks()
    existing_projects = sorted(list(set([task.project_name for task in all_tasks if task.project_name])))
    
    # Mevcut atamaları çek
    existing_assignees = sorted(list(set([task.assignee for task in all_tasks if task.assignee])))
    
    # AI İLE SERBEST METİN GÖREV EKLEME
    st.markdown("---")
    with st.expander("🤖 AI ile Serbest Metin Görev Ekleme", expanded=False):
        st.info("💡 Aklınıza geldiği gibi yazın, AI anlar ve görev oluşturur!")
        
        free_text = st.text_area(
            "Görev Açıklaması (Serbest Metin)",
            placeholder="Örnek: Yarın saat 14:00'te müşteri ile toplantı yap ve yeni projeyi konuş. Yüksek öncelikli, geliştirme kategorisinde olsun.",
            height=120,
            help="Ne yazmak istediğinizi olduğu gibi yazın, AI anlar!"
        )
        
        col1, col2 = st.columns([3, 1])
        with col2:
            if st.button("🚀 AI ile Oluştur", type="primary", use_container_width=True):
                if not free_text:
                    st.error("❌ Lütfen görev açıklaması girin!")
                else:
                    with st.spinner("🤖 AI görevinizi analiz ediyor..."):
                        try:
                            # AI'ya serbest metni gönder ve parse et
                            parsed_task = st.session_state.ai_analyzer.parse_free_text_task(free_text)
                            
                            if parsed_task:
                                # Kullanıcı bilgisini ekle
                                parsed_task['created_by'] = st.session_state.authenticated_user.username
                                
                                # Görevi ekle
                                new_task = st.session_state.db.add_task(parsed_task)
                                st.success(f"✅ Görev başarıyla oluşturuldu! (ID: {new_task.id})")
                                st.balloons()
                                
                                # Parse edilen bilgileri göster
                                with st.container():
                                    st.markdown("**📊 AI'nın Anladığı:**")
                                    col1, col2, col3 = st.columns(3)
                                    with col1:
                                        st.metric("Başlık", parsed_task.get('title', 'N/A'))
                                    with col2:
                                        st.metric("Öncelik", parsed_task.get('priority', 'medium'))
                                    with col3:
                                        st.metric("Kategori", parsed_task.get('category', 'general'))
                                
                                time.sleep(2)
                                st.rerun()
                            else:
                                st.error("❌ AI görevinizi anlayamadı, lütfen tekrar deneyin.")
                        except Exception as e:
                            st.error(f"❌ Hata: {str(e)}")
        
        with col1:
            st.caption("💬 Örnek: 'Pazartesi sabah toplantı hazırlığı yap, sunumu güncelle'")
    
    st.markdown("---")
    
    # HIZLI MOD FORMU
    if is_quick_mode:
        with st.form("quick_task_form"):
            st.subheader("⚡ Hızlı Görev Oluştur")
            
            title = st.text_input("Görev Başlığı*", placeholder="Görev başlığını girin...")
            description = st.text_area("Açıklama (Opsiyonel)", placeholder="Görev açıklamasını girin...", height=80)
            
            col1, col2, col3 = st.columns(3)
            with col1:
                category_display = st.selectbox("Kategori", list(categories.keys()), index=0)
                category = categories[category_display]
            with col2:
                priority_display = st.selectbox("Öncelik", list(priority_icons.values()), index=1)
                priority = [k for k, v in priority_icons.items() if v == priority_display][0]
            with col3:
                due_date = st.date_input("Son Tarih", value=datetime.now().date() + timedelta(days=7))
            
            submitted = st.form_submit_button("⚡ Hızlı Ekle", use_container_width=True, type="primary")
            
            if submitted:
                if not title:
                    st.error("❌ Lütfen görev başlığı girin!")
                else:
                    task_data = {
                        'title': title,
                        'description': description or "Detay eklenmedi.",
                        'priority': priority,
                        'status': 'pending',
                        'category': category,
                        'due_date': datetime.combine(due_date, datetime.min.time()),
                        'progress': 0,
                        'confidence': 0.8,
                        'created_by': st.session_state.authenticated_user.username
                    }
                    
                    try:
                        new_task = st.session_state.db.add_task(task_data)
                        st.success(f"✅ Görev başarıyla oluşturuldu! (ID: {new_task.id})")
                        st.balloons()
                        
                        st.info("📋 Görev listesine yönlendiriliyorsunuz...")
                        time.sleep(2)
                        st.rerun()
                    except Exception as e:
                        st.error(f"❌ Hata: {str(e)}")
        
        st.divider()
        st.caption("💡 İpucu: Hızlı modda sadece temel bilgileri girin. Detaylı mod için üstteki menüden geçiş yapabilirsiniz.")
        return
    
    # DETAYLI MOD FORMU (mevcut kod)
    with st.form("new_task_form"):
        # Temel Bilgiler
        st.subheader("📋 Temel Bilgiler")
        title = st.text_input("Görev Başlığı*", placeholder="Örn: API entegrasyonu tamamla")
        description = st.text_area("Açıklama", placeholder="Görevi detaylı açıklayın...", height=100)
        
        col1, col2 = st.columns(2)
        
        with col1:
            # Kategori seçimi
            category_display = st.selectbox("Kategori", list(categories.keys()))
            category = categories[category_display]
            
            # Öncelik seçimi
            priority_display = st.selectbox("Öncelik", list(priority_icons.values()))
            priority = [k for k, v in priority_icons.items() if v == priority_display][0]
        
        with col2:
            # Durum seçimi
            status_options = {
                '⏳ Bekliyor': 'pending',
                '🔄 Devam Ediyor': 'in_progress',
                '✅ Tamamlandı': 'completed'
            }
            status_display = st.selectbox("Durum", list(status_options.keys()))
            status = status_options[status_display]
            
            # İlerleme yüzdesi
            progress = st.slider("İlerleme (%)", 0, 100, 0, 5)
        
        st.divider()
        
        # Proje ve Atama Bilgileri
        st.subheader("👥 Proje ve Atama")
        
        col3, col4 = st.columns(2)
        
        with col3:
            # Proje adı (autocomplete)
            if existing_projects:
                project_mode = st.radio("Proje", ["Mevcut Proje", "Yeni Proje"], horizontal=True, label_visibility="collapsed")
                if project_mode == "Mevcut Proje":
                    project_name = st.selectbox("Proje Seç", [""] + existing_projects, label_visibility="collapsed")
                else:
                    project_name = st.text_input("Yeni Proje Adı", placeholder="Örn: Mobile App v2.0", label_visibility="collapsed")
            else:
                project_name = st.text_input("Proje Adı", placeholder="Örn: Mobile App v2.0")
            
            # Milestone/Sprint
            milestone = st.text_input("Milestone/Sprint", placeholder="Örn: Sprint 5, Q1 2024")
        
        with col4:
            # Atanan kişi (Kullanıcı listesinden)
            users = st.session_state.db.get_all_users()
            if users:
                user_options = [""] + [u.username for u in users]
                assignee = st.selectbox("Atanan Kişi", user_options)
            else:
                assignee = st.text_input("Atanan Kişi", placeholder="Kullanıcı bulunamadı, isim girin")
            
            # Etiketler (virgülle ayrılmış)
            tags_input = st.text_input("Etiketler", placeholder="api, backend, önemli (virgülle ayırın)")
        
        st.divider()
        
        # Tarih ve Süre Bilgileri
        st.subheader("📅 Tarih ve Süre")
        
        col5, col6, col7 = st.columns(3)
        
        with col5:
            # Hızlı tarih seçenekleri
            quick_date = st.radio(
                "Hızlı Tarih",
                ["Manuel", "Bugün", "Yarın", "Bu Hafta", "Gelecek Hafta"],
                horizontal=False
            )
            
            if quick_date == "Manuel":
                due_date = st.date_input("Bitiş Tarihi")
            elif quick_date == "Bugün":
                due_date = datetime.now().date()
            elif quick_date == "Yarın":
                due_date = (datetime.now() + timedelta(days=1)).date()
            elif quick_date == "Bu Hafta":
                due_date = (datetime.now() + timedelta(days=(6 - datetime.now().weekday()))).date()
            else:  # Gelecek Hafta
                due_date = (datetime.now() + timedelta(days=(13 - datetime.now().weekday()))).date()
            
            st.info(f"Seçilen: {due_date.strftime('%d.%m.%Y')}")
        
        with col6:
            start_date = st.date_input("Başlangıç Tarihi", value=datetime.now().date())
        
        with col7:
            estimated_hours = st.number_input("Tahmini Süre (saat)", min_value=0.0, max_value=1000.0, value=0.0, step=0.5)
            actual_hours = st.number_input("Harcanan Süre (saat)", min_value=0.0, max_value=1000.0, value=0.0, step=0.5)
        
        st.divider()
        
        # Karmaşıklık ve Engel Durumu
        st.subheader("⚙️ Ek Bilgiler")
        
        col8, col9 = st.columns(2)
        
        with col8:
            complexity_options = {
                '❓ Bilinmiyor': 'unknown',
                '🟢 Düşük': 'low',
                '🟡 Orta': 'medium',
                '🔴 Yüksek': 'high'
            }
            complexity_display = st.selectbox("Karmaşıklık", list(complexity_options.keys()))
            complexity = complexity_options[complexity_display]
            
            blocked = st.checkbox("🚫 Engellenmiş")
        
        with col9:
            if blocked:
                blocker_reason = st.text_area("Engelleme Sebebi", placeholder="Neden ilerlenemiyor?", height=100)
            else:
                blocker_reason = ""
            
            confidence = st.slider("Güven Seviyesi", 0.0, 1.0, 0.8, 0.1, help="Bu görevin tamamlanma olasılığı")
        
        # Form gönderme butonu
        st.divider()
        submitted = st.form_submit_button("✨ Görevi Oluştur", use_container_width=True, type="primary")
        
        if submitted:
            # Validasyon
            errors = []
            if not title:
                errors.append("❌ Görev başlığı gereklidir!")
            if due_date < start_date:
                errors.append("❌ Bitiş tarihi başlangıç tarihinden önce olamaz!")
            
            if errors:
                for error in errors:
                    st.error(error)
            else:
                # Etiketleri işle
                tags_list = [tag.strip() for tag in tags_input.split(',') if tag.strip()] if tags_input else []
                
                # Görev verisini hazırla
                task_data = {
                    'title': title,
                    'description': description,
                    'priority': priority,
                    'status': status,
                    'category': category,
                    'due_date': datetime.combine(due_date, datetime.min.time()),
                    'start_date': datetime.combine(start_date, datetime.min.time()),
                    'progress': progress,
                    'estimated_hours': estimated_hours,
                    'actual_hours': actual_hours,
                    'complexity': complexity,
                    'confidence': confidence,
                    'project_name': project_name if project_name else None,
                    'assignee': assignee if assignee else None,
                    'milestone': milestone if milestone else None,
                    'blocked': blocked,
                    'blocker_reason': blocker_reason if blocker_reason else None,
                    'tags': json.dumps(tags_list) if tags_list else None,
                    'created_by': st.session_state.authenticated_user.username
                }
                
                try:
                    new_task = st.session_state.db.add_task(task_data)
                    st.success(f"✅ Görev başarıyla oluşturuldu! (ID: {new_task.id})")
                    st.balloons()
                    
                    st.info("🔄 Görev listesine yönlendiriliyorsunuz...")
                    time.sleep(2)
                    st.rerun()
                except Exception as e:
                    st.error(f"❌ Görev oluşturulurken hata oluştu: {str(e)}")
    
    # Yardım bölümü
    with st.expander("ℹ️ Yardım ve İpuçları"):
        st.markdown("""
        ### 📝 Görev Oluşturma İpuçları
        
        **Kategori Seçimi:**
        - 📧 Genel: Sınıflandırılmamış görevler
        - 💰 Fatura/Ödeme: Mali işlemler
        - 🧪 Test: Test ve QA görevleri
        - 👥 Toplantı: Toplantı ve koordinasyon
        - 💻 Geliştirme: Kod geliştirme görevleri
        - 📝 İnceleme: Code review ve dokümantasyon
        - 🚨 Acil: Öncelikli ve acil görevler
        
        **Öncelik Seviyeleri:**
        - 🔴 Yüksek: Acil ve kritik görevler
        - 🟡 Orta: Normal öncelikli görevler
        - 🟢 Düşük: Zamanla yapılabilecek görevler
        
        **Etiket Kullanımı:**
        - Virgülle ayırarak birden fazla etiket ekleyebilirsiniz
        - Örnek: `api, backend, v2.0, önemli`
        - Etiketler görevleri filtrelemek için kullanılır
        
        **Tarih Seçenekleri:**
        - Hızlı tarih seçenekleriyle kolayca tarih belirleyin
        - Manuel seçim için "Manuel" seçeneğini kullanın
        
        **İlerleme Takibi:**
        - İlerleme yüzdesini manuel olarak güncelleyebilirsiniz
        - Tahmini ve harcanan süreleri kaydedin
        """)
    

def display_task_detail(task_id):
    """Görev Detay Sayfası - Notlar, Dosyalar, Geçmiş"""
    task = st.session_state.db.get_task_by_id(task_id)
    
    if not task:
        st.error("Görev bulunamadı!")
        return
    
    # Modal dialog simülasyonu
    with st.expander("📋 Görev Detayları", expanded=True):
        # Kapat butonu
        if st.button("❌ Kapat"):
            st.session_state.show_task_detail = False
            st.rerun()
        
        st.markdown(f"## {task.title}")
        st.markdown(f"**Versiyon:** v{task.version} | **Oluşturulma:** {task.created_at.strftime('%d.%m.%Y %H:%M')}")
        
        # Tab'lar
        tab1, tab2, tab3, tab4, tab5 = st.tabs(["📝 Detaylar", "💬 Notlar", "📎 Dosyalar", "📊 İlerleme", "📜 Geçmiş"])
        
        with tab1:
            st.markdown("### Görev Bilgileri")
            
            col1, col2 = st.columns(2)
            
            with col1:
                st.write(f"**Durum:** {task.status}")
                st.write(f"**Öncelik:** {task.priority}")
                st.write(f"**Kategori:** {task.category}")
                st.write(f"**İlerleme:** %{task.progress}")
                if task.complexity:
                    st.write(f"**Karmaşıklık:** {task.complexity}")
            
            with col2:
                if task.due_date:
                    st.write(f"**Bitiş Tarihi:** {task.due_date.strftime('%d.%m.%Y')}")
                if task.project_name:
                    st.write(f"**Proje:** {task.project_name}")
                if task.assignee:
                    st.write(f"**Atanan:** {task.assignee}")
                if task.milestone:
                    st.write(f"**Milestone:** {task.milestone}")
                if task.estimated_hours:
                    st.write(f"**Tahmini Süre:** {task.estimated_hours} saat")
                if task.actual_hours:
                    st.write(f"**Harcanan Süre:** {task.actual_hours} saat")
            
            st.markdown("### Açıklama")
            st.write(task.description or "Açıklama yok")
            
            # Etiketler
            tags = task.get_tags()
            if tags:
                st.markdown("### Etiketler")
                st.write(" ".join([f"`{tag}`" for tag in tags]))
            
            # Alt görevler
            action_items = task.get_action_items()
            if action_items:
                st.markdown("### Alt Görevler")
                for idx, item in enumerate(action_items):
                    if isinstance(item, dict):
                        completed = item.get('completed', False)
                        checkbox_val = st.checkbox(
                            item.get('title', 'Alt görev'),
                            value=completed,
                            key=f"action_{task.id}_{idx}"
                        )
                        if checkbox_val != completed:
                            item['completed'] = checkbox_val
                            task.set_action_items(action_items)
                            task.update_progress()
                            st.session_state.db.session.commit()
                            st.rerun()
                    else:
                        st.write(f"- {item}")
            
            # Engellenmiş bilgisi
            if task.blocked:
                st.error(f"🚫 **Görev Engellenmiş:** {task.blocker_reason or 'Sebep belirtilmemiş'}")
        
        with tab2:
            st.markdown("### 💬 Notlar")
            
            # Yeni not ekle
            with st.form(f"new_note_{task.id}"):
                note_type = st.selectbox("Not Tipi", ['general', 'update', 'blocker', 'solution'])
                note_content = st.text_area("Not İçeriği")
                
                if st.form_submit_button("📝 Not Ekle"):
                    if note_content:
                        st.session_state.db.add_note(
                            task.id, 
                            note_content, 
                            note_type, 
                            created_by=st.session_state.authenticated_user.username
                        )
                        st.success("Not eklendi!")
                        st.rerun()
            
            # Mevcut notları göster
            notes = st.session_state.db.get_notes(task.id)
            if notes:
                for note in notes:
                    note_icons = {
                        'general': '💬',
                        'update': '🔄',
                        'blocker': '🚫',
                        'solution': '✅'
                    }
                    # Expander yerine container kullan
                    with st.container():
                        st.markdown(f"**{note_icons.get(note.note_type, '💬')}** {note.created_at.strftime('%d.%m.%Y %H:%M')} - {note.created_by}")
                        st.write(note.content)
                        st.divider()
            else:
                st.info("Henüz not eklenmemiş")
        
        with tab3:
            st.markdown("### 📎 Dosyalar")
            
            # Dosya yükleme
            uploaded_file = st.file_uploader("Dosya Yükle", type=['pdf', 'doc', 'docx', 'txt', 'png', 'jpg', 'jpeg', 'xlsx', 'csv'])
            
            if uploaded_file:
                col1, col2 = st.columns(2)
                with col1:
                    file_desc = st.text_input("Dosya Açıklaması (Opsiyonel)")
                with col2:
                    st.info(f"Yükleyen: {st.session_state.authenticated_user.username}")
                
                if st.button("⬆️ Yükle"):
                    # Dosyayı kaydet
                    import pathlib
                    upload_dir = pathlib.Path(__file__).parent / 'data' / 'attachments' / str(task.id)
                    upload_dir.mkdir(parents=True, exist_ok=True)
                    
                    file_path = upload_dir / uploaded_file.name
                    with open(file_path, 'wb') as f:
                        f.write(uploaded_file.getbuffer())
                    
                    # Veritabanına kaydet
                    st.session_state.db.add_attachment(
                        task.id,
                        uploaded_file.name,
                        str(file_path),
                        uploaded_file.size,
                        uploaded_file.type,
                        uploaded_by=st.session_state.authenticated_user.username,
                        description=file_desc
                    )
                    st.success(f"✅ {uploaded_file.name} yüklendi!")
                    st.rerun()
            
            # Mevcut dosyaları göster
            attachments = st.session_state.db.get_attachments(task.id)
            if attachments:
                for att in attachments:
                    # Expander yerine container kullan
                    with st.container():
                        st.markdown(f"**📄 {att.filename}** ({att.get_size_readable()})")
                        st.write(f"**Yüklenme:** {att.uploaded_at.strftime('%d.%m.%Y %H:%M')}")
                        st.write(f"**Yükleyen:** {att.uploaded_by}")
                        if att.description:
                            st.write(f"**Açıklama:** {att.description}")
                        
                        col1, col2 = st.columns(2)
                        with col1:
                            # İndir butonu (dosya varsa)
                            import pathlib
                            file_path = pathlib.Path(att.file_path)
                            if file_path.exists():
                                with open(file_path, 'rb') as f:
                                    st.download_button(
                                        "⬇️ İndir",
                                        f,
                                        file_name=att.filename,
                                        key=f"download_{att.id}"
                                    )
                        with col2:
                            if st.button("🗑️ Sil", key=f"delete_att_{att.id}"):
                                st.session_state.db.delete_attachment(att.id)
                                st.success("Dosya silindi!")
                                st.rerun()
                        st.divider()
            else:
                st.info("Henüz dosya eklenmemiş")
        
        with tab4:
            st.markdown("### 📊 İlerleme Takibi")
            
            # İlerleme güncelleme
            col1, col2 = st.columns(2)
            
            with col1:
                new_progress = st.slider("İlerleme Yüzdesi", 0, 100, task.progress or 0)
                if st.button("💾 İlerlemeyi Kaydet"):
                    st.session_state.db.update_progress(task.id, new_progress, changed_by='User')
                    st.success("İlerleme güncellendi!")
                    st.rerun()
            
            with col2:
                actual_hours = st.number_input("Harcanan Süre (saat)", value=float(task.actual_hours or 0), step=0.5)
                if st.button("⏱️ Süreyi Kaydet"):
                    st.session_state.db.update_task(task.id, actual_hours=actual_hours, changed_by='User')
                    st.success("Süre güncellendi!")
                    st.rerun()
            
            # İlerleme göstergesi
            st.progress(task.progress / 100, text=f"Mevcut İlerleme: %{task.progress}")
            
            # Süre karşılaştırması
            if task.estimated_hours and task.actual_hours:
                st.markdown("### Süre Analizi")
                variance = task.actual_hours - task.estimated_hours
                if variance > 0:
                    st.warning(f"⚠️ {variance:.1f} saat fazla harcanmış")
                elif variance < 0:
                    st.success(f"✅ {abs(variance):.1f} saat tasarruf edilmiş")
                else:
                    st.info("✅ Tahmini süreye uygun")
        
        with tab5:
            st.markdown("### 📜 Değişiklik Geçmişi")
            
            history = st.session_state.db.get_history(task.id)
            if history:
                for h in history:
                    change_icons = {
                        'created': '🆕',
                        'field_updated': '✏️',
                        'progress_updated': '📊',
                        'note_added': '💬',
                        'attachment_added': '📎',
                        'attachment_deleted': '🗑️',
                        'deleted': '❌'
                    }
                    
                    icon = change_icons.get(h.change_type, '📝')
                    
                    # Expander yerine container kullan (nested expander hatası önlenir)
                    with st.container():
                        st.markdown(f"**{icon} v{h.version}** - {h.changed_at.strftime('%d.%m.%Y %H:%M')} - {h.changed_by}")
                        st.write(f"**Değişiklik:** {h.change_description}")
                        if h.field_name:
                            st.write(f"**Alan:** {h.field_name}")
                        if h.old_value:
                            st.write(f"**Eski Değer:** {h.old_value}")
                        if h.new_value:
                            st.write(f"**Yeni Değer:** {h.new_value}")
                        st.divider()
            else:
                st.info("Değişiklik geçmişi yok")

def display_projects():
    """Projeler ve İstatistikler Sayfası"""
    st.header("📁 Proje Yönetimi")
    
    # İstatistikler
    stats = st.session_state.db.get_task_statistics()
    
    # Genel İstatistikler
    st.markdown("### 📊 Genel İstatistikler")
    
    col1, col2, col3, col4 = st.columns(4)
    
    with col1:
        st.metric("Toplam Görev", stats['total'])
        st.metric("Ortalama İlerleme", f"%{stats['avg_progress']:.1f}")
    
    with col2:
        st.metric("Tahmini Süre", f"{stats['total_estimated_hours']:.1f} sa")
        st.metric("Harcanan Süre", f"{stats['total_actual_hours']:.1f} sa")
    
    with col3:
        st.metric("Gecikmiş Görevler", stats['overdue'], delta=None if stats['overdue'] == 0 else "Dikkat!", delta_color="inverse")
        st.metric("Engellenmiş", stats['blocked'])
    
    with col4:
        completion_rate = (stats['by_status'].get('completed', 0) / stats['total'] * 100) if stats['total'] > 0 else 0
        st.metric("Tamamlanma Oranı", f"%{completion_rate:.1f}")
    
    # Projeler
    st.markdown("### 📁 Projeler")
    
    if stats['by_project']:
        for project_name, task_count in stats['by_project'].items():
            with st.expander(f"📁 {project_name} ({task_count} görev)"):
                project_tasks = st.session_state.db.get_tasks_by_project(project_name)
                
                # Proje istatistikleri
                completed = sum(1 for t in project_tasks if t.status == 'completed')
                avg_progress = sum(t.progress or 0 for t in project_tasks) / len(project_tasks) if project_tasks else 0
                
                col1, col2 = st.columns(2)
                with col1:
                    st.metric("Tamamlanan", f"{completed}/{len(project_tasks)}")
                with col2:
                    st.metric("Ortalama İlerleme", f"%{avg_progress:.1f}")
                
                st.progress(avg_progress / 100, text=f"Proje İlerlemesi: %{avg_progress:.1f}")
                
                # Görevleri listele
                for task in project_tasks[:5]:
                    st.write(f"- {task.title} (%{task.progress})")
    else:
        st.info("Henüz proje tanımlanmamış")
    
    # Kategori ve öncelik grafikleri
    col1, col2 = st.columns(2)
    
    with col1:
        if stats and stats.get('by_category'):
            try:
                st.markdown("### Kategorilere Göre Dağılım")
                fig = px.pie(
                    values=list(stats['by_category'].values()),
                    names=list(stats['by_category'].keys()),
                    title="Görev Kategorileri"
                )
                st.plotly_chart(fig, use_container_width=True)
            except Exception as e:
                st.error(f"Kategori grafiği oluşturulamadı: {e}")
        else:
            st.info("📂 Kategori verisi bulunamadı")
    
    with col2:
        if stats and stats.get('by_priority'):
            try:
                st.markdown("### Önceliklere Göre Dağılım")
                fig = px.bar(
                    x=list(stats['by_priority'].keys()),
                    y=list(stats['by_priority'].values()),
                    title="Görev Öncelikleri",
                    labels={'x': 'Öncelik', 'y': 'Sayı'}
                )
                st.plotly_chart(fig, use_container_width=True)
            except Exception as e:
                st.error(f"Öncelik grafiği oluşturulamadı: {e}")
        else:
            st.info("🎯 Öncelik verisi bulunamadı")

def display_copilot_features():
    """GitHub Copilot özellikleri sayfası"""
    st.header("🤖 GitHub Copilot Entegrasyonu")
    
    if not st.session_state.copilot.is_available():
        st.warning("⚠️ GitHub Copilot entegrasyonu için GITHUB_TOKEN ortam değişkenini ayarlayın.")
        st.info("""
        **Kurulum Adımları:**
        1. GitHub hesabınızdan Personal Access Token oluşturun
        2. Token'a `repo` yetkisi verin
        3. `.env` dosyasına `GITHUB_TOKEN=your_token_here` ekleyin
        4. Uygulamayı yeniden başlatın
        """)
        return
    
    st.success("✅ GitHub Copilot entegrasyonu aktif!")
    
    tab1, tab2, tab3, tab4 = st.tabs(["📝 Görev Önerileri", "💻 Kod Üretimi", "📊 Karmaşıklık Analizi", "🔗 GitHub Issues"])
    
    with tab1:
        st.subheader("Görev Önerileri")
        st.write("Mevcut görevlerinize dayalı öneriler:")
        
        all_tasks = st.session_state.db.get_all_tasks()
        
        if all_tasks:
            selected_task = st.selectbox(
                "Analiz edilecek görevi seçin:",
                all_tasks,
                format_func=lambda x: x.title
            )
            
            if st.button("🔍 Benzer Görevleri Bul"):
                with st.spinner("Analiz ediliyor..."):
                    similar = st.session_state.copilot.suggest_similar_tasks(
                        {'title': selected_task.title, 'description': selected_task.description},
                        [{'title': t.title, 'description': t.description} for t in all_tasks]
                    )
                    
                    if similar:
                        st.write(f"**{len(similar)} benzer görev bulundu:**")
                        for item in similar:
                            st.write(f"- {item['task']['title']} (Benzerlik: {item['similarity']:.2%})")
                    else:
                        st.info("Benzer görev bulunamadı.")
        else:
            st.info("Henüz görev yok.")
    
    with tab2:
        st.subheader("Kod Snippet Üretimi")
        st.write("Görevleriniz için otomatik kod üretin:")
        
        task_title = st.text_input("Görev Başlığı", "Veri analizi scripti")
        requirements = st.text_area("Gereksinimler", "CSV dosyasından veri okuyup analiz eden bir Python scripti")
        
        if st.button("💻 Kod Üret"):
            with st.spinner("Kod üretiliyor..."):
                code = st.session_state.copilot.generate_code_snippet(task_title, requirements)
                
                if code:
                    st.code(code, language='python')
                    st.download_button(
                        "📥 Kodu İndir",
                        code,
                        file_name="generated_code.py",
                        mime="text/plain"
                    )
                else:
                    st.warning("Kod üretilemedi.")
    
    with tab3:
        st.subheader("Karmaşıklık Analizi")
        st.write("Görevlerinizin karmaşıklığını analiz edin:")
        
        all_tasks = st.session_state.db.get_all_tasks(status='pending')
        
        if all_tasks:
            for task in all_tasks[:5]:  # İlk 5 görev
                with st.expander(f"📌 {task.title}"):
                    if st.button(f"Analiz Et", key=f"analyze_{task.id}"):
                        with st.spinner("Analiz ediliyor..."):
                            analysis = st.session_state.copilot.analyze_task_complexity({
                                'title': task.title,
                                'description': task.description
                            })
                            
                            col1, col2 = st.columns(2)
                            
                            with col1:
                                complexity_colors = {
                                    'low': '🟢',
                                    'medium': '🟡',
                                    'high': '🔴'
                                }
                                st.metric(
                                    "Karmaşıklık",
                                    f"{complexity_colors.get(analysis['complexity'], '⚪')} {analysis['complexity'].upper()}"
                                )
                            
                            with col2:
                                st.metric(
                                    "Tahmini Süre",
                                    f"{analysis['estimated_hours']} saat"
                                )
                            
                            if analysis.get('subtasks'):
                                st.write("**Önerilen Alt Görevler:**")
                                for subtask in analysis['subtasks']:
                                    st.write(f"- {subtask}")
        else:
            st.info("Bekleyen görev yok.")
    
    with tab4:
        st.subheader("GitHub Issues Entegrasyonu")
        st.write("GitHub repository'nizdeki issue'ları içe aktarın:")
        
        col1, col2 = st.columns(2)
        
        with col1:
            repo_owner = st.text_input("Repository Sahibi", "username")
        
        with col2:
            repo_name = st.text_input("Repository Adı", "repo-name")
        
        if st.button("📥 Issue'ları İçe Aktar"):
            with st.spinner("GitHub'dan issue'lar çekiliyor..."):
                issues = st.session_state.copilot.get_github_issues(repo_owner, repo_name)
                
                if issues:
                    st.success(f"✅ {len(issues)} issue bulundu!")
                    
                    for issue in issues[:10]:  # İlk 10 issue
                        with st.expander(f"Issue: {issue['title']}"):
                            st.write(f"**Açıklama:** {issue['description'][:200]}...")
                            st.write(f"**Öncelik:** {issue['priority']}")
                            st.write(f"**Durum:** {issue['status']}")
                            
                            if st.button(f"➕ Görev Olarak Ekle", key=f"import_{issue.get('github_issue_number')}"):
                                st.session_state.db.add_task(issue)
                                st.success("Görev eklendi!")
                                st.rerun()
                else:
                    st.warning("Issue bulunamadı. Token ve repository bilgilerini kontrol edin.")
        
        st.markdown("---")
        st.write("**Görevden GitHub Issue Oluştur:**")
        
        all_tasks = st.session_state.db.get_all_tasks()
        
        if all_tasks:
            selected_task = st.selectbox(
                "GitHub'a eklenecek görevi seçin:",
                all_tasks,
                format_func=lambda x: x.title,
                key="export_task"
            )
            
            export_col1, export_col2 = st.columns(2)
            
            with export_col1:
                export_owner = st.text_input("Repository Sahibi", "username", key="export_owner")
            
            with export_col2:
                export_name = st.text_input("Repository Adı", "repo-name", key="export_name")
            
            if st.button("📤 GitHub Issue Oluştur"):
                with st.spinner("Issue oluşturuluyor..."):
                    url = st.session_state.copilot.create_github_issue(
                        export_owner,
                        export_name,
                        {
                            'title': selected_task.title,
                            'description': selected_task.description,
                            'tags': []
                        }
                    )
                    
                    if url:
                        st.success(f"✅ Issue oluşturuldu!")
                        st.markdown(f"[GitHub'da Görüntüle]({url})")
                    else:
                        st.error("Issue oluşturulamadı.")

# Authentication functions
def authenticate_gmail():
    """Gmail kimlik doğrulama"""
    with st.spinner("Gmail'e bağlanılıyor..."):
        try:
            st.session_state.gmail_client.authenticate()
            st.session_state.authenticated = True
            st.success("✅ Gmail bağlantısı başarılı!")
            st.rerun()
        except Exception as e:
            st.error(f"❌ Bağlantı hatası: {str(e)}")

def sync_emails():
    """E-postaları senkronize et"""
    with st.spinner("E-postalar kontrol ediliyor..."):
        try:
            # Ayarlardan değerleri al
            days_back = st.session_state.get('sync_days_back', 7)
            max_emails = st.session_state.get('max_emails_per_sync', 100)
            
            # Email çek (ayarlara göre)
            emails = st.session_state.gmail_client.get_recent_emails(
                max_results=max_emails,
                days_back=days_back
            )
            
            if not emails:
                st.warning("Yeni e-posta bulunamadı")
                return
            
            tasks_created = 0
            skipped_duplicate = 0
            
            # Gemini kullanarak email analizi
            st.info(f"🤖 {len(emails)} email Gemini AI ile analiz ediliyor...")
            progress_bar = st.progress(0)
            
            for idx, email in enumerate(emails):
                # Progress bar güncelle
                progress_bar.progress((idx + 1) / len(emails))
                
                # Blacklist kontrolü
                email_from = email.get('from', '')
                if any(blocked in email_from for blocked in st.session_state.email_blacklist):
                    continue
                
                try:
                    # AI ile analiz (Gemini kullanılacak)
                    tasks = st.session_state.ai_analyzer.analyze_email_for_tasks(email)
                    
                    if tasks:
                        for task_data in tasks:
                            try:
                                task = st.session_state.db.add_task(task_data)
                                # Eğer task.email_id ile task_data email_id aynı ise yeni görev oluşturuldu
                                if task and task.email_id == task_data.get('email_id'):
                                    tasks_created += 1
                                else:
                                    skipped_duplicate += 1
                            except Exception as task_error:
                                # Tekil görev ekleme hatası, devam et
                                print(f"⚠️ Görev ekleme hatası (atlandı): {str(task_error)}")
                                skipped_duplicate += 1
                                continue
                                
                except Exception as email_error:
                    # Email analiz hatası, devam et
                    print(f"⚠️ Email analiz hatası (atlandı): {str(email_error)}")
                    continue
            
            progress_bar.empty()
            
            # Sync bilgisini kaydet
            st.session_state.db.update_sync_info(len(emails))
            
            # Sonuç mesajı
            message = f"✅ {len(emails)} e-posta kontrol edildi ({days_back} gün geriye)"
            if tasks_created > 0:
                message += f", {tasks_created} yeni görev oluşturuldu"
            if skipped_duplicate > 0:
                message += f", {skipped_duplicate} görev zaten vardı (atlandı)"
            
            st.success(message)
            st.rerun()
            
        except Exception as e:
            st.error(f"❌ Senkronizasyon hatası: {str(e)}")

def login_page():
    """Kullanıcı giriş sayfası"""
    st.markdown("<h1 style='text-align: center;'>🔐 Email Task Manager</h1>", unsafe_allow_html=True)
    
    tab1, tab2 = st.tabs(["Giriş Yap", "Kayıt Ol"])
    
    with tab1:
        with st.form("login_form"):
            username = st.text_input("Kullanıcı Adı")
            password = st.text_input("Şifre", type="password")
            submit = st.form_submit_button("Giriş Yap", use_container_width=True)
            
            if submit:
                if not username or not password:
                    st.error("Kullanıcı adı ve şifre gereklidir")
                else:
                    user = st.session_state.db.verify_user(username, password)
                    if user:
                        st.session_state.authenticated_user = user
                        st.success(f"Hoşgeldin {user.username}!")
                        st.rerun()
                    else:
                        st.error("Hatalı kullanıcı adı veya şifre")
    
    with tab2:
        with st.form("register_form"):
            new_username = st.text_input("Kullanıcı Adı", key="reg_user")
            new_email = st.text_input("E-posta", key="reg_email")
            new_password = st.text_input("Şifre", type="password", key="reg_pass")
            new_password_confirm = st.text_input("Şifre Tekrar", type="password", key="reg_pass_conf")
            submit_reg = st.form_submit_button("Kayıt Ol", use_container_width=True)
            
            if submit_reg:
                if new_password != new_password_confirm:
                    st.error("Şifreler eşleşmiyor")
                elif not new_username or not new_email or not new_password:
                    st.error("Tüm alanlar zorunludur")
                else:
                    # Check existing user
                    if st.session_state.db.get_user(new_username):
                        st.error("Bu kullanıcı adı zaten alınmış")
                    else:
                        user = st.session_state.db.create_user(new_username, new_email, new_password)
                        if user:
                            st.success("Kayıt başarılı! Şimdi giriş yapabilirsiniz.")
                        else:
                            st.error("Kayıt oluşturulurken bir hata oluştu")

# Main app
def main():
    """Ana uygulama fonksiyonu"""
    # Check authentication
    if 'authenticated_user' not in st.session_state:
        login_page()
        return

    user = st.session_state.authenticated_user

    # Sidebar
    with st.sidebar:
        st.image("https://img.icons8.com/fluency/96/gmail-new.png", width=80)
        st.title("📧 Email Task Manager")
        st.caption(f"👤 {user.username} ({user.role})")
        
        # Theme Toggle - Dark/Light Mode
        col_theme1, col_theme2 = st.columns([1, 1])
        with col_theme1:
            if st.session_state.theme == 'light':
                if st.button("🌙", help="Dark Mode", use_container_width=True):
                    st.session_state.theme = 'dark'
                    st.rerun()
            else:
                st.button("🌙", help="Dark Mode (Aktif)", use_container_width=True, disabled=True)
        with col_theme2:
            if st.session_state.theme == 'dark':
                if st.button("☀️", help="Light Mode", use_container_width=True):
                    st.session_state.theme = 'light'
                    st.rerun()
            else:
                st.button("☀️", help="Light Mode (Aktif)", use_container_width=True, disabled=True)
        
        if st.button("🚪 Çıkış Yap", use_container_width=True):
            del st.session_state.authenticated_user
            st.rerun()
        
        st.markdown("---")
        
        # Gmail authentication (only if connected)
        if not st.session_state.authenticated:
            if st.button("🔐 Gmail Bağlantısı Kur", use_container_width=True):
                authenticate_gmail()
        else:
            st.success("✅ Gmail Bağlı")
            
            if st.button("🔄 E-postaları Senkronize Et", use_container_width=True):
                sync_emails()
        
        st.markdown("---")
        
        # Navigation
        st.subheader("📍 Navigasyon")
        
        # Admin menu items - "📅 Bugünkü Görevler" added
        nav_options = ["📊 Dashboard", "📅 Bugünkü Görevler", "📋 Görevler", "➕ Yeni Görev", "📝 To-Do", "💬 Chat", "🍅 Pomodoro Timer", "📁 Projeler", "🤖 Copilot", "💡 Öneriler", "⚙️ Ayarlar"]
        
        if user.role == 'admin':
            nav_options.insert(6, "🚫 Engellenenler (Admin)")
        
        page = st.radio(
            "Sayfa Seçimi",
            nav_options,
            label_visibility="collapsed"
        )
        
        st.markdown("---")
        
        # Last sync info
        sync_info = st.session_state.db.get_last_sync()
        if sync_info:
            st.caption(f"Son Senkronizasyon:")
            st.caption(f"{sync_info.last_sync.strftime('%d.%m.%Y %H:%M')}")
            st.caption(f"İşlenen E-posta: {sync_info.emails_processed}")
    
    # Main content based on selected page
    if page == "📊 Dashboard":
        display_dashboard()
    elif page == "📅 Bugünkü Görevler":
        display_today_tasks()
    elif page == "📋 Görevler":
        display_tasks()
    elif page == "➕ Yeni Görev":
        add_manual_task()
    elif page == "📝 To-Do":
        display_todo_page()
    elif page == "💬 Chat":
        display_chat_analyzer()
    elif page == "🚫 Engellenenler (Admin)":
        display_blocklist_page()
    elif page == "🍅 Pomodoro Timer":
        display_pomodoro_page()
    elif page == "📁 Projeler":
        display_projects()
    elif page == "🤖 Copilot":
        display_copilot_features()
    elif page == "💡 Öneriler":
        display_feature_suggestions()
    elif page == "⚙️ Ayarlar":
        display_settings()


def display_today_tasks():
    """📅 Bugünkü Görevler - Bugün bitmesi gereken ve bugün oluşturulan görevler"""
    
    # Tema rengine göre header
    header_color = "#e94560" if st.session_state.theme == 'dark' else "#1f77b4"
    st.markdown(f'<h1 style="color: {header_color};">📅 Bugünkü Görevler</h1>', unsafe_allow_html=True)
    
    # Bugünün tarihi
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    today_end = today_start + timedelta(days=1)
    
    # Naive datetime for comparison
    today_start_naive = today_start.replace(tzinfo=None)
    today_end_naive = today_end.replace(tzinfo=None)
    today_date = today_start_naive.date()
    
    # Tüm görevleri çek
    all_tasks = st.session_state.db.get_all_tasks()
    
    # Bugün bitmesi gereken görevler (due_date = today)
    due_today = [t for t in all_tasks if t.due_date and t.due_date.date() == today_date and t.status != 'completed']
    
    # Bugün oluşturulan görevler
    created_today = [t for t in all_tasks if t.created_at >= today_start_naive]
    
    # Gecikmiş görevler (due_date < today ve tamamlanmamış)
    overdue = [t for t in all_tasks if t.due_date and t.due_date.date() < today_date and t.status != 'completed']
    
    # İstatistik kartları
    col1, col2, col3, col4 = st.columns(4)
    
    with col1:
        st.metric(
            "⏰ Bugün Bitmeli",
            len(due_today),
            delta=f"-{len([t for t in due_today if t.priority == 'high'])} yüksek öncelik" if any(t.priority == 'high' for t in due_today) else None,
            delta_color="inverse"
        )
    
    with col2:
        st.metric(
            "➕ Bugün Oluşturulan",
            len(created_today)
        )
    
    with col3:
        completed_today = [t for t in all_tasks if t.completed_at and t.completed_at >= today_start_naive]
        st.metric(
            "✅ Bugün Tamamlanan",
            len(completed_today)
        )
    
    with col4:
        st.metric(
            "⚠️ Gecikmiş",
            len(overdue),
            delta=f"+{len(overdue)}" if len(overdue) > 0 else None,
            delta_color="inverse"
        )
    
    st.divider()
    
    # Tab'lar
    tab1, tab2, tab3 = st.tabs([
        f"⏰ Bugün Bitmeli ({len(due_today)})",
        f"⚠️ Gecikmiş ({len(overdue)})",
        f"➕ Bugün Oluşturulan ({len(created_today)})"
    ])
    
    with tab1:
        if due_today:
            # Önceliğe göre sırala
            due_today_sorted = sorted(due_today, key=lambda x: {'high': 0, 'medium': 1, 'low': 2}.get(x.priority, 3))
            
            for task in due_today_sorted:
                _render_today_task_card(task, "due")
        else:
            st.success("🎉 Bugün bitmesi gereken görev yok!")
    
    with tab2:
        if overdue:
            # Önceliğe göre sırala
            overdue_sorted = sorted(overdue, key=lambda x: (x.due_date, {'high': 0, 'medium': 1, 'low': 2}.get(x.priority, 3)))
            
            st.warning("⚠️ Bu görevlerin bitiş tarihi geçmiş!")
            for task in overdue_sorted:
                _render_today_task_card(task, "overdue")
        else:
            st.success("✅ Gecikmiş görev yok!")
    
    with tab3:
        if created_today:
            for task in created_today:
                _render_today_task_card(task, "created")
        else:
            st.info("Bugün henüz görev oluşturulmadı.")
    
    st.divider()
    
    # Hızlı Filtreler
    st.subheader("🔍 Tarih Filtresi ile Arama")
    
    col1, col2, col3 = st.columns(3)
    
    with col1:
        filter_type = st.selectbox(
            "Filtre Türü",
            ["Bitiş Tarihine Göre", "Oluşturma Tarihine Göre", "Başlangıç Tarihine Göre"]
        )
    
    with col2:
        date_from = st.date_input("Başlangıç", value=today_date - timedelta(days=7))
    
    with col3:
        date_to = st.date_input("Bitiş", value=today_date + timedelta(days=7))
    
    if st.button("🔍 Filtrele", use_container_width=True):
        # Filtre uygula
        filtered = []
        
        for t in all_tasks:
            if filter_type == "Bitiş Tarihine Göre" and t.due_date:
                if date_from <= t.due_date.date() <= date_to:
                    filtered.append(t)
            elif filter_type == "Oluşturma Tarihine Göre":
                if date_from <= t.created_at.date() <= date_to:
                    filtered.append(t)
            elif filter_type == "Başlangıç Tarihine Göre" and t.start_date:
                if date_from <= t.start_date.date() <= date_to:
                    filtered.append(t)
        
        if filtered:
            st.success(f"✅ {len(filtered)} görev bulundu")
            for task in filtered:
                _render_today_task_card(task, "filtered")
        else:
            st.info("Bu kriterlere uyan görev bulunamadı.")


def _render_today_task_card(task, card_type="due"):
    """Bugünkü görevler için kart render fonksiyonu"""
    
    # Tema'ya göre renkler
    is_dark = st.session_state.theme == 'dark'
    
    # Öncelik rengi
    priority_colors = {
        'high': '#ff4444' if not is_dark else '#ff6b6b',
        'medium': '#ffaa00' if not is_dark else '#ffb347',
        'low': '#4CAF50' if not is_dark else '#00d26a'
    }
    
    priority_color = priority_colors.get(task.priority, '#888')
    priority_emoji = {'high': '🔴', 'medium': '🟡', 'low': '🟢'}.get(task.priority, '⚪')
    status_emoji = {'pending': '⏳', 'in_progress': '🔄', 'completed': '✅'}.get(task.status, '❓')
    
    # Kart arka plan rengi (türe göre)
    if card_type == "overdue":
        bg_color = "rgba(255, 68, 68, 0.1)" if not is_dark else "rgba(255, 107, 107, 0.2)"
        border_color = "#ff4444"
    elif card_type == "due":
        bg_color = "rgba(255, 170, 0, 0.1)" if not is_dark else "rgba(255, 179, 71, 0.2)"
        border_color = "#ffaa00"
    else:
        bg_color = "rgba(31, 119, 180, 0.1)" if not is_dark else "rgba(233, 69, 96, 0.1)"
        border_color = "#1f77b4" if not is_dark else "#e94560"
    
    with st.container():
        col1, col2, col3, col4 = st.columns([4, 2, 2, 2])
        
        with col1:
            st.markdown(f"""
            <div style="
                background: {bg_color};
                border-left: 4px solid {priority_color};
                padding: 10px 15px;
                border-radius: 8px;
                margin-bottom: 5px;
            ">
                <strong>{priority_emoji} {task.title}</strong><br>
                <small style="color: #888;">📁 {task.category} | {status_emoji} {task.status}</small>
            </div>
            """, unsafe_allow_html=True)
        
        with col2:
            if task.due_date:
                days_left = (task.due_date.date() - datetime.now().date()).days
                if days_left < 0:
                    st.error(f"⏰ {abs(days_left)} gün gecikmiş!")
                elif days_left == 0:
                    st.warning("⏰ Bugün!")
                else:
                    st.info(f"⏰ {days_left} gün kaldı")
            else:
                st.caption("Bitiş tarihi yok")
        
        with col3:
            if task.progress:
                st.progress(task.progress / 100, text=f"%{task.progress}")
            else:
                st.progress(0, text="%0")
        
        with col4:
            # Hızlı aksiyonlar
            action_col1, action_col2 = st.columns(2)
            with action_col1:
                if task.status != 'completed':
                    if st.button("✅", key=f"complete_{task.id}_{card_type}", help="Tamamla"):
                        st.session_state.db.update_task(task.id, status='completed', changed_by=st.session_state.authenticated_user.username)
                        st.success("Görev tamamlandı!")
                        st.rerun()
            with action_col2:
                if st.button("👁️", key=f"view_{task.id}_{card_type}", help="Detay"):
                    st.session_state.show_task_detail = task.id
                    st.rerun()
        
        st.markdown("---")


def display_pomodoro_page():
    """Pomodoro Timer sayfası"""
    st.header("🍅 Pomodoro Timer")
    
    st.markdown("""
    ### Pomodoro Tekniği Nedir?
    **25 dakika** odaklanma + **5 dakika** mola ile verimli çalışma yöntemi.
    
    ✅ Odaklanmayı artırır  
    ✅ Zaman yönetimi gelişir  
    ✅ Yorgunluğu azaltır  
    """)
    
    st.divider()
    
    # Pomodoro Timer Widget
    col1, col2 = st.columns([2, 1])
    
    with col1:
        st.session_state.pomodoro_timer.display_timer_widget(db=st.session_state.db)
    
    with col2:
        # Bugünkü istatistikler
        st.markdown("### 📊 Bugün")
        stats_container = st.container()
        
        with stats_container:
            pomodoro_count = st.session_state.get('pomodoro_count', 0)
            total_work_mins = pomodoro_count * 25
            
            st.metric("Tamamlanan Pomodoro", pomodoro_count)
            st.metric("Toplam Çalışma", f"{total_work_mins} dk")
            
            if pomodoro_count > 0:
                efficiency = min(100, pomodoro_count * 10)
                st.metric("Verimlilik", f"{efficiency}%")
        
        st.divider()
        
        # İpuçları
        st.markdown("### 💡 İpuçları")
        tips = [
            "🎯 Her Pomodoro'da tek bir göreve odaklanın",
            "🔕 Bildirimleri kapatın",
            "💧 Molalarda su için",
            "🚶 Kalkıp yürüyün",
            "🧘 Derin nefes alın"
        ]
        
        for tip in tips:
            st.caption(tip)
    
    st.divider()
    
    # Pomodoro geçmişi
    st.markdown("### 📈 Geçmiş")
    if pomodoro_count > 0:
        try:
            # Basit bir grafik gösterelim
            dates = [(datetime.now() - timedelta(days=i)).strftime("%d/%m") for i in range(6, -1, -1)]
            counts = [0, 0, 0, 0, 0, 0, st.session_state.get('pomodoro_count', 0)]  # Sadece bugünü göster (gerçek veri olmadığı için)
            
            import plotly.express as px
            fig = px.bar(x=dates, y=counts, labels={'x': 'Tarih', 'y': 'Pomodoro Sayısı'})
            fig.update_layout(showlegend=False, height=300)
            st.plotly_chart(fig, use_container_width=True)
        except Exception as e:
            st.error(f"Pomodoro geçmişi grafiği oluşturulamadı: {e}")
    else:
        st.info("👆 İlk Pomodoro'nuzu başlatın!")


def display_chat_analyzer():
    """Google Chat Arayüzü - WhatsApp Style"""
    
    # CSS for WhatsApp-like Interface
    st.markdown("""
    <style>
        /* Genel Konteyner */
        .chat-interface {
            display: flex;
            height: 80vh;
            background-color: #f0f2f5;
            border-radius: 10px;
            overflow: hidden;
            border: 1px solid #d1d7db;
        }
        
        /* SOL PANEL (Liste) */
        .chat-list {
            background-color: #ffffff;
            border-right: 1px solid #d1d7db;
            overflow-y: auto;
            font-size: 14px;
        }
        
        .chat-item {
            padding: 15px;
            border-bottom: 1px solid #f0f2f5;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 15px;
            transition: background-color 0.2s;
        }
        
        .chat-item:hover {
            background-color: #f5f6f6;
        }
        
        .chat-item.active {
            background-color: #f0f2f5;
        }
        
        .avatar {
            width: 45px;
            height: 45px;
            border-radius: 50%;
            background-color: #dfe5e7;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1.2rem;
        }
        
        .chat-info {
            flex: 1;
            overflow: hidden;
        }
        
        .chat-name {
            font-weight: 500;
            color: #111b21;
            margin-bottom: 3px;
        }
        
        .chat-last-msg {
            font-size: 0.9rem;
            color: #4a5568;
            white-space: normal;
            overflow-wrap: break-word;
            max-height: 3.6rem;
        }
        
        /* SAĞ PANEL (Mesajlaşma) */
        .chat-area {
            flex: 1;
            display: flex;
            flex-direction: column;
            background-color: #fafafa; /* simpler and readable */
        }
        
        .chat-header {
            padding: 10px 16px;
            background-color: #f0f2f5;
            border-bottom: 1px solid #d1d7db;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        
        .messages-container {
            flex: 1;
            overflow-y: auto;
            padding: 12px 20px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            max-height: 60vh;
        }
        
        /* Mesaj Balonları */
        .msg-row {
            display: flex;
            margin-bottom: 8px;
        }
        
        .msg-row.right {
            justify-content: flex-end;
        }
        
        .msg-row.left {
            justify-content: flex-start;
        }
        
        .msg-bubble {
            max-width: 85%;
            padding: 10px 14px;
            border-radius: 10px;
            position: relative;
            box-shadow: 0 1px 0.5px rgba(0,0,0,0.06);
            font-size: 15.5px;
            line-height: 1.45;
            color: #1a202c;
            overflow-wrap: anywhere;
            word-break: break-word;
        }
        
        .msg-bubble.left {
            background-color: #ffffff;
            border-top-left-radius: 0;
        }
        
        .msg-bubble.right {
            background-color: #e6fff0;
            border-top-right-radius: 0;
        }
        
        .msg-meta {
            display: flex;
            justify-content: flex-end;
            align-items: center;
            gap: 4px;
            margin-top: 2px;
            font-size: 11px;
            color: #667781;
        }
        
        .date-badge-container {
            display: flex;
            justify-content: center;
            margin: 12px 0;
        }
        
        .date-badge {
            background-color: #ffffff;
            color: #54656f;
            padding: 5px 12px;
            border-radius: 7.5px;
            font-size: 12.5px;
            box-shadow: 0 1px 0.5px rgba(0,0,0,0.13);
            text-transform: uppercase;
        }
        
        .sender-label {
            font-size: 13px;
            font-weight: 600;
            color: #2d3748; /* darker for readability */
            margin-bottom: 4px;
        }
        
        /* Menü Butonları */
        .msg-actions {
            margin-left: 5px;
            opacity: 0.5;
            transition: opacity 0.2s;
        }
        .msg-row:hover .msg-actions {
            opacity: 1;
        }
    </style>
    """, unsafe_allow_html=True)

    # --- VERİ HAZIRLIĞI ---
    db = st.session_state.db
    
    # Session state başlatma
    if 'active_chat_space' not in st.session_state:
        st.session_state.active_chat_space = None
    
    # Tüm mesajları çek (limit artırıldı)
    chat_events = db.get_recent_chat_events(limit=2000)
    
    if not chat_events:
        st.info("Henüz mesaj yok. Lütfen senkronize edin.")
        if st.button("🔄 Şimdi Senkronize Et"):
            sync_chat_messages()
        return

    # Sohbetleri grupla (Space/Sender bazlı)
    chats = {}
    for event in chat_events:
        # Anahtar belirleme: Grup sohbetleri için space_name, DM için karşı tarafın email'i
        key = event.space_name
        
        # Eğer space_name boşsa veya "DM" içeriyorsa, bu bir direkt mesaj
        if not key or 'DM' in str(key).upper() or 'DIRECT' in str(key).upper():
            # DM için key olarak karşı tarafın email'ini kullan
            current_user_email = st.session_state.authenticated_user.email
            if event.sender_email and event.sender_email != current_user_email:
                key = event.sender_email
            elif event.sender_name and event.sender_name != st.session_state.authenticated_user.username:
                key = event.sender_name
            else:
                # Eğer sender bilgisi mevcut değilse
                key = "Bilinmeyen DM"
        else:
            # Grup sohbeti için space_name kullan ama temizle
            key = str(key).strip()
            if not key:
                key = "Bilinmeyen Grup"
        
        if key not in chats:
            chats[key] = []
        chats[key].append(event)
    
    # Son mesaja göre sohbetleri sırala
    sorted_chat_keys = sorted(chats.keys(), key=lambda k: chats[k][-1].event_time if chats[k][-1].event_time else datetime.min, reverse=True)

    # --- ARAYÜZ ---
    
    col_list, col_chat = st.columns([3, 7])
    
    # --- SOL PANEL (SOHBET LİSTESİ) ---
    with col_list:
        st.subheader("💬 Sohbetler")
        
        # Senkronize butonu (küçük)
        if st.button("🔄 Senkronize Et", key="sync_btn_list", use_container_width=True):
            sync_chat_messages()
        
        st.markdown("---")
        
        for chat_key in sorted_chat_keys:
            messages = chats[chat_key]
            last_msg = messages[0] # En yeni mesaj (get_recent_chat_events tersten sıralı gelebilir, kontrol et)
            # get_recent_chat_events DESC döndürüyor, yani [0] en yeni.
            
            # İsim belirle
            display_name = chat_key
            if '@' in chat_key: # Email ise (DM için) isim türet
                display_name = chat_key.split('@')[0].title().replace('.', ' ')
            elif chat_key.startswith("Bilinmeyen"):
                display_name = "Bilinmeyen Kullanıcı"
            else:
                # Grup sohbeti için space_name kullan
                display_name = chat_key
            
            # Son mesaj özeti
            preview = last_msg.message_text[:35] + "..." if len(last_msg.message_text) > 35 else last_msg.message_text
            
            # Zaman
            t_str = last_msg.event_time.strftime('%H:%M') if last_msg.event_time else ""
            
            # Aktiflik durumu
            active_style = "background-color: #e8f5e9; border-left: 4px solid #25D366;" if st.session_state.active_chat_space == chat_key else ""
            
            # Kart
            with st.container():
                if st.button(f"👤 {display_name}\n\n📄 {preview}", key=f"select_{chat_key}", use_container_width=True):
                    st.session_state.active_chat_space = chat_key
                    st.rerun()
    
    # --- SAĞ PANEL (MESAJLAŞMA) ---
    with col_chat:
        if not st.session_state.active_chat_space:
            st.info("👈 Mesajlaşmaya başlamak için soldan bir sohbet seçin.")
            # Boş ekran görseli
            st.markdown("<div style='text-align: center; padding: 50px; color: #aaa;'><h1>📱</h1><p>Google Chat for Email Task Manager</p></div>", unsafe_allow_html=True)
        else:
            active_key = st.session_state.active_chat_space
            active_msgs = chats[active_key]
            # Eskiden yeniye sırala (okuma sırası)
            active_msgs.sort(key=lambda x: x.event_time if x.event_time else datetime.min)
            
            # Başlık
            display_name = active_key
            if '@' in active_key:
                display_name = active_key.split('@')[0].title().replace('.', ' ')
            elif active_key.startswith("Bilinmeyen"):
                display_name = "Bilinmeyen Kullanıcı"
            else:
                display_name = active_key
            
            st.markdown("---")
            
            # Mesaj Alanı
            last_date = None
            current_user_email = st.session_state.authenticated_user.email
            
            # Scrollable container (Streamlit native container + CSS height)
            # Not: Streamlit'te tam scroll kontrolü zor, düz liste yapıyoruz.
            
            for msg in active_msgs:
                # --- Tarih Ayracı ---
                msg_dt = msg.event_time if msg.event_time else datetime.now()
                msg_date = msg_dt.date()
                
                if last_date != msg_date:
                    d_str = ""
                    today = datetime.now().date()
                    if msg_date == today:
                        d_str = "Bugün"
                    elif msg_date == today - timedelta(days=1):
                        d_str = "Dün"
                    else:
                        d_str = msg_dt.strftime("%d %B %Y")
                    
                    st.markdown(f'<div class="date-badge-container"><span class="date-badge">{d_str}</span></div>', unsafe_allow_html=True)
                    last_date = msg_date
                
                # --- Mesaj Balonu ---
                sender_disp = msg.sender_name
                if not sender_disp or sender_disp.lower() in ["unknown", "bilinmeyen", ""]:
                    if msg.sender_email:
                        parts = msg.sender_email.split('@')[0].split('.')
                        sender_disp = " ".join([p.capitalize() for p in parts])
                    else:
                        sender_disp = "Bilinmeyen"
                
                is_me = (msg.sender_email == current_user_email) or (msg.sender_name == st.session_state.authenticated_user.username)
                align_cls = "right" if is_me else "left"
                time_str = msg_dt.strftime("%H:%M")
                
                # Balon HTML
                sender_html = f'<div class="sender-label">{sender_disp}</div>' if (align_cls == "left" and "group" in str(msg.space_name).lower()) else "" # Sadece grupta isim göster (isteğe bağlı)
                # Kullanıcı isteği: "kimin gönderdiği benim için çok önemli" -> Her zaman gösterelim soldakiler için
                if align_cls == "left":
                    sender_html = f'<div class="sender-label">{sender_disp}</div>'
                
                st.markdown(f"""
                <div class="msg-row {align_cls}">
                    <div class="msg-bubble {align_cls}">
                        {sender_html}
                        <div>{msg.message_text}</div>
                        <div class="msg-meta">
                            <span>{time_str}</span>
                            <span>{'✓' if is_me else ''}</span>
                        </div>
                    </div>
                </div>
                """, unsafe_allow_html=True)
                
                if not is_me: # Sadece gelen mesajlara işlem yap
                    act_col1, act_col2, act_col3 = st.columns([0.5, 2, 8]) # Hizalama için
                    with act_col2:
                        with st.expander("⋮ İşlemler"):
                            st.markdown("**İşlemler**")
                            if st.button("📝 Görev Oluştur", key=f"pop_task_{msg.id}"):
                                task_data = {
                                    'title': f"Chat: {msg.message_text[:40]}...",
                                    'description': f"Kaynak: {sender_disp}\n\n{msg.message_text}",
                                    'created_by': sender_disp,
                                    'category': 'chat',
                                    'priority': 'medium'
                                }
                                st.session_state.db.add_task(task_data)
                                st.session_state.db.mark_chat_event_processed(msg.id)
                                st.success("Görev oluşturuldu")
                            
                            if st.button("🗑️ Mesajı Sil", key=f"pop_del_{msg.id}"):
                                st.session_state.db.delete_chat_event(msg.id)
                                st.rerun()
                else:
                    # Kendi mesajımı silme
                    act_col1, act_col2, act_col3 = st.columns([8, 2, 0.5]) # Sağ hizalama
                    with act_col2:
                         with st.expander("⋮ İşlemler"):
                            if st.button("🗑️ Benden Sil", key=f"pop_del_me_{msg.id}"):
                                st.session_state.db.delete_chat_event(msg.id)
                                st.rerun()
                
                st.markdown("<div style='margin-bottom: 5px;'></div>", unsafe_allow_html=True) # Boşluk


def display_blocklist_page():
    """Google Chat Engellenenler (Blocklist) Yönetimi"""
    st.header("🚫 Google Chat Engellenenler Listesi")
    db = st.session_state.db
    # Load current blocklist settings
    try:
        bl_settings = load_blocklist_settings()
    except Exception:
        bl_settings = {'store_full_payload': False}

    # Admin session flag (temporary local admin flow)
    if 'is_admin' not in st.session_state:
        st.session_state.is_admin = False

    # Admin sign-in / settings
    with st.expander("Admin Girişi & Ayarlar (Blocklist)", expanded=False):
        try:
            settings_current = load_blocklist_settings()
        except Exception:
            settings_current = {'store_full_payload': False}

        # Allow access for either local admin session OR a real admin user via role
        user_role = st.session_state.get('user_role')
        is_real_admin = False
        try:
            is_real_admin = AuthManager.has_permission(user_role, 'admin')
        except Exception:
            is_real_admin = False

        if not (st.session_state.is_admin or is_real_admin):
            st.markdown("**Admin olarak giriş yapın (local dev sadece)**")
            pw = st.text_input("Admin Parolası", type='password', key='blocklist_admin_pw')
            if st.button("🔐 Giriş", key='blocklist_admin_login'):
                stored = settings_current.get('admin_password_hash')
                if stored and AuthManager.verify_password(pw, stored):
                    st.session_state.is_admin = True
                    st.success("✅ Admin olarak giriş yapıldı")
                    st.rerun()
                else:
                    st.error("❌ Parola yanlış veya admin henüz ayarlı değil.")
        else:
            # If the current user role is admin, treat as admin session for UI purposes
            if is_real_admin and not st.session_state.is_admin:
                st.session_state.is_admin = True

            st.success("✅ Admin oturumu açık")
            if st.button("🔓 Çıkış", key='blocklist_admin_logout'):
                st.session_state.is_admin = False
                st.rerun()

            st.markdown("---")
            st.markdown("**Admin Parolası Ayarla / Değiştir (local dev)**")
            new_pw = st.text_input("Yeni Parola", type='password', key='blocklist_admin_newpw')
            if st.button("💾 Parolayı Ayarla", key='blocklist_admin_setpw'):
                if not new_pw:
                    st.error("Parola boş olamaz")
                else:
                    try:
                        hp = AuthManager.hash_password(new_pw)
                        settings_current['admin_password_hash'] = hp
                        save_blocklist_settings(settings_current)
                        st.success("✅ Admin parolası kaydedildi")
                    except Exception as e:
                        st.error(f"❌ Kaydedilemedi: {str(e)}")

        # Existing setting: whether to store full payloads
        store_full = st.checkbox("Tam webhook gövdesini kaydet (raw payload)", value=settings_current.get('store_full_payload', False))
        if st.button("💾 Ayarları Kaydet", key='save_blocklist_settings'):
            try:
                settings_current['store_full_payload'] = bool(store_full)
                save_blocklist_settings(settings_current)
                st.success("Ayarlar kaydedildi")
            except Exception:
                st.error("Ayar kaydedilemedi")
            st.rerun()

    # Engellenenler tablosu
    blocklist = db.get_blocklist()
    if blocklist:
        st.subheader("Mevcut Engellenenler")
        for entry in blocklist:
            col1, col2, col3, col4 = st.columns([4, 3, 3, 3])
            with col1:
                st.markdown(f"**{entry.sender_id}**")
            with col2:
                st.markdown(f"{entry.sender_name or ''}")
            with col3:
                st.markdown(f"{entry.reason or ''}")
            with col4:
                if st.button("🗑️ Kaldır", key=f"unblock_{entry.id}"):
                    db.remove_from_blocklist(entry.sender_id)
                    st.success(f"{entry.sender_id} engellenenlerden çıkarıldı.")
                    st.rerun()
                if st.button("🧹 Denemeleri Temizle", key=f"clear_attempts_{entry.id}"):
                    deleted = db.clear_blocked_attempts(entry.sender_id)
                    st.success(f"{deleted} deneme kaydı silindi for {entry.sender_id}")
                    st.rerun()
    else:
        st.info("Engellenen gönderen yok.")

    st.divider()
    st.subheader("Yeni Gönderen Engelle")
    with st.form("add_blocklist_form"):
        sender_id = st.text_input("Gönderen ID (Google Chat sender_id)")
        sender_name = st.text_input("Gönderen Adı (Opsiyonel)")
        reason = st.text_input("Sebep (Opsiyonel)")
        if st.form_submit_button("🚫 Engelle"):
            if not sender_id:
                st.error("Gönderen ID zorunlu!")
            else:
                db.add_to_blocklist(sender_id, sender_name, reason, blocked_by='User')
                st.success(f"{sender_id} engellendi.")
                st.rerun()

    st.divider()
    st.subheader("🔒 Engellenen Gönderim Denemeleri (Blocked Attempts)")

    # Initialize pagination state
    if 'blocklist_attempts_offset' not in st.session_state:
        st.session_state.blocklist_attempts_offset = 0
    page_limit = 50

    # Sender filter (All or specific)
    sender_options = ['Tümü'] + [b.sender_id for b in blocklist]
    sender_filter = st.selectbox('Gönderen filtresi', sender_options, index=0)
    selected_sender = None if sender_filter == 'Tümü' else sender_filter

    # Fetch page of attempts
    try:
        attempts = db.get_blocked_attempts(limit=page_limit, sender_id=selected_sender, offset=st.session_state.blocklist_attempts_offset)
    except Exception:
        attempts = []

    if not attempts:
        st.info("Gösterilecek engellenmiş deneme kaydı yok (farklı filtre deneyin).")
    else:
        # Render each attempt as a small card so we can show raw payload when available
        for a in attempts:
            with st.container():
                col_a1, col_a2, col_a3, col_a4 = st.columns([3, 3, 3, 1])
                with col_a1:
                    st.markdown(f"**{a.sender_id}**")
                    st.caption(a.sender_name or '')
                with col_a2:
                    st.markdown(f"**Space:** {a.webhook_space or ''}")
                    st.markdown(f"**Oluşturulma:** {a.created_at.strftime('%Y-%m-%d %H:%M') if a.created_at else ''}")
                with col_a3:
                    summary = (a.payload_summary[:300] + '...') if a.payload_summary and len(a.payload_summary) > 300 else (a.payload_summary or '')
                    st.write(summary)
                with col_a4:
                    # Per-attempt actions
                    if st.button("🗑️ Sil", key=f'del_attempt_{a.id}'):
                        try:
                            st.session_state.db.session.query(st.session_state.db.__class__.BlocklistAttempt).filter_by(id=a.id).delete()
                            st.session_state.db.session.commit()
                            st.success("Kayıt silindi")
                        except Exception:
                            st.error("Silme başarısız")
                        st.rerun()

                # Show raw payload if stored and setting enabled
                try:
                    bl_settings = bl_settings if 'bl_settings' in locals() else load_blocklist_settings()
                except Exception:
                    bl_settings = {'store_full_payload': False}

                if bl_settings.get('store_full_payload') and getattr(a, 'full_payload', None):
                    # Only show raw payload to admins (local admin flow OR role-based admin)
                    user_role = st.session_state.get('user_role')
                    can_view_raw = False
                    try:
                        if st.session_state.get('is_admin') or AuthManager.has_permission(user_role, 'admin'):
                            can_view_raw = True
                    except Exception:
                        can_view_raw = bool(st.session_state.get('is_admin'))

                    if can_view_raw:
                        with st.expander("📄 Raw Payload", expanded=False):
                            try:
                                # Try pretty-print JSON
                                try:
                                    parsed = json.loads(a.full_payload)
                                    st.json(parsed)
                                except Exception:
                                    st.text(a.full_payload)
                            except Exception:
                                st.text(str(a.full_payload))
                    else:
                        st.caption("📄 Raw payload gizli (sadece adminler görebilir)")

        # CSV export for current page (flat export)
        try:
            import pandas as _pd
            rows = []
            for a in attempts:
                rows.append({
                    'id': a.id,
                    'created_at': a.created_at.strftime('%Y-%m-%d %H:%M') if a.created_at else '',
                    'sender_id': a.sender_id,
                    'sender_name': a.sender_name or '',
                    'space': a.webhook_space or '',
                    'payload_summary': a.payload_summary or '',
                    'has_full_payload': bool(getattr(a, 'full_payload', None))
                })
            df = _pd.DataFrame(rows)
            csv = df.to_csv(index=False)
            st.download_button("📥 Bu sayfayı CSV olarak indir", csv, file_name="blocked_attempts_page.csv", mime="text/csv")
        except Exception:
            pass

        # Pagination controls
        colp1, colp2, colp3 = st.columns([1, 1, 6])
        with colp1:
            if st.button("⬅️ Geri", key='attempts_prev'):
                st.session_state.blocklist_attempts_offset = max(0, st.session_state.blocklist_attempts_offset - page_limit)
                st.rerun()
        with colp2:
            if st.button("➡️ İleri", key='attempts_next'):
                st.session_state.blocklist_attempts_offset += page_limit
                st.rerun()
        with colp3:
            if st.button("🔁 Sayfayı Sıfırla", key='attempts_reset'):
                st.session_state.blocklist_attempts_offset = 0
                st.rerun()

    # Global clear (all attempts) and helper note
    colc1, colc2 = st.columns([1, 3])
    with colc1:
        if st.button("🧹 Tümünü Temizle"):
            deleted = db.clear_blocked_attempts()
            st.success(f"{deleted} kayıt silindi")
            st.rerun()
    with colc2:
        st.caption("Not: Kayıtları temizlemek, olay geçmişini siler. İhtiyaç halinde CSV indirin.")

    # Manual purge by age
    st.divider()
    st.subheader("⏳ Eski Kayıtları Temizle")
    colp1, colp2 = st.columns([2, 1])
    with colp1:
        days = st.number_input("Kaç günden eski kayıtlar silinsin?", min_value=1, max_value=3650, value=30)
    with colp2:
        if st.button("🧹 Temizle (Purge)"):
            removed = db.purge_blocked_attempts_older_than(days=int(days))
            st.success(f"{removed} kayıt silindi (>{int(days)} gün)")
            st.rerun()


def display_todo_page():
    """Simple To-Do page for manual tasks (quick add + list)"""
    st.header("📝 To-Do - Kendi Görevlerim")

    db = st.session_state.db

    # Add new manual task form (compact)
    with st.form("todo_add_form"):
        col1, col2 = st.columns([3, 1])
        with col1:
            title = st.text_input("Başlık", placeholder="Yeni görev başlığı...")
            description = st.text_area("Açıklama (opsiyonel)")
        with col2:
            priority = st.selectbox("Öncelik", ["low", "medium", "high"], index=1)
            add_btn = st.form_submit_button("➕ Ekle")

        if add_btn:
            if not title or not title.strip():
                st.error("Görev başlığı boş olamaz.")
            else:
                try:
                    new_task = db.add_manual_task(title=title.strip(), description=description, priority=priority, created_by='User')
                    st.success(f"✅ Görev eklendi (ID: {new_task.id})")
                    st.rerun()
                except Exception as e:
                    st.error(f"❌ Görev eklenirken hata: {str(e)}")

    st.markdown("---")

    # List manual tasks
    st.subheader("Görevlerim")
    manual_tasks = db.get_manual_tasks()

    if not manual_tasks:
        st.info("Henüz To-Do yok. Üstte ekleyebilirsiniz.")
        return
    # Bulk actions for To-Do list
    col_bulk1, col_bulk2, col_bulk3, col_bulk4 = st.columns(4)
    with col_bulk1:
        if st.button("✅ Tümünü Tamamla", use_container_width=True):
            for t in manual_tasks:
                if t.status != 'completed':
                    db.update_task(t.id, status='completed', changed_by='User')
            st.success("Tüm görevler tamamlandı")
            st.rerun()
    with col_bulk2:
        if st.button("↩️ Tamamlananları Geri Al", use_container_width=True):
            for t in manual_tasks:
                if t.status == 'completed':
                    db.update_task(t.id, status='pending', changed_by='User')
            st.success("Tamamlanan görevler geri alındı")
            st.rerun()
    with col_bulk3:
        if st.button("🗑️ Tamamlananları Temizle", use_container_width=True):
            for t in manual_tasks:
                if t.status == 'completed':
                    db.delete_task(t.id, changed_by='User')
            st.success("Tamamlanan görevler silindi")
            st.rerun()
    with col_bulk4:
        if st.button("⬆️ Sırayı Normalize Et", use_container_width=True):
            # Reassign consecutive order_index values based on current sort
            for idx, t in enumerate(sorted(manual_tasks, key=lambda x: (x.order_index or 0, x.created_at))):
                t.order_index = idx + 1
            db.session.commit()
            st.success("Sıralama normalize edildi")
            st.rerun()

    st.markdown("---")

    # Show tasks with reorder controls
    for task in manual_tasks:
        cols = st.columns([5, 1, 1, 1, 1])
        with cols[0]:
            status = '✅' if task.status == 'completed' else '⏳'
            st.markdown(f"**[{task.order_index}] {status} {task.title}**")
            if task.description:
                st.caption(task.description)
            st.markdown(f"**Öncelik:** {task.priority} | **Oluşturulma:** {task.created_at.strftime('%Y-%m-%d %H:%M')}")
        with cols[1]:
            # Move up
            if st.button("⬆️", key=f"todo_up_{task.id}"):
                moved = db.move_task_order(task.id, direction='up')
                if moved:
                    st.success("Görev yukarı taşındı")
                else:
                    st.info("Taşıma yapılamadı (zaten en üstte olabilir)")
                st.rerun()
        with cols[2]:
            # Move down
            if st.button("⬇️", key=f"todo_down_{task.id}"):
                moved = db.move_task_order(task.id, direction='down')
                if moved:
                    st.success("Görev aşağı taşındı")
                else:
                    st.info("Taşıma yapılamadı (zaten en altta olabilir)")
                st.rerun()
        with cols[3]:
            if st.button("✅ Tamamla" if task.status != 'completed' else "↩️ Geri Al", key=f"todo_done_{task.id}"):
                new_status = 'completed' if task.status != 'completed' else 'pending'
                db.update_task(task.id, status=new_status, changed_by='User')
                st.rerun()
        with cols[4]:
            if st.button("🗑️ Sil", key=f"todo_del_{task.id}"):
                db.delete_task(task.id, changed_by='User')
                st.rerun()

        st.markdown("---")

def display_settings():
    """Ayarlar sayfası"""
    st.header("⚙️ Ayarlar")
    
    tab1, tab2 = st.tabs(["⚙️ Genel Ayarlar", "👤 Profil Ayarları"])
    
    with tab1:
        # API Key ayarları
        with st.expander("🔑 API Anahtarları", expanded=True):
            st.markdown("### 🤖 AI Provider Seçimi")
            
            # AI Provider seçimi
            ai_provider = st.radio(
                "Kullanmak istediğiniz AI sağlayıcısını seçin:",
                ["OpenAI (GPT-4)", "Google Gemini"],
                index=0 if st.session_state.get('ai_provider', 'openai') == 'openai' else 1,
                help="OpenAI daha güçlü analiz yapar, Gemini daha hızlı ve ekonomiktir",
                key="settings_provider_radio"
            )
            
            provider_key = 'openai' if 'OpenAI' in ai_provider else 'gemini'
            
            st.markdown("---")
            
            # API Key girişleri
            col1, col2 = st.columns(2)
            
            with col1:
                openai_key = st.text_input(
                    "🔑 OpenAI API Key", 
                    type="password", 
                    value=os.getenv('OPENAI_API_KEY', ''),
                    help="https://platform.openai.com/api-keys",
                    key="settings_openai_key"
                )
                st.caption("GPT-4 Turbo kullanır")
            
            with col2:
                gemini_key = st.text_input(
                    "🔑 Google Gemini API Key", 
                    type="password", 
                    value=os.getenv('GEMINI_API_KEY', ''),
                    help="https://makersuite.google.com/app/apikey",
                    key="settings_gemini_key"
                )
                st.caption("Gemini Pro kullanır")
            
            st.markdown("---")
            
            # Email Senkronizasyon Ayarları
            st.subheader("📧 Email Senkronizasyon Ayarları")
            
            col1, col2 = st.columns(2)
            with col1:
                days_back = st.number_input(
                    "📅 Geriye Dönük Kaç Gün Taransın?",
                    min_value=1,
                    max_value=365,
                    value=st.session_state.get('sync_days_back', 7),
                    help="Email senkronizasyonunda kaç gün geriye gidilecek",
                    key="settings_days_back"
                )
            
            with col2:
                auto_sync = st.checkbox(
                    "🔄 Otomatik Senkronizasyon",
                    value=st.session_state.get('auto_sync', False),
                    help="Uygulama açıldığında otomatik email çeksin mi?",
                    key="settings_auto_sync"
                )
            
            sync_frequency = st.selectbox(
                "⏱️ Senkronizasyon Sıklığı",
                ["Manuel", "5 Dakikada Bir", "15 Dakikada Bir", "30 Dakikada Bir", "1 Saatte Bir"],
                index=0,
                help="Otomatik senkronizasyon açıksa ne sıklıkla çalışacak",
                key="settings_sync_freq"
            )
            
            max_emails = st.slider(
                "📊 Her Senkronizasyonda Max Email Sayısı",
                min_value=10,
                max_value=500,
                value=st.session_state.get('max_emails_per_sync', 100),
                step=10,
                help="Performans için sınırlama",
                key="settings_max_emails"
            )
            
            st.markdown("---")

            # Google Chat Ayarları
            st.subheader("💬 Google Chat Ayarları")
            chat_sync_days = st.number_input(
                "📅 Chat Geçmişi (Gün)",
                min_value=1,
                max_value=30,
                value=st.session_state.get('chat_sync_days', 3),
                help="Google Chat'ten kaç gün geriye dönük mesaj çekilsin?",
                key="settings_chat_days"
            )
            
            st.markdown("---")
            
            # Google Chat webhook ayarları - ARTIK KULLANICI BAZLI (PROFİL SEKMESİNDE)
            st.markdown("---")
            st.info("💡 Google Chat Webhook ayarları artık 'Profil Ayarları' sekmesinde kullanıcı bazlı yapılmaktadır.")
            
            if st.button("💾 Ayarları Kaydet ve Uygula", type="primary", key="save_settings_btn"):
                # Session state'e kaydet
                st.session_state.ai_provider = provider_key
                st.session_state.sync_days_back = days_back
                st.session_state.auto_sync = auto_sync
                st.session_state.sync_frequency = sync_frequency
                st.session_state.max_emails_per_sync = max_emails
                st.session_state.chat_sync_days = chat_sync_days
                
                # AI Analyzer'ı yeniden oluştur
                if provider_key == 'openai':
                    st.session_state.ai_analyzer = AITaskAnalyzer(
                        api_key=openai_key,
                        provider='openai'
                    )
                else:
                    st.session_state.ai_analyzer = AITaskAnalyzer(
                        provider='gemini',
                        gemini_api_key=gemini_key
                    )
                
                # Provider bilgisini göster
                provider_info = st.session_state.ai_analyzer.get_provider_info()
                
                if provider_info['available']:
                    st.success(f"✅ {provider_info['provider'].upper()} ({provider_info['model']}) aktif edildi!")
                else:
                    st.error(f"❌ API anahtarı eksik!")
                
                st.success(f"✅ Senkronizasyon ayarları kaydedildi: {days_back} gün geriye, max {max_emails} email")
                st.info("💡 API anahtarlarını kalıcı olarak .env dosyasına eklemeniz önerilir.")

    with tab2:
        st.subheader("👤 Profil Yönetimi")
        user = st.session_state.authenticated_user
        
        # Google Hesap Bağlantısı
        connect_gmail_account()
        
        st.markdown("---")
        
        # Google Chat Webhook Ayarı (Kullanıcıya Özel)
        st.subheader("💬 Google Chat Bildirimleri")
        current_webhook = st.session_state.db.get_user_chat_webhook(user.username)
        
        new_webhook = st.text_input(
            "Google Chat Incoming Webhook URL", 
            value=current_webhook or "",
            placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=...",
            help="Google Chat space ayarlarından alacağınız Webhook URL'sini buraya yapıştırın."
        )
        
        if st.button("💾 Webhook Kaydet", key="save_user_webhook"):
            if new_webhook and not new_webhook.startswith("https://chat.googleapis.com"):
                st.error("Geçersiz Webhook URL")
            else:
                if st.session_state.db.save_user_chat_webhook(user.username, new_webhook):
                    st.success("✅ Webhook başarıyla kaydedildi!")
                    # Test mesajı
                    if new_webhook:
                        try:
                            msg_text = f"Merhaba {user.username}, bildirim ayarlarınız doğrulandı! 🎉"
                            send_chat_message(new_webhook, msg_text)
                            st.success("🔔 Test bildirimi gönderildi.")
                            
                            # Log outgoing message to database so it appears in chat history
                            try:
                                out_event = GoogleChatEvent(
                                    event_type='OUTGOING_TEST',
                                    space_name='Webhook Space',
                                    sender_name=user.username,
                                    sender_email=user.email,
                                    message_text=msg_text,
                                    raw_json=json.dumps({'type': 'OUTGOING_TEST', 'text': msg_text, 'webhook': new_webhook}),
                                    processed=True
                                )
                                st.session_state.db.session.add(out_event)
                                st.session_state.db.session.commit()
                            except Exception as log_err:
                                print(f"Log error: {log_err}")
                                
                        except Exception as e:
                            st.warning(f"Webhook kaydedildi ancak test mesajı gönderilemedi: {e}")
                else:
                    st.error("Kaydedilemedi.")

        st.markdown("---")
        
        col1, col2 = st.columns(2)
        with col1:
            st.text_input("Kullanıcı Adı", value=user.username, disabled=True)
            st.text_input("Rol", value=user.role, disabled=True)
        with col2:
            st.text_input("E-posta", value=user.email, disabled=True)
            st.text_input("Son Giriş", value=user.last_login.strftime('%d.%m.%Y %H:%M') if user.last_login else '-', disabled=True)
        
        st.markdown("---")
        st.subheader("🔑 Şifre Değiştir")
        
        with st.form("change_password_form"):
            current_pass = st.text_input("Mevcut Şifre", type="password")
            new_pass = st.text_input("Yeni Şifre", type="password")
            confirm_pass = st.text_input("Yeni Şifre Tekrar", type="password")
            
            if st.form_submit_button("💾 Şifreyi Güncelle", use_container_width=True):
                if not current_pass or not new_pass:
                    st.error("Alanlar boş bırakılamaz")
                elif new_pass != confirm_pass:
                    st.error("Yeni şifreler eşleşmiyor")
                elif not AuthManager.verify_password(current_pass, user.password_hash):
                    st.error("Mevcut şifre hatalı")
                else:
                    try:
                        # Update password
                        new_hash = AuthManager.hash_password(new_pass)
                        user.password_hash = new_hash
                        st.session_state.db.session.commit()
                        st.success("✅ Şifre başarıyla güncellendi! Lütfen yeniden giriş yapın.")
                    except Exception as e:
                        st.error(f"Hata: {str(e)}")

def display_feature_suggestions():
    """Özellik önerileri sayfası"""
    st.header("💡 Özellik Önerileri")
    
    st.markdown("""
    ### 🚀 Yakında Gelecek Özellikler
    
    Bu sayfada **Email Task Manager** için önerilen özellikler ve gelecek iyileştirmeleri bulunacak.
    
    **Planlanan Özellikler:**
    - 📱 Mobil Uygulama
    - 🔗 Slack Entegrasyonu
    - 📧 Otomatik Email Yanıtlama
    - 🎯 Pomodoro Timer
    - 🗓️ Google Calendar Senkronizasyonu
    - 👥 Takım İşbirliği Özellikleri
    - 📊 Gelişmiş Raporlama
    - 🔐 SSO (Single Sign-On)
    """)
    
    st.info("💡 Özellik öneriniz varsa GitHub Issues üzerinden bildirin!")

def display_chat_analyzer():
    """Chat mesajlarını analiz edip gösterir - WhatsApp tarzı arayüz"""
    st.markdown('<h1 class="main-header">💬 Chat Analizörü</h1>', unsafe_allow_html=True)
    
    # Chat senkronizasyonu durumu
    with st.expander("🔄 Chat Senkronizasyonu", expanded=False):
        col1, col2 = st.columns([3, 1])
        with col1:
            st.info("Google Chat mesajlarını senkronize etmek için OAuth2 yetkilendirmesi gerekir.")
            st.warning("⚠️ Şu anda chat mesaj senkronizasyonu devre dışı.")
        with col2:
            if st.button("🔄 Yeniden Dene", type="secondary"):
                sync_chat_messages()
    
    st.markdown("---")
    
    # Chat mesajlarını getir
    db = st.session_state.db
    chat_events = db.get_recent_chat_events(limit=2000)  # Son 2000 mesaj
    
    if not chat_events:
        st.info("📭 Henüz chat mesajı bulunmuyor.")
        st.markdown("""
        **Chat mesajları nereden gelir?**
        - Google Chat webhook entegrasyonu
        - Manuel eklenen mesajlar
        - Diğer chat platformlarından gelen veriler
        """)
        return
    
    # Mesajları grupla (DM ve grup mesajları)
    dm_messages = []
    group_messages = []
    
    for event in chat_events:
        if event.event_type == 'MESSAGE':
            # Grup mesajı mı kontrol et (space_name'de 'spaces/' varsa grup)
            if 'spaces/' in event.space_name:
                group_messages.append(event)
            else:
                dm_messages.append(event)
    
    # Tab'lar ile DM ve Grup mesajlarını ayır
    tab1, tab2 = st.tabs([f"💬 DM Mesajları ({len(dm_messages)})", f"👥 Grup Mesajları ({len(group_messages)})"])
    
    with tab1:
        if dm_messages:
            st.subheader("🔹 Doğrudan Mesajlar")
            display_chat_messages(dm_messages, "DM")
        else:
            st.info("📭 DM mesajı bulunmuyor.")
    
    with tab2:
        if group_messages:
            st.subheader("👥 Grup Mesajları")
            display_chat_messages(group_messages, "Grup")
        else:
            st.info("📭 Grup mesajı bulunmuyor.")
    
    # İstatistikler
    st.markdown("---")
    with st.expander("📊 Chat İstatistikleri", expanded=False):
        col1, col2, col3, col4 = st.columns(4)
        
        with col1:
            st.metric("Toplam Mesaj", len(chat_events))
        
        with col2:
            processed_count = sum(1 for e in chat_events if e.processed)
            st.metric("İşlenen Mesaj", processed_count)
        
        with col3:
            unique_senders = len(set(e.sender_email for e in chat_events if e.sender_email))
            st.metric("Benzersiz Gönderen", unique_senders)
        
        with col4:
            avg_length = sum(len(e.message_text) for e in chat_events) / len(chat_events) if chat_events else 0
            st.metric("Ort. Mesaj Uzunluğu", f"{avg_length:.0f} karakter")

def display_chat_messages(messages, message_type):
    """Chat mesajlarını WhatsApp tarzı gösterir"""
    
    # Mesajları tarihe göre grupla
    from collections import defaultdict
    messages_by_date = defaultdict(list)
    
    for msg in messages:
        date_key = msg.event_time.strftime('%Y-%m-%d')
        messages_by_date[date_key].append(msg)
    
    # Tarihleri sırala (en yeni en üstte)
    sorted_dates = sorted(messages_by_date.keys(), reverse=True)
    
    for date_key in sorted_dates:
        day_messages = messages_by_date[date_key]
        
        # Tarih başlığı
        date_obj = datetime.strptime(date_key, '%Y-%m-%d')
        today = datetime.now().date()
        yesterday = today - timedelta(days=1)
        
        if date_obj.date() == today:
            date_label = "📅 Bugün"
        elif date_obj.date() == yesterday:
            date_label = "📅 Dün"
        else:
            date_label = f"📅 {date_obj.strftime('%d.%m.%Y')}"
        
        st.markdown(f"### {date_label}")
        
        # Mesajları göster (en yeni en altta)
        sorted_messages = sorted(day_messages, key=lambda x: x.event_time)
        
        for msg in sorted_messages:
            # Gönderen adı belirle
            sender_name = msg.sender_name
            if not sender_name or sender_name == "Bilinmeyen":
                sender_name = msg.sender_email.split('@')[0] if msg.sender_email else "Bilinmeyen"
            
            # Mesaj container
            with st.container():
                col1, col2 = st.columns([1, 4])
                
                with col1:
                    # Avatar (ilk harf)
                    avatar_letter = sender_name[0].upper() if sender_name else "?"
                    st.markdown(f"""
                    <div style="width: 40px; height: 40px; border-radius: 50%; background: #007bff; 
                    display: flex; align-items: center; justify-content: center; color: white; 
                    font-weight: bold; font-size: 16px;">
                    {avatar_letter}
                    </div>
                    """, unsafe_allow_html=True)
                
                with col2:
                    # Gönderen adı ve zaman
                    time_str = msg.event_time.strftime('%H:%M')
                    st.markdown(f"**{sender_name}** <small style='color: #666;'>{time_str}</small>", unsafe_allow_html=True)
                    
                    # Mesaj içeriği
                    message_text = msg.message_text
                    if len(message_text) > 200:
                        message_text = message_text[:200] + "..."
                    
                    # Mesaj bubble styling
                    bubble_style = """
                    background: #e3f2fd; padding: 10px 15px; border-radius: 18px; 
                    margin: 5px 0; display: inline-block; max-width: 100%;
                    word-wrap: break-word;
                    """
                    
                    st.markdown(f"<div style='{bubble_style}'>{message_text}</div>", unsafe_allow_html=True)
                    
                    # Aksiyon butonları (küçük)
                    if not msg.processed:
                        col_a, col_b, col_c = st.columns([1, 1, 1])
                        with col_a:
                            if st.button("✅ İşlendi", key=f"mark_processed_{msg.id}", help="Mesajı işlendi olarak işaretle"):
                                st.session_state.db.mark_chat_event_processed(msg.id)
                                st.success("✅ İşlendi!")
                                st.rerun()
                        with col_b:
                            if st.button("🤖 Görev Yap", key=f"create_task_{msg.id}", help="Bu mesajdan görev oluştur"):
                                try:
                                    parsed_task = st.session_state.ai_analyzer.parse_free_text_task(msg.message_text)
                                    if parsed_task:
                                        parsed_task['created_by'] = st.session_state.authenticated_user.username
                                        parsed_task['category'] = 'chat'
                                        new_task = st.session_state.db.add_task(parsed_task)
                                        st.session_state.db.mark_chat_event_processed(msg.id)
                                        st.success(f"✅ Görev oluşturuldu! (ID: {new_task.id})")
                                        st.rerun()
                                    else:
                                        st.warning("Bu mesajdan görev çıkarılamadı.")
                                except Exception as e:
                                    st.error(f"Hata: {e}")
                        with col_c:
                            if st.button("🗑️ Sil", key=f"delete_msg_{msg.id}", help="Mesajı sil"):
                                st.session_state.db.session.delete(msg)
                                st.session_state.db.session.commit()
                                st.success("🗑️ Silindi!")
                                st.rerun()
                
                st.markdown("---")
    """Google Chat'ten gelen mesajları ve olayları gösterir."""
    st.header("💬 Google Chat Olayları")
    
    col1, col2 = st.columns([3, 1])
    with col1:
        st.info("Bu sayfada Google Chat botunuza gelen tüm olaylar (mesajlar) listelenir.")
    with col2:
        if st.button("🔄 Chat Senkronize Et", type="primary"):
            sync_chat_messages()

    st.markdown("---")
    
    # Webhook Mesaj Gönderme Bölümü
    with st.expander("📤 Webhook ile Mesaj Gönder", expanded=False):
        st.markdown("### Google Chat Webhook ile Mesaj Gönder")
        st.info("Google Chat webhook URL'nizi girerek mesaj gönderebilirsiniz.")
        
        webhook_url = st.text_input(
            "Webhook URL", 
            placeholder="https://chat.googleapis.com/v1/spaces/SPACE_ID/messages?key=KEY&token=TOKEN",
            help="Google Chat webhook URL'nizi girin"
        )
        
        message_text = st.text_area(
            "Mesaj İçeriği", 
            placeholder="Gönderilecek mesajı yazın...",
            height=100
        )
        
        col1, col2 = st.columns(2)
        with col1:
            if st.button("📤 Basit Mesaj Gönder", use_container_width=True):
                if not webhook_url or not message_text:
                    st.error("Webhook URL ve mesaj içeriği gereklidir!")
                else:
                    try:
                        webhook = GoogleChatWebhook(webhook_url)
                        success = webhook.send_message(message_text)
                        if success:
                            st.success("✅ Mesaj başarıyla gönderildi!")
                        else:
                            st.error("❌ Mesaj gönderilemedi!")
                    except Exception as e:
                        st.error(f"Mesaj gönderme hatası: {e}")
        
        with col2:
            if st.button("🎨 Kart Mesajı Gönder", use_container_width=True):
                if not webhook_url:
                    st.error("Webhook URL gereklidir!")
                else:
                    try:
                        webhook = GoogleChatWebhook(webhook_url)
                        success = webhook.send_card_message(
                            title="Email Task Manager",
                            subtitle="Otomatik Bildirim",
                            text=message_text or "Görev güncellemesi alındı.",
                            button_text="Uygulamaya Git",
                            button_url="http://localhost:8505"  # Uygulama URL'si
                        )
                        if success:
                            st.success("✅ Kart mesajı başarıyla gönderildi!")
                        else:
                            st.error("❌ Kart mesajı gönderilemedi!")
                    except Exception as e:
                        st.error(f"Kart mesaj gönderme hatası: {e}")
        
        st.markdown("---")
        st.markdown("""
        **Webhook URL Nasıl Alınır:**
        1. Google Chat'te yeni bir alan (space) oluşturun
        2. **Apps & integrations** > **Manage webhooks**'e gidin
        3. **Add webhook** butonuna tıklayın
        4. Webhook adını girin ve **Save**'e tıklayın
        5. Oluşturulan URL'yi kopyalayın
        """)

    st.markdown("---")

    if st.button("🔄 Listeyi Yenile", key="refresh_chat_log_page"):
        st.rerun()

    db = st.session_state.db
    chat_events = db.get_recent_chat_events()

    if not chat_events:
        st.info("Henüz Google Chat olayı alınmadı.")
        return

    st.subheader("İşlenmemiş Mesajlar")
    unprocessed_events = [e for e in chat_events if not e.processed and e.event_type == 'MESSAGE']
    if unprocessed_events:
        for event in unprocessed_events:
            with st.container():
                st.markdown(f"**Gönderen:** {event.sender_name} ({event.sender_email})")
                st.markdown(f"**Alan:** {event.space_name}")
                st.caption(f"**Zaman:** {event.event_time.strftime('%Y-%m-%d %H:%M:%S')}")
                st.write(f"**Mesaj:** {event.message_text}")
                
                col1, col2 = st.columns(2)
                with col1:
                    if st.button("🤖 Görev Olarak Analiz Et", key=f"analyze_chat_{event.id}"):
                        st.info("AI ile analiz ediliyor...")
                        try:
                            # AI ile mesajı görev olarak analiz et
                            parsed_task_data = st.session_state.ai_analyzer.parse_free_text_task(event.message_text)
                            if parsed_task_data:
                                parsed_task_data['created_by'] = event.sender_name # Mesajı gönderen
                                parsed_task_data['email_from'] = event.sender_email # Gönderen e-postası
                                parsed_task_data['category'] = 'chat' # Chat'ten geldiğini belirt
                                new_task = db.add_task(parsed_task_data)
                                if new_task:
                                    st.success(f"✅ Mesajdan görev oluşturuldu! (ID: {new_task.id})")
                                    db.mark_chat_event_processed(event.id) # İşlendi olarak işaretle
                                    st.rerun()
                                else:
                                    st.error("❌ Görev oluşturulamadı.")
                            else:
                                st.warning("AI bu mesajdan bir görev çıkaramadı.")
                        except Exception as e:
                            st.error(f"AI analizi sırasında hata: {str(e)}")
                with col2:
                    if st.button("🗑️ Sil / Göz Ardı Et", key=f"delete_chat_{event.id}"):
                        db.mark_chat_event_processed(event.id)
                        st.success("Mesaj göz ardı edildi.")
                        st.rerun()
                st.divider()
    else:
        st.info("İşlenecek yeni mesaj bulunmuyor.")

    st.subheader("Tüm Chat Olayları (Geçmiş)")
    for event in chat_events:
        with st.expander(f"[{event.event_time.strftime('%Y-%m-%d %H:%M')}] {event.sender_name} - {event.event_type} (İşlendi: {event.processed})"):
            st.json(json.loads(event.raw_json))

# Run the app
if __name__ == "__main__":
    main()