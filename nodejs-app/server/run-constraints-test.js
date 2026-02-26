import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

process.env.NODE_OPTIONS = '--experimental-vm-modules';

const jestPath = join(__dirname, 'node_modules', '.bin', 'jest');
const testPath = join(__dirname, 'src', 'routes', '__tests__', 'tasks-dependencies-constraints.property.test.js');

const child = spawn('node', [jestPath, testPath], {
  cwd: __dirname,
  stdio: 'inherit',
  shell: true
});

child.on('exit', (code) => {
  process.exit(code);
});
