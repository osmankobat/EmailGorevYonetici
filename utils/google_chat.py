import requests
import json
import pathlib

CONFIG_PATH = pathlib.Path(__file__).parent.parent / 'data' / 'chat_config.json'
SETTINGS_PATH = pathlib.Path(__file__).parent.parent / 'data' / 'blocklist_settings.json'


def send_chat_message(webhook_url: str, text: str, thread_key: str = None) -> dict:
    """Send a message to Google Chat via incoming webhook.

    webhook_url: full incoming webhook URL for the Chat space
    text: message text (supports plain text / simple Markdown)
    thread_key: optional thread key to group messages in same thread

    Returns the JSON response or raises an exception on failure.
    """
    if not webhook_url:
        raise ValueError('Webhook URL boş')

    payload = {"text": text}
    if thread_key:
        payload["threadKey"] = thread_key

    headers = {"Content-Type": "application/json; charset=UTF-8"}
    resp = requests.post(webhook_url, headers=headers, data=json.dumps(payload), timeout=10)

    try:
        resp.raise_for_status()
    except Exception as e:
        raise

    # Google Chat webhooks often return empty body with 200; normalize
    try:
        return resp.json() if resp.text else {"status": "ok"}
    except Exception:
        return {"status": "ok"}


def save_webhook_config(webhook_url: str):
    CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(CONFIG_PATH, 'w', encoding='utf-8') as f:
        json.dump({"webhook_url": webhook_url}, f)


def load_webhook_config():
    if CONFIG_PATH.exists():
        try:
            with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception:
            return {}
    return {}


def load_blocklist_settings():
    """Load blocklist-related settings from `data/blocklist_settings.json`.

    Returns a dict with defaults if file missing.
    """
    defaults = {'store_full_payload': False}
    try:
        if SETTINGS_PATH.exists():
            with open(SETTINGS_PATH, 'r', encoding='utf-8') as f:
                data = json.load(f)
                defaults.update(data or {})
                return defaults
    except Exception:
        return defaults
    return defaults


def save_blocklist_settings(settings: dict):
    try:
        SETTINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
        with open(SETTINGS_PATH, 'w', encoding='utf-8') as f:
            json.dump(settings, f)
        return True
    except Exception:
        return False


def process_incoming_chat_payload(payload: dict, db, ai_analyzer, notify_back: bool = True, webhook_url: str = None) -> dict:
    """Process an incoming Google Chat webhook payload (or pasted JSON) and run AI analysis.

    Args:
        payload: dict payload from Google Chat (event POST) or a dict with 'text' key.
        db: DatabaseManager instance to save tasks.
        ai_analyzer: AITaskAnalyzer instance to parse text into tasks.
        notify_back: if True, and webhook_url provided or saved, send a confirmation message back to the chat.
        webhook_url: optional webhook URL to reply to (if not provided, will try config file)

    Returns:
        dict with keys: 'parsed' (AI response), 'saved_tasks' (list of task ids), 'message' (status)
    """
    # Extract sender information for blocklist check
    sender_id = None
    sender_name = None
    try:
        if isinstance(payload, dict):
            # Google Chat webhook payload structure
            if payload.get('message') and isinstance(payload.get('message'), dict):
                sender = payload['message'].get('sender')
                if sender and isinstance(sender, dict):
                    sender_id = sender.get('name')  # Usually "users/{user_id}"
                    sender_name = sender.get('displayName')
    except Exception:
        pass
    
    # Check blocklist if sender_id is available
    if sender_id and db.is_sender_blocked(sender_id):
        print(f"⚠️ Blocked sender attempted to send message: {sender_id} ({sender_name})")
        # Record blocked attempt (short summary) for auditing
        try:
            # Try to extract a short text summary from payload
            payload_summary = None
            try:
                if isinstance(payload, dict):
                    if payload.get('message') and isinstance(payload.get('message'), dict):
                        payload_summary = payload['message'].get('text') or payload['message'].get('fallbackText')
                    if not payload_summary:
                        payload_summary = payload.get('text') or payload.get('messageText')
                if not payload_summary:
                    payload_summary = json.dumps(payload)
            except Exception:
                payload_summary = str(payload)

            webhook_space = None
            try:
                if isinstance(payload, dict) and payload.get('space') and isinstance(payload.get('space'), dict):
                    webhook_space = payload['space'].get('name') or payload['space'].get('displayName')
            except Exception:
                webhook_space = None

            # Decide whether to store full payload based on settings
            try:
                settings = load_blocklist_settings()
            except Exception:
                settings = {'store_full_payload': False}

            # Truncate to a reasonable length for summary
            if payload_summary and len(payload_summary) > 1000:
                payload_summary = payload_summary[:1000]

            try:
                if settings.get('store_full_payload'):
                    full = None
                    try:
                        full = json.dumps(payload)
                        if len(full) > 20000:
                            full = full[:20000]
                    except Exception:
                        full = str(payload)
                    db.add_blocked_attempt(sender_id, sender_name, payload_summary, webhook_space, full_payload=full)
                else:
                    db.add_blocked_attempt(sender_id, sender_name, payload_summary, webhook_space)
            except Exception:
                pass
        except Exception:
            pass

        return {'parsed': None, 'saved_tasks': [], 'message': 'Sender is blocked', 'blocked': True}
    
    # Normalize payload
    text = None
    try:
        # Common Google Chat event formats
        if isinstance(payload, dict):
            # message.text
            if payload.get('message') and isinstance(payload.get('message'), dict):
                text = payload['message'].get('text') or payload['message'].get('args') or payload['message'].get('fallbackText')
            # direct text
            if not text:
                text = payload.get('text') or payload.get('messageText')
        else:
            text = str(payload)
    except Exception:
        text = str(payload)

    if not text or not str(text).strip():
        return {'parsed': None, 'saved_tasks': [], 'message': 'No text found in payload'}

    # Run AI parse (use free-text parser)
    parsed = None
    try:
        parsed = ai_analyzer.parse_free_text_task(text)
    except Exception as e:
        parsed = None

    saved_ids = []
    if parsed:
        try:
            t = db.add_task(parsed)
            saved_ids.append(t.id)
        except Exception:
            # fallback: try to add as minimal task
            try:
                minimal = {'title': (parsed.get('title') or text)[:200], 'description': parsed.get('description', '')[:1000], 'status': 'pending'}
                t = db.add_task(minimal)
                saved_ids.append(t.id)
            except Exception:
                pass

    # Optionally notify back to Google Chat
    sent = False
    if notify_back:
        try:
            cfg = load_webhook_config()
            wh = webhook_url or cfg.get('webhook_url')
            if wh:
                if saved_ids:
                    send_chat_message(wh, f"AI analiz sonucu: {len(saved_ids)} görev oluşturuldu. IDs: {saved_ids}")
                else:
                    send_chat_message(wh, f"AI analiz sonucu: görev oluşturulamadı veya anlamlı içerik bulunamadı.")
                sent = True
        except Exception:
            sent = False

    return {'parsed': parsed, 'saved_tasks': saved_ids, 'notified': sent, 'message': 'processed'}
