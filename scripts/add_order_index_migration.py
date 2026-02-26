#!/usr/bin/env python3
"""Safe migration: add `order_index` column to `tasks` table if missing.

Usage: python scripts/add_order_index_migration.py

This script will:
- create a backup copy `data/tasks.db.bak` if it doesn't already exist (timestamped backup if exists)
- connect to the SQLite DB file used by the app
- check `PRAGMA table_info(tasks)` for `order_index`
- if missing, execute `ALTER TABLE tasks ADD COLUMN order_index INTEGER DEFAULT 0`
- print summary and exit

This is idempotent and safe for SQLite ADD COLUMN.
"""
import shutil
import sqlite3
import sys
from datetime import datetime
from pathlib import Path

def main():
    # Determine paths using pathlib for better cross-platform support
    # __file__ is scripts/add_order_index_migration.py
    # parent is scripts/
    # parent.parent is project root
    root_dir = Path(__file__).resolve().parent.parent
    data_dir = root_dir / 'data'
    db_path = data_dir / 'tasks.db'

    if not db_path.exists():
        print(f"ERROR: DB file not found at {db_path}")
        sys.exit(1)

    # Create backup
    # Make sure data_dir exists (it should if db exists, but good practice)
    data_dir.mkdir(parents=True, exist_ok=True)
    
    base_bak = data_dir / 'tasks.db.bak'
    
    try:
        if not base_bak.exists():
            print(f"Creating backup: {base_bak}")
            shutil.copy2(db_path, base_bak)
        else:
            # create timestamped backup
            ts = datetime.now().strftime('%Y%m%d_%H%M%S')
            stamped_bak = data_dir / f'tasks.db.bak.{ts}'
            print(f"Backup already exists, creating timestamped backup: {stamped_bak}")
            shutil.copy2(db_path, stamped_bak)
    except IOError as e:
        print(f"ERROR: Failed to create backup. {e}")
        sys.exit(1)

    # Connect to SQLite using context manager for automatic close
    try:
        with sqlite3.connect(db_path) as conn:
            cur = conn.cursor()

            # Check for existing column
            cur.execute("PRAGMA table_info(tasks);")
            cols = [row[1] for row in cur.fetchall()]
            
            if 'order_index' in cols:
                print("Column 'order_index' already exists. No action needed.")
            else:
                print("Column 'order_index' not found. Adding column...")
                try:
                    cur.execute('ALTER TABLE tasks ADD COLUMN order_index INTEGER DEFAULT 0;')
                    # Commit is usually implicit for DDL in SQLite but good to be explicit
                    conn.commit()
                    print("Successfully added 'order_index' column.")
                except sqlite3.Error as e:
                    print(f"Failed to add column: {e}")
                    # No need to manual rollback, connection close/exit handles it, 
                    # but alerting user is critical.
                    sys.exit(1)

            # Verify
            cur.execute("PRAGMA table_info(tasks);")
            cols_after = [row[1] for row in cur.fetchall()]
            print("Current columns:", cols_after)

    except sqlite3.Error as e:
        print(f"SQLite connection/execution error: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"Unexpected error: {e}")
        sys.exit(1)

    print("Migration finished.")

if __name__ == "__main__":
    main()