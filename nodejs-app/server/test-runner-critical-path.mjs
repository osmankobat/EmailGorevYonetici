import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

try {
  console.log('Running critical path property test...');
  console.log('Working directory:', __dirname);
  
  const result = execSync(
    'npx cross-env NODE_OPTIONS=--experimental-vm-modules jest src/routes/__tests__/tasks-critical-path.property.test.js',
    {
      cwd: __dirname,
      stdio: 'inherit',
      shell: true
    }
  );
  
  console.log('Test completed successfully!');
  process.exit(0);
} catch (error) {
  console.error('Test failed with error:', error.message);
  process.exit(error.status || 1);
}
