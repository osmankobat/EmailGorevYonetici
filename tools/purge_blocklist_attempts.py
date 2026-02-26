#!/usr/bin/env python3
"""
Simple script to purge old BlocklistAttempt records.

Usage:
  python tools/purge_blocklist_attempts.py --days 30

This can be scheduled with Windows Task Scheduler or cron.
"""
import argparse
import os
import sys

project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, project_root)

from models.database import DatabaseManager

def main():
    parser = argparse.ArgumentParser(description='Purge old blocklist attempts')
    parser.add_argument('--days', type=int, default=30, help='Purge attempts older than DAYS')
    args = parser.parse_args()

    db = DatabaseManager()
    removed = db.purge_blocked_attempts_older_than(args.days)
    print(f"Removed {removed} blocked-attempt record(s) older than {args.days} days")

if __name__ == '__main__':
    main()
