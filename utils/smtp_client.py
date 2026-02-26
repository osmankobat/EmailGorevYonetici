"""
SMTP Email Client - SSL/TLS destekli e-posta gönderimi

Sertifika yüklemeye gerek yok - sistem sertifikaları otomatik kullanılır.
Gmail, Outlook, Yahoo ve diğer büyük sağlayıcılarla çalışır.
"""
import smtplib
import ssl
import os
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.base import MIMEBase
from email import encoders
from typing import Optional, List
from dataclasses import dataclass
from pathlib import Path

# Otomatik sertifika yönetimi için certifi (varsa kullan)
try:
    import certifi
    CERTIFI_AVAILABLE = True
except ImportError:
    CERTIFI_AVAILABLE = False


@dataclass
class SMTPConfig:
    """SMTP sunucu yapılandırması"""
    server: str
    port: int
    username: str
    password: str
    from_email: str
    from_name: str = "Task Manager"
    use_ssl: bool = True
    use_tls: bool = False
    timeout: int = 30

    @classmethod
    def from_env(cls) -> 'SMTPConfig':
        """Ortam değişkenlerinden yapılandırma oluştur"""
        port = int(os.getenv('SMTP_PORT', '465'))
        use_ssl = port == 465
        use_tls = port == 587

        return cls(
            server=os.getenv('SMTP_SERVER', 'smtp.gmail.com'),
            port=port,
            username=os.getenv('SMTP_USERNAME', ''),
            password=os.getenv('SMTP_PASSWORD', ''),
            from_email=os.getenv('SMTP_FROM_EMAIL', ''),
            from_name=os.getenv('SMTP_FROM_NAME', 'Task Manager'),
            use_ssl=use_ssl,
            use_tls=use_tls,
            timeout=int(os.getenv('SMTP_TIMEOUT', '30'))
        )


class SMTPClient:
    """SSL/TLS destekli SMTP e-posta istemcisi"""

    def __init__(self, config: Optional[SMTPConfig] = None):
        """
        Args:
            config: SMTP yapılandırması. None ise ortam değişkenlerinden alınır.
        """
        self.config = config or SMTPConfig.from_env()
        self._connection: Optional[smtplib.SMTP] = None

    def _create_ssl_context(self) -> ssl.SSLContext:
        """
        SSL context oluştur - sertifika yüklemeye gerek yok!

        Otomatik olarak:
        1. certifi paketi varsa → güncel Mozilla CA bundle kullanır
        2. certifi yoksa → sistem sertifikalarını kullanır

        Gmail, Outlook, Yahoo vb. tüm büyük sağlayıcılarla çalışır.
        """
        # Varsayılan güvenli context (sistem sertifikalarını kullanır)
        context = ssl.create_default_context()

        # certifi varsa, en güncel CA bundle'ı kullan
        if CERTIFI_AVAILABLE:
            context.load_verify_locations(cafile=certifi.where())

        return context

    def connect(self) -> bool:
        """SMTP sunucusuna bağlan"""
        try:
            ssl_context = self._create_ssl_context()

            if self.config.use_ssl:
                # Port 465 - Implicit SSL
                self._connection = smtplib.SMTP_SSL(
                    self.config.server,
                    self.config.port,
                    context=ssl_context,
                    timeout=self.config.timeout
                )
            else:
                # Port 587 veya 25 - STARTTLS
                self._connection = smtplib.SMTP(
                    self.config.server,
                    self.config.port,
                    timeout=self.config.timeout
                )
                self._connection.ehlo()
                if self.config.use_tls:
                    self._connection.starttls(context=ssl_context)
                    self._connection.ehlo()

            # Kimlik doğrulama
            if self.config.username and self.config.password:
                self._connection.login(self.config.username, self.config.password)

            return True

        except Exception as e:
            print(f"SMTP bağlantı hatası: {e}")
            return False

    def disconnect(self):
        """SMTP bağlantısını kapat"""
        if self._connection:
            try:
                self._connection.quit()
            except:
                pass
            self._connection = None

    def send_email(
        self,
        to: str | List[str],
        subject: str,
        body: str,
        html_body: Optional[str] = None,
        cc: Optional[List[str]] = None,
        bcc: Optional[List[str]] = None,
        attachments: Optional[List[str]] = None,
        reply_to: Optional[str] = None
    ) -> bool:
        """
        E-posta gönder

        Args:
            to: Alıcı(lar)
            subject: Konu
            body: Düz metin içerik
            html_body: HTML içerik (opsiyonel)
            cc: CC alıcıları
            bcc: BCC alıcıları
            attachments: Ek dosya yolları
            reply_to: Yanıt adresi

        Returns:
            bool: Başarılı ise True
        """
        try:
            # Mesaj oluştur
            if html_body:
                msg = MIMEMultipart('alternative')
                msg.attach(MIMEText(body, 'plain', 'utf-8'))
                msg.attach(MIMEText(html_body, 'html', 'utf-8'))
            else:
                msg = MIMEMultipart()
                msg.attach(MIMEText(body, 'plain', 'utf-8'))

            # Header'lar
            msg['Subject'] = subject
            msg['From'] = f"{self.config.from_name} <{self.config.from_email}>"

            if isinstance(to, list):
                msg['To'] = ', '.join(to)
                recipients = to.copy()
            else:
                msg['To'] = to
                recipients = [to]

            if cc:
                msg['Cc'] = ', '.join(cc)
                recipients.extend(cc)

            if bcc:
                recipients.extend(bcc)

            if reply_to:
                msg['Reply-To'] = reply_to

            # Ek dosyalar
            if attachments:
                for file_path in attachments:
                    path = Path(file_path)
                    if path.exists():
                        with open(path, 'rb') as f:
                            part = MIMEBase('application', 'octet-stream')
                            part.set_payload(f.read())
                            encoders.encode_base64(part)
                            part.add_header(
                                'Content-Disposition',
                                f'attachment; filename="{path.name}"'
                            )
                            msg.attach(part)

            # Bağlantı yoksa bağlan
            if not self._connection:
                if not self.connect():
                    return False

            # Gönder
            self._connection.sendmail(
                self.config.from_email,
                recipients,
                msg.as_string()
            )

            return True

        except Exception as e:
            print(f"E-posta gönderme hatası: {e}")
            return False

    def send_task_notification(
        self,
        to: str,
        task_title: str,
        task_description: str,
        due_date: Optional[str] = None,
        priority: Optional[str] = None,
        notification_type: str = 'reminder'
    ) -> bool:
        """
        Görev bildirimi gönder

        Args:
            to: Alıcı e-posta
            task_title: Görev başlığı
            task_description: Görev açıklaması
            due_date: Bitiş tarihi
            priority: Öncelik
            notification_type: Bildirim tipi (reminder, assigned, completed, overdue)
        """
        subjects = {
            'reminder': f'⏰ Hatırlatma: {task_title}',
            'assigned': f'📋 Yeni Görev Atandı: {task_title}',
            'completed': f'✅ Görev Tamamlandı: {task_title}',
            'overdue': f'⚠️ Gecikmiş Görev: {task_title}'
        }

        subject = subjects.get(notification_type, f'📧 Görev: {task_title}')

        # HTML şablonu
        priority_colors = {
            'critical': '#dc3545',
            'high': '#fd7e14',
            'medium': '#ffc107',
            'low': '#28a745'
        }
        priority_color = priority_colors.get(priority, '#6c757d')

        html_body = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                .header {{ background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; border-radius: 8px 8px 0 0; }}
                .content {{ background: #f8f9fa; padding: 20px; border: 1px solid #dee2e6; }}
                .footer {{ background: #e9ecef; padding: 15px; text-align: center; border-radius: 0 0 8px 8px; font-size: 12px; color: #6c757d; }}
                .priority {{ display: inline-block; padding: 4px 12px; border-radius: 20px; color: white; font-size: 12px; }}
                .due-date {{ color: #495057; margin-top: 15px; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h2 style="margin: 0;">{subject}</h2>
                </div>
                <div class="content">
                    <h3 style="color: #333;">{task_title}</h3>
                    <p>{task_description}</p>
                    {f'<span class="priority" style="background: {priority_color};">{priority.upper()}</span>' if priority else ''}
                    {f'<p class="due-date"><strong>Bitiş Tarihi:</strong> {due_date}</p>' if due_date else ''}
                </div>
                <div class="footer">
                    Email Task Manager Pro tarafından gönderildi
                </div>
            </div>
        </body>
        </html>
        """

        plain_body = f"""
{subject}

Görev: {task_title}
{f'Öncelik: {priority}' if priority else ''}
{f'Bitiş Tarihi: {due_date}' if due_date else ''}

{task_description}

---
Email Task Manager Pro
        """

        return self.send_email(to, subject, plain_body.strip(), html_body)

    def test_connection(self) -> tuple[bool, str]:
        """
        SMTP bağlantısını test et

        Returns:
            (başarılı, mesaj) tuple
        """
        try:
            if self.connect():
                self.disconnect()
                return True, "SMTP bağlantısı başarılı!"
            return False, "SMTP bağlantısı kurulamadı"
        except Exception as e:
            return False, f"SMTP hatası: {str(e)}"

    def __enter__(self):
        self.connect()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.disconnect()


# Kolay kullanım için singleton
_default_client: Optional[SMTPClient] = None

def get_smtp_client() -> SMTPClient:
    """Varsayılan SMTP istemcisini al"""
    global _default_client
    if _default_client is None:
        _default_client = SMTPClient()
    return _default_client

def send_email(to: str, subject: str, body: str, **kwargs) -> bool:
    """Kısayol: E-posta gönder"""
    return get_smtp_client().send_email(to, subject, body, **kwargs)

def send_task_notification(to: str, task_title: str, task_description: str, **kwargs) -> bool:
    """Kısayol: Görev bildirimi gönder"""
    return get_smtp_client().send_task_notification(to, task_title, task_description, **kwargs)
