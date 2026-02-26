import os
import base64
import pickle
import logging
import httplib2
import time
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from datetime import datetime, timedelta
import email
from email.mime.text import MIMEText

SCOPES = ['https://www.googleapis.com/auth/gmail.readonly',
          'https://www.googleapis.com/auth/gmail.send']


class GmailClient:
    def __init__(self, credentials_json=None):
        self.service = None
        self.creds = None
        
        # Kullanıcıya özel credentials varsa yükle
        if credentials_json:
            try:
                import json
                creds_dict = json.loads(credentials_json)
                self.creds = Credentials.from_authorized_user_info(creds_dict, SCOPES)
            except Exception as e:
                logging.error(f"Kullanıcı credentials yüklenirken hata: {e}")

        # configure logger for this module
        self.logger = logging.getLogger('email_task_manager.gmail')
        if not self.logger.handlers:
            h = logging.StreamHandler()
            fmt = logging.Formatter('%(asctime)s [%(levelname)s] %(name)s: %(message)s')
            h.setFormatter(fmt)
            self.logger.addHandler(h)
        self.logger.setLevel(logging.INFO)
        # Enable httplib2 debug to capture low-level HTTP/SSL issues
        try:
            httplib2.debuglevel = 1
            logging.getLogger('httplib2').setLevel(logging.DEBUG)
            logging.getLogger('googleapiclient.discovery').setLevel(logging.DEBUG)
            logging.getLogger('googleapiclient.discovery_cache').setLevel(logging.DEBUG)
        except Exception:
            # Non-fatal: continue if httplib2 isn't available
            pass

    def _with_retries(self, func, *args, attempts: int = 3, backoff: float = 0.5, **kwargs):
        """Run an API call with simple retries and logging."""
        last_exc = None
        for attempt in range(1, attempts + 1):
            try:
                self.logger.debug(f"Attempt {attempt} calling {getattr(func,'__name__',func)}")
                return func(*args, **kwargs)
            except Exception as e:
                last_exc = e
                # Log full traceback for debugging
                self.logger.exception(f"Attempt {attempt} failed for {getattr(func,'__name__',func)}")
                if attempt < attempts:
                    time.sleep(backoff * attempt)
        # all attempts failed
        self.logger.exception(f"All {attempts} attempts failed for {getattr(func,'__name__',func)}")
        raise last_exc

    def authenticate(self):
        """Authenticate with Gmail API"""
        try:
            # Eğer zaten yüklü credentials varsa ve geçerliyse kullan
            if self.creds and self.creds.valid:
                self.service = build('gmail', 'v1', credentials=self.creds)
                return True

            # Token file stores the user's access and refresh tokens (Eski yöntem fallback)
            if not self.creds and os.path.exists('token.json'):
                self.creds = Credentials.from_authorized_user_file('token.json', SCOPES)

            # If there are no (valid) credentials available, let the user log in
            if not self.creds or not self.creds.valid:
                if self.creds and self.creds.expired and self.creds.refresh_token:
                    self.creds.refresh(Request())
                else:
                    # Burada sadece eğer global kullanım ise dosya kontrolü yapıyoruz
                    # Eğer kullanıcıya özel creds ile geldiyse ve refresh başarısız olduysa
                    # yeniden login olması gerekir, ancak burada local server açamayız.
                    # Bu yüzden sadece dosya bazlı akışta local server açıyoruz.
                    if os.path.exists('credentials.json'):
                        flow = InstalledAppFlow.from_client_secrets_file('credentials.json', SCOPES)
                        self.creds = flow.run_local_server(port=0)
                        
                        # Save the credentials for the next run ONLY for global usage
                        with open('token.json', 'w') as token:
                            token.write(self.creds.to_json())
                    else:
                         raise FileNotFoundError("credentials.json not found.")

            self.service = build('gmail', 'v1', credentials=self.creds)
            return True

        except Exception as e:
            # Hata durumunda logla ve yükselt
            self.logger.error(f"Authentication error: {str(e)}")
            raise e

    def get_recent_emails(self, max_results=10, days_back=7):
        """Fetch recent emails from Gmail"""
        if not self.service:
            self.authenticate()

        try:
            # Calculate date range
            date_filter = (datetime.now() - timedelta(days=days_back)).strftime('%Y/%m/%d')
            query = f'after:{date_filter} -category:promotions -category:social'

            # Get email list (with retries)
            list_call = lambda: self.service.users().messages().list(
                userId='me',
                q=query,
                maxResults=max_results
            ).execute()
            results = self._with_retries(list_call)

            messages = results.get('messages', [])
            emails = []

            for message in messages:
                # Get full message (with retries)
                get_call = lambda: self.service.users().messages().get(
                    userId='me',
                    id=message['id'],
                    format='full'
                ).execute()
                msg = self._with_retries(get_call)

                email_data = self._parse_email(msg)
                # If there are attachments, try to download and OCR images
                try:
                    attachments_text, attachments_meta = self._extract_attachments_text(msg)
                    if attachments_text:
                        # Append attachments text to body for AI analysis
                        email_data['body'] = (email_data.get('body', '') + '\n\n' + attachments_text).strip()
                    email_data['attachments'] = attachments_meta
                except Exception as e:
                    self.logger.warning(f"Attachment processing error: {e}")

                emails.append(email_data)

            return emails

        except Exception as e:
            # Provide clearer hint for SSL/network-related issues and log traceback
            err_str = str(e)
            if 'SSL' in err_str or 'ssl' in err_str.lower() or 'WRONG_VERSION_NUMBER' in err_str:
                self.logger.exception("Error fetching emails: SSL/network error detected.")
                self.logger.error("Possible causes: corporate proxy, MITM, or OpenSSL mismatch. Ensure your network allows HTTPS to googleapis.com and that no proxy is interfering.")
                self.logger.error(f"Raw error: {err_str}")
            else:
                self.logger.exception(f"Error fetching emails: {err_str}")
            return []

    def _parse_email(self, message):
        """Parse email message into structured format"""
        headers = message['payload']['headers']

        # Extract headers
        subject = next((h['value'] for h in headers if h['name'] == 'Subject'), 'No Subject')
        sender = next((h['value'] for h in headers if h['name'] == 'From'), 'Unknown')
        date = next((h['value'] for h in headers if h['name'] == 'Date'), '')

        # Extract body
        body = self._get_email_body(message['payload'])

        return {
            'id': message['id'],
            'subject': subject,
            'from': sender,
            'date': date,
            'body': body,
            'snippet': message.get('snippet', '')
        }

    def _get_email_body(self, payload):
        """Extract email body from payload - GELİŞTİRİLMİŞ"""
        body = ''

        try:
            if 'parts' in payload:
                # Multipart email
                for part in payload['parts']:
                    if part['mimeType'] == 'text/plain':
                        if 'data' in part['body']:
                            body = base64.urlsafe_b64decode(
                                part['body']['data']
                            ).decode('utf-8', errors='ignore')
                            break
                    elif 'parts' in part:
                        # Nested parts
                        body = self._get_email_body(part)
                        if body:
                            break

                # Eğer text/plain bulunamadıysa HTML'i dene
                if not body:
                    for part in payload['parts']:
                        if part['mimeType'] == 'text/html':
                            if 'data' in part['body']:
                                body = base64.urlsafe_b64decode(
                                    part['body']['data']
                                ).decode('utf-8', errors='ignore')
                                break
            else:
                # Simple email
                if 'body' in payload and 'data' in payload['body']:
                    body = base64.urlsafe_b64decode(
                        payload['body']['data']
                    ).decode('utf-8', errors='ignore')
        except Exception as e:
            self.logger.warning(f"Error parsing email body: {e}")
            body = ''

        # HTML etiketlerini temizle (basit)
        if '<html' in body.lower() or '<body' in body.lower():
            import re
            body = re.sub(r'<[^>]+>', '', body)
            body = re.sub(r'\s+', ' ', body).strip()

        return body[:5000]  # İlk 5000 karakter (AI token limiti için)

    def _extract_attachments_text(self, message):
        """Download attachments for a message and extract text from images if possible.
        Returns (combined_text, attachments_meta)
        attachments_meta: list of {filename, mimeType, size, path}
        """
        attachments_texts = []
        attachments_meta = []

        try:
            payload = message.get('payload', {}) if isinstance(message, dict) else {}
            parts = payload.get('parts') if isinstance(payload, dict) else None
            if not parts:
                return ('', [])

            import pathlib
            import tempfile

            for part in parts:
                # Guard against None parts
                if not isinstance(part, dict):
                    continue

                filename = part.get('filename')
                if not filename:
                    continue

                body_info = part.get('body') or {}
                mimeType = part.get('mimeType') or ''

                attach_id = None
                if isinstance(body_info, dict):
                    attach_id = body_info.get('attachmentId')

                data = None
                try:
                    if attach_id:
                        # Use retry wrapper for attachments.get
                        def _att_get():
                            return self.service.users().messages().attachments().get(
                                userId='me', messageId=message.get('id'), id=attach_id
                            ).execute()

                        try:
                            att = self._with_retries(_att_get)
                            data = att.get('data') if isinstance(att, dict) else None
                        except Exception as exc:
                            self.logger.warning(f"_extract_attachments_text warning: could not fetch attachment data for {filename}: {exc}")
                            data = None
                    else:
                        # inline data (may be absent)
                        data = body_info.get('data') if isinstance(body_info, dict) else None
                except Exception as exc:
                    # Log and continue to next part
                    self.logger.warning(f"_extract_attachments_text warning: could not fetch attachment data for {filename}: {exc}")
                    data = None

                if not data:
                    # Nothing to decode/save
                    attachments_meta.append({'filename': filename, 'mimeType': mimeType, 'size': 0, 'path': None})
                    attachments_texts.append(f"[Attachment: {filename}]")
                    continue

                # data may already be bytes or base64 string
                file_bytes = None
                try:
                    if isinstance(data, bytes):
                        file_bytes = data
                    elif isinstance(data, str):
                        file_bytes = base64.urlsafe_b64decode(data.encode('utf-8'))
                    else:
                        # unexpected type
                        file_bytes = None
                except Exception as exc:
                    self.logger.warning(f"_extract_attachments_text warning: base64 decode failed for {filename}: {exc}")
                    file_bytes = None

                if not file_bytes:
                    attachments_meta.append({'filename': filename, 'mimeType': mimeType, 'size': 0, 'path': None})
                    attachments_texts.append(f"[Attachment: {filename}]")
                    continue

                # Save attachment to disk
                attachments_dir = pathlib.Path(__file__).parent.parent / 'data' / 'attachments' / str(message.get('id'))
                attachments_dir.mkdir(parents=True, exist_ok=True)
                file_path = attachments_dir / filename
                try:
                    with open(file_path, 'wb') as f:
                        f.write(file_bytes)
                except Exception:
                    # fallback to temp file
                    tf = tempfile.NamedTemporaryFile(delete=False, suffix='_'+filename)
                    tf.write(file_bytes)
                    tf.flush()
                    file_path = pathlib.Path(tf.name)

                attachments_meta.append({'filename': filename, 'mimeType': mimeType, 'size': len(file_bytes), 'path': str(file_path)})

                # If image, try OCR using pytesseract if available
                if mimeType and mimeType.startswith('image/'):
                    try:
                        from PIL import Image
                        import pytesseract
                        # PIL can open file paths
                        img = Image.open(str(file_path))
                        text = pytesseract.image_to_string(img)
                        if text and text.strip():
                            attachments_texts.append(f"[OCR {filename}]: {text}")
                        else:
                            attachments_texts.append(f"[Attachment: {filename}]")
                    except Exception as ocr_exc:
                        # If OCR fails or pytesseract missing, don't crash
                        self.logger.warning(f"_extract_attachments_text OCR warning for {filename}: {ocr_exc}")
                        attachments_texts.append(f"[Attachment: {filename}]")
                else:
                    # For non-images, skip content extraction for now
                    attachments_texts.append(f"[Attachment: {filename}]")

        except Exception as e:
            self.logger.error(f"_extract_attachments_text error: {e}")

        combined = '\n'.join(attachments_texts)
        return combined, attachments_meta

    def search_emails(self, query, max_results=50):
        """Search emails with custom query"""
        if not self.service:
            self.authenticate()
        
        try:
            results = self.service.users().messages().list(
                userId='me',
                q=query,
                maxResults=max_results
            ).execute()

            messages = results.get('messages', [])
            emails = []

            for message in messages:
                msg = self.service.users().messages().get(
                    userId='me',
                    id=message['id'],
                    format='full'
                ).execute()
    
                email_data = self._parse_email(msg)
                emails.append(email_data)

            return emails

        except Exception as e:
            self.logger.error(f"Error searching emails: {str(e)}")
            return []