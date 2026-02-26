import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const testProcess = spawn('node', [
  '--experimental-vm-modules',
  join(__dirname, 'node_modules', 'jest', 'bin', 'jest.js'),
  'src/services/__tests__/DependencyService.test.js',
  '--verbose',
  '--no-coverage'
], {
  cwd: __dirname,
  stdio: 'inherit',
  shell: true
});

testProcess.on('close', (code) => {
  process.exit(code);
});
