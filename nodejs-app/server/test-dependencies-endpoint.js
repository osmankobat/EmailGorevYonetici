/**
 * Manual test script for POST /api/tasks/:id/dependencies endpoint
 * Run with: node test-dependencies-endpoint.js <JWT_TOKEN>
 */

import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3001';

// Test cases
const testCases = [
  {
    name: 'Create dependency with default type',
    taskId: 1,
    data: { dependsOnTaskId: 2 }
  },
  {
    name: 'Create dependency with custom type',
    taskId: 3,
    data: { dependsOnTaskId: 4, type: 'start-to-start' }
  },
  {
    name: 'Try to create circular dependency (should fail)',
    taskId: 2,
    data: { dependsOnTaskId: 1 }
  },
  {
    name: 'Missing dependsOnTaskId (should fail)',
    taskId: 1,
    data: {}
  },
  {
    name: 'Invalid dependency type (should fail)',
    taskId: 1,
    data: { dependsOnTaskId: 5, type: 'invalid-type' }
  }
];

async function testDependenciesEndpoint(token) {
  console.log('Testing POST /api/tasks/:id/dependencies endpoint\n');
  console.log('='.repeat(60));

  for (const testCase of testCases) {
    console.log(`\nTest: ${testCase.name}`);
    console.log(`Task ID: ${testCase.taskId}`);
    console.log('Data:', JSON.stringify(testCase.data, null, 2));

    try {
      const response = await fetch(`${BASE_URL}/api/tasks/${testCase.taskId}/dependencies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(testCase.data)
      });

      const data = await response.json();
      
      console.log(`Status: ${response.status}`);
      
      if (response.status === 201) {
        console.log('Success! Dependency created:');
        console.log(`  ID: ${data.id}`);
        console.log(`  Task ID: ${data.taskId}`);
        console.log(`  Depends On: ${data.dependsOnTaskId}`);
        console.log(`  Type: ${data.type}`);
      } else {
        console.log('Error:', data.error);
      }
    } catch (error) {
      console.log('Error:', error.message);
    }
    
    console.log('-'.repeat(60));
  }
}

// Get token from command line
const token = process.argv[2];

if (!token || token === 'YOUR_JWT_TOKEN_HERE') {
  console.log('Usage: node test-dependencies-endpoint.js <JWT_TOKEN>');
  console.log('\nPlease provide a valid JWT token as an argument.');
  console.log('You can get a token by logging in to the application.');
  process.exit(1);
}

testDependenciesEndpoint(token);
