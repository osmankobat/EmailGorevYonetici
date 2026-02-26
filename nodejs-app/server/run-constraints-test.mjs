import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { chdir } from 'process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

try {
  console.log('Running dependency constraints property test...');
  console.log('Working directory:', __dirname);
  
  // Change to the server directory
  chdir(__dirname);
  console.log('Changed to:', process.cwd());
  
  const result = execSync(
    'npx cross-env NODE_OPTIONS=--experimental-vm-modules jest src/routes/__tests__/tasks-dependencies-constraints.property.test.js',
    {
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
