import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

process.chdir(__dirname);

try {
  const output = execSync(
    'node --experimental-vm-modules node_modules/jest/bin/jest.js src/services/__tests__/DependencyService.test.js --no-coverage',
    {
      encoding: 'utf-8',
      stdio: 'inherit',
      cwd: __dirname
    }
  );
  console.log(output);
} catch (error) {
  console.error('Test failed:', error.message);
  process.exit(1);
}
