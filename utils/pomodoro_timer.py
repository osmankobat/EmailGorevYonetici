"""
Pomodoro Timer - 25 dakika çalışma, 5 dakika mola sistemi
"""
import streamlit as st
from datetime import datetime, timedelta
import time

class PomodoroTimer:
    def __init__(self, work_duration=25, break_duration=5):
        """
        Args:
            work_duration: Çalışma süresi (dakika)
            break_duration: Mola süresi (dakika)
        """
        self.work_duration = work_duration * 60  # Saniyeye çevir
        self.break_duration = break_duration * 60
        
    def initialize_session_state(self):
        """Session state değişkenlerini başlat"""
        if 'pomodoro_active' not in st.session_state:
            st.session_state.pomodoro_active = False
        if 'pomodoro_start_time' not in st.session_state:
            st.session_state.pomodoro_start_time = None
        if 'pomodoro_mode' not in st.session_state:
            st.session_state.pomodoro_mode = 'work'  # 'work' veya 'break'
        if 'pomodoro_count' not in st.session_state:
            st.session_state.pomodoro_count = 0
        if 'pomodoro_task_id' not in st.session_state:
            st.session_state.pomodoro_task_id = None
    
    def start_timer(self, task_id=None, mode='work'):
        """Timer'ı başlat"""
        st.session_state.pomodoro_active = True
        st.session_state.pomodoro_start_time = datetime.now()
        st.session_state.pomodoro_mode = mode
        st.session_state.pomodoro_task_id = task_id
    
    def stop_timer(self):
        """Timer'ı durdur"""
        st.session_state.pomodoro_active = False
        st.session_state.pomodoro_start_time = None
    
    def get_remaining_time(self):
        """Kalan süreyi hesapla (saniye cinsinden)"""
        if not st.session_state.pomodoro_active or not st.session_state.pomodoro_start_time:
            return 0
        
        elapsed = (datetime.now() - st.session_state.pomodoro_start_time).total_seconds()
        duration = self.work_duration if st.session_state.pomodoro_mode == 'work' else self.break_duration
        remaining = max(0, duration - elapsed)
        
        # Süre bitti mi?
        if remaining == 0:
            self.on_timer_complete()
        
        return remaining
    
    def on_timer_complete(self):
        """Timer tamamlandığında çağrılır"""
        if st.session_state.pomodoro_mode == 'work':
            st.session_state.pomodoro_count += 1
            # Mola zamanı
            st.session_state.pomodoro_mode = 'break'
            st.session_state.pomodoro_start_time = datetime.now()
            st.success("🎉 Pomodoro tamamlandı! Mola zamanı! (5 dakika)")
            st.balloons()
        else:
            # Mola bitti, çalışmaya dön
            st.session_state.pomodoro_mode = 'work'
            st.session_state.pomodoro_active = False
            st.session_state.pomodoro_start_time = None
            st.info("✅ Mola bitti! Yeni bir Pomodoro başlatabilirsiniz.")
    
    def format_time(self, seconds):
        """Saniyeyi MM:SS formatına çevir"""
        minutes = int(seconds // 60)
        secs = int(seconds % 60)
        return f"{minutes:02d}:{secs:02d}"
    
    def display_timer_widget(self, db=None):
        """Pomodoro timer widget'ını göster"""
        self.initialize_session_state()
        
        st.markdown("### 🍅 Pomodoro Timer")
        
        # Timer durumu
        if st.session_state.pomodoro_active:
            remaining = self.get_remaining_time()
            
            # Mod göstergesi
            if st.session_state.pomodoro_mode == 'work':
                st.markdown(f"**⏱️ Çalışma Modu** (Pomodoro #{st.session_state.pomodoro_count + 1})")
            else:
                st.markdown("**☕ Mola Modu**")
            
            # Kalan süre
            time_display = self.format_time(remaining)
            st.markdown(f"### {time_display}")
            
            # Progress bar
            total_duration = self.work_duration if st.session_state.pomodoro_mode == 'work' else self.break_duration
            progress = 1 - (remaining / total_duration)
            st.progress(progress)
            
            # Görev bilgisi
            if st.session_state.pomodoro_task_id and db:
                task = db.get_task(st.session_state.pomodoro_task_id)
                if task:
                    st.caption(f"📋 Görev: {task.title}")
            
            # Durdur butonu
            col1, col2 = st.columns(2)
            with col1:
                if st.button("⏸️ Duraklat", use_container_width=True):
                    self.stop_timer()
                    st.rerun()
            with col2:
                if st.button("⏹️ Bitir", use_container_width=True, type="secondary"):
                    # Çalışma modu ise sayaç arttır
                    if st.session_state.pomodoro_mode == 'work':
                        st.session_state.pomodoro_count += 1
                    self.stop_timer()
                    st.success(f"✅ Timer durduruldu. Toplam: {st.session_state.pomodoro_count} Pomodoro")
                    st.rerun()
            
            # Otomatik refresh için
            time.sleep(1)
            st.rerun()
        
        else:
            # Timer başlatma formu
            st.info(f"🍅 **{st.session_state.pomodoro_count}** Pomodoro tamamlandı")
            
            col1, col2 = st.columns(2)
            with col1:
                work_mins = st.number_input("Çalışma (dk)", min_value=1, max_value=60, value=25)
            with col2:
                break_mins = st.number_input("Mola (dk)", min_value=1, max_value=30, value=5)
            
            # Görev seçimi (opsiyonel)
            if db:
                tasks = db.get_all_tasks()
                pending_tasks = [t for t in tasks if t.status != 'completed']
                
                task_options = {f"{t.title} (#{t.id})": t.id for t in pending_tasks}
                task_options["Görev seçme"] = None
                
                selected_task = st.selectbox(
                    "📋 Görev Seç (Opsiyonel)",
                    options=list(task_options.keys()),
                    index=0
                )
                task_id = task_options[selected_task]
            else:
                task_id = None
            
            if st.button("▶️ Pomodoro Başlat", type="primary", use_container_width=True):
                self.work_duration = work_mins * 60
                self.break_duration = break_mins * 60
                self.start_timer(task_id=task_id, mode='work')
                st.rerun()
            
            # İstatistikler
            if st.session_state.pomodoro_count > 0:
                st.divider()
                col1, col2, col3 = st.columns(3)
                with col1:
                    st.metric("Tamamlanan", st.session_state.pomodoro_count)
                with col2:
                    total_mins = st.session_state.pomodoro_count * 25
                    st.metric("Toplam Çalışma", f"{total_mins} dk")
                with col3:
                    st.metric("Verimlilik", f"{min(100, st.session_state.pomodoro_count * 10)}%")
