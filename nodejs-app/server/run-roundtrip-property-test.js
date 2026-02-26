#!/usr/bin/env node

/**
 * Script to run the Filter Set Round-Trip Property Test
 * Task: 1.12 Property Test: Filtre seti round-trip
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('Running Filter Set Round-Trip Property Test...\n');

const testProcess = spawn('npm', ['test', '--', '--testPathPattern=FilterService.property.test.js'], {
  cwd: __dirname,
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    NODE_OPTIONS: '--experimental-vm-modules'
  }
});

testProcess.on('close', (code) => {
  if (code === 0) {
    console.log('\n✓ Property tests completed successfully!');
  } else {
    console.log(`\n✗ Property tests failed with exit code ${code}`);
  }
  process.exit(code);
});

testProcess.on('error', (err) => {
  console.error('Failed to start test process:', err);
  process.exit(1);
});
