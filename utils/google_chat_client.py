from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from datetime import datetime, timedelta
import json

class GoogleChatClient:
    def __init__(self, credentials_json=None):
        """
        Initialize Google Chat Client with OAuth2 credentials.
        credentials_json: JSON string/dict containing the OAuth2 token data
        """
        self.creds = None
        if credentials_json:
            try:
                if isinstance(credentials_json, str):
                    creds_dict = json.loads(credentials_json)
                else:
                    creds_dict = credentials_json
                self.creds = Credentials.from_authorized_user_info(creds_dict)
            except Exception as e:
                print(f"Credential loading error: {e}")

    def get_service(self):
        if self.creds and self.creds.valid:
            return build('chat', 'v1', credentials=self.creds)
        return None

    def get_recent_messages(self, days_back=7):
        """
        Fetches recent messages from all DMs and Spaces the user is part of.
        Returns a list of formatted message dictionaries.
        """
        service = self.get_service()
        if not service:
            raise ValueError("Google Chat API servisi başlatılamadı. Token geçersiz olabilir.")

        results = []
        
        try:
            # 1. List Spaces (DMs and Rooms)
            # Use 'filter' to get all types of spaces if needed, or just list default
            spaces_response = service.spaces().list().execute()
            spaces = spaces_response.get('spaces', [])

            cutoff_date = datetime.utcnow() - timedelta(days=days_back)

            for space in spaces:
                space_name = space.get('displayName', 'Direct Message')
                if not space_name and space.get('type') == 'DM':
                    space_name = "DM" 

                # 2. List Messages in Space
                # Note: We can't easily filter by date in the API call directly for all endpoints, 
                # so we fetch recent ones and filter manually.
                messages_response = service.spaces().messages().list(
                    parent=space['name'],
                    pageSize=50  # Adjust as needed
                ).execute()

                messages = messages_response.get('messages', [])

                for msg in messages:
                    # Parse createTime (e.g., '2023-11-27T10:00:00.000Z')
                    create_time_str = msg.get('createTime')
                    if create_time_str:
                        # Remove 'Z' and handle fractional seconds if present
                        try:
                            create_time = datetime.fromisoformat(create_time_str.replace('Z', '+00:00'))
                            # Make cutoff timezone aware (UTC)
                            if create_time < cutoff_date.replace(tzinfo=timezone.utc if create_time.tzinfo else None):
                                continue
                        except:
                            pass # Keep if date parsing fails

                    sender = msg.get('sender', {})
                    
                    # Format for our app
                    formatted_msg = {
                        'event_type': 'MESSAGE',
                        'space_name': space_name,
                        'sender_name': sender.get('displayName', 'Unknown'),
                        'sender_email': sender.get('email', ''),
                        'message_text': msg.get('text', ''),
                        'create_time': create_time_str,
                        'raw_json': json.dumps(msg)
                    }
                    results.append(formatted_msg)

        except Exception as e:
            print(f"Chat fetch error: {e}")
            raise e

        return results
