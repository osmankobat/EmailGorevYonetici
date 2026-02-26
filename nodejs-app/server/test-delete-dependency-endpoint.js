/**
 * Manual test script for DELETE /api/tasks/:id/dependencies/:depId endpoint
 * Task 2.4: DELETE /api/tasks/:id/dependencies/:depId endpoint'i
 * 
 * This script tests the DELETE endpoint functionality
 * 
 * To run: node test-delete-dependency-endpoint.js
 */

import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3001/api';

// Test configuration
const TEST_CONFIG = {
  // You'll need to replace these with actual values from your database
  taskId: 1,
  dependencyId: 1,
  token: 'your-jwt-token-here' // Get this from login
};

async function testDeleteDependency() {
  console.log('🧪 Testing DELETE /api/tasks/:id/dependencies/:depId endpoint\n');

  try {
    // Test 1: Delete a dependency
    console.log('Test 1: Delete a valid dependency');
    const response1 = await fetch(
      `${BASE_URL}/tasks/${TEST_CONFIG.taskId}/dependencies/${TEST_CONFIG.dependencyId}`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${TEST_CONFIG.token}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const data1 = await response1.json();
    console.log('Status:', response1.status);
    console.log('Response:', JSON.stringify(data1, null, 2));
    console.log('✅ Expected: 200 with success message\n');

    // Test 2: Try to delete non-existent dependency
    console.log('Test 2: Delete non-existent dependency');
    const response2 = await fetch(
      `${BASE_URL}/tasks/${TEST_CONFIG.taskId}/dependencies/99999`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${TEST_CONFIG.token}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const data2 = await response2.json();
    console.log('Status:', response2.status);
    console.log('Response:', JSON.stringify(data2, null, 2));
    console.log('✅ Expected: 404 with error message\n');

    // Test 3: Try to delete without authentication
    console.log('Test 3: Delete without authentication');
    const response3 = await fetch(
      `${BASE_URL}/tasks/${TEST_CONFIG.taskId}/dependencies/${TEST_CONFIG.dependencyId}`,
      {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    const data3 = await response3.json();
    console.log('Status:', response3.status);
    console.log('Response:', JSON.stringify(data3, null, 2));
    console.log('✅ Expected: 401 with error message\n');

    // Test 4: Try to delete dependency from non-existent task
    console.log('Test 4: Delete dependency from non-existent task');
    const response4 = await fetch(
      `${BASE_URL}/tasks/99999/dependencies/${TEST_CONFIG.dependencyId}`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${TEST_CONFIG.token}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const data4 = await response4.json();
    console.log('Status:', response4.status);
    console.log('Response:', JSON.stringify(data4, null, 2));
    console.log('✅ Expected: 404 with "Task not found" error\n');

    console.log('✅ All manual tests completed!');
    console.log('\nNote: Update TEST_CONFIG with actual values from your database to run these tests.');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run tests
testDeleteDependency();
