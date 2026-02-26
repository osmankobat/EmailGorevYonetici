import { spawnSync } from 'child_process';

const result = spawnSync(
  'npx',
  ['prisma', 'migrate', 'dev', '--name', 'add_chat_unread_tracking'],
  {
    cwd: 'C:/Users/Osman KOBAT/email-task-manager/nodejs-app/server',
    env: { ...process.env, DATABASE_URL: 'file:./dev.db' },
    encoding: 'utf8',
    shell: true,
    stdio: 'inherit'
  }
);

process.exit(result.status ?? 0);
