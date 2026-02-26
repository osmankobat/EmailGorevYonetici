import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const testFile = join(__dirname, 'src', 'routes', '__tests__', 'tasks-critical-path.property.test.js');

const jest = spawn('npx', [
  'cross-env',
  'NODE_OPTIONS=--experimental-vm-modules',
  'jest',
  testFile
], {
  stdio: 'inherit',
  shell: true,
  cwd: __dirname
});

jest.on('close', (code) => {
  process.exit(code);
});
