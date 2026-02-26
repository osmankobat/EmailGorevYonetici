"""
Tekrarlayan Görevler, Email İşlemleri, Hatırlatıcılar
"""

import streamlit as st
from datetime import datetime, timedelta, timezone
import json

# Helper function for timezone-aware datetime
def utcnow():
    """Return timezone-aware UTC datetime"""
    return datetime.now(timezone.utc)

# ============= TEKRARLAYAN GÖREVLER =============

def display_recurring_tasks(db):
    """Tekrarlayan görevler yönetim sayfası"""
    st.header("🔄 Tekrarlayan Görevler")
    
    tab1, tab2 = st.tabs(["📋 Mevcut Tekrarlar", "➕ Yeni Tekrarlayan Görev"])
    
    with tab1:
        recurring_tasks = db.get_recurring_tasks(active_only=False)
        
        if recurring_tasks:
            active = [r for r in recurring_tasks if r.is_active]
            inactive = [r for r in recurring_tasks if not r.is_active]
            
            st.info(f"📊 {len(active)} aktif, {len(inactive)} pasif tekrarlayan görev")
            
            for recurring in recurring_tasks:
                status_icon = "✅" if recurring.is_active else "⏸️"
                
                with st.expander(f"{status_icon} {recurring.title}"):
                    col1, col2 = st.columns([3, 1])
                    
                    with col1:
                        recurrence_text = {
                            'daily': f'📅 Her {recurring.recurrence_interval} günde',
                            'weekly': f'📅 Her {recurring.recurrence_interval} haftada',
                            'monthly': f'📅 Her {recurring.recurrence_interval} ayda'
                        }.get(recurring.recurrence_type, 'Bilinmeyen')
                        
                        st.markdown(f"**Tekrar:** {recurrence_text}")
                        st.markdown(f"**Başlangıç:** {recurring.start_date.strftime('%d.%m.%Y')}")
                        
                        if recurring.end_date:
                            st.markdown(f"**Bitiş:** {recurring.end_date.strftime('%d.%m.%Y')}")
                        
                        if recurring.next_due:
                            st.markdown(f"**Sonraki:** {recurring.next_due.strftime('%d.%m.%Y %H:%M')}")
                        
                        if recurring.last_created:
                            st.markdown(f"**Son Oluşturulan:** {recurring.last_created.strftime('%d.%m.%Y %H:%M')}")
                        
                        st.markdown(f"**Öncelik:** {recurring.priority}")
                        st.markdown(f"**Kategori:** {recurring.category or 'Genel'}")
                    
                    with col2:
                        if recurring.is_active:
                            if st.button("⏸️ Duraklat", key=f"pause_recurring_{recurring.id}"):
                                db.session.query(db.RecurringTask).filter_by(id=recurring.id).update({'is_active': False})
                                db.session.commit()
                                st.success("✅ Duraklatıldı!")
                                st.rerun()
                        else:
                            if st.button("▶️ Aktifleştir", key=f"activate_recurring_{recurring.id}"):
                                db.session.query(db.RecurringTask).filter_by(id=recurring.id).update({'is_active': True})
                                db.session.commit()
                                st.success("✅ Aktifleştirildi!")
                                st.rerun()
                        
                        if st.button("🗑️ Sil", key=f"delete_recurring_{recurring.id}"):
                            db.delete_recurring_task(recurring.id)
                            st.success("✅ Silindi!")
                            st.rerun()
                        
                        if st.button("🚀 Hemen Oluştur", key=f"create_now_{recurring.id}"):
                            task_data = {
                                'title': recurring.title,
                                'description': recurring.description,
                                'category': recurring.category,
                                'priority': recurring.priority,
                                'estimated_hours': recurring.estimated_hours,
                                'assignee': recurring.assignee,
                                'due_date': utcnow() + timedelta(days=1)
                            }
                            db.add_task(task_data)
                            st.success("✅ Görev oluşturuldu!")
        else:
            st.warning("📭 Henüz tekrarlayan görev yok")
    
    with tab2:
        with st.form("create_recurring"):
            st.subheader("✨ Yeni Tekrarlayan Görev")
            
            title = st.text_input("📌 Görev Başlığı", placeholder="Örn: Haftalık Durum Raporu")
            description = st.text_area("📄 Açıklama")
            
            col1, col2 = st.columns(2)
            with col1:
                recurrence_type = st.selectbox(
                    "🔄 Tekrar Tipi",
                    ['daily', 'weekly', 'monthly'],
                    format_func=lambda x: {'daily': '📅 Günlük', 'weekly': '📅 Haftalık', 'monthly': '📅 Aylık'}[x]
                )
                
                recurrence_interval = st.number_input(
                    "Aralık",
                    min_value=1,
                    value=1,
                    help="Her kaç günde/haftada/ayda tekrar edecek?"
                )
            
            with col2:
                start_date = st.date_input("📅 Başlangıç Tarihi", value=datetime.now().date())
                end_date = st.date_input(
                    "📅 Bitiş Tarihi (opsiyonel)",
                    value=None,
                    help="Boş bırakırsanız süresiz devam eder"
                )
            
            col1, col2, col3 = st.columns(3)
            with col1:
                category = st.selectbox(
                    "🏷️ Kategori",
                    ['general', 'meeting', 'report', 'review', 'backup']
                )
            with col2:
                priority = st.selectbox("🎯 Öncelik", ['low', 'medium', 'high'])
            with col3:
                estimated_hours = st.number_input("⏱️ Tahmini Süre (saat)", min_value=0.0, step=0.5)
            
            assignee = st.text_input("👤 Atanan Kişi (opsiyonel)")
            
            if st.form_submit_button("💾 Tekrarlayan Görev Oluştur", type="primary"):
                if title:
                    start_datetime = datetime.combine(start_date, datetime.min.time())
                    end_datetime = datetime.combine(end_date, datetime.min.time()) if end_date else None
                    
                    recurring = db.create_recurring_task(
                        title=title,
                        description=description,
                        recurrence_type=recurrence_type,
                        recurrence_interval=recurrence_interval,
                        start_date=start_datetime,
                        end_date=end_datetime,
                        category=category,
                        priority=priority,
                        estimated_hours=estimated_hours,
                        assignee=assignee,
                        created_by='User'
                    )
                    
                    st.success(f"✅ Tekrarlayan görev oluşturuldu! İlk görev: {recurring.next_due.strftime('%d.%m.%Y')}")
                    st.balloons()
                    st.rerun()
                else:
                    st.error("❌ Görev başlığı gerekli!")
    
    # Otomatik işleme butonu
    st.divider()
    st.subheader("🤖 Otomatik İşleme")
    st.caption("Tekrarlayan görevler otomatik olarak oluşturulur. Manuel kontrol için butona tıklayın.")
    
    if st.button("🔄 Şimdi Kontrol Et ve Görevleri Oluştur", type="primary"):
        with st.spinner("Tekrarlayan görevler işleniyor..."):
            created = db.process_recurring_tasks()
            if created > 0:
                st.success(f"✅ {created} yeni görev oluşturuldu!")
                st.balloons()
            else:
                st.info("ℹ️ Oluşturulacak görev bulunamadı")

# ============= EMAIL İŞLEMLERİ =============

def display_email_quick_actions(gmail_client, ai_analyzer, db):
    """Email'den hızlı görev oluşturma"""
    st.header("📧 Email'den Görev Oluştur")
    
    try:
        with st.spinner("📬 Son email'ler getiriliyor..."):
            emails = gmail_client.get_recent_emails(max_results=20)
        
        if not emails:
            st.warning("📭 Email bulunamadı")
            return
        
        st.success(f"✅ {len(emails)} email bulundu")
        
        # Email listesi
        for email in emails:
            subject = email.get('subject', 'Konu yok')
            sender = email.get('from', 'Bilinmeyen')
            snippet = email.get('snippet', '')[:100]
            date = email.get('date', 'Tarih yok')
            email_id = email.get('id', '')
            
            with st.container():
                col1, col2 = st.columns([4, 1])
                
                with col1:
                    st.markdown(f"**📧 {subject}**")
                    st.caption(f"👤 {sender} • 📅 {date}")
                    st.caption(snippet)
                
                with col2:
                    # AI Analizi
                    if st.button("🤖 AI Analizi", key=f"ai_{email_id}", use_container_width=True):
                        with st.spinner("AI analiz ediyor..."):
                            try:
                                tasks = ai_analyzer.analyze_email_for_tasks(email)
                                
                                if tasks:
                                    for task_data in tasks:
                                        task = db.add_task(task_data)
                                    
                                    st.success(f"✅ {len(tasks)} görev oluşturuldu!")
                                    st.balloons()
                                else:
                                    st.warning("⚠️ Görev bulunamadı")
                            except Exception as e:
                                st.error(f"❌ Hata: {str(e)}")
                    
                    # Hızlı görev oluştur
                    if st.button("➕ Hızlı Görev", key=f"quick_{email_id}", use_container_width=True):
                        task_data = {
                            'title': subject,
                            'description': snippet,
                            'email_subject': subject,
                            'email_from': sender,
                            'email_id': email_id,
                            'category': 'email_followup',
                            'priority': 'medium'
                        }
                        
                        task = db.add_task(task_data)
                        st.success("✅ Görev oluşturuldu!")
                
                st.divider()
        
    except Exception as e:
        st.error(f"❌ Email getirme hatası: {str(e)}")
        st.info("💡 Gmail bağlantınızı kontrol edin")

def display_email_reply_interface(gmail_client, task, db):
    """Görevden email yanıtlama arayüzü"""
    if not task.email_id:
        st.warning("📧 Bu görev bir email'den oluşturulmamış")
        return
    
    st.subheader("✉️ Email Yanıtla")
    
    col1, col2 = st.columns([3, 1])
    
    with col1:
        st.info(f"📧 **Konu:** {task.email_subject}")
        st.info(f"👤 **Gönderen:** {task.email_from}")
        st.info(f"🆔 **Email ID:** {task.email_id}")
    
    with col2:
        if st.button("📧 Gmail'de Aç", use_container_width=True):
            gmail_url = f"https://mail.google.com/mail/u/0/#inbox/{task.email_id}"
            st.markdown(f'<a href="{gmail_url}" target="_blank">Gmail\'de Aç</a>', unsafe_allow_html=True)
            st.success("✅ Yeni sekmede Gmail açılıyor...")
    
    # Yanıt formu
    with st.form("email_reply"):
        st.markdown("### 💬 Yanıtınız")
        
        reply_subject = st.text_input(
            "Konu",
            value=f"Re: {task.email_subject}",
            disabled=True
        )
        
        reply_body = st.text_area(
            "Mesaj",
            placeholder="Yanıtınızı buraya yazın...",
            height=200
        )
        
        col1, col2 = st.columns(2)
        with col1:
            cc = st.text_input("CC (opsiyonel)", placeholder="email1@example.com, email2@example.com")
        with col2:
            bcc = st.text_input("BCC (opsiyonel)", placeholder="email3@example.com")
        
        if st.form_submit_button("📤 Gönder", type="primary"):
            if reply_body:
                try:
                    # Gmail API ile yanıt gönder
                    # Not: Bu özellik Gmail API'sinde message.send yetkisi gerektirir
                    st.warning("⚠️ Email gönderme özelliği henüz aktif değil")
                    st.info("💡 Şimdilik 'Gmail'de Aç' butonunu kullanarak manuel yanıt verebilirsiniz")
                    
                    # Görev notuna yanıt bilgisini ekle
                    note_content = f"Email yanıtı hazırlandı:\n\nKonu: {reply_subject}\n\nMesaj:\n{reply_body}"
                    db.add_note(task.id, note_content, note_type='general', created_by='User')
                    
                    st.success("✅ Yanıt bilgisi görev notlarına eklendi!")
                except Exception as e:
                    st.error(f"❌ Hata: {str(e)}")
            else:
                st.error("❌ Mesaj içeriği gerekli!")

# ============= HATIRLATICILAR =============

def display_reminder_manager(db, task_id=None):
    """Hatırlatıcı yönetimi"""
    st.subheader("🔔 Hatırlatıcılar")
    
    if task_id:
        # Belirli bir görev için hatırlatıcılar
        st.markdown(f"**Görev #{task_id} için hatırlatıcılar**")
        
        # Yeni hatırlatıcı ekle
        with st.form(f"add_reminder_{task_id}"):
            col1, col2 = st.columns(2)
            
            with col1:
                reminder_date = st.date_input("📅 Tarih", value=datetime.now().date())
                reminder_time = st.time_input("⏰ Saat", value=datetime.now().time())
            
            with col2:
                reminder_type = st.selectbox(
                    "📬 Bildirim Tipi",
                    ['email', 'desktop', 'both'],
                    format_func=lambda x: {'email': '📧 Email', 'desktop': '🖥️ Desktop', 'both': '📧🖥️ Her İkisi'}[x]
                )
            
            message = st.text_area(
                "💬 Hatırlatıcı Mesajı (opsiyonel)",
                placeholder="Özel bir mesaj ekleyebilirsiniz..."
            )
            
            if st.form_submit_button("➕ Hatırlatıcı Ekle"):
                reminder_datetime = datetime.combine(reminder_date, reminder_time)
                
                if reminder_datetime > datetime.now():
                    db.add_reminder(
                        task_id=task_id,
                        reminder_time=reminder_datetime,
                        reminder_type=reminder_type,
                        message=message
                    )
                    st.success("✅ Hatırlatıcı eklendi!")
                    st.rerun()
                else:
                    st.error("❌ Hatırlatıcı zamanı gelecekte olmalı!")
    
    # Tüm bekleyen hatırlatıcılar
    st.divider()
    st.markdown("### 📋 Bekleyen Hatırlatıcılar")
    
    pending_reminders = db.get_pending_reminders_new()
    
    if pending_reminders:
        for reminder in pending_reminders:
            task = db.get_task_by_id(reminder.task_id)
            
            col1, col2, col3 = st.columns([3, 2, 1])
            
            with col1:
                if task:
                    st.markdown(f"**{task.title}**")
                else:
                    st.markdown(f"**Görev #{reminder.task_id}**")
                
                if reminder.message:
                    st.caption(reminder.message)
            
            with col2:
                time_diff = reminder.reminder_time - utcnow()
                hours = int(time_diff.total_seconds() // 3600)
                minutes = int((time_diff.total_seconds() % 3600) // 60)
                
                if hours > 24:
                    days = hours // 24
                    st.caption(f"⏰ {days} gün {hours % 24} saat sonra")
                elif hours > 0:
                    st.caption(f"⏰ {hours} saat {minutes} dakika sonra")
                else:
                    st.caption(f"⏰ {minutes} dakika sonra")
                
                st.caption(f"📬 {reminder.reminder_type}")
            
            with col3:
                if st.button("✅", key=f"mark_sent_{reminder.id}"):
                    db.mark_reminder_sent(reminder.id)
                    st.success("✅ İşaretlendi!")
                    st.rerun()
    else:
        st.info("📭 Bekleyen hatırlatıcı yok")
    
    # Hatırlatıcı işleme bilgisi
    st.divider()
    st.info("💡 **Hatırlatıcılar nasıl çalışır?**")
    st.caption("• Hatırlatıcılar zamanı geldiğinde otomatik olarak gönderilir")
    st.caption("• Email hatırlatıcıları belirlediğiniz adrese gönderilir")
    st.caption("• Desktop bildirimleri tarayıcı üzerinden gösterilir")

# ============= GÖREV ZAMANLAMA =============

def display_task_scheduler(db, task_id):
    """Görev zamanlama ve hatırlatıcı ayarları"""
    task = db.get_task_by_id(task_id)
    
    if not task:
        st.error("❌ Görev bulunamadı")
        return
    
    st.subheader("⏰ Görev Zamanlaması")
    
    with st.form(f"schedule_task_{task_id}"):
        col1, col2 = st.columns(2)
        
        with col1:
            st.markdown("#### 📅 Başlangıç")
            start_date = st.date_input(
                "Tarih",
                value=task.start_date.date() if task.start_date else datetime.now().date()
            )
            start_time = st.time_input(
                "Saat",
                value=task.start_date.time() if task.start_date else datetime.now().time()
            )
        
        with col2:
            st.markdown("#### 📅 Bitiş")
            due_date = st.date_input(
                "Tarih",
                value=task.due_date.date() if task.due_date else (datetime.now() + timedelta(days=1)).date()
            )
            due_time = st.time_input(
                "Saat",
                value=task.due_date.time() if task.due_date else datetime.now().time()
            )
        
        st.markdown("#### 🔔 Hatırlatıcılar")
        
        col1, col2 = st.columns(2)
        
        with col1:
            remind_before_minutes = st.selectbox(
                "Ne kadar önce hatırlat?",
                [0, 5, 10, 15, 30, 60, 120, 1440],  # 1440 = 1 gün
                format_func=lambda x: {
                    0: 'Hatırlatma',
                    5: '5 dakika önce',
                    10: '10 dakika önce',
                    15: '15 dakika önce',
                    30: '30 dakika önce',
                    60: '1 saat önce',
                    120: '2 saat önce',
                    1440: '1 gün önce'
                }[x]
            )
        
        with col2:
            reminder_type = st.selectbox(
                "Hatırlatma tipi",
                ['none', 'email', 'desktop', 'both'],
                format_func=lambda x: {
                    'none': '❌ Hatırlatma yok',
                    'email': '📧 Email',
                    'desktop': '🖥️ Desktop',
                    'both': '📧🖥️ Her ikisi'
                }[x]
            )
        
        if st.form_submit_button("💾 Zamanlamayı Kaydet", type="primary"):
            start_datetime = datetime.combine(start_date, start_time)
            due_datetime = datetime.combine(due_date, due_time)
            
            # Görev tarihlerini güncelle
            db.update_task(
                task_id,
                start_date=start_datetime,
                due_date=due_datetime,
                changed_by='User'
            )
            
            # Hatırlatıcı ekle
            if reminder_type != 'none' and remind_before_minutes > 0:
                reminder_time = due_datetime - timedelta(minutes=remind_before_minutes)
                db.add_reminder(
                    task_id=task_id,
                    reminder_time=reminder_time,
                    reminder_type=reminder_type,
                    message=f"'{task.title}' görevi için hatırlatma"
                )
            
            st.success("✅ Zamanlama kaydedildi!")
            st.rerun()
