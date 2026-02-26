import requests
import json
import logging
from typing import Optional

class GoogleChatWebhook:
    """Google Chat Webhook ile mesaj gönderme sınıfı"""

    def __init__(self, webhook_url: str = None):
        self.webhook_url = webhook_url
        self.logger = logging.getLogger('email_task_manager.google_chat_webhook')
        if not self.logger.handlers:
            h = logging.StreamHandler()
            fmt = logging.Formatter('%(asctime)s [%(levelname)s] %(name)s: %(message)s')
            h.setFormatter(fmt)
            self.logger.addHandler(h)
        self.logger.setLevel(logging.INFO)

    def send_message(self, text: str, thread_key: Optional[str] = None) -> bool:
        """
        Google Chat webhook ile mesaj gönder

        Args:
            text: Gönderilecek mesaj metni
            thread_key: Thread anahtarı (opsiyonel, aynı thread'e mesaj göndermek için)

        Returns:
            bool: Başarılı ise True, değilse False
        """
        if not self.webhook_url:
            self.logger.error("Webhook URL ayarlanmamış")
            return False

        try:
            payload = {
                "text": text
            }

            if thread_key:
                payload["thread"] = {"name": thread_key}

            headers = {
                'Content-Type': 'application/json'
            }

            response = requests.post(
                self.webhook_url,
                data=json.dumps(payload),
                headers=headers,
                timeout=10
            )

            if response.status_code == 200:
                self.logger.info("Mesaj başarıyla gönderildi")
                return True
            else:
                self.logger.error(f"Mesaj gönderme hatası: {response.status_code} - {response.text}")
                return False

        except Exception as e:
            self.logger.error(f"Webhook mesaj gönderme hatası: {e}")
            return False

    def send_card_message(self, title: str, subtitle: str = None, text: str = None,
                         button_text: str = None, button_url: str = None) -> bool:
        """
        Google Chat webhook ile kart mesajı gönder

        Args:
            title: Kart başlığı
            subtitle: Kart alt başlığı
            text: Kart metni
            button_text: Buton metni
            button_url: Buton URL'si

        Returns:
            bool: Başarılı ise True, değilse False
        """
        if not self.webhook_url:
            self.logger.error("Webhook URL ayarlanmamış")
            return False

        try:
            card = {
                "header": {
                    "title": title
                },
                "sections": []
            }

            if subtitle:
                card["header"]["subtitle"] = subtitle

            if text:
                card["sections"].append({
                    "widgets": [{
                        "textParagraph": {
                            "text": text
                        }
                    }]
                })

            if button_text and button_url:
                card["sections"].append({
                    "widgets": [{
                        "buttons": [{
                            "textButton": {
                                "text": button_text,
                                "onClick": {
                                    "openLink": {
                                        "url": button_url
                                    }
                                }
                            }
                        }]
                    }]
                })

            payload = {
                "cards": [card]
            }

            headers = {
                'Content-Type': 'application/json'
            }

            response = requests.post(
                self.webhook_url,
                data=json.dumps(payload),
                headers=headers,
                timeout=10
            )

            if response.status_code == 200:
                self.logger.info("Kart mesajı başarıyla gönderildi")
                return True
            else:
                self.logger.error(f"Kart mesaj gönderme hatası: {response.status_code} - {response.text}")
                return False

        except Exception as e:
            self.logger.error(f"Webhook kart mesaj gönderme hatası: {e}")
            return False