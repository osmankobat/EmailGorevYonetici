"""
Görev Yönetimi Helper Fonksiyonları
Şablonlar, Alt Görevler, Zaman Takibi, Toplu İşlemler vb.
"""

import streamlit as st
from datetime import datetime, timedelta, timezone
import json

# Helper function for timezone-aware datetime
def utcnow():
    """Return timezone-aware UTC datetime"""
    return datetime.now(timezone.utc)

# ============= ŞABLON YÖNETİMİ =============

def display_template_manager(db):
    """Görev şablonları yönetim sayfası"""
    st.header("📝 Görev Şablonları")
    
    tab1, tab2 = st.tabs(["📋 Mevcut Şablonlar", "➕ Yeni Şablon Oluştur"])
    
    with tab1:
        templates = db.get_templates()
        
        if templates:
            st.info(f"📊 Toplam {len(templates)} şablon bulundu")
            
            for template in templates:
                with st.expander(f"📌 {template.name} ({template.category or 'Genel'})"):
                    col1, col2 = st.columns([3, 1])
                    
                    with col1:
                        st.markdown(f"**Açıklama:** {template.description or 'Yok'}")
                        st.markdown(f"**Öncelik:** {template.priority}")
                        st.markdown(f"**Tahmini Süre:** {template.estimated_hours}s")
                        st.markdown(f"**Kullanım Sayısı:** {template.use_count} kez")
                        
                        if template.get_tags():
                            st.markdown(f"**Etiketler:** {', '.join(template.get_tags())}")
                        
                        if template.get_checklist():
                            st.markdown("**Kontrol Listesi:**")
                            for item in template.get_checklist():
                                st.markdown(f"- {item}")
                    
                    with col2:
                        if st.button("✨ Bu Şablonu Kullan", key=f"use_template_{template.id}"):
                            st.session_state.selected_template = template.id
                            st.success(f"✅ '{template.name}' şablonu seçildi!")
                            st.info("👉 Yeni Görev sayfasına gidin ve şablondan görev oluşturun")
                        
                        if st.button("🗑️ Sil", key=f"delete_template_{template.id}"):
                            if db.delete_template(template.id):
                                st.success("✅ Şablon silindi!")
                                st.rerun()
        else:
            st.warning("📭 Henüz şablon oluşturulmamış")
            st.info("👉 'Yeni Şablon Oluştur' sekmesinden başlayın")
    
    with tab2:
        with st.form("create_template"):
            st.subheader("✨ Yeni Şablon Oluştur")
            
            name = st.text_input("📌 Şablon Adı", placeholder="Örn: Haftalık Toplantı Notu")
            description = st.text_area("📄 Açıklama", placeholder="Bu şablon ne için kullanılacak?")
            
            col1, col2, col3 = st.columns(3)
            with col1:
                category = st.selectbox(
                    "🏷️ Kategori",
                    ['meeting', 'development', 'bug', 'feature', 'review', 'invoice', 'email_followup']
                )
            with col2:
                priority = st.selectbox("🎯 Öncelik", ['low', 'medium', 'high'])
            with col3:
                estimated_hours = st.number_input("⏱️ Tahmini Süre (saat)", min_value=0.0, step=0.5)
            
            tags = st.text_input(
                "🏷️ Etiketler",
                placeholder="Virgülle ayırın: toplantı, önemli, haftalık",
                help="Virgülle ayırarak birden fazla etiket ekleyebilirsiniz"
            )
            
            st.markdown("**✅ Kontrol Listesi (Her satıra bir madde):**")
            checklist = st.text_area(
                "Kontrol Listesi",
                placeholder="Toplantı notlarını hazırla\nKatılımcıları bilgilendir\nToplantı linkini paylaş",
                height=150,
                label_visibility="collapsed"
            )
            
            if st.form_submit_button("💾 Şablonu Kaydet", type="primary"):
                if name:
                    tags_list = [t.strip() for t in tags.split(',') if t.strip()]
                    checklist_list = [line.strip() for line in checklist.split('\n') if line.strip()]
                    
                    template = db.create_template(
                        name=name,
                        description=description,
                        category=category,
                        priority=priority,
                        estimated_hours=estimated_hours,
                        tags=tags_list,
                        checklist=checklist_list,
                        created_by='User'
                    )
                    
                    st.success(f"✅ '{name}' şablonu oluşturuldu!")
                    st.balloons()
                    st.rerun()
                else:
                    st.error("❌ Şablon adı gerekli!")

# ============= ALT GÖREV YÖNETİMİ =============

def display_subtasks(db, task_id):
    """Alt görevleri göster ve yönet"""
    st.subheader("🔗 Alt Görevler")
    
    subtasks = db.get_subtasks(task_id)
    
    if subtasks:
        total = len(subtasks)
        completed = sum(1 for st in subtasks if st.completed)
        progress = int((completed / total) * 100) if total > 0 else 0
        
        # İlerleme çubuğu
        st.progress(progress / 100, text=f"İlerleme: {completed}/{total} tamamlandı (%{progress})")
        
        # Alt görevleri listele
        for subtask in subtasks:
            col1, col2, col3 = st.columns([0.5, 6, 1])
            
            with col1:
                checked = subtask.completed
                if st.checkbox("", value=checked, key=f"subtask_check_{subtask.id}", label_visibility="collapsed"):
                    if not checked:
                        db.toggle_subtask(subtask.id)
                        st.rerun()
                elif checked:
                    db.toggle_subtask(subtask.id)
                    st.rerun()
            
            with col2:
                if subtask.completed:
                    st.markdown(f"~~{subtask.title}~~ ✅")
                else:
                    st.markdown(f"**{subtask.title}**")
                
                if subtask.description:
                    st.caption(subtask.description)
                
                if subtask.estimated_minutes > 0:
                    st.caption(f"⏱️ Tahmini: {subtask.estimated_minutes} dakika")
            
            with col3:
                if st.button("🗑️", key=f"delete_subtask_{subtask.id}"):
                    db.delete_subtask(subtask.id)
                    st.success("✅ Silindi!")
                    st.rerun()
    else:
        st.info("📋 Henüz alt görev eklenmemiş")
    
    # Yeni alt görev ekle
    with st.expander("➕ Yeni Alt Görev Ekle"):
        with st.form(f"add_subtask_{task_id}"):
            title = st.text_input("📌 Alt Görev Başlığı")
            description = st.text_area("📄 Açıklama (opsiyonel)")
            estimated_minutes = st.number_input("⏱️ Tahmini Süre (dakika)", min_value=0, step=5)
            
            if st.form_submit_button("➕ Ekle"):
                if title:
                    db.add_subtask(
                        task_id=task_id,
                        title=title,
                        description=description,
                        estimated_minutes=estimated_minutes
                    )
                    st.success("✅ Alt görev eklendi!")
                    st.rerun()

# ============= ZAMAN TAKİBİ =============

def display_time_tracker(db, task_id):
    """Zaman takibi arayüzü"""
    st.subheader("⏱️ Zaman Takibi")
    
    # Çalışan timer kontrolü
    running_timer = db.get_running_timer(task_id)
    
    if running_timer:
        # Timer çalışıyor
        elapsed = utcnow() - running_timer.start_time
        hours = int(elapsed.total_seconds() // 3600)
        minutes = int((elapsed.total_seconds() % 3600) // 60)
        seconds = int(elapsed.total_seconds() % 60)
        
        st.success(f"🔴 **Timer Çalışıyor:** {hours:02d}:{minutes:02d}:{seconds:02d}")
        
        col1, col2 = st.columns(2)
        with col1:
            if st.button("⏹️ Durdur", use_container_width=True, type="primary"):
                db.stop_timer(running_timer.id)
                st.success("✅ Timer durduruldu!")
                st.rerun()
        with col2:
            description = st.text_input("📝 Not ekle (opsiyonel)")
    else:
        # Timer durmuş
        col1, col2 = st.columns(2)
        with col1:
            if st.button("▶️ Başlat", use_container_width=True, type="primary"):
                db.start_timer(task_id, user='User')
                st.success("✅ Timer başlatıldı!")
                st.rerun()
        with col2:
            description = st.text_input("📝 Ne üzerinde çalışıyorsunuz?")
    
    st.divider()
    
    # Toplam süre
    time_info = db.get_total_time_spent(task_id)
    st.metric("⏱️ Toplam Harcanan Süre", time_info['formatted'])
    
    # Zaman girişleri
    entries = db.get_time_entries(task_id)
    
    if entries:
        st.markdown("### 📊 Zaman Girişleri")
        for entry in entries[:10]:  # Son 10
            col1, col2, col3 = st.columns([2, 2, 1])
            
            with col1:
                st.caption(f"📅 {entry.start_time.strftime('%d.%m.%Y %H:%M')}")
            with col2:
                if entry.end_time:
                    st.caption(f"⏱️ {entry.get_duration_readable()}")
                else:
                    st.caption("🔴 Çalışıyor...")
            with col3:
                if entry.user:
                    st.caption(f"👤 {entry.user}")
            
            if entry.description:
                st.caption(f"📝 {entry.description}")
            st.divider()

# ============= TOPLU İŞLEMLER =============

def display_bulk_operations(db, tasks):
    """Toplu işlem arayüzü"""
    if 'selected_tasks' not in st.session_state:
        st.session_state.selected_tasks = []
    
    st.subheader("☑️ Toplu İşlemler")
    
    # Tümünü seç/kaldır
    col1, col2 = st.columns([1, 3])
    with col1:
        select_all = st.checkbox("Tümünü Seç", value=len(st.session_state.selected_tasks) == len(tasks))
        if select_all and len(st.session_state.selected_tasks) != len(tasks):
            st.session_state.selected_tasks = [t.id for t in tasks]
            st.rerun()
        elif not select_all and len(st.session_state.selected_tasks) > 0:
            st.session_state.selected_tasks = []
            st.rerun()
    
    with col2:
        st.info(f"📋 {len(st.session_state.selected_tasks)} görev seçildi")
    
    # Görev listesi
    for task in tasks:
        col1, col2, col3 = st.columns([0.5, 6, 2])
        
        with col1:
            selected = st.checkbox(
                "",
                value=task.id in st.session_state.selected_tasks,
                key=f"bulk_task_{task.id}",
                label_visibility="collapsed"
            )
            if selected and task.id not in st.session_state.selected_tasks:
                st.session_state.selected_tasks.append(task.id)
                st.rerun()
            elif not selected and task.id in st.session_state.selected_tasks:
                st.session_state.selected_tasks.remove(task.id)
                st.rerun()
        
        with col2:
            priority_emoji = {'high': '🔴', 'medium': '🟡', 'low': '🟢'}
            st.markdown(f"{priority_emoji.get(task.priority, '⚪')} **{task.title}**")
            st.caption(f"📅 {task.created_at.strftime('%d.%m.%Y')}")
        
        with col3:
            status_emoji = {'pending': '⏳', 'in_progress': '🔄', 'completed': '✅'}
            st.caption(f"{status_emoji.get(task.status, '❓')} {task.status}")
    
    st.divider()
    
    # Toplu işlem butonları
    if st.session_state.selected_tasks:
        st.markdown("### ⚡ Toplu İşlemler")
        
        col1, col2, col3, col4 = st.columns(4)
        
        with col1:
            if st.button("✅ Tümünü Tamamla", use_container_width=True):
                for task_id in st.session_state.selected_tasks:
                    db.update_task(task_id, status='completed', changed_by='User')
                st.success(f"✅ {len(st.session_state.selected_tasks)} görev tamamlandı!")
                st.session_state.selected_tasks = []
                st.rerun()
        
        with col2:
            if st.button("🗑️ Tümünü Sil", use_container_width=True):
                for task_id in st.session_state.selected_tasks:
                    db.delete_task(task_id, changed_by='User')
                st.success(f"✅ {len(st.session_state.selected_tasks)} görev silindi!")
                st.session_state.selected_tasks = []
                st.rerun()
        
        with col3:
            priority = st.selectbox(
                "Öncelik Ata",
                ['high', 'medium', 'low'],
                format_func=lambda x: {'high': '🔴 Yüksek', 'medium': '🟡 Orta', 'low': '🟢 Düşük'}[x]
            )
            if st.button("🎯 Uygula", use_container_width=True):
                for task_id in st.session_state.selected_tasks:
                    db.update_task(task_id, priority=priority, changed_by='User')
                st.success(f"✅ {len(st.session_state.selected_tasks)} görevin önceliği güncellendi!")
                st.rerun()
        
        with col4:
            category = st.selectbox(
                "Kategori Ata",
                ['general', 'meeting', 'development', 'bug', 'feature', 'review']
            )
            if st.button("🏷️ Uygula", use_container_width=True):
                for task_id in st.session_state.selected_tasks:
                    db.update_task(task_id, category=category, changed_by='User')
                st.success(f"✅ {len(st.session_state.selected_tasks)} görevin kategorisi güncellendi!")
                st.rerun()
    else:
        st.info("👆 Toplu işlem yapmak için görevleri seçin")

# ============= AKILLI ARAMA =============

def display_smart_search(db):
    """Gelişmiş arama ve filtreleme"""
    st.header("🔍 Akıllı Arama")
    
    # Arama kutusu
    search_query = st.text_input(
        "🔎 Ara",
        placeholder="Başlık, açıklama, email veya kategori...",
        help="Görev başlığı, açıklama, email konu/gönderen veya kategoride arama yapılır"
    )
    
    # Filtreler
    with st.expander("🎛️ Gelişmiş Filtreler", expanded=True):
        col1, col2, col3 = st.columns(3)
        
        with col1:
            status_filter = st.multiselect(
                "📊 Durum",
                ['pending', 'in_progress', 'completed'],
                format_func=lambda x: {'pending': '⏳ Bekleyen', 'in_progress': '🔄 Devam Eden', 'completed': '✅ Tamamlanan'}[x]
            )
            
            priority_filter = st.multiselect(
                "🎯 Öncelik",
                ['high', 'medium', 'low'],
                format_func=lambda x: {'high': '🔴 Yüksek', 'medium': '🟡 Orta', 'low': '🟢 Düşük'}[x]
            )
        
        with col2:
            # Tarih filtresi
            date_filter = st.selectbox(
                "📅 Tarih Aralığı",
                ['all', 'today', 'week', 'month', 'custom']
            )
            
            if date_filter == 'custom':
                start_date = st.date_input("Başlangıç")
                end_date = st.date_input("Bitiş")
            
            # Kategori filtresi
            all_tasks = db.get_all_tasks()
            categories = list(set(t.category for t in all_tasks if t.category))
            category_filter = st.multiselect("🏷️ Kategori", categories)
        
        with col3:
            # Email filtresi
            email_only = st.checkbox("📧 Sadece Email Görevleri")
            blocked_only = st.checkbox("🚫 Sadece Engellenmiş")
            overdue_only = st.checkbox("⚠️ Sadece Gecikmiş")
    
    # Filtrelemeyi uygula
    filtered_tasks = db.get_all_tasks()
    
    # Arama query
    if search_query:
        search_lower = search_query.lower()
        filtered_tasks = [
            t for t in filtered_tasks
            if (search_lower in (t.title or '').lower() or
                search_lower in (t.description or '').lower() or
                search_lower in (t.email_subject or '').lower() or
                search_lower in (t.email_from or '').lower() or
                search_lower in (t.category or '').lower())
        ]
    
    # Durum filtresi
    if status_filter:
        filtered_tasks = [t for t in filtered_tasks if t.status in status_filter]
    
    # Öncelik filtresi
    if priority_filter:
        filtered_tasks = [t for t in filtered_tasks if t.priority in priority_filter]
    
    # Kategori filtresi
    if category_filter:
        filtered_tasks = [t for t in filtered_tasks if t.category in category_filter]
    
    # Email filtresi
    if email_only:
        filtered_tasks = [t for t in filtered_tasks if t.email_id]
    
    # Engellenmiş filtresi
    if blocked_only:
        filtered_tasks = [t for t in filtered_tasks if t.blocked]
    
    # Gecikmiş filtresi
    if overdue_only:
        now = utcnow()
        filtered_tasks = [
            t for t in filtered_tasks 
            if t.due_date and t.due_date < now and t.status != 'completed'
        ]
    
    # Tarih filtresi
    if date_filter != 'all':
        now = utcnow()
        if date_filter == 'today':
            start = now.replace(hour=0, minute=0, second=0, microsecond=0)
            filtered_tasks = [t for t in filtered_tasks if t.created_at >= start]
        elif date_filter == 'week':
            start = now - timedelta(days=7)
            filtered_tasks = [t for t in filtered_tasks if t.created_at >= start]
        elif date_filter == 'month':
            start = now - timedelta(days=30)
            filtered_tasks = [t for t in filtered_tasks if t.created_at >= start]
    
    # Sonuçları göster
    st.divider()
    st.subheader(f"📊 Sonuçlar ({len(filtered_tasks)} görev)")
    
    if filtered_tasks:
        # Sıralama
        sort_by = st.selectbox(
            "Sırala",
            ['created_desc', 'created_asc', 'priority', 'due_date', 'title']
        )
        
        if sort_by == 'created_desc':
            filtered_tasks = sorted(filtered_tasks, key=lambda t: t.created_at, reverse=True)
        elif sort_by == 'created_asc':
            filtered_tasks = sorted(filtered_tasks, key=lambda t: t.created_at)
        elif sort_by == 'priority':
            priority_order = {'high': 0, 'medium': 1, 'low': 2}
            filtered_tasks = sorted(filtered_tasks, key=lambda t: priority_order.get(t.priority, 3))
        elif sort_by == 'due_date':
            filtered_tasks = sorted(filtered_tasks, key=lambda t: t.due_date or datetime.max)
        elif sort_by == 'title':
            filtered_tasks = sorted(filtered_tasks, key=lambda t: t.title)
        
        # Görevleri göster
        for task in filtered_tasks:
            priority_emoji = {'high': '🔴', 'medium': '🟡', 'low': '🟢'}
            status_emoji = {'pending': '⏳', 'in_progress': '🔄', 'completed': '✅'}
            
            with st.container():
                col1, col2 = st.columns([4, 1])
                
                with col1:
                    st.markdown(f"{priority_emoji.get(task.priority, '⚪')} **{task.title}**")
                    
                    details = []
                    details.append(f"{status_emoji.get(task.status, '❓')} {task.status}")
                    if task.category:
                        details.append(f"🏷️ {task.category}")
                    if task.email_id:
                        details.append("📧 Email")
                    if task.blocked:
                        details.append("🚫 Engellenmiş")
                    
                    st.caption(" • ".join(details))
                
                with col2:
                    if st.button("👁️ Detay", key=f"view_{task.id}"):
                        st.session_state.selected_task_id = task.id
                        st.rerun()
                
                st.divider()
    else:
        st.warning("🔍 Sonuç bulunamadı")
