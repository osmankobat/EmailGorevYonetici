from sqlalchemy import create_engine, Column, Integer, String, DateTime, Boolean, Text, Float, JSON, ForeignKey
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship
from sqlalchemy import func
from datetime import datetime, timezone
import os
import json

Base = declarative_base()

# Helper function for timezone-aware datetime
def utcnow():
    """Return timezone-aware UTC datetime"""
    return datetime.now(timezone.utc)

class Task(Base):
    __tablename__ = 'tasks'
    
    id = Column(Integer, primary_key=True)
    title = Column(String(500), nullable=False)
    description = Column(Text)
    email_subject = Column(String(500))
    email_from = Column(String(200))
    email_id = Column(String(200), unique=True)
    due_date = Column(DateTime)
    priority = Column(String(20), default='medium')  # low, medium, high
    status = Column(String(20), default='pending')  # pending, in_progress, completed
    created_at = Column(DateTime, default=lambda: utcnow())
    completed_at = Column(DateTime)
    reminder_sent = Column(Boolean, default=False)
    
    # Yeni alanlar - Gelişmiş özellikler
    category = Column(String(50), default='general')  # invoice, test, meeting, development, review, urgent
    confidence = Column(Float, default=0.5)  # AI güven skoru (0-1)
    estimated_hours = Column(Float, default=0)  # Tahmini tamamlanma süresi
    complexity = Column(String(20), default='unknown')  # low, medium, high, unknown
    tags = Column(Text)  # JSON string olarak saklanacak
    action_items = Column(Text)  # JSON string olarak alt görevler
    github_issue_number = Column(Integer)  # GitHub issue numarası
    github_issue_url = Column(String(500))  # GitHub issue URL'i
    
    # YENİ: İlerleme ve Proje Yönetimi Alanları
    progress = Column(Integer, default=0)  # İlerleme yüzdesi (0-100)
    actual_hours = Column(Float, default=0)  # Gerçek harcanan süre
    start_date = Column(DateTime)  # Başlangıç tarihi
    # Sıralama indeksi - To-Do kuyruğu
    order_index = Column(Integer, default=0)
    last_updated = Column(DateTime, default=lambda: utcnow())  # Son güncelleme
    version = Column(Integer, default=1)  # Versiyon numarası
    assignee = Column(String(200))  # Atanan kişi
    project_name = Column(String(200))  # Proje adı
    milestone = Column(String(200))  # Milestone/Sprint
    blocked = Column(Boolean, default=False)  # Engellenmiş mi?
    blocker_reason = Column(Text)  # Engelleme sebebi
    
    # İlişkiler
    notes = relationship("TaskNote", back_populates="task", cascade="all, delete-orphan")
    attachments = relationship("TaskAttachment", back_populates="task", cascade="all, delete-orphan")
    history = relationship("TaskHistory", back_populates="task", cascade="all, delete-orphan")
    
    def __repr__(self):
        return f"<Task(id={self.id}, title='{self.title}', status='{self.status}', progress={self.progress}%)>"
    
    def get_tags(self):
        """Etiketleri liste olarak döndür"""
        if self.tags:
            try:
                return json.loads(self.tags)
            except:
                return []
        return []
    
    def set_tags(self, tags_list):
        """Etiketleri JSON olarak kaydet"""
        self.tags = json.dumps(tags_list) if tags_list else None
    
    def get_action_items(self):
        """Alt görevleri liste olarak döndür"""
        if self.action_items:
            try:
                return json.loads(self.action_items)
            except:
                return []
        return []
    
    def set_action_items(self, items_list):
        """Alt görevleri JSON olarak kaydet"""
        self.action_items = json.dumps(items_list) if items_list else None
    
    def update_progress(self):
        """Alt görevlere göre ilerleme yüzdesini güncelle"""
        action_items = self.get_action_items()
        if not action_items:
            return self.progress
        
        completed = sum(1 for item in action_items if item.get('completed', False))
        self.progress = int((completed / len(action_items)) * 100)
        return self.progress

class TaskNote(Base):
    """Görev notları"""
    __tablename__ = 'task_notes'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    created_by = Column(String(200))  # Not ekleyen kişi
    note_type = Column(String(50), default='general')  # general, update, blocker, solution
    
    # İlişki
    task = relationship("Task", back_populates="notes")
    
    def __repr__(self):
        return f"<TaskNote(id={self.id}, task_id={self.task_id}, type='{self.note_type}')>"

class TaskAttachment(Base):
    """Görev dosya ekleri"""
    __tablename__ = 'task_attachments'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=False)
    filename = Column(String(500), nullable=False)
    file_path = Column(String(1000), nullable=False)  # Dosya yolu
    file_size = Column(Integer)  # Byte cinsinden
    file_type = Column(String(100))  # MIME type
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    uploaded_by = Column(String(200))
    description = Column(Text)
    
    # İlişki
    task = relationship("Task", back_populates="attachments")
    
    def __repr__(self):
        return f"<TaskAttachment(id={self.id}, filename='{self.filename}')>"
    
    def get_size_readable(self):
        """Dosya boyutunu okunabilir formatta döndür"""
        if not self.file_size:
            return "0 B"
        
        size = self.file_size
        for unit in ['B', 'KB', 'MB', 'GB']:
            if size < 1024.0:
                return f"{size:.1f} {unit}"
            size /= 1024.0
        return f"{size:.1f} TB"

class TaskHistory(Base):
    """Görev değişiklik geçmişi (versiyon kontrolü)"""
    __tablename__ = 'task_history'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=False)
    version = Column(Integer, nullable=False)
    changed_at = Column(DateTime, default=datetime.utcnow)
    changed_by = Column(String(200))
    change_type = Column(String(50))  # created, updated, status_changed, etc.
    field_name = Column(String(100))  # Değişen alan
    old_value = Column(Text)  # Eski değer
    new_value = Column(Text)  # Yeni değer
    change_description = Column(Text)  # Değişiklik açıklaması
    
    # İlişki
    task = relationship("Task", back_populates="history")
    
    def __repr__(self):
        return f"<TaskHistory(id={self.id}, task_id={self.task_id}, version={self.version})>"

class User(Base):
    """Kullanıcılar"""
    __tablename__ = 'users'

    id = Column(Integer, primary_key=True)
    username = Column(String(50), unique=True, nullable=False)
    email = Column(String(120), unique=True, nullable=False)
    password_hash = Column(String(256), nullable=False)
    role = Column(String(20), default='user')  # admin, manager, user, viewer
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: utcnow())
    last_login = Column(DateTime)
    
    # Google OAuth Credentials
    google_credentials = Column(Text)  # JSON string olarak saklanan credentials
    is_google_connected = Column(Boolean, default=False)
    
    # Google Chat Webhook (Kullanıcıya özel)
    google_chat_webhook = Column(String(500))

    def __repr__(self):
        return f"<User(username='{self.username}', role='{self.role}')>"

class TaskTemplate(Base):
    """Görev şablonları"""
    __tablename__ = 'task_templates'
    
    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False)
    description = Column(Text)
    category = Column(String(50))
    priority = Column(String(20), default='medium')
    estimated_hours = Column(Float, default=0)
    default_tags = Column(Text)  # JSON array
    default_checklist = Column(Text)  # JSON array
    created_at = Column(DateTime, default=datetime.utcnow)
    created_by = Column(String(200))
    is_public = Column(Boolean, default=True)  # Herkes kullanabilir mi?
    use_count = Column(Integer, default=0)  # Kaç kez kullanıldı
    
    def __repr__(self):
        return f"<TaskTemplate(id={self.id}, name='{self.name}')>"
    
    def get_tags(self):
        if self.default_tags:
            try:
                return json.loads(self.default_tags)
            except:
                return []
        return []
    
    def get_checklist(self):
        if self.default_checklist:
            try:
                return json.loads(self.default_checklist)
            except:
                return []
        return []

class SubTask(Base):
    """Alt görevler (nested subtasks desteği ile)"""
    __tablename__ = 'subtasks'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=False)
    parent_subtask_id = Column(Integer, ForeignKey('subtasks.id'))  # Nested için
    title = Column(String(500), nullable=False)
    description = Column(Text)
    completed = Column(Boolean, default=False)
    completed_at = Column(DateTime)
    order_index = Column(Integer, default=0)  # Sıralama
    created_at = Column(DateTime, default=datetime.utcnow)
    estimated_minutes = Column(Integer, default=0)
    actual_minutes = Column(Integer, default=0)
    
    # İlişkiler
    children = relationship("SubTask", backref="parent", remote_side=[id])
    
    def __repr__(self):
        return f"<SubTask(id={self.id}, title='{self.title}', completed={self.completed})>"

class TimeEntry(Base):
    """Zaman takibi girişleri"""
    __tablename__ = 'time_entries'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=False)
    start_time = Column(DateTime, nullable=False)
    end_time = Column(DateTime)
    duration_minutes = Column(Integer, default=0)  # Toplam dakika
    description = Column(Text)
    user = Column(String(200))
    is_running = Column(Boolean, default=False)  # Şu an çalışıyor mu?
    created_at = Column(DateTime, default=datetime.utcnow)
    
    def __repr__(self):
        return f"<TimeEntry(id={self.id}, task_id={self.task_id}, duration={self.duration_minutes}m)>"
    
    def get_duration_readable(self):
        """Süreyi okunabilir formatta döndür"""
        if not self.duration_minutes:
            return "0m"
        
        hours = self.duration_minutes // 60
        minutes = self.duration_minutes % 60
        
        if hours > 0:
            return f"{hours}s {minutes}d"
        return f"{minutes}d"

class RecurringTask(Base):
    """Tekrarlayan görevler"""
    __tablename__ = 'recurring_tasks'
    
    id = Column(Integer, primary_key=True)
    template_task_id = Column(Integer, ForeignKey('tasks.id'))  # Şablon görev
    title = Column(String(500), nullable=False)
    description = Column(Text)
    recurrence_type = Column(String(50), nullable=False)  # daily, weekly, monthly, custom
    recurrence_interval = Column(Integer, default=1)  # Her X günde/haftada
    recurrence_days = Column(String(50))  # Haftanın günleri (JSON array)
    start_date = Column(DateTime, nullable=False)
    end_date = Column(DateTime)  # Bitiş tarihi (opsiyonel)
    last_created = Column(DateTime)  # Son oluşturulan görev tarihi
    next_due = Column(DateTime)  # Bir sonraki görev tarihi
    is_active = Column(Boolean, default=True)
    category = Column(String(50))
    priority = Column(String(20), default='medium')
    estimated_hours = Column(Float, default=0)
    assignee = Column(String(200))
    created_at = Column(DateTime, default=datetime.utcnow)
    created_by = Column(String(200))
    
    def __repr__(self):
        return f"<RecurringTask(id={self.id}, title='{self.title}', type='{self.recurrence_type}')>"
    
    def get_recurrence_days(self):
        """Tekrar günlerini liste olarak döndür"""
        if self.recurrence_days:
            try:
                return json.loads(self.recurrence_days)
            except:
                return []
        return []

class TaskReminder(Base):
    """Görev hatırlatıcıları"""
    __tablename__ = 'task_reminders'
    
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=False)
    reminder_time = Column(DateTime, nullable=False)
    reminder_type = Column(String(50), default='email')  # email, desktop, both
    message = Column(Text)
    sent = Column(Boolean, default=False)
    sent_at = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    def __repr__(self):
        return f"<TaskReminder(id={self.id}, task_id={self.task_id}, sent={self.sent})>"

class Blocklist(Base):
    """Google Chat sender blocklist"""
    __tablename__ = 'blocklist'
    
    id = Column(Integer, primary_key=True)
    sender_id = Column(String(200), nullable=False, unique=True)  # Google Chat sender ID
    sender_name = Column(String(200))  # Display name for reference
    reason = Column(Text)  # Why this sender is blocked
    blocked_by = Column(String(200), default='System')  # Who blocked this sender
    created_at = Column(DateTime, default=lambda: utcnow())
    
    def __repr__(self):
        return f"<Blocklist(id={self.id}, sender_id='{self.sender_id}', reason='{self.reason}')>"

class BlocklistAttempt(Base):
    """Log of blocked sender attempts to post to Google Chat (audit trail)."""
    __tablename__ = 'blocklist_attempts'

    id = Column(Integer, primary_key=True)
    sender_id = Column(String(200), nullable=False)
    sender_name = Column(String(200))
    payload_summary = Column(Text)  # short summary or snippet of payload
    full_payload = Column(Text)  # optional: store full raw payload when enabled
    webhook_space = Column(String(200))
    processed = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: utcnow())

    def __repr__(self):
        return f"<BlocklistAttempt(id={self.id}, sender_id='{self.sender_id}', created_at='{self.created_at}')>"

class EmailSync(Base):
    __tablename__ = 'email_sync'
    
    id = Column(Integer, primary_key=True)
    last_sync = Column(DateTime, default=datetime.utcnow)
    emails_processed = Column(Integer, default=0)
    
    def __repr__(self):
        return f"<EmailSync(last_sync='{self.last_sync}')>"

class GoogleChatEvent(Base):
    """Google Chat'ten gelen webhook olayları"""
    __tablename__ = 'google_chat_events'
    
    id = Column(Integer, primary_key=True)
    event_time = Column(DateTime, default=lambda: utcnow())
    event_type = Column(String(50))  # MESSAGE, ADDED_TO_SPACE vs.
    space_name = Column(String(200))
    sender_name = Column(String(200))
    sender_email = Column(String(200))
    message_text = Column(Text)
    raw_json = Column(Text)  # Orijinal JSON payload
    processed = Column(Boolean, default=False)  # AI tarafından işlendi mi?
    
    def __repr__(self):
        return f"<GoogleChatEvent(id={self.id}, sender='{self.sender_name}', type='{self.event_type}')>"

class DatabaseManager:
    def __init__(self, db_url=None):
        if db_url is None:
            # Use absolute path for database
            import pathlib
            db_dir = pathlib.Path(__file__).parent.parent / 'data'
            db_dir.mkdir(exist_ok=True)
            db_path = db_dir / 'tasks.db'
            db_url = f'sqlite:///{db_path}'
        
        self.engine = create_engine(db_url, echo=False)
        Base.metadata.create_all(self.engine)
        # Ensure any new columns for blocklist_attempts exist (safe migration for SQLite)
        try:
            self._ensure_blocklist_attempts_columns()
        except Exception:
            pass
        # Ensure user-related optional columns exist (safe migration for SQLite)
        try:
            self._ensure_users_columns()
        except Exception:
            pass
        Session = sessionmaker(bind=self.engine)
        self.session = Session()

    def _safe_commit(self):
        """Güvenli commit işlemi - Hata durumunda rollback yapar"""
        try:
            self.session.commit()
            return True
        except Exception as e:
            self.session.rollback()
            print(f"❌ Database Commit Error (Rolled Back): {str(e)}")
            # Hata devam ederse session'ı temizle
            try:
                self.session.close()
                Session = sessionmaker(bind=self.engine)
                self.session = Session()
            except:
                pass
            raise e

    # ============= USER MANAGEMENT =============

    def create_user(self, username, email, password, role='user'):
        """Yeni kullanıcı oluştur"""
        from utils.auth import AuthManager
        try:
            password_hash = AuthManager.hash_password(password)
            user = User(
                username=username,
                email=email,
                password_hash=password_hash,
                role=role
            )
            self.session.add(user)
            self._safe_commit()
            return user
        except Exception as e:
            print(f"❌ Kullanıcı oluşturma hatası: {str(e)}")
            return None

    def get_user(self, username):
        """Kullanıcıyı getir"""
        try:
            return self.session.query(User).filter(User.username == username).first()
        except Exception:
            self.session.rollback()
            return self.session.query(User).filter(User.username == username).first()

    def verify_user(self, username, password):
        """Kullanıcı girişini doğrula"""
        from utils.auth import AuthManager
        try:
            # Önceki hatalardan temizle
            if self.session.is_active:
                self.session.rollback()
                
            user = self.get_user(username)
            if user and AuthManager.verify_password(password, user.password_hash):
                user.last_login = utcnow()
                self._safe_commit()
                return user
        except Exception as e:
            self.session.rollback()
            print(f"Login Error: {e}")
        return None
    
    def get_all_users(self):
        """Tüm kullanıcıları getir"""
        try:
            return self.session.query(User).all()
        except Exception:
            return []

    def save_user_google_creds(self, username, credentials_json):
        """Kullanıcının Google kimlik bilgilerini kaydet"""
        user = self.get_user(username)
        if user:
            user.google_credentials = credentials_json
            user.is_google_connected = True
            self._safe_commit()
            return True
        return False

    def get_user_google_creds(self, username):
        """Kullanıcının Google kimlik bilgilerini getir"""
        user = self.get_user(username)
        if user and user.google_credentials:
            return user.google_credentials
        return None

    def disconnect_user_google(self, username):
        """Kullanıcının Google bağlantısını kopar"""
        user = self.get_user(username)
        if user:
            user.google_credentials = None
            user.is_google_connected = False
            self._safe_commit()
            return True
        return False

    def save_user_chat_webhook(self, username, webhook_url):
        """Kullanıcının Google Chat Webhook URL'sini kaydet"""
        user = self.get_user(username)
        if user:
            user.google_chat_webhook = webhook_url
            self._safe_commit()
            return True
        return False

    def get_user_chat_webhook(self, username):
        """Kullanıcının Google Chat Webhook URL'sini getir"""
        user = self.get_user(username)
        if user:
            return user.google_chat_webhook
        return None

    def add_task(self, task_data):
        """Veritabanına yeni görev ekle - geliştirilmiş"""
        try:
            # Email ID varsa, zaten var mı kontrol et
            email_id = task_data.get('email_id')
            if email_id:
                existing_task = self.session.query(Task).filter(
                    Task.email_id == email_id
                ).first()
                
                if existing_task:
                    # Zaten var, yeni görev ekleme
                    print(f"⚠️ Görev zaten var (email_id: {email_id}): {existing_task.title}")
                    return existing_task
            
            # Etiket ve alt görevleri işle
            tags = task_data.pop('tags', [])
            action_items = task_data.pop('action_items', [])
            
            # Oluşturan kişiyi al
            created_by = task_data.pop('created_by', 'System')

            # Temiz task_data: sadece Task modelinde tanımlı sütunları geç
            allowed_cols = {c.name for c in Task.__table__.columns}
            clean_data = {k: v for k, v in task_data.items() if k in allowed_cols}

            task = Task(**clean_data)
            
            # Etiketleri ve alt görevleri ayarla
            if tags:
                task.set_tags(tags)
            if action_items:
                task.set_action_items(action_items)
            
            self.session.add(task)
            self._safe_commit()
            
            # İlk oluşturma geçmişi ekle
            self.add_history(task.id, 'created', 'Görev oluşturuldu', changed_by=created_by)
            
            # Google Chat bildirimi gönder (Kullanıcıya özel veya global)
            try:
                from utils.google_chat import load_webhook_config, send_chat_message
                webhook_to_use = None
                
                # 1. Kullanıcıya özel webhook var mı?
                user = self.get_user(created_by)
                if user and user.google_chat_webhook:
                    webhook_to_use = user.google_chat_webhook
                
                # 2. Yoksa global webhook var mı?
                if not webhook_to_use:
                    cfg = load_webhook_config()
                    webhook_to_use = cfg.get('webhook_url')
                
                if webhook_to_use:
                    try:
                        send_chat_message(webhook_to_use, f"Yeni görev oluşturuldu: {task.title} (ID: {task.id})")
                    except Exception:
                        pass
            except Exception:
                # utils.google_chat yoksa veya hata olursa sessizce geç
                pass

            return task
            
        except Exception as e:
            # Hata durumunda rollback yap
            self.session.rollback()
            print(f"❌ Görev ekleme hatası: {str(e)}")
            raise
    
    def add_note(self, task_id, content, note_type='general', created_by='System'):
        """Göreve not ekle"""
        note = TaskNote(
            task_id=task_id,
            content=content,
            note_type=note_type,
            created_by=created_by
        )
        self.session.add(note)
        self._safe_commit()
        
        # Geçmişe kaydet
        self.add_history(task_id, 'note_added', f'{note_type} notu eklendi')
        
        return note
    
    def get_notes(self, task_id):
        """Görev notlarını getir"""
        return self.session.query(TaskNote).filter(
            TaskNote.task_id == task_id
        ).order_by(TaskNote.created_at.desc()).all()
    
    def add_attachment(self, task_id, filename, file_path, file_size=None, 
                      file_type=None, uploaded_by='System', description=None):
        """Göreve dosya ekle"""
        attachment = TaskAttachment(
            task_id=task_id,
            filename=filename,
            file_path=file_path,
            file_size=file_size,
            file_type=file_type,
            uploaded_by=uploaded_by,
            description=description
        )
        self.session.add(attachment)
        self._safe_commit()
        
        # Geçmişe kaydet
        self.add_history(task_id, 'attachment_added', f'Dosya eklendi: {filename}')
        
        return attachment
    
    def get_attachments(self, task_id):
        """Görev dosyalarını getir"""
        return self.session.query(TaskAttachment).filter(
            TaskAttachment.task_id == task_id
        ).order_by(TaskAttachment.uploaded_at.desc()).all()
    
    def delete_attachment(self, attachment_id):
        """Dosyayı sil"""
        attachment = self.session.query(TaskAttachment).filter(
            TaskAttachment.id == attachment_id
        ).first()
        
        if attachment:
            task_id = attachment.task_id
            filename = attachment.filename
            
            # Fiziksel dosyayı sil
            import pathlib
            file_path = pathlib.Path(attachment.file_path)
            if file_path.exists():
                try:
                    file_path.unlink()
                except:
                    pass
            
            self.session.delete(attachment)
            self._safe_commit()
            
            # Geçmişe kaydet
            self.add_history(task_id, 'attachment_deleted', f'Dosya silindi: {filename}')
            
            return True
        return False
    
    def add_history(self, task_id, change_type, change_description, 
                   field_name=None, old_value=None, new_value=None, changed_by='System'):
        """Görev geçmişi ekle"""
        task = self.get_task_by_id(task_id)
        if not task:
            return None
        
        history = TaskHistory(
            task_id=task_id,
            version=task.version,
            change_type=change_type,
            change_description=change_description,
            field_name=field_name,
            old_value=str(old_value) if old_value else None,
            new_value=str(new_value) if new_value else None,
            changed_by=changed_by
        )
        self.session.add(history)
        self._safe_commit()
        return history
    
    def get_history(self, task_id, limit=50):
        """Görev geçmişini getir"""
        return self.session.query(TaskHistory).filter(
            TaskHistory.task_id == task_id
        ).order_by(TaskHistory.changed_at.desc()).limit(limit).all()
    
    def update_task(self, task_id, changed_by='System', **kwargs):
        """Görev güncelle - geliştirilmiş versiyon kontrolü ile"""
        task = self.get_task_by_id(task_id)
        if not task:
            return None
        
        # Değişiklikleri kaydet
        for key, value in kwargs.items():
            if hasattr(task, key):
                old_value = getattr(task, key)
                
                # Değer gerçekten değiştiyse
                if old_value != value:
                    setattr(task, key, value)
                    
                    # Geçmişe kaydet
                    self.add_history(
                        task_id=task_id,
                        change_type='field_updated',
                        change_description=f'{key} güncellendi',
                        field_name=key,
                        old_value=old_value,
                        new_value=value,
                        changed_by=changed_by
                    )
        
        # Özel durumlar
        if kwargs.get('status') == 'completed' and not task.completed_at:
            task.completed_at = utcnow()
            task.progress = 100
        
        if kwargs.get('status') == 'in_progress' and not task.start_date:
            task.start_date = utcnow()
        
        # Son güncelleme zamanını ve versiyonu artır
        task.last_updated = utcnow()
        task.version += 1
        
        self._safe_commit()
        return task
    
    def update_progress(self, task_id, progress, changed_by='System'):
        """İlerleme durumunu güncelle"""
        task = self.get_task_by_id(task_id)
        if not task:
            return None
        
        old_progress = task.progress
        task.progress = min(max(progress, 0), 100)  # 0-100 arası
        task.last_updated = utcnow()
        
        # %100'e ulaştıysa otomatik tamamla
        if task.progress == 100 and task.status != 'completed':
            task.status = 'completed'
            task.completed_at = utcnow()
        
        self._safe_commit()
        
        # Geçmişe kaydet
        self.add_history(
            task_id=task_id,
            change_type='progress_updated',
            change_description=f'İlerleme %{old_progress} → %{task.progress}',
            field_name='progress',
            old_value=old_progress,
            new_value=task.progress,
            changed_by=changed_by
        )
        
        return task
    
    def get_all_tasks(self, status=None):
        """Get all tasks, optionally filtered by status"""
        try:
            query = self.session.query(Task)
            if status:
                query = query.filter(Task.status == status)
            return query.order_by(Task.created_at.desc()).all()
        except Exception as e:
            # Session rollback yap ve tekrar dene
            self.session.rollback()
            try:
                query = self.session.query(Task)
                if status:
                    query = query.filter(Task.status == status)
                return query.order_by(Task.created_at.desc()).all()
            except:
                print(f"❌ Görevler getirme hatası: {str(e)}")
                return []
    
    def get_task_by_id(self, task_id):
        """Get a specific task by ID"""
        return self.session.query(Task).filter(Task.id == task_id).first()

    def get_task(self, task_id):
        """Backwards-compatible alias for get_task_by_id"""
        return self.get_task_by_id(task_id)

    # Backwards-compatible alias used by some components (pomodoro_timer)
    def get_task(self, task_id):
        """Alias for get_task_by_id for backwards compatibility."""
        return self.get_task_by_id(task_id)
    
    def update_task(self, task_id, **kwargs):
        """Update task fields"""
        task = self.get_task_by_id(task_id)
        if task:
            for key, value in kwargs.items():
                setattr(task, key, value)
            if kwargs.get('status') == 'completed' and not task.completed_at:
                task.completed_at = utcnow()
            self._safe_commit()
        return task
    
    def delete_task(self, task_id, changed_by='System'):
        """Görev sil - geçmişe kaydet"""
        task = self.get_task_by_id(task_id)
        if task:
            task_title = task.title
            
            # Silme işlemini geçmişe kaydet (task silinmeden önce)
            self.add_history(
                task_id=task_id,
                change_type='deleted',
                change_description=f'Görev silindi: {task_title}',
                changed_by=changed_by
            )
            
            self.session.delete(task)
            self._safe_commit()
            return True
        return False
    
    def get_tasks_by_project(self, project_name):
        """Projeye göre görevleri getir"""
        return self.session.query(Task).filter(
            Task.project_name == project_name
        ).order_by(Task.created_at.desc()).all()
    
    def get_tasks_by_assignee(self, assignee):
        """Atanan kişiye göre görevleri getir"""
        return self.session.query(Task).filter(
            Task.assignee == assignee
        ).order_by(Task.due_date).all()
    
    def get_blocked_tasks(self):
        """Engellenmiş görevleri getir"""
        return self.session.query(Task).filter(
            Task.blocked == True
        ).all()
    
    def get_task_statistics(self):
        """Gelişmiş görev istatistikleri"""
        all_tasks = self.get_all_tasks()
        
        stats = {
            'total': len(all_tasks),
            'by_status': {},
            'by_priority': {},
            'by_category': {},
            'by_project': {},
            'total_estimated_hours': 0,
            'total_actual_hours': 0,
            'avg_progress': 0,
            'overdue': 0,
            'blocked': 0
        }
        
        now = utcnow()
        total_progress = 0
        
        for task in all_tasks:
            # Durum
            stats['by_status'][task.status] = stats['by_status'].get(task.status, 0) + 1
            
            # Öncelik
            stats['by_priority'][task.priority] = stats['by_priority'].get(task.priority, 0) + 1
            
            # Kategori
            stats['by_category'][task.category] = stats['by_category'].get(task.category, 0) + 1
            
            # Proje
            if task.project_name:
                stats['by_project'][task.project_name] = stats['by_project'].get(task.project_name, 0) + 1
            
            # Süreler
            stats['total_estimated_hours'] += task.estimated_hours or 0
            stats['total_actual_hours'] += task.actual_hours or 0
            
            # İlerleme
            total_progress += task.progress or 0
            
            # Gecikmiş
            if task.due_date:
                # Handle both timezone-naive and timezone-aware datetimes
                try:
                    # If task.due_date is timezone-naive, make it timezone-aware for comparison
                    if task.due_date.tzinfo is None:
                        due_date_aware = task.due_date.replace(tzinfo=timezone.utc)
                    else:
                        due_date_aware = task.due_date
                    
                    if due_date_aware < now and task.status != 'completed':
                        stats['overdue'] += 1
                except (AttributeError, TypeError):
                    # Fallback for any datetime comparison issues
                    try:
                        if task.due_date < now.replace(tzinfo=None) and task.status != 'completed':
                            stats['overdue'] += 1
                    except:
                        pass  # Skip if comparison fails
            
            # Engellenmiş
            if task.blocked:
                stats['blocked'] += 1
        
        # Ortalama ilerleme
        if all_tasks:
            stats['avg_progress'] = total_progress / len(all_tasks)
        
        return stats
    
    def get_pending_reminders(self):
        """Get tasks that need reminders"""
        now = utcnow()
        # Use timezone-naive comparison for database compatibility
        now_naive = now.replace(tzinfo=None)
        return self.session.query(Task).filter(
            Task.status != 'completed',
            Task.due_date <= now_naive,
            Task.reminder_sent == False
        ).all()
    
    def update_sync_info(self, emails_count):
        """Update email sync information"""
        try:
            sync = self.session.query(EmailSync).first()
            if not sync:
                sync = EmailSync(emails_processed=emails_count)
                self.session.add(sync)
            else:
                sync.last_sync = utcnow()
                sync.emails_processed += emails_count
            self._safe_commit()
            return sync
        except Exception as e:
            # Hata durumunda rollback
            self.session.rollback()
            print(f"⚠️ Sync info güncelleme hatası: {str(e)}")
            return None
    
    def get_last_sync(self):
        """Get last sync information"""
        try:
            return self.session.query(EmailSync).first()
        except Exception as e:
            # Session rollback yap ve tekrar dene
            self.session.rollback()
            try:
                return self.session.query(EmailSync).first()
            except:
                return None
    
    # ============= ŞABLON YÖNETİMİ =============
    
    def create_template(self, name, description=None, category=None, priority='medium',
                       estimated_hours=0, tags=None, checklist=None, created_by='System'):
        """Yeni görev şablonu oluştur"""
        template = TaskTemplate(
            name=name,
            description=description,
            category=category,
            priority=priority,
            estimated_hours=estimated_hours,
            created_by=created_by
        )
        
        if tags:
            template.default_tags = json.dumps(tags)
        if checklist:
            template.default_checklist = json.dumps(checklist)
        
        self.session.add(template)
        self._safe_commit()
        return template
    
    def get_templates(self, category=None):
        """Şablonları getir"""
        query = self.session.query(TaskTemplate)
        if category:
            query = query.filter(TaskTemplate.category == category)
        return query.order_by(TaskTemplate.use_count.desc()).all()
    
    def use_template(self, template_id, **override_fields):
        """Şablondan görev oluştur"""
        template = self.session.query(TaskTemplate).filter(
            TaskTemplate.id == template_id
        ).first()
        
        if not template:
            return None
        
        # Şablon kullanım sayısını artır
        template.use_count += 1
        
        # Şablondan görev verisi oluştur
        task_data = {
            'title': override_fields.get('title', template.name),
            'description': override_fields.get('description', template.description),
            'category': override_fields.get('category', template.category),
            'priority': override_fields.get('priority', template.priority),
            'estimated_hours': override_fields.get('estimated_hours', template.estimated_hours),
            'tags': override_fields.get('tags', template.get_tags()),
            'action_items': override_fields.get('action_items', template.get_checklist())
        }
        
        # Override fields ile birleştir
        task_data.update(override_fields)
        
        self._safe_commit()
        return self.add_task(task_data)
    
    def delete_template(self, template_id):
        """Şablon sil"""
        template = self.session.query(TaskTemplate).filter(
            TaskTemplate.id == template_id
        ).first()
        
        if template:
            self.session.delete(template)
            self._safe_commit()
            return True
        return False
    
    # ============= ALT GÖREV YÖNETİMİ =============
    
    def add_subtask(self, task_id, title, description=None, parent_subtask_id=None,
                    estimated_minutes=0, order_index=0):
        """Alt görev ekle"""
        subtask = SubTask(
            task_id=task_id,
            parent_subtask_id=parent_subtask_id,
            title=title,
            description=description,
            estimated_minutes=estimated_minutes,
            order_index=order_index
        )
        self.session.add(subtask)
        self._safe_commit()
        
        # Ana görevin ilerlemesini güncelle
        self._update_task_progress_from_subtasks(task_id)
        
        return subtask
    
    def get_subtasks(self, task_id, parent_subtask_id=None):
        """Alt görevleri getir"""
        query = self.session.query(SubTask).filter(SubTask.task_id == task_id)
        
        if parent_subtask_id:
            query = query.filter(SubTask.parent_subtask_id == parent_subtask_id)
        else:
            query = query.filter(SubTask.parent_subtask_id == None)
        
        return query.order_by(SubTask.order_index, SubTask.created_at).all()
    
    def toggle_subtask(self, subtask_id):
        """Alt görevi tamamla/geri al"""
        subtask = self.session.query(SubTask).filter(SubTask.id == subtask_id).first()
        
        if subtask:
            subtask.completed = not subtask.completed
            if subtask.completed:
                subtask.completed_at = utcnow()
            else:
                subtask.completed_at = None
            
            self._safe_commit()
            
            # Ana görevin ilerlemesini güncelle
            self._update_task_progress_from_subtasks(subtask.task_id)
            
            return subtask
        return None
    
    def delete_subtask(self, subtask_id):
        """Alt görev sil"""
        subtask = self.session.query(SubTask).filter(SubTask.id == subtask_id).first()
        
        if subtask:
            task_id = subtask.task_id
            self.session.delete(subtask)
            self._safe_commit()
            
            # Ana görevin ilerlemesini güncelle
            self._update_task_progress_from_subtasks(task_id)
            
            return True
        return False
    
    def _update_task_progress_from_subtasks(self, task_id):
        """Alt görevlere göre ana görevin ilerlemesini güncelle"""
        subtasks = self.get_subtasks(task_id)
        
        if not subtasks:
            return
        
        completed = sum(1 for st in subtasks if st.completed)
        progress = int((completed / len(subtasks)) * 100)
        
        task = self.get_task_by_id(task_id)
        if task:
            task.progress = progress
            task.last_updated = utcnow()
            
            # Tüm alt görevler tamamlandıysa görevi tamamla
            if progress == 100 and task.status != 'completed':
                task.status = 'completed'
                task.completed_at = utcnow()
            
            self._safe_commit()
    
    # ============= ZAMAN TAKİBİ =============
    
    def start_timer(self, task_id, user='System', description=None):
        """Görev için zamanlayıcı başlat"""
        # Aynı görev için çalışan timer varsa durdur
        running = self.session.query(TimeEntry).filter(
            TimeEntry.task_id == task_id,
            TimeEntry.is_running == True
        ).first()
        
        if running:
            self.stop_timer(running.id)
        
        entry = TimeEntry(
            task_id=task_id,
            start_time=utcnow(),
            user=user,
            description=description,
            is_running=True
        )
        self.session.add(entry)
        self._safe_commit()
        
        # Görev durumunu güncelle
        task = self.get_task_by_id(task_id)
        if task and task.status == 'pending':
            task.status = 'in_progress'
            task.start_date = utcnow()
            self._safe_commit()
        
        return entry
    
    def stop_timer(self, entry_id):
        """Zamanlayıcıyı durdur"""
        entry = self.session.query(TimeEntry).filter(TimeEntry.id == entry_id).first()
        
        if entry and entry.is_running:
            entry.end_time = utcnow()
            entry.is_running = False
            
            # Süreyi hesapla
            duration = entry.end_time - entry.start_time
            entry.duration_minutes = int(duration.total_seconds() / 60)
            
            # Görevin toplam süresini güncelle
            task = self.get_task_by_id(entry.task_id)
            if task:
                task.actual_hours = (task.actual_hours or 0) + (entry.duration_minutes / 60)
                task.last_updated = utcnow()
            
            self._safe_commit()
            return entry
        return None
    
    def get_running_timer(self, task_id=None):
        """Çalışan zamanlayıcıyı getir"""
        query = self.session.query(TimeEntry).filter(TimeEntry.is_running == True)
        
        if task_id:
            query = query.filter(TimeEntry.task_id == task_id)
        
        return query.first()
    
    def get_time_entries(self, task_id):
        """Görevin zaman girişlerini getir"""
        return self.session.query(TimeEntry).filter(
            TimeEntry.task_id == task_id
        ).order_by(TimeEntry.start_time.desc()).all()
    
    def get_total_time_spent(self, task_id):
        """Görevde harcanan toplam süre"""
        entries = self.get_time_entries(task_id)
        total_minutes = sum(e.duration_minutes for e in entries)
        
        hours = total_minutes // 60
        minutes = total_minutes % 60
        
        return {
            'total_minutes': total_minutes,
            'hours': hours,
            'minutes': minutes,
            'formatted': f"{hours}s {minutes}d" if hours > 0 else f"{minutes}d"
        }
    
    # ============= TEKRARLAYAN GÖREVLER =============
    
    def create_recurring_task(self, title, recurrence_type, recurrence_interval=1,
                             start_date=None, end_date=None, recurrence_days=None,
                             description=None, category=None, priority='medium',
                             estimated_hours=0, assignee=None, created_by='System'):
        """Tekrarlayan görev oluştur"""
        if not start_date:
            start_date = utcnow()
        
        recurring = RecurringTask(
            title=title,
            description=description,
            recurrence_type=recurrence_type,
            recurrence_interval=recurrence_interval,
            start_date=start_date,
            end_date=end_date,
            category=category,
            priority=priority,
            estimated_hours=estimated_hours,
            assignee=assignee,
            created_by=created_by
        )
        
        if recurrence_days:
            recurring.recurrence_days = json.dumps(recurrence_days)
        
        # İlk next_due tarihini hesapla
        recurring.next_due = self._calculate_next_due(recurring)
        
        self.session.add(recurring)
        self._safe_commit()
        
        return recurring
    
    def _calculate_next_due(self, recurring_task):
        """Bir sonraki görev tarihini hesapla"""
        from datetime import timedelta
        
        base_date = recurring_task.last_created or recurring_task.start_date
        
        if recurring_task.recurrence_type == 'daily':
            return base_date + timedelta(days=recurring_task.recurrence_interval)
        
        elif recurring_task.recurrence_type == 'weekly':
            return base_date + timedelta(weeks=recurring_task.recurrence_interval)
        
        elif recurring_task.recurrence_type == 'monthly':
            # Basit ay hesabı (30 gün)
            return base_date + timedelta(days=30 * recurring_task.recurrence_interval)
        
        return base_date
    
    def process_recurring_tasks(self):
        """Tekrarlayan görevleri kontrol et ve yeni görevler oluştur"""
        now = utcnow()
        created_count = 0
        
        recurring_tasks = self.session.query(RecurringTask).filter(
            RecurringTask.is_active == True,
            RecurringTask.next_due <= now
        ).all()
        
        for recurring in recurring_tasks:
            # Bitiş tarihi kontrolü
            if recurring.end_date and now > recurring.end_date:
                recurring.is_active = False
                continue
            
            # Yeni görev oluştur
            task_data = {
                'title': recurring.title,
                'description': recurring.description,
                'category': recurring.category,
                'priority': recurring.priority,
                'estimated_hours': recurring.estimated_hours,
                'assignee': recurring.assignee,
                'due_date': recurring.next_due
            }
            
            self.add_task(task_data)
            
            # Recurring bilgilerini güncelle
            recurring.last_created = now
            recurring.next_due = self._calculate_next_due(recurring)
            
            created_count += 1
        
        self._safe_commit()
        return created_count
    
    def get_recurring_tasks(self, active_only=True):
        """Tekrarlayan görevleri listele"""
        query = self.session.query(RecurringTask)
        
        if active_only:
            query = query.filter(RecurringTask.is_active == True)
        
        return query.order_by(RecurringTask.next_due).all()
    
    def delete_recurring_task(self, recurring_id):
        """Tekrarlayan görev sil"""
        recurring = self.session.query(RecurringTask).filter(
            RecurringTask.id == recurring_id
        ).first()
        
        if recurring:
            self.session.delete(recurring)
            self._safe_commit()
            return True
        return False
    
    # ============= HATIRLATICILAR =============
    
    def add_reminder(self, task_id, reminder_time, reminder_type='email', message=None):
        """Görev hatırlatıcısı ekle"""
        reminder = TaskReminder(
            task_id=task_id,
            reminder_time=reminder_time,
            reminder_type=reminder_type,
            message=message
        )
        self.session.add(reminder)
        self._safe_commit()
        return reminder
    
    def get_pending_reminders_new(self):
        """Gönderilmemiş hatırlatıcıları getir"""
        now = utcnow()
        return self.session.query(TaskReminder).filter(
            TaskReminder.sent == False,
            TaskReminder.reminder_time <= now
        ).all()
    
    def mark_reminder_sent(self, reminder_id):
        """Hatırlatıcıyı gönderildi olarak işaretle"""
        reminder = self.session.query(TaskReminder).filter(
            TaskReminder.id == reminder_id
        ).first()
        
        if reminder:
            reminder.sent = True
            reminder.sent_at = utcnow()
            self._safe_commit()
            return True
        return False
    
    def add_manual_task(self, title, description=None, priority='medium', category='manual', created_by='User'):
        """Manuel görev ekle"""
        try:
            # Determine next order index for manual tasks
            try:
                max_index = self.session.query(func.max(Task.order_index)).filter(Task.category == 'manual').scalar()
            except Exception:
                max_index = None

            next_index = (max_index or 0) + 1

            task = Task(
                title=title,
                description=description,
                priority=priority,
                category=category,
                created_at=utcnow(),
                order_index=next_index
            )
            self.session.add(task)
            self._safe_commit()
            # Kaydı oluşturduktan sonra oluşturma geçmişini ekle
            try:
                self.add_history(task.id, 'created', 'Manuel görev oluşturuldu', changed_by=created_by)
            except Exception:
                # Geçmiş ekleme hatası görev oluşturmayı etkilemesin
                pass
            return task
        except Exception as e:
            self.session.rollback()
            print(f"❌ Manuel görev ekleme hatası: {str(e)}")
            raise

    def get_manual_tasks(self):
        """Manuel görevleri getir"""
        try:
            return self.session.query(Task).filter(Task.category == 'manual').order_by(Task.order_index.asc(), Task.created_at.desc()).all()
        except Exception as e:
            self.session.rollback()
            print(f"❌ Manuel görevleri getirme hatası: {str(e)}")
            return []

    def get_next_manual_task(self):
        """Return the next pending manual task by order_index"""
        try:
            return self.session.query(Task).filter(
                Task.category == 'manual',
                Task.status != 'completed'
            ).order_by(Task.order_index.asc(), Task.created_at.asc()).first()
        except Exception as e:
            self.session.rollback()
            return None

    def move_task_order(self, task_id, direction='up'):
        """Move a task up or down in the manual queue.
        direction: 'up' or 'down'
        """
        task = self.get_task_by_id(task_id)
        if not task:
            return False

        # Only operate on manual category tasks
        if task.category != 'manual':
            return False

        try:
            if direction == 'up':
                # find previous task with smaller order_index
                prev = self.session.query(Task).filter(
                    Task.category == 'manual',
                    Task.order_index < task.order_index
                ).order_by(Task.order_index.desc()).first()
                if prev:
                    task.order_index, prev.order_index = prev.order_index, task.order_index
                    self._safe_commit()
                    return True
            else:
                # down
                nxt = self.session.query(Task).filter(
                    Task.category == 'manual',
                    Task.order_index > task.order_index
                ).order_by(Task.order_index.asc()).first()
                if nxt:
                    task.order_index, nxt.order_index = nxt.order_index, task.order_index
                    self._safe_commit()
                    return True
        except Exception:
            self.session.rollback()
            return False

        return False
    
    # ============= GOOGLE CHAT BLOCKLIST MANAGEMENT =============
    
    def add_to_blocklist(self, sender_id, sender_name=None, reason=None, blocked_by='System'):
        """Göndericiyi engelle"""
        try:
            # Zaten engellenmiş mi kontrol et
            existing = self.session.query(Blocklist).filter(Blocklist.sender_id == sender_id).first()
            if existing:
                return existing
            
            blocklist_entry = Blocklist(
                sender_id=sender_id,
                sender_name=sender_name,
                reason=reason,
                blocked_by=blocked_by
            )
            self.session.add(blocklist_entry)
            self._safe_commit()
            return blocklist_entry
        except Exception as e:
            self.session.rollback()
            print(f"❌ Blocklist ekleme hatası: {str(e)}")
            raise
    
    def remove_from_blocklist(self, sender_id):
        """Göndericiyi engel listesinden çıkar"""
        try:
            entry = self.session.query(Blocklist).filter(Blocklist.sender_id == sender_id).first()
            if entry:
                self.session.delete(entry)
                self._safe_commit()
                return True
            return False
        except Exception as e:
            self.session.rollback()
            print(f"❌ Blocklist çıkarma hatası: {str(e)}")
            raise
    
    def is_sender_blocked(self, sender_id):
        """Gönderici engellenmiş mi kontrol et"""
        try:
            entry = self.session.query(Blocklist).filter(Blocklist.sender_id == sender_id).first()
            return entry is not None
        except Exception as e:
            print(f"❌ Blocklist kontrol hatası: {str(e)}")
            return False
    
    def get_blocklist(self):
        """Engellenmiş göndericileri listele"""
        try:
            return self.session.query(Blocklist).order_by(Blocklist.created_at.desc()).all()
        except Exception as e:
            print(f"❌ Blocklist getirme hatası: {str(e)}")
            return []

    # ============= BLOCKLIST ATTEMPTS (KAYITLAR) =============
    def add_blocked_attempt(self, sender_id, sender_name=None, payload_summary=None, webhook_space=None, processed=False, full_payload=None):
        """Add a record that a blocked sender attempted to post.

        Keeps a short summary (not full payload by default) to aid auditing.
        """
        try:
            attempt = BlocklistAttempt(
                sender_id=sender_id,
                sender_name=sender_name,
                payload_summary=payload_summary,
                full_payload=full_payload,
                webhook_space=webhook_space,
                processed=bool(processed)
            )
            self.session.add(attempt)
            self._safe_commit()
            return attempt
        except Exception as e:
            self.session.rollback()
            print(f"❌ Blocklist attempt ekleme hatası: {str(e)}")
            return None

    def get_blocked_attempts(self, limit=200, sender_id=None, offset=0):
        """Return recent blocked attempts. Optionally filter by sender_id and paginate using offset/limit."""
        try:
            q = self.session.query(BlocklistAttempt)
            if sender_id:
                q = q.filter(BlocklistAttempt.sender_id == sender_id)
            return q.order_by(BlocklistAttempt.created_at.desc()).offset(offset).limit(limit).all()
        except Exception as e:
            print(f"❌ Blocked attempts getirme hatası: {str(e)}")
            return []

    def clear_blocked_attempts(self, sender_id=None):
        """Delete blocked attempts. If sender_id provided, delete only for that sender."""
        try:
            q = self.session.query(BlocklistAttempt)
            if sender_id:
                q = q.filter(BlocklistAttempt.sender_id == sender_id)
            deleted = q.delete(synchronize_session=False)
            self._safe_commit()
            return deleted
        except Exception as e:
            self.session.rollback()
            print(f"❌ Blocked attempts temizleme hatası: {str(e)}")
            return 0

    def purge_blocked_attempts_older_than(self, days=30):
        """Delete blocked attempt records older than `days` days."""
        try:
            from datetime import timedelta
            cutoff = utcnow() - timedelta(days=days)
            deleted = self.session.query(BlocklistAttempt).filter(BlocklistAttempt.created_at < cutoff).delete(synchronize_session=False)
            self._safe_commit()
            return deleted
        except Exception as e:
            self.session.rollback()
            print(f"❌ Purge blocked attempts error: {str(e)}")
            return 0

    def _ensure_blocklist_attempts_columns(self):
        """Ensure that optional columns exist in the SQLite table (safe migration helper).

        Adds `full_payload` column if missing. This is a light-weight helper for dev environments.
        """
        # Only apply for SQLite
        if 'sqlite' not in str(self.engine.url):
            return

        # Use raw sqlite connection to ensure ALTER TABLE works reliably
        raw = self.engine.raw_connection()
        try:
            cur = raw.cursor()
            cur.execute("PRAGMA table_info('blocklist_attempts')")
            rows = cur.fetchall()
            cols = [r[1] for r in rows]
            if 'full_payload' not in cols:
                cur.execute("ALTER TABLE blocklist_attempts ADD COLUMN full_payload TEXT")
                raw.commit()
        finally:
            try:
                cur.close()
            except Exception:
                pass
            try:
                raw.close()
            except Exception:
                pass

    def _ensure_users_columns(self):
        """Ensure optional user columns exist in the SQLite `users` table.

        Adds `google_credentials` (TEXT) and `is_google_connected` (BOOLEAN) if missing.
        This is a development-friendly migration helper and only runs for SQLite.
        """
        # Only apply for SQLite
        if 'sqlite' not in str(self.engine.url):
            return

        raw = self.engine.raw_connection()
        try:
            cur = raw.cursor()
            cur.execute("PRAGMA table_info('users')")
            rows = cur.fetchall()
            cols = [r[1] for r in rows]
            if 'google_credentials' not in cols:
                cur.execute("ALTER TABLE users ADD COLUMN google_credentials TEXT")
                raw.commit()
            if 'is_google_connected' not in cols:
                # SQLite doesn't have a strict BOOLEAN type; use INTEGER/BOOLEAN default 0
                cur.execute("ALTER TABLE users ADD COLUMN is_google_connected BOOLEAN DEFAULT 0")
                raw.commit()
            if 'google_chat_webhook' not in cols:
                cur.execute("ALTER TABLE users ADD COLUMN google_chat_webhook TEXT")
                raw.commit()
        finally:
            try:
                cur.close()
            except Exception:
                pass
            try:
                raw.close()
            except Exception:
                pass

    # ============= GOOGLE CHAT WEBHOOK (INCOMING) =============
    
    def log_chat_event(self, event_data):
        """Google Chat'ten gelen olayı kaydet"""
        try:
            event_type = event_data.get('type')
            message = event_data.get('message', {})
            sender = message.get('sender', {})
            space = event_data.get('space', {})
            
            chat_event = GoogleChatEvent(
                event_type=event_type,
                space_name=space.get('displayName', space.get('name')),
                sender_name=sender.get('displayName'),
                sender_email=sender.get('email'),
                message_text=message.get('text', ''),
                raw_json=json.dumps(event_data),
                processed=False
            )
            
            self.session.add(chat_event)
            self._safe_commit()
            return chat_event
        except Exception as e:
            self.session.rollback()
            print(f"❌ Chat event kaydetme hatası: {str(e)}")
            return None

    def get_unprocessed_chat_events(self):
        """İşlenmemiş chat mesajlarını getir"""
        return self.session.query(GoogleChatEvent).filter(
            GoogleChatEvent.processed == False,
            GoogleChatEvent.event_type == 'MESSAGE'
        ).all()

    def get_recent_chat_events(self, limit=50):
        """Son chat olaylarını getir (taze veri için session expire edilir)"""
        # Başka process'ler tarafından yazılan veriyi görebilmek için session'ı expire et
        self.session.expire_all()
        return self.session.query(GoogleChatEvent).order_by(GoogleChatEvent.event_time.desc()).limit(limit).all()

    def mark_chat_event_processed(self, event_id):
        """Chat mesajını işlendi olarak işaretle"""
        event = self.session.query(GoogleChatEvent).filter(GoogleChatEvent.id == event_id).first()
        if event:
            event.processed = True
            self._safe_commit()
            return True
        return False

    def delete_chat_event(self, event_id):
        """Tekil bir chat mesajını sil"""
        event = self.session.query(GoogleChatEvent).filter(GoogleChatEvent.id == event_id).first()
        if event:
            self.session.delete(event)
            self._safe_commit()
            return True
        return False

    def delete_chat_history(self, space_name):
        """Bir odanın/kişinin tüm mesaj geçmişini sil"""
        try:
            self.session.query(GoogleChatEvent).filter(GoogleChatEvent.space_name == space_name).delete()
            self._safe_commit()
            return True
        except Exception:
            self.session.rollback()
            return False
