/**
 * Manual test script for POST /api/tasks/filter endpoint
 * Run with: node test-filter-endpoint.js
 */

import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3001';

// Test cases
const testCases = [
  {
    name: 'Empty criteria',
    criteria: []
  },
  {
    name: 'Single equals filter',
    criteria: [
      { field: 'priority', operator: 'equals', value: 'high' }
    ]
  },
  {
    name: 'Multiple filters with AND logic',
    criteria: [
      { field: 'priority', operator: 'equals', value: 'high' },
      { field: 'status', operator: 'equals', value: 'pending' }
    ]
  },
  {
    name: 'Contains operator',
    criteria: [
      { field: 'title', operator: 'contains', value: 'urgent' }
    ]
  },
  {
    name: 'In operator',
    criteria: [
      { field: 'priority', operator: 'in', value: ['high', 'medium'] }
    ]
  },
  {
    name: 'Greater than operator',
    criteria: [
      { field: 'progress', operator: 'gt', value: 50 }
    ]
  },
  {
    name: 'Less than operator',
    criteria: [
      { field: 'progress', operator: 'lt', value: 50 }
    ]
  },
  {
    name: 'Between operator',
    criteria: [
      { field: 'progress', operator: 'between', value: { min: 25, max: 75 } }
    ]
  }
];

async function testFilterEndpoint(token) {
  console.log('Testing POST /api/tasks/filter endpoint\n');
  console.log('='.repeat(60));

  for (const testCase of testCases) {
    console.log(`\nTest: ${testCase.name}`);
    console.log('Criteria:', JSON.stringify(testCase.criteria, null, 2));

    try {
      const response = await fetch(`${BASE_URL}/api/tasks/filter`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ criteria: testCase.criteria })
      });

      const data = await response.json();
      
      console.log(`Status: ${response.status}`);
      console.log(`Results: ${Array.isArray(data) ? data.length : 'N/A'} tasks`);
      
      if (response.status !== 200) {
        console.log('Error:', data.error);
      }
    } catch (error) {
      console.log('Error:', error.message);
    }
    
    console.log('-'.repeat(60));
  }
}

// Get token from command line or use default
const token = process.argv[2] || 'YOUR_JWT_TOKEN_HERE';

if (token === 'YOUR_JWT_TOKEN_HERE') {
  console.log('Usage: node test-filter-endpoint.js <JWT_TOKEN>');
  console.log('\nPlease provide a valid JWT token as an argument.');
  console.log('You can get a token by logging in to the application.');
  process.exit(1);
}

testFilterEndpoint(token);
