021import sqlite3

conn = sqlite3.connect('data/tasks.db')
cursor = conn.cursor()
cursor.execute('ALTER TABLE tasks ADD COLUMN category VARCHAR(50) DEFAULT "general"')
conn.commit()
print('Column added successfully')
conn.close()
