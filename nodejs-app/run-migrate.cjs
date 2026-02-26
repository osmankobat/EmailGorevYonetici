// Run as: node run-migrate.cjs from the repo root
// Uses better-sqlite3 directly to add columns

const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'server', 'prisma', 'dev.db');
const db = new Database(dbPath);

// Check existing columns
const cols = db.pragma('table_info(ChatSpace)').map(c => c.name);
console.log('Existing ChatSpace columns:', cols);

const toAdd = [
  ['lastMessageAt', 'DATETIME'],
  ['lastMessageText', 'TEXT'],
  ['lastMessageSender', 'TEXT'],
  ['lastReadAt', 'DATETIME'],
];

for (const [col, type] of toAdd) {
  if (!cols.includes(col)) {
    db.exec(`ALTER TABLE "ChatSpace" ADD COLUMN "${col}" ${type}`);
    console.log(`Added column: ${col}`);
  } else {
    console.log(`Column already exists: ${col}`);
  }
}

// Create index
try {
  db.exec(`CREATE INDEX IF NOT EXISTS "ChatSpace_userId_lastMessageAt_idx" ON "ChatSpace"("userId", "lastMessageAt")`);
  console.log('Index created/exists');
} catch (e) {
  console.log('Index note:', e.message);
}

// Backfill: for each space, find latest message and set lastMessage* fields
// Also set lastReadAt = now() for existing spaces (to avoid flooding unread)
const spaces = db.prepare('SELECT id FROM "ChatSpace"').all();
console.log(`Backfilling ${spaces.length} spaces...`);

const getLatest = db.prepare(
  'SELECT createTime, text, senderName FROM "ChatMessage" WHERE spaceId = ? ORDER BY createTime DESC LIMIT 1'
);
const updateSpace = db.prepare(
  'UPDATE "ChatSpace" SET lastMessageAt = ?, lastMessageText = ?, lastMessageSender = ?, lastReadAt = ? WHERE id = ?'
);

const now = new Date().toISOString();

const backfill = db.transaction(() => {
  for (const space of spaces) {
    const latest = getLatest.get(space.id);
    if (latest) {
      updateSpace.run(
        latest.createTime,
        (latest.text || '').substring(0, 200),
        latest.senderName,
        now,
        space.id
      );
    } else {
      // No messages yet, just set lastReadAt
      db.prepare('UPDATE "ChatSpace" SET lastReadAt = ? WHERE id = ?').run(now, space.id);
    }
  }
});

backfill();
console.log('Backfill complete.');
db.close();
