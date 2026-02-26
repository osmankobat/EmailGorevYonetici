"""Small end-to-end test for BlocklistAttempt logging.

Run from project root:
    python .\scripts\test_blocklist_attempt.py

This script will:
- create a DatabaseManager
- add a sender to the blocklist
- simulate a Google Chat webhook payload from that sender
- call process_incoming_chat_payload(...) and verify a BlocklistAttempt row exists
- cleanup the test rows
"""
from datetime import datetime
import sys
import pathlib

# Ensure project root is on sys.path so relative imports work when running the script
project_root = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(project_root))

from models.database import DatabaseManager
from utils.google_chat import process_incoming_chat_payload

class DummyAI:
    def parse_free_text_task(self, text):
        return {'title': f'Parsed: {text[:120]}'}


def main():
    db = DatabaseManager()

    test_sender_id = 'test_sender_e2e_001'
    test_sender_name = 'E2E Tester'

    # Ensure clean state
    try:
        db.remove_from_blocklist(test_sender_id)
    except Exception:
        pass
    try:
        db.clear_blocked_attempts(test_sender_id)
    except Exception:
        pass

    print('Adding sender to blocklist:', test_sender_id)
    db.add_to_blocklist(test_sender_id, sender_name=test_sender_name, reason='E2E test', blocked_by='test')

    payload = {
        'type': 'MESSAGE',
        'message': {
            'text': 'This is a test message that should be blocked by the system',
            'sender': {'name': test_sender_id, 'displayName': test_sender_name}
        },
        'space': {'name': 'spaces/TESTSPACE', 'displayName': 'TestSpace'}
    }

    print('Simulating incoming payload from blocked sender...')
    res = process_incoming_chat_payload(payload, db, DummyAI(), notify_back=False)
    print('process_incoming_chat_payload returned:', res)

    attempts = db.get_blocked_attempts(limit=20, sender_id=test_sender_id)
    print(f'Found {len(attempts)} blocked attempt(s) for sender {test_sender_id}')
    for a in attempts:
        print('-', a.id, a.sender_id, (a.payload_summary or '')[:200], a.webhook_space, a.created_at)

    # Cleanup
    print('Cleaning up test data...')
    db.clear_blocked_attempts(test_sender_id)
    db.remove_from_blocklist(test_sender_id)
    print('Done.')


if __name__ == '__main__':
    main()
