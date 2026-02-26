/**
 * Manual test script for GET /api/tasks/:id/dependencies endpoint
 * Run with: node test-get-dependencies-endpoint.js <JWT_TOKEN> <TASK_ID>
 */

import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3001';

async function testGetDependenciesEndpoint(token, taskId) {
  console.log('Testing GET /api/tasks/:id/dependencies endpoint\n');
  console.log('='.repeat(60));
  console.log(`\nTask ID: ${taskId}`);

  try {
    const response = await fetch(`${BASE_URL}/api/tasks/${taskId}/dependencies`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    const data = await response.json();
    
    console.log(`Status: ${response.status}`);
    
    if (response.status === 200) {
      console.log('\nSuccess! Dependencies retrieved:');
      console.log(`\nTask ID: ${data.taskId}`);
      
      console.log(`\nDependencies (${data.dependencies.length}):`);
      if (data.dependencies.length === 0) {
        console.log('  (none)');
      } else {
        data.dependencies.forEach((dep, index) => {
          console.log(`  ${index + 1}. Dependency ID: ${dep.id}`);
          console.log(`     Type: ${dep.type}`);
          console.log(`     Created: ${dep.createdAt}`);
          console.log(`     Task: #${dep.task.id} - ${dep.task.title}`);
          console.log(`     Status: ${dep.task.status}`);
          console.log(`     Priority: ${dep.task.priority}`);
          console.log(`     Due Date: ${dep.task.dueDate || 'N/A'}`);
          console.log('');
        });
      }
      
      console.log(`Dependents (${data.dependents.length}):`);
      if (data.dependents.length === 0) {
        console.log('  (none)');
      } else {
        data.dependents.forEach((dep, index) => {
          console.log(`  ${index + 1}. Dependency ID: ${dep.id}`);
          console.log(`     Type: ${dep.type}`);
          console.log(`     Created: ${dep.createdAt}`);
          console.log(`     Task: #${dep.task.id} - ${dep.task.title}`);
          console.log(`     Status: ${dep.task.status}`);
          console.log(`     Priority: ${dep.task.priority}`);
          console.log(`     Due Date: ${dep.task.dueDate || 'N/A'}`);
          console.log('');
        });
      }
    } else {
      console.log('Error:', data.error);
    }
  } catch (error) {
    console.log('Error:', error.message);
  }
  
  console.log('-'.repeat(60));
}

// Get token and task ID from command line
const token = process.argv[2];
const taskId = process.argv[3] || '1';

if (!token || token === 'YOUR_JWT_TOKEN_HERE') {
  console.log('Usage: node test-get-dependencies-endpoint.js <JWT_TOKEN> [TASK_ID]');
  console.log('\nPlease provide a valid JWT token as an argument.');
  console.log('You can get a token by logging in to the application.');
  console.log('\nExample:');
  console.log('  node test-get-dependencies-endpoint.js eyJhbGc... 1');
  process.exit(1);
}

testGetDependenciesEndpoint(token, taskId);
